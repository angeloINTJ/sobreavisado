/**
 * estado.js — a escala deste aparelho: carregar, editar, decidir, guardar e
 * sincronizar. É a única ponte entre as telas e os dados.
 *
 * O QUE FICA GUARDADO (dados/armazem.js)
 * --------------------------------------
 *   documento  a cópia local da escala (dominio/escala.js)
 *   conexao    {dono, repo, caminho, token, chave, app}: o convite deste aparelho
 *   sincronia  {sha, pendente, ultimaEm, erro}: como foi a última rodada
 *   aparelho   {id, eu}: o id que vai no carimbo e quem usa este aparelho
 *
 * A FILA DAS MUDANÇAS LOCAIS
 * --------------------------
 * Toda mudança no documento, na conexão ou na sincronia passa por uma fila,
 * uma por vez, na ordem em que chegou: editar, decidir sem GitHub, guardar o
 * resultado ou o erro de uma rodada, entrar numa escala, trocar o token e
 * sair. (`carregar` só lê o armazém, ao abrir o app, antes de todas.) Cada
 * uma lê a cópia local, grava no armazém e só então troca a cópia; sem a
 * fila, duas que se cruzassem partiriam da mesma cópia, e a que terminasse
 * por último apagaria a outra. A rede fica fora da fila: uma edição não
 * espera a sincronia, e uma mudança na fila nunca espera uma rodada.
 *
 * EDITAR
 * ------
 * Toda edição é uma função do domínio que recebe o documento e o carimbo e
 * devolve o documento novo. O estado aplica, guarda ANTES de avisar a tela
 * (a promessa de "salvo" só vale depois de gravado), marca a sincronia como
 * pendente e agenda uma rodada para logo depois, juntando toques seguidos.
 *
 * Uma edição não muda a escala aceita (`dias`): a transformação que devolve
 * outros dias (comparados pelo conteúdo, mesclagem.mesmoConteudo) lança
 * TypeError, e nada é guardado. É a trava da regra que fecha as corridas: a
 * edição sobe pela mesclagem, sem compare-and-swap, e um dia mudado por ela
 * venceria, calado, o aceite ou o cancelamento que outro aparelho gravou ao
 * mesmo tempo. A trava fecha também a janela da gravação final de uma
 * rodada: a edição que chega entre o PUT aceito e a gravação do resultado
 * (guardarRodada) é mesclada com ele e sobe depois, e por ela só podem subir
 * pedidos, propostas, aceites, ausências, feriados, pessoas e ajustes.
 *
 * DECIDIR
 * -------
 * Uma decisão (aceitar ou recusar um pedido, aceitar ou descartar uma
 * proposta, ficar com um dia, tirar do revezamento) muda a escala aceita
 * (`dias`) numa rodada que termina num PUT aceito pelo `sha`: o 409 do GitHub
 * para um `sha` velho é o compare-and-swap (dados/sincronia.js). Depois de
 * mesclar, e de novo em cada tentativa, ela efetiva o que já estava pronto,
 * aplica a transformação ao documento recém-lido, com o carimbo tirado dele,
 * e efetiva o que a transformação deixou pronto: o último aceite de uma
 * proposta a faz valer na mesma rodada. Só depois do PUT aceito a decisão é
 * guardada e as telas são avisadas. Recusada pela transformação, sem rede ou
 * com o conflito esgotado, nada muda neste aparelho (nem o documento, nem o
 * armazém, nem as telas), e o motivo diz por quê. Sem GitHub ligado não há
 * com quem disputar: a decisão vale no próprio aparelho, na fila, como uma
 * edição.
 *
 * Fora da entrada numa escala, `dias` só muda numa rodada que termina num
 * PUT aceito pelo `sha` (a decisão, e a efetivação das propostas prontas que
 * toda rodada faz), ou numa decisão sem GitHub: `editar` recusa (veja
 * EDITAR). Os dias que chegam de outro aparelho chegam pela mesclagem, e lá
 * também passaram pelo `sha`.
 *
 * SINCRONIZAR
 * -----------
 * Uma rodada por vez, comum ou de uma decisão; a decisão espera a que estiver
 * no ar. Toda rodada efetiva as propostas prontas depois de mesclar. Uma
 * edição feita enquanto a rodada está no ar não se perde: o resultado da
 * rodada é mesclado, na fila, com a cópia do momento (a mesclagem é
 * idempotente, então mesclar o que já estava lá não muda nada), e outra
 * rodada sai logo depois desta para subir a edição. Se a conexão mudou
 * enquanto a rodada estava no ar (outro convite, "Sair"), o resultado e o
 * erro dela são de outra escala, e nada deles é guardado.
 *
 * Erros não derrubam nada: a cópia local continua valendo, o erro de uma
 * rodada comum fica em `sincronia.erro` para a tela explicar, e o de uma
 * decisão volta como o motivo dela. Cada chamada ao GitHub tem um limite de
 * tempo (dados/github.js): a rodada que o estoura termina como sem rede, e a
 * fila das decisões segue.
 */
import { ErroDeCifra, cifrar, gerarChave } from './dados/cripto.js';
import { API_DO_GITHUB, ErroDoGitHub, criarClienteGitHub } from './dados/github.js';
import { sincronizar } from './dados/sincronia.js';
import { MARCA_DA_EXTRA } from './dominio/acessos.js';
import { deBase64Url, paraBase64Url } from './dominio/base64.js';
import { consumirConvite, proximoCarimbo, revogarTodosConvitesAtivos } from './dominio/edicao.js';
import { ErroDeFormato, conviteRevogado, conviteUsadoPorOutro, documentoVazio, maiorCarimbo, normalizarDocumento } from './dominio/escala.js';
import { mesclar, mesmoConteudo } from './dominio/mesclagem.js';
import { efetivarHoraPassagem } from './dominio/hora.js';
import { efetivarPropostas } from './dominio/propostas.js';

/** Quanto esperar depois de uma edição antes de sincronizar: junta toques seguidos. */
export const ESPERA_DEPOIS_DE_EDITAR = 1500;

const SINCRONIA_INICIAL = Object.freeze({ sha: null, pendente: false, ultimaEm: null, erro: null });

/** O convite deste aparelho foi revogado por quem administra a equipe. */
export class ErroDeConviteRevogado extends Error {
  constructor(mensagem = 'Este convite foi revogado. Peça um novo convite a quem administra a equipe.') {
    super(mensagem);
    this.name = 'ErroDeConviteRevogado';
    this.tipo = 'revogado';
  }
}

/** O convite de uso único já foi consumido por outro aparelho (ou antes). */
export class ErroDeConviteUsado extends Error {
  constructor(mensagem = 'Este convite já foi usado. Peça um novo convite a quem administra a equipe.') {
    super(mensagem);
    this.name = 'ErroDeConviteUsado';
    this.tipo = 'usado';
  }
}

/** A transformação de uma decisão recusou: a rodada para sem gravar, e o motivo volta a quem decidiu. */
class Recusa extends Error {
  /** @param {string} motivo */
  constructor(motivo) {
    super(motivo);
    this.name = 'Recusa';
    this.motivo = motivo;
  }
}

/**
 * Por que uma decisão não foi feita, a partir do erro da rodada dela: o
 * motivo da transformação, 'sem-rede', 'conflito' (o 409 em toda tentativa),
 * o tipo de outro erro do GitHub, ou o nome de uma parada da sincronia
 * (ErroDeCifra, ErroDeFormato). null para um erro que não é da rodada, um
 * defeito, que sobe.
 * @param {unknown} erro
 * @returns {string|null}
 */
function motivoDaFalha(erro) {
  if (erro instanceof Recusa) return erro.motivo;
  if (erro instanceof ErroDoGitHub) return erro.tipo === 'rede' ? 'sem-rede' : erro.tipo;
  if (erro instanceof ErroDeCifra || erro instanceof ErroDeFormato || erro instanceof ErroDeConviteRevogado || erro instanceof ErroDeConviteUsado) return erro.name;
  return null;
}

/** Um identificador aleatório curto, para o aparelho e para pessoas novas. */
export function novoId() {
  return paraBase64Url(crypto.getRandomValues(new Uint8Array(9))).replace(/[-_]/g, 'x');
}

export class Estado extends EventTarget {
  /**
   * @param {object} opcoes
   * @param {{ler: Function, gravar: Function, apagar: Function}} opcoes.armazem
   * @param {string} [opcoes.api] a raiz da API do GitHub (o teste usa uma falsa)
   * @param {typeof fetch} [opcoes.fetch] para os testes
   * @param {() => Date} [opcoes.relogio] para os testes
   * @param {number} [opcoes.tempoLimite] o limite de cada chamada ao GitHub, em ms (dados/github.js); para os testes
   * @param {string} [opcoes.prefixo] prefixo das chaves no armazém (para múltiplas equipes)
   * @param {string|null} [opcoes.aparelhoId] id compartilhado do aparelho entre equipes
   */
  constructor({ armazem, api = API_DO_GITHUB, fetch: buscar, relogio = () => new Date(), tempoLimite, prefixo = '', aparelhoId = null }) {
    super();
    this.armazem = armazem;
    this.api = api;
    this.buscar = buscar;
    this.relogio = relogio;
    this.tempoLimite = tempoLimite;
    this.prefixo = prefixo;
    this.aparelhoId = aparelhoId;
    this.documento = documentoVazio();
    this.conexao = null;
    this.sincronia = { ...SINCRONIA_INICIAL };
    this.aparelho = { id: '', eu: null, euTravado: false };
    /** A espera da rodada no ar (comum ou de uma decisão), que nunca falha; null sem rodada. */
    this.rodada = null;
    /** Uma rodada comum foi pedida com outra no ar: ela roda logo depois. */
    this.outraRodada = false;
    this.ultimoConviteRevogado = null;
    this.temporizador = null;
    /** A fila das mudanças locais (veja o topo): a vez da última que entrou, que nunca falha. */
    this.fila = Promise.resolve();
  }

  /** Chave no armazém para esta equipe. */
  chave(nome) {
    return `${this.prefixo}${nome}`;
  }

  /** Lê o que está guardado. Um documento guardado por versão antiga passa pela normalização. */
  async carregar() {
    const [documento, conexao, sincronia] = await Promise.all(
      ['documento', 'conexao', 'sincronia'].map((nome) => this.armazem.ler(this.chave(nome))),
    );
    this.documento = normalizarDocumento(documento);
    this.conexao = conexao ?? null;
    this.sincronia = { ...SINCRONIA_INICIAL, ...sincronia };
    if (this.prefixo === '') {
      const aparelho = await this.armazem.ler('aparelho');
      const id = aparelho?.id || this.aparelhoId || novoId();
      const eu = aparelho?.eu ?? null;
      this.aparelho = { id, eu, euTravado: Boolean(aparelho?.euTravado) };
      if (!aparelho?.id) await this.armazem.gravar('aparelho', this.aparelho);
    } else {
      const salvo = await this.armazem.ler(this.chave('eu'));
      const eu = typeof salvo === 'string' ? salvo : (salvo?.eu ?? null);
      const travado = typeof salvo === 'object' && salvo !== null ? Boolean(salvo.travado) : false;
      this.aparelho = { id: this.aparelhoId || novoId(), eu, euTravado: travado };
    }
  }

  /** Avisa as telas de que algo mudou. */
  avisar(motivo) {
    this.dispatchEvent(new CustomEvent('mudou', { detail: motivo }));
  }

  /** O carimbo da próxima gravação deste aparelho sobre a cópia local. */
  carimbo() {
    return this.carimboPara(this.documento);
  }

  /**
   * O carimbo de uma gravação sobre o documento dado: o relógio deste
   * aparelho, mas nunca menor que o maior carimbo do documento mais um, com o
   * id deste aparelho. Numa rodada, o documento é o recém-mesclado: o
   * carimbo vence tudo o que a leitura trouxe.
   * @param {object} documento
   * @returns {{t: number, por: string}}
   */
  carimboPara(documento) {
    return proximoCarimbo(maiorCarimbo(documento), this.relogio().getTime(), this.aparelho.id);
  }

  /** O documento com as propostas prontas efetivadas, com o carimbo tirado dele; o mesmo, se nada está pronto. */
  efetivar(documento, agora) {
    const comPropostas = efetivarPropostas(documento, agora, this.carimboPara(documento));
    const carimboHora = comPropostas === documento ? this.carimboPara(documento) : this.carimboPara(comPropostas);
    return efetivarHoraPassagem(comPropostas, carimboHora);
  }

  /**
   * Uma decisão aplicada a um documento: efetiva o que já estava pronto (para
   * a decisão não desfazer uma proposta que já valia), aplica a
   * transformação e efetiva o que ela deixou pronto, cada passo com o
   * carimbo tirado do documento que recebe.
   * @param {object} documento
   * @param {Function} transformar a de decidir
   * @returns {object} o documento decidido
   * @throws {Recusa} quando a transformação devolve um motivo
   */
  aplicarDecisao(documento, transformar) {
    const agora = this.relogio();
    const antes = this.efetivar(documento, agora);
    const { documento: decidido, motivo } = transformar(antes, this.carimboPara(antes), agora);
    // Sem motivo (null, ou ausente como em tirarDoRevezamento) é decisão feita.
    if (motivo) throw new Recusa(motivo);
    return this.efetivar(decidido, agora);
  }

  /** Diz se a escala está ligada a um repositório (há com quem sincronizar). */
  get ligada() {
    return this.conexao !== null;
  }

  /**
   * Põe uma mudança local na fila (veja o topo): ela começa quando a anterior
   * terminar, e a fila segue mesmo que ela falhe. Uma mudança nunca espera
   * uma rodada aqui dentro: a rodada guarda o resultado pela fila, e as duas
   * se esperariam para sempre.
   * @template T
   * @param {() => Promise<T>} mudanca
   * @returns {Promise<T>} o resultado da mudança
   */
  naFila(mudanca) {
    const vez = this.fila.then(mudanca);
    this.fila = vez.then(() => {}, () => {});
    return vez;
  }

  /** Grava a sincronia da memória; só dentro de uma mudança na fila. */
  async guardarSincronia() {
    const { sha, pendente, ultimaEm, erro } = this.sincronia;
    await this.armazem.gravar(this.chave('sincronia'), { sha, pendente, ultimaEm, erro });
  }

  /**
   * Aplica uma edição do domínio, na fila, guarda e agenda a sincronia. A
   * edição não pode mudar a escala aceita (veja EDITAR no topo). A que devolve
   * o mesmo documento (o domínio devolve o recebido quando nada muda) não
   * grava, não fica pendente nem avisa: quem reage a 'edicao' com outra edição
   * que também não muda nada, como a reconciliação das marcas de vínculo
   * (equipes.js), entraria num laço sem fim.
   * @param {(documento: object, carimbo: {t: number, por: string}) => object} transformar
   * @returns {Promise<void>}
   * @throws {TypeError} quando a transformação muda `dias`: nada é guardado, e o erro volta a quem editou
   */
  editar(transformar) {
    return this.naFila(async () => {
      const novo = transformar(this.documento, this.carimbo());
      if (novo === this.documento) return;
      if (!mesmoConteudo(novo?.dias, this.documento.dias)) {
        throw new TypeError('Uma edição não muda a escala aceita (dias): isso é uma decisão, por estado.decidir.');
      }
      await this.armazem.gravar(this.chave('documento'), novo);
      this.documento = novo;
      if (this.ligada) {
        this.sincronia.pendente = true;
        await this.guardarSincronia();
        this.agendarSincronia(ESPERA_DEPOIS_DE_EDITAR);
      }
      this.avisar('edicao');
    });
  }

  /**
   * Uma decisão, gravada por compare-and-swap (veja DECIDIR no topo): espera
   * a rodada no ar e faz uma rodada própria em que, a cada tentativa, a
   * transformação é aplicada ao documento recém-mesclado, entre duas
   * efetivações das propostas prontas. Só guarda e avisa as telas depois do
   * PUT aceito. Sem GitHub ligado, aplica no aparelho e guarda, na fila das
   * mudanças locais.
   *
   * Com `feito` false nada mudou NESTE aparelho, e o motivo é: o da
   * transformação; 'sem-rede' (inclusive quando uma chamada passou do limite
   * de tempo); 'conflito' (o 409 em toda tentativa); o tipo de outro erro do
   * GitHub ('token', 'permissao', 'limite', 'nao-encontrado', 'inesperado'),
   * como em `sincronia.erro`; ou 'ErroDeCifra' e 'ErroDeFormato', as paradas
   * da sincronia, em que nada é gravado nem a transformação roda. Outro erro
   * é defeito, e sobe.
   *
   * 'sem-rede' não garante que o GitHub não tenha a decisão: se o PUT foi
   * aceito e só a resposta se perdeu, ela já vale lá, e a próxima sincronia
   * a traz para cá. Decidir de novo responde então o motivo do domínio (o
   * pedido "já foi aceito", por exemplo).
   * @param {(documento: object, carimbo: {t: number, por: string}, agora: Date) => {documento: object, motivo?: string|null}} transformar
   *   uma decisão do domínio; sem motivo (null ou ausente), a decisão vale
   * @returns {Promise<{feito: boolean, motivo: string|null}>}
   */
  async decidir(transformar) {
    while (this.rodada) await this.rodada;
    // Com GitHub, daqui até pôr a decisão no ar não há espera: outra decisão
    // que acorde junto encontra esta no ar e a espera. Sem GitHub, a decisão
    // é uma mudança local, e a fila põe uma depois da outra, e depois das
    // edições que chegaram antes.
    return this.ligada ? this.noAr(this.rodarDecisao(transformar)) : this.decidirNoAparelho(transformar);
  }

  /** A decisão numa escala que não está ligada ao GitHub: vale no próprio aparelho, na fila das mudanças locais. */
  decidirNoAparelho(transformar) {
    return this.naFila(async () => {
      let documento;
      try {
        documento = this.aplicarDecisao(this.documento, transformar);
      } catch (erro) {
        if (erro instanceof Recusa) return { feito: false, motivo: erro.motivo };
        throw erro;
      }
      await this.armazem.gravar(this.chave('documento'), documento);
      this.documento = documento;
      this.avisar('edicao');
      return { feito: true, motivo: null };
    });
  }

  /** A rodada de uma decisão: só guarda e avisa depois do PUT aceito. */
  async rodarDecisao(transformar) {
    const enviado = this.documento;
    const conexao = this.conexao;
    let resultado;
    try {
      resultado = await sincronizar({
        documento: enviado,
        cliente: this.cliente(conexao),
        chave: deBase64Url(conexao.chave),
        aposMesclar: (mesclado) => {
          if (conexao.conviteId && (conviteRevogado(mesclado, conexao.conviteId) || conviteUsadoPorOutro(mesclado, conexao.conviteId, this.aparelho.id))) {
            throw new ErroDeConviteRevogado();
          }
          return this.aplicarDecisao(mesclado, transformar);
        },
      });
    } catch (erro) {
      if (erro instanceof ErroDeConviteRevogado) {
        await this.encerrarPorRevogacao(conexao);
        return { feito: false, motivo: erro.name };
      }
      const motivo = motivoDaFalha(erro);
      if (motivo === null) throw erro;
      return { feito: false, motivo };
    }
    // Se a conexão mudou no meio (outro convite, "Sair"), a decisão ficou na
    // escala de antes, e a cópia local já é de outra: não há o que guardar.
    if (await this.guardarRodada(conexao, enviado, resultado)) this.avisar('edicao');
    return { feito: true, motivo: null };
  }

  /**
   * Marca quem usa este aparelho. O "eu" e a trava ficam só neste aparelho, e não vão para a escala; quem convida muda
   * a pessoa do convite pela escala (formato 10), e equipes.js aplica a mudança aqui (dominio/identidades.js).
   */
  async definirEu(pessoa, { travar = false } = {}) {
    this.aparelho = { ...this.aparelho, eu: pessoa, euTravado: Boolean(travar) };
    if (this.prefixo === '') await this.armazem.gravar('aparelho', this.aparelho);
    else await this.armazem.gravar(this.chave('eu'), { eu: this.aparelho.eu, travado: this.aparelho.euTravado });
    this.avisar('aparelho');
  }

  /** Agenda uma rodada; uma nova chamada adia a anterior. */
  agendarSincronia(espera = 0) {
    if (!this.ligada) return;
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => { this.sincronizarAgora(); }, espera);
    // No Node (testes), o temporizador não segura o processo aberto.
    this.temporizador?.unref?.();
  }

  /** O cliente do GitHub para uma conexão. */
  cliente(conexao = this.conexao) {
    return criarClienteGitHub(conexao, { api: this.api, tempoLimite: this.tempoLimite, ...(this.buscar ? { fetch: this.buscar } : {}) });
  }

  /**
   * Uma rodada de sincronia agora. Se já há uma no ar, devolve a mesma e
   * agenda outra para depois dela.
   * @returns {Promise<void>}
   */
  sincronizarAgora() {
    if (!this.ligada) return Promise.resolve();
    clearTimeout(this.temporizador);
    if (this.rodada) {
      this.outraRodada = true;
      return this.rodada;
    }
    return this.noAr(this.rodar());
  }

  /**
   * Põe uma rodada no ar: uma por vez, e a comum pedida no meio dela roda
   * logo depois. `this.rodada` é a espera de quem chega no meio
   * (sincronizarAgora, decidir) e nunca falha; quem pôs a rodada no ar
   * recebe o resultado dela.
   * @template T
   * @param {Promise<T>} trabalho
   * @returns {Promise<T>}
   */
  noAr(trabalho) {
    const fim = trabalho.finally(() => {
      this.rodada = null;
      if (this.outraRodada) {
        this.outraRodada = false;
        this.agendarSincronia(0);
      }
    });
    this.rodada = fim.then(() => {}, () => {});
    return fim;
  }

  /**
   * Guarda o resultado de uma rodada, na fila das mudanças locais. Se a
   * conexão mudou desde que a rodada saiu (outro convite, "Sair"), o
   * resultado é de outra escala, e nada é guardado; quem troca a conexão
   * também passa pela fila, então ela não muda do começo ao fim desta
   * mudança. Uma edição feita enquanto a rodada estava no ar entra por
   * mesclagem e fica pendente, e outra rodada sai logo depois desta, sem
   * esperar a pausa das edições: a edição já esperou a rodada inteira.
   * @param {object} conexao a conexão com que a rodada saiu
   * @param {object} enviado a cópia local que a rodada levou
   * @param {{documento: object, sha: string}} resultado o de sincronizar
   * @returns {Promise<boolean>} se guardou
   */
  guardarRodada(conexao, enviado, resultado) {
    return this.naFila(async () => {
      if (this.conexao !== conexao) return false;
      const editouNoMeio = this.documento !== enviado;
      const documento = editouNoMeio ? mesclar(normalizarDocumento(this.documento), resultado.documento) : resultado.documento;
      await this.armazem.gravar(this.chave('documento'), documento);
      this.documento = documento;
      this.sincronia = { sha: resultado.sha, pendente: editouNoMeio, ultimaEm: this.relogio().toISOString(), erro: null };
      await this.guardarSincronia();
      if (editouNoMeio) this.outraRodada = true;
      return true;
    });
  }

  /** O trabalho de uma rodada comum, que também efetiva as propostas prontas. */
  async rodar() {
    const enviado = this.documento;
    const conexao = this.conexao;
    this.avisar('sincronizando');
    try {
      const resultado = await sincronizar({
        documento: enviado,
        cliente: this.cliente(conexao),
        chave: deBase64Url(conexao.chave),
        aposMesclar: (mesclado) => {
          if (conexao.conviteId && (conviteRevogado(mesclado, conexao.conviteId) || conviteUsadoPorOutro(mesclado, conexao.conviteId, this.aparelho.id))) {
            throw new ErroDeConviteRevogado();
          }
          return this.efetivar(mesclado, this.relogio());
        },
      });
      if (await this.guardarRodada(conexao, enviado, resultado)) this.avisar(resultado.recebido ? 'recebido' : 'sincronizado');
    } catch (erro) {
      if (erro instanceof ErroDeConviteRevogado) {
        await this.encerrarPorRevogacao(conexao);
        return;
      }
      await this.naFila(async () => {
        // O erro de uma escala que este aparelho deixou no meio da rodada não é guardado.
        if (this.conexao !== conexao) return;
        this.sincronia = { ...this.sincronia, erro: { tipo: erro?.tipo ?? erro?.name ?? 'inesperado', mensagem: erro?.message ?? String(erro) } };
        await this.guardarSincronia();
        this.avisar('erro');
      });
    }
  }

  /**
   * Liga a escala deste aparelho a um repositório, criando uma chave nova.
   * Se o arquivo já existe e é de outra escala (outra chave), recusa sem
   * gravar nada: o caminho é entrar pelo convite de quem a criou.
   * @param {{dono: string, repo: string, caminho: string, token: string}} dados
   * @param {string} app o endereço do app, que vai no convite
   */
  async conectar({ dono, repo, caminho, token }, app) {
    const conexao = { dono, repo, caminho, token, chave: paraBase64Url(gerarChave()), app };
    const cliente = this.cliente(conexao);
    await cliente.conferir();
    let resultado;
    try {
      resultado = await sincronizar({ documento: this.documento, cliente, chave: deBase64Url(conexao.chave) });
    } catch (erro) {
      if (erro instanceof ErroDeCifra) {
        throw new ErroDeCifra('Já existe uma escala nesse arquivo, de outra pessoa ou de outra chave. Entre pelo convite de quem a criou, ou use outro caminho de arquivo.');
      }
      throw erro;
    }
    await this.adotar(conexao, resultado);
  }

  /**
   * Entra numa escala pelo convite (já lido por dominio/convite.js). Na mesma
   * escala (mesmo repositório e arquivo), a cópia local é mesclada; numa
   * escala diferente, a cópia local é trocada pela do convite.
   * @param {{dono: string, repo: string, caminho: string, token: string, chave: string, app: string}} convite
   */
  async entrarComConvite(convite) {
    const mesmaEscala = this.conexao && ['dono', 'repo', 'caminho'].every((campo) => this.conexao[campo] === convite[campo]);
    const documento = mesmaEscala ? this.documento : documentoVazio();
    const conexaoLimpa = {
      dono: convite.dono, repo: convite.repo, caminho: convite.caminho,
      token: convite.token, chave: convite.chave, app: convite.app || this.conexao?.app,
      ...(convite.id ? { conviteId: convite.id } : {}),
    };
    const resultado = await sincronizar({
      documento,
      cliente: this.cliente(conexaoLimpa),
      chave: deBase64Url(conexaoLimpa.chave),
      aposMesclar: (mesclado) => {
        if (!conexaoLimpa.conviteId) return mesclado;
        // Na equipe extra (só consulta), o registro que o uso cria diz o que o link deu lá, como o da emissão
        // (ui/acesso.js): a marca de extra no nome, que é a pista de dominio/acessos.js, e as permissões que a entrada
        // levou (equipes.js passa as da extra em `perms`).
        const extra = convite.somenteLeitura === true && convite.superAdmin !== true;
        const { documento: consumido, motivo } = consumirConvite(mesclado, conexaoLimpa.conviteId, {
          pessoa: convite.pessoa ?? null,
          nome: convite.superAdmin ? 'Super administrador' : `${convite.pessoaNome || 'Convite aberto'}${extra ? MARCA_DA_EXTRA : ''}`,
          superAdmin: convite.superAdmin === true,
          perms: convite.superAdmin === true
            ? null
            : (Array.isArray(convite.perms) ? convite.perms : (extra ? [] : null)),
          equipesExtras: Array.isArray(convite.ver) ? convite.ver.map((v) => v?.equipe).filter(Boolean) : [],
          usadoPor: this.aparelho.id,
          usadoEm: this.relogio().getTime(),
          // O "Ninguém em especial" vai ao registro do uso, na principal e nas extras: é por ele que a lista de convites
          // e a regra de quem usa o aparelho o reconhecem (dominio/identidades.js).
          ninguem: convite.superAdmin !== true && !convite.pessoa && convite.ninguem === true,
        }, this.carimboPara(mesclado));
        if (motivo === 'revogado') throw new ErroDeConviteRevogado();
        if (motivo === 'usado') throw new ErroDeConviteUsado();
        return consumido;
      },
    });
    await this.adotar(conexaoLimpa, resultado);
    if (convite.superAdmin === true) {
      await this.definirEu(null, { travar: false });
    } else if (convite.somenteLeitura === true || convite.ninguem === true) {
      // A extra só de consulta, e o "Ninguém em especial" em qualquer equipe: sem pessoa da escala, e travado.
      await this.definirEu(null, { travar: true });
    } else {
      const pessoa = convite.pessoa;
      const ativa = typeof pessoa === 'string'
        && Object.hasOwn(resultado.documento.pessoas, pessoa)
        && !resultado.documento.pessoas[pessoa].removida;
      if (ativa) {
        await this.definirEu(pessoa, { travar: true });
      } else if (!mesmaEscala && this.aparelho.euTravado) {
        await this.definirEu(null, { travar: false });
      }
    }
  }

  /** Guarda a conexão e o resultado da primeira rodada com ela, na fila das mudanças locais. */
  adotar(conexao, resultado) {
    return this.naFila(async () => {
      clearTimeout(this.temporizador);
      await this.armazem.gravar(this.chave('conexao'), conexao);
      await this.armazem.gravar(this.chave('documento'), resultado.documento);
      this.conexao = conexao;
      this.documento = resultado.documento;
      this.sincronia = { sha: resultado.sha, pendente: false, ultimaEm: this.relogio().toISOString(), erro: null };
      await this.guardarSincronia();
      this.avisar('conexao');
    });
  }

  /**
   * Troca a chave da escala (e, se vier, o token): sincroniza com a chave
   * velha, regrava o arquivo com a nova e passa a usá-la. Quem tem o convite
   * velho deixa de abrir a escala e precisa do convite novo.
   * @param {string} [token] um token novo, para revogar também o antigo
   */
  async trocarChave(token) {
    await this.sincronizarAgora();
    if (this.sincronia.erro) throw new Error(this.sincronia.erro.mensagem);
    const { conviteId: _descartar, ...baseConexao } = this.conexao;
    const documento = revogarTodosConvitesAtivos(this.documento, this.relogio().getTime(), this.carimbo());
    const conexao = { ...baseConexao, token: token || this.conexao.token, chave: paraBase64Url(gerarChave()) };
    const sha = await this.cliente(conexao).gravar(JSON.stringify(await cifrar(deBase64Url(conexao.chave), documento)), this.sincronia.sha);
    await this.adotar(conexao, { documento, sha });
  }

  /**
   * Troca só o token (o anterior venceu ou foi revogado), mantendo a chave e a
   * escala. Confere o token novo antes de guardá-lo. Os colegas precisam do
   * convite novo, que leva o token novo.
   * @param {string} token
   */
  async trocarToken(token) {
    const conexao = { ...this.conexao, token };
    await this.cliente(conexao).conferir();
    await this.naFila(async () => {
      await this.armazem.gravar(this.chave('conexao'), conexao);
      this.conexao = conexao;
      this.sincronia = { ...this.sincronia, erro: null };
      await this.guardarSincronia();
      this.avisar('conexao');
    });
    await this.sincronizarAgora();
  }

  /**
   * Desliga este aparelho da escala e apaga a cópia local, na fila das
   * mudanças locais: o resultado de uma rodada que já estava sendo guardado
   * termina antes, e o de uma que ainda está no ar encontra a conexão trocada.
   * Quem usa o aparelho sai junto, sem trava, como na revogação: a pessoa e a
   * trava eram as do convite desta escala (formato 10), e fora dela não valem.
   */
  sair() {
    return this.naFila(async () => {
      clearTimeout(this.temporizador);
      await Promise.all(['documento', 'conexao', 'sincronia'].map((nome) => this.armazem.apagar(this.chave(nome))));
      this.aparelho = { ...this.aparelho, eu: null, euTravado: false };
      if (this.prefixo === '') await this.armazem.gravar('aparelho', this.aparelho);
      else await this.armazem.apagar(this.chave('eu'));
      this.conexao = null;
      this.documento = documentoVazio();
      this.sincronia = { ...SINCRONIA_INICIAL };
      this.avisar('conexao');
    });
  }

  /**
   * Encerra o acesso local quando o convite deste aparelho é revogado: apaga
   * documento, conexão, sincronia e identidade sem deixar edições pendentes.
   * @param {object} conexao a conexão que detectou a revogação
   * @returns {Promise<boolean>}
   */
  encerrarPorRevogacao(conexao) {
    return this.naFila(async () => {
      if (this.conexao !== conexao) return false;
      clearTimeout(this.temporizador);
      const chaves = ['documento', 'conexao', 'sincronia'];
      if (this.prefixo !== '') chaves.push('eu');
      await Promise.all(chaves.map((nome) => this.armazem.apagar(this.chave(nome))));
      this.aparelho = { ...this.aparelho, eu: null, euTravado: false };
      if (this.prefixo === '') await this.armazem.gravar('aparelho', this.aparelho);
      this.conexao = null;
      this.documento = documentoVazio();
      this.sincronia = { ...SINCRONIA_INICIAL };
      this.outraRodada = false;
      this.ultimoConviteRevogado = conexao?.conviteId ?? null;
      this.avisar('revogado');
      return true;
    });
  }
}
