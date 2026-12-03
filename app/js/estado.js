/**
 * estado.js — a escala deste aparelho: carregar, editar, guardar e
 * sincronizar. É a única ponte entre as telas e os dados.
 *
 * O QUE FICA GUARDADO (dados/armazem.js)
 * --------------------------------------
 *   documento  a cópia local da escala (dominio/escala.js)
 *   conexao    {dono, repo, caminho, token, chave, app}: o convite deste aparelho
 *   sincronia  {sha, pendente, ultimaEm, erro}: como foi a última rodada
 *   aparelho   {id, eu}: o id que vai no carimbo e quem usa este aparelho
 *
 * EDITAR
 * ------
 * Toda edição é uma função do domínio que recebe o documento e o carimbo e
 * devolve o documento novo. O estado aplica, guarda ANTES de avisar a tela
 * (a promessa de "salvo" só vale depois de gravado), marca a sincronia como
 * pendente e agenda uma rodada para logo depois, juntando toques seguidos.
 *
 * SINCRONIZAR
 * -----------
 * Uma rodada por vez. Uma edição feita enquanto a rodada está no ar não se
 * perde: o resultado da rodada é mesclado com a cópia do momento (a mesclagem
 * é idempotente, então mesclar o que já estava lá não muda nada), e uma nova
 * rodada é agendada para subir a edição.
 *
 * Erros não derrubam nada: a cópia local continua valendo e o erro fica em
 * `sincronia.erro` para a tela explicar.
 */
import { ErroDeCifra, cifrar, gerarChave } from './dados/cripto.js';
import { API_DO_GITHUB, criarClienteGitHub } from './dados/github.js';
import { sincronizar } from './dados/sincronia.js';
import { deBase64Url, paraBase64Url } from './dominio/base64.js';
import { proximoCarimbo } from './dominio/edicao.js';
import { documentoVazio, maiorCarimbo, normalizarDocumento } from './dominio/escala.js';
import { mesclar } from './dominio/mesclagem.js';

/** Quanto esperar depois de uma edição antes de sincronizar: junta toques seguidos. */
export const ESPERA_DEPOIS_DE_EDITAR = 1500;

const SINCRONIA_INICIAL = Object.freeze({ sha: null, pendente: false, ultimaEm: null, erro: null });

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
   */
  constructor({ armazem, api = API_DO_GITHUB, fetch: buscar, relogio = () => new Date() }) {
    super();
    this.armazem = armazem;
    this.api = api;
    this.buscar = buscar;
    this.relogio = relogio;
    this.documento = documentoVazio();
    this.conexao = null;
    this.sincronia = { ...SINCRONIA_INICIAL };
    this.aparelho = { id: '', eu: null };
    /** A rodada de sincronia no ar, ou null. */
    this.rodada = null;
    this.temporizador = null;
  }

  /** Lê o que está guardado. Um documento guardado por versão antiga passa pela normalização. */
  async carregar() {
    const [documento, conexao, sincronia, aparelho] = await Promise.all(
      ['documento', 'conexao', 'sincronia', 'aparelho'].map((chave) => this.armazem.ler(chave)),
    );
    this.documento = normalizarDocumento(documento);
    this.conexao = conexao ?? null;
    this.sincronia = { ...SINCRONIA_INICIAL, ...sincronia };
    this.aparelho = aparelho?.id ? aparelho : { id: novoId(), eu: null };
    if (!aparelho?.id) await this.armazem.gravar('aparelho', this.aparelho);
  }

  /** Avisa as telas de que algo mudou. */
  avisar(motivo) {
    this.dispatchEvent(new CustomEvent('mudou', { detail: motivo }));
  }

  /** O carimbo da próxima gravação deste aparelho. */
  carimbo() {
    return proximoCarimbo(maiorCarimbo(this.documento), this.relogio().getTime(), this.aparelho.id);
  }

  /** Diz se a escala está ligada a um repositório (há com quem sincronizar). */
  get ligada() {
    return this.conexao !== null;
  }

  async guardarSincronia() {
    const { sha, pendente, ultimaEm, erro } = this.sincronia;
    await this.armazem.gravar('sincronia', { sha, pendente, ultimaEm, erro });
  }

  /**
   * Aplica uma edição do domínio, guarda e agenda a sincronia.
   * @param {(documento: object, carimbo: {t: number, por: string}) => object} transformar
   */
  async editar(transformar) {
    const novo = transformar(this.documento, this.carimbo());
    await this.armazem.gravar('documento', novo);
    this.documento = novo;
    if (this.ligada) {
      this.sincronia.pendente = true;
      await this.guardarSincronia();
      this.agendarSincronia(ESPERA_DEPOIS_DE_EDITAR);
    }
    this.avisar('edicao');
  }

  /** Marca quem usa este aparelho (só neste aparelho; não vai para a escala). */
  async definirEu(pessoa) {
    this.aparelho = { ...this.aparelho, eu: pessoa };
    await this.armazem.gravar('aparelho', this.aparelho);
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
    return criarClienteGitHub(conexao, { api: this.api, ...(this.buscar ? { fetch: this.buscar } : {}) });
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
    this.rodada = this.rodar().finally(() => {
      this.rodada = null;
      if (this.outraRodada) {
        this.outraRodada = false;
        this.agendarSincronia(0);
      }
    });
    return this.rodada;
  }

  /** O trabalho de uma rodada. */
  async rodar() {
    const enviado = this.documento;
    const conexao = this.conexao;
    this.avisar('sincronizando');
    try {
      const resultado = await sincronizar({ documento: enviado, cliente: this.cliente(conexao), chave: deBase64Url(conexao.chave) });
      // Se a conexão mudou no meio (outro convite, "Sair"), o resultado é de outra escala.
      if (this.conexao !== conexao) return;
      const editouNoMeio = this.documento !== enviado;
      const documento = editouNoMeio ? mesclar(normalizarDocumento(this.documento), resultado.documento) : resultado.documento;
      await this.armazem.gravar('documento', documento);
      this.documento = documento;
      this.sincronia = { sha: resultado.sha, pendente: editouNoMeio, ultimaEm: this.relogio().toISOString(), erro: null };
      await this.guardarSincronia();
      if (editouNoMeio) this.outraRodada = true;
      this.avisar(resultado.recebido ? 'recebido' : 'sincronizado');
    } catch (erro) {
      if (this.conexao !== conexao) return;
      this.sincronia = { ...this.sincronia, erro: { tipo: erro?.tipo ?? erro?.name ?? 'inesperado', mensagem: erro?.message ?? String(erro) } };
      await this.guardarSincronia();
      this.avisar('erro');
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
    const resultado = await sincronizar({ documento, cliente: this.cliente(convite), chave: deBase64Url(convite.chave) });
    await this.adotar({ ...convite }, resultado);
  }

  /** Guarda a conexão e o resultado da primeira rodada com ela. */
  async adotar(conexao, resultado) {
    clearTimeout(this.temporizador);
    await this.armazem.gravar('conexao', conexao);
    await this.armazem.gravar('documento', resultado.documento);
    this.conexao = conexao;
    this.documento = resultado.documento;
    this.sincronia = { sha: resultado.sha, pendente: false, ultimaEm: this.relogio().toISOString(), erro: null };
    await this.guardarSincronia();
    this.avisar('conexao');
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
    const conexao = { ...this.conexao, token: token || this.conexao.token, chave: paraBase64Url(gerarChave()) };
    const sha = await this.cliente(conexao).gravar(JSON.stringify(await cifrar(deBase64Url(conexao.chave), this.documento)), this.sincronia.sha);
    await this.adotar(conexao, { documento: this.documento, sha });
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
    await this.armazem.gravar('conexao', conexao);
    this.conexao = conexao;
    this.sincronia = { ...this.sincronia, erro: null };
    await this.guardarSincronia();
    this.avisar('conexao');
    await this.sincronizarAgora();
  }

  /** Desliga este aparelho da escala e apaga a cópia local. */
  async sair() {
    clearTimeout(this.temporizador);
    await Promise.all(['conexao', 'documento', 'sincronia'].map((chave) => this.armazem.apagar(chave)));
    this.conexao = null;
    this.documento = documentoVazio();
    this.sincronia = { ...SINCRONIA_INICIAL };
    this.avisar('conexao');
  }
}
