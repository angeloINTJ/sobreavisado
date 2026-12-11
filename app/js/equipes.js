/**
 * equipes.js — gerencia múltiplas equipes independentes no mesmo aparelho.
 *
 * Cada equipe tem sua própria planilha (documento, conexão, sincronia e "eu")
 * isolada no armazém por um prefixo, mantendo compatibilidade total com o
 * armazenamento 0.3.0 (prefixo vazio para a primeira equipe) e com o formato 3
 * / leitura 1 do widget Android.
 *
 * O ACESSO DE CADA EQUIPE
 * -----------------------
 * Ao entrar por um convite, o aparelho guarda, por equipe, se é só consulta e
 * as permissões do link. Desde o formato 8, quem convida muda esse acesso
 * depois de emitido, no documento da equipe (dominio/acessos.js): `todas`,
 * `ativa`, `porId`, `permissoes()` e `ehSomenteLeitura()` mostram o acesso que
 * VALE, o registrado na cópia local da escala da equipe ou, sem registro, o
 * guardado na entrada. O guardado não muda: ele é o que vale de novo se o
 * registro não existir. O Super administrador não segue registro nenhum.
 *
 * PESSOAS EM MAIS DE UMA EQUIPE
 * -----------------------------
 * A conferência do plantão que cruza (dominio/vinculos.js) pede as escalas das
 * outras equipes: `escalasDeFora` as dá, das ligadas ao GitHub, com o
 * documento null quando a última rodada não conseguiu lê-lo (falha fechada; a
 * falta de rede não conta, e a cópia é a da última leitura boa). Depois de
 * cada rodada e de cada edição, uma fila, uma vez por vez:
 *   - grava as marcas de vínculo que faltam entre as escalas que o aparelho
 *     lê (`reconciliarVinculos`), mesmo numa equipe só de consulta: a marca
 *     não muda a escala, e sem ela quem só tem a outra equipe não sabe que
 *     precisa conferir (desvio registrado no AGENTS.md);
 *   - acerta quem usa o aparelho em cada equipe (`ajustarIdentidades`).
 * As duas só gravam o que falta: a segunda passada não muda nada, e a fila
 * para sozinha.
 *
 * QUEM USA O APARELHO
 * -------------------
 * Na equipe que entrou por convite, vale a regra da licença
 * (dominio/identidades.js, formato 10): a pessoa, "Ninguém em especial" ou
 * "Qualquer pessoa", como o convite diz agora, lida da escala principal da
 * licença neste aparelho. Ela vale também logo depois da entrada, e passa por
 * cima da correspondência abaixo. A licença é a do convite na conexão da
 * equipe. Enquanto a principal não se lê (o token, a chave, o arquivo), ou
 * depois que ela sai do aparelho, quem usa o aparelho fica como está: a trava
 * não se solta por uma falha, nem por tirar a principal. Na equipe sem regra
 * (a criada neste aparelho, a que saiu da escala ou trocou a chave), o "eu"
 * vazio passa a ser a mesma pessoa de outra equipe, travado se lá é travado;
 * e o "eu" vazio e travado se destrava. O Super administrador não fica preso
 * a ninguém.
 */
import { API_DO_GITHUB } from './dados/github.js';
import { acessoEfetivo, permissoesDaExtra } from './dominio/acessos.js';
import { ehPrincipalDaLicenca, euQueVale, identidadeDaLicenca } from './dominio/identidades.js';
import { PERMISSOES_DO_CONVITE, arquivoDaEquipe } from './dominio/convite.js';
import { pessoasAtivas } from './dominio/escala.js';
import { marcarVinculo, pessoaCorrespondente, vinculosQueFaltam } from './dominio/vinculos.js';
import { ErroDeConviteRevogado, Estado, novoId } from './estado.js';

const CONJUNTO_PERMISSOES = new Set(PERMISSOES_DO_CONVITE);

function normalizarPermissoes(bruto) {
  if (!Array.isArray(bruto)) return null;
  const validas = new Set(bruto.filter((item) => typeof item === 'string' && CONJUNTO_PERMISSOES.has(item)));
  return PERMISSOES_DO_CONVITE.filter((item) => validas.has(item));
}

export const MAXIMO_DO_NOME = 40;

/**
 * Os erros de rodada que passam sozinhos e não tornam a cópia suspeita: ela é a
 * da última leitura boa. `inesperado` é a resposta do GitHub fora do previsto,
 * como uma queda dele (5xx). Os outros (o token, a permissão, o arquivo que não
 * existe, a chave, o formato, o convite revogado ou usado) dizem que a escala
 * não se lê mais por este aparelho.
 */
const ERROS_PASSAGEIROS = new Set(['rede', 'limite', 'conflito', 'inesperado']);

/** Os motivos de mudança depois dos quais as marcas e quem usa o aparelho são conferidos de novo. */
const MOTIVOS_DE_AJUSTE = new Set(['recebido', 'sincronizado', 'edicao', 'conexao']);

/**
 * A regra de quem usa o aparelho que manda não mexer nele agora (veja QUEM USA O APARELHO): a escala que decide está
 * neste aparelho, mas não se lê nesta rodada.
 */
const MANTER = Object.freeze({ manter: true });

/** Diz se a cópia local vale como a escala da equipe: ligada ao GitHub, e a última rodada não falhou ao lê-la. */
function leuEmDia(estado) {
  const erro = estado?.sincronia?.erro;
  return Boolean(estado?.ligada && (!erro || ERROS_PASSAGEIROS.has(erro.tipo)));
}
const CHAVE_DAS_EQUIPES = 'equipes';

/** Normaliza o nome de uma equipe, aparando espaços e limitando o tamanho. */
export function limparNomeDaEquipe(texto) {
  return typeof texto === 'string' ? texto.trim().replace(/\s+/g, ' ').slice(0, MAXIMO_DO_NOME) : '';
}

/** Sugere o nome do arquivo no GitHub a partir do nome da equipe. */
export function arquivoSugerido(nome) {
  const limpo = limparNomeDaEquipe(nome);
  if (!limpo) return 'escala.json';
  const slug = limpo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!slug || slug === 'principal') return 'escala.json';
  return `${slug}.json`;
}

/** Sugere o nome da equipe a partir do caminho do arquivo no GitHub. */
export function nomeSugeridoDoCaminho(caminho) {
  if (typeof caminho !== 'string') return 'Principal';
  const ultimo = caminho.split('/').pop() ?? '';
  const semExtensao = ultimo.replace(/\.json$/i, '');
  const palavras = semExtensao.replace(/[-_]+/g, ' ').trim();
  if (!palavras || palavras.toLowerCase() === 'escala') return 'Principal';
  const capitalizado = palavras.charAt(0).toUpperCase() + palavras.slice(1);
  return limparNomeDaEquipe(capitalizado) || 'Principal';
}

export class Equipes extends EventTarget {
  /**
   * @param {object} opcoes
   * @param {{ler: Function, gravar: Function, apagar: Function}} opcoes.armazem
   * @param {string} [opcoes.api]
   * @param {typeof fetch} [opcoes.fetch]
   * @param {() => Date} [opcoes.relogio]
   * @param {number} [opcoes.tempoLimite]
   */
  constructor({ armazem, api = API_DO_GITHUB, fetch: buscar, relogio = () => new Date(), tempoLimite }) {
    super();
    this.opcoes = { armazem, api, fetch: buscar, relogio, tempoLimite };
    this.armazem = armazem;
    this.aparelhoId = '';
    this.ativaId = '';
    this.superAdmin = false;
    this.superAdminConviteId = null;
    this.avisoRevogacao = null;
    /** @type {Array<{id: string, nome: string, prefixo: string}>} */
    this.lista = [];
    /** @type {Map<string, Estado>} */
    this.estados = new Map();
    this.#filaRevogacao = Promise.resolve();
    this.#filaDeAjustes = Promise.resolve();
  }

  #filaRevogacao;

  #filaDeAjustes;

  /** Carrega a lista de equipes (ou migra a 0.3.0) e instancia cada Estado. */
  async carregar() {
    const salvo = await this.armazem.ler(CHAVE_DAS_EQUIPES);
    const valido = salvo && typeof salvo === 'object' && Array.isArray(salvo.lista) && salvo.lista.length > 0;
    if (valido) {
      this.aparelhoId = typeof salvo.aparelhoId === 'string' && salvo.aparelhoId ? salvo.aparelhoId : novoId();
      this.superAdmin = salvo.superAdmin === true;
      this.superAdminConviteId = typeof salvo.superAdminConviteId === 'string' && salvo.superAdminConviteId ? salvo.superAdminConviteId : null;
      this.avisoRevogacao = typeof salvo.avisoRevogacao === 'string' && salvo.avisoRevogacao ? salvo.avisoRevogacao : null;
      this.lista = salvo.lista
        .filter((item) => item && typeof item.id === 'string' && item.id)
        .map((item) => ({
          id: item.id,
          nome: limparNomeDaEquipe(item.nome) || 'Principal',
          prefixo: typeof item.prefixo === 'string' ? item.prefixo : '',
          somenteLeitura: item.somenteLeitura === true,
          permissoes: normalizarPermissoes(item.permissoes),
          conviteId: typeof item.conviteId === 'string' && item.conviteId ? item.conviteId : null,
        }));
      if (this.lista.length === 0) {
        this.lista = [{ id: 'principal', nome: 'Principal', prefixo: '', somenteLeitura: false, permissoes: null, conviteId: null }];
      }
      this.ativaId = this.lista.some((item) => item.id === salvo.ativa) ? salvo.ativa : this.lista[0].id;
    } else {
      const [aparelho, conexao] = await Promise.all([
        this.armazem.ler('aparelho'),
        this.armazem.ler('conexao'),
      ]);
      this.aparelhoId = aparelho?.id || novoId();
      this.superAdmin = false;
      this.superAdminConviteId = null;
      this.avisoRevogacao = null;
      const nomeInicial = conexao?.caminho ? nomeSugeridoDoCaminho(conexao.caminho) : 'Principal';
      this.lista = [{ id: 'principal', nome: nomeInicial, prefixo: '', somenteLeitura: false, permissoes: null, conviteId: null }];
      this.ativaId = 'principal';
      await this.guardar();
    }

    this.estados.clear();
    await Promise.all(this.lista.map((item) => this.iniciarEstado(item)));
    const appReferencia = this.todas.find(({ estado }) => typeof estado.conexao?.app === 'string' && estado.conexao.app)?.estado.conexao.app;
    if (appReferencia) {
      await Promise.all(this.todas
        .filter(({ estado }) => estado.conexao && !estado.conexao.app)
        .map(async ({ estado }) => {
          estado.conexao = { ...estado.conexao, app: appReferencia };
          await this.armazem.gravar(estado.chave('conexao'), estado.conexao);
        }));
    }
  }

  /** Instancia, carrega e assina eventos de um Estado. */
  async iniciarEstado(item) {
    const estado = new Estado({ ...this.opcoes, prefixo: item.prefixo, aparelhoId: this.aparelhoId });
    await estado.carregar();
    this.#ouvir(item.id, estado);
    this.estados.set(item.id, estado);
    return estado;
  }

  /** Repassa as mudanças de um Estado às telas, trata a revogação e agenda os ajustes entre equipes. */
  #ouvir(id, estado) {
    estado.addEventListener('mudou', ({ detail: motivo }) => {
      if (motivo === 'revogado') {
        this.tratarRevogacao(id, estado.ultimoConviteRevogado);
        return;
      }
      if (MOTIVOS_DE_AJUSTE.has(motivo)) this.#agendarAjustes();
      this.avisar(id, motivo);
    });
  }

  /** Põe na fila a reconciliação das marcas e o ajuste de quem usa o aparelho (veja PESSOAS EM MAIS DE UMA EQUIPE). */
  #agendarAjustes() {
    this.#filaDeAjustes = this.#filaDeAjustes
      .then(() => this.reconciliarVinculos())
      .then(() => this.ajustarIdentidades())
      .catch((erro) => console.error(erro));
    return this.#filaDeAjustes;
  }

  /** Grava a configuração das equipes no armazém. */
  async guardar() {
    await this.armazem.gravar(CHAVE_DAS_EQUIPES, {
      aparelhoId: this.aparelhoId,
      ativa: this.ativaId,
      ...(this.superAdmin ? { superAdmin: true } : {}),
      ...(this.superAdminConviteId ? { superAdminConviteId: this.superAdminConviteId } : {}),
      ...(this.avisoRevogacao ? { avisoRevogacao: this.avisoRevogacao } : {}),
      lista: this.lista.map(({ id, nome, prefixo, somenteLeitura, permissoes, conviteId }) => ({
        id,
        nome,
        prefixo,
        ...(somenteLeitura ? { somenteLeitura: true } : {}),
        ...(Array.isArray(permissoes) ? { permissoes } : {}),
        ...(conviteId ? { conviteId } : {}),
      })),
    });
  }

  /** Avisa os ouvintes de mudança em uma equipe. */
  avisar(equipeId, motivo) {
    this.dispatchEvent(new CustomEvent('mudou', { detail: { equipeId, motivo } }));
  }

  /**
   * A entrada com o seu Estado e o acesso que vale nela (veja O ACESSO DE CADA
   * EQUIPE): o registrado na escala da equipe para o convite pelo qual o
   * aparelho entrou, ou o guardado na entrada.
   */
  #comAcesso(item) {
    const estado = this.estados.get(item.id);
    if (this.superAdmin) return { ...item, somenteLeitura: false, permissoes: null, estado };
    const guardado = { somenteLeitura: item.somenteLeitura, permissoes: item.permissoes };
    const conviteId = item.conviteId ?? estado?.conexao?.conviteId ?? null;
    const { somenteLeitura, permissoes } = estado ? acessoEfetivo(estado.documento, conviteId, guardado) : guardado;
    return { ...item, somenteLeitura, permissoes, estado };
  }

  /** Entrada da equipe ativa com seu Estado. */
  get ativa() {
    const item = this.lista.find((entrada) => entrada.id === this.ativaId) ?? this.lista[0];
    return this.#comAcesso(item);
  }

  /** Estado da equipe ativa. */
  get estado() {
    return this.ativa.estado;
  }

  /** Todas as equipes na ordem da lista, com seus Estados. */
  get todas() {
    return this.lista.map((item) => this.#comAcesso(item));
  }

  /** Verdadeiro se alguma equipe está ligada ao GitHub. */
  get algumaLigada() {
    return this.todas.some(({ estado }) => estado.ligada);
  }

  /** Verdadeiro se este aparelho está em modo Super administrador global. */
  get ehSuperAdmin() {
    return this.superAdmin === true;
  }

  /** Verdadeiro se a equipe informada (ou ativa) está só para consulta, pelo acesso que vale nela. */
  ehSomenteLeitura(id = this.ativaId) {
    if (this.superAdmin) return false;
    const item = this.lista.find((entrada) => entrada.id === id);
    return item ? this.#comAcesso(item).somenteLeitura === true : false;
  }

  /** Lista de permissões da equipe informada (ou ativa), pelo acesso que vale nela, ou null quando irrestrita. */
  permissoes(id = this.ativaId) {
    if (this.superAdmin) return null;
    const item = this.lista.find((entrada) => entrada.id === id);
    return item ? this.#comAcesso(item).permissoes ?? null : null;
  }

  /** Busca uma equipe pelo id, ou null. */
  porId(id) {
    const item = this.lista.find((entrada) => entrada.id === id);
    return item ? this.#comAcesso(item) : null;
  }

  /** Primeira conexão de outra equipe ligada, para pré-preencher dono/repo/token. */
  conexaoDeReferencia(ignorarId = this.ativaId) {
    const outra = this.todas.find(({ id, estado }) => id !== ignorarId && estado.ligada);
    return outra?.estado.conexao ?? null;
  }

  /** Encontra o id da equipe que possui o pedido dado, ou null. */
  encontrarPorPedido(pedidoId) {
    if (typeof pedidoId !== 'string' || !pedidoId) return null;
    const achada = this.todas.find(({ estado }) => Object.hasOwn(estado.documento.pedidos, pedidoId));
    return achada?.id ?? null;
  }

  /** Seleciona outra equipe como ativa. */
  async selecionar(id) {
    if (!this.estados.has(id)) throw new Error('Equipe não encontrada.');
    if (this.ativaId === id) return;
    this.ativaId = id;
    await this.guardar();
    this.avisar(id, 'equipe');
  }

  /** Cria uma nova equipe vazia no aparelho e a torna ativa. */
  async criar(nome) {
    const limpo = limparNomeDaEquipe(nome);
    if (!limpo) throw new Error('Informe o nome da equipe.');
    const id = novoId();
    const item = { id, nome: limpo, prefixo: `equipe:${id}:`, somenteLeitura: false, permissoes: null, conviteId: null };
    const estado = await this.iniciarEstado(item);
    this.lista.push(item);
    this.ativaId = id;
    await this.guardar();
    this.avisar(id, 'equipe');
    return { ...item, estado };
  }

  /** Renomeia uma equipe existente. */
  async renomear(id, nome) {
    const limpo = limparNomeDaEquipe(nome);
    if (!limpo) throw new Error('Informe o nome da equipe.');
    const item = this.lista.find((entrada) => entrada.id === id);
    if (!item) throw new Error('Equipe não encontrada.');
    item.nome = limpo;
    await this.guardar();
    this.avisar(id, 'equipe');
  }

  /** Remove uma equipe do aparelho, mantendo pelo menos uma. */
  async remover(id) {
    if (this.lista.length <= 1) throw new Error('Mantenha pelo menos uma equipe no aparelho.');
    const indice = this.lista.findIndex((entrada) => entrada.id === id);
    if (indice < 0) throw new Error('Equipe não encontrada.');
    const item = this.lista[indice];
    const estado = this.estados.get(id);
    await estado.sair();
    if (item.prefixo !== '') await this.armazem.apagar(estado.chave('eu'));
    this.estados.delete(id);
    this.lista.splice(indice, 1);
    if (this.ativaId === id) this.ativaId = this.lista[0].id;
    await this.guardar();
    this.avisar(this.ativaId, 'equipe');
  }

  async #entrarUma(convite, { nome, somenteLeitura = false, permissoes = null, selecionar = true, superAdmin = false } = {}) {
    const nomeInformado = limparNomeDaEquipe(nome);
    const nomeDoConvite = nomeInformado || limparNomeDaEquipe(convite.equipe);
    const permissoesNorm = normalizarPermissoes(permissoes);
    const conviteEfetivo = { ...convite, somenteLeitura, ...(superAdmin ? { superAdmin: true } : {}) };
    const existente = this.todas.find(({ estado }) => estado.conexao
      && ['dono', 'repo', 'caminho'].every((campo) => estado.conexao[campo] === convite[campo]));
    if (existente) {
      await existente.estado.entrarComConvite(conviteEfetivo);
      const item = this.lista.find((entrada) => entrada.id === existente.id);
      if (nomeInformado) item.nome = nomeInformado;
      item.somenteLeitura = somenteLeitura;
      item.permissoes = permissoesNorm;
      item.conviteId = convite.id ?? null;
      if (selecionar) this.ativaId = existente.id;
      await this.guardar();
      this.avisar(existente.id, 'equipe');
      return { id: existente.id, nova: false };
    }

    if (this.lista.length === 1) {
      const unica = this.todas[0];
      const doc = unica.estado.documento;
      const vazia = !unica.estado.ligada && pessoasAtivas(doc).length === 0 && Object.keys(doc.dias).length === 0;
      if (vazia) {
        await unica.estado.entrarComConvite(conviteEfetivo);
        const item = this.lista[0];
        item.somenteLeitura = somenteLeitura;
        item.permissoes = permissoesNorm;
        item.conviteId = convite.id ?? null;
        if (nomeDoConvite) item.nome = nomeDoConvite;
        else if (item.nome === 'Principal') item.nome = nomeSugeridoDoCaminho(convite.caminho);
        await this.guardar();
        this.avisar(unica.id, 'equipe');
        return { id: unica.id, nova: false };
      }
    }

    const id = novoId();
    const prefixo = `equipe:${id}:`;
    const item = {
      id,
      nome: nomeDoConvite || nomeSugeridoDoCaminho(convite.caminho),
      prefixo,
      somenteLeitura,
      permissoes: permissoesNorm,
      conviteId: convite.id ?? null,
    };
    const estado = new Estado({ ...this.opcoes, prefixo, aparelhoId: this.aparelhoId });
    await estado.carregar();
    try {
      await estado.entrarComConvite(conviteEfetivo);
    } catch (erro) {
      await Promise.all(['documento', 'conexao', 'sincronia', 'eu'].map((chave) => this.armazem.apagar(`${prefixo}${chave}`)));
      throw erro;
    }
    this.#ouvir(id, estado);
    this.estados.set(id, estado);
    this.lista.push(item);
    if (selecionar) this.ativaId = id;
    await this.guardar();
    this.avisar(id, 'equipe');
    return { id, nova: true };
  }

  /**
   * Verdadeiro se aplicar este convite reduziria permissões ou travaria pessoa
   * em alguma equipe já conectada neste aparelho.
   */
  rebaixariaAcesso(convite) {
    if (!convite || convite.superAdmin === true) return false;
    if (this.superAdmin) return true;
    const alvos = [{
      conexao: convite,
      novoSomenteLeitura: convite.somenteLeitura === true,
      novasPerms: Array.isArray(convite.perms) ? normalizarPermissoes(convite.perms) : null,
      novaPessoa: Boolean(convite.pessoa),
      ninguem: !convite.pessoa && convite.ninguem === true,
    }];
    if (Array.isArray(convite.ver)) {
      const permsExtra = permissoesDaExtra(convite.perms);
      for (const extra of convite.ver) {
        alvos.push({
          conexao: extra,
          novoSomenteLeitura: true,
          novasPerms: permsExtra,
          novaPessoa: false,
          ninguem: !convite.pessoa && convite.ninguem === true,
        });
      }
    }
    for (const alvo of alvos) {
      const existente = this.todas.find(({ estado }) => estado.conexao
        && ['dono', 'repo', 'caminho'].every((campo) => estado.conexao[campo] === alvo.conexao[campo]));
      if (!existente) continue;
      const tinhaAdmin = existente.permissoes === null || existente.permissoes.includes('admin');
      const teriaAdmin = alvo.novasPerms === null || alvo.novasPerms.includes('admin');
      if (tinhaAdmin && !teriaAdmin) return true;
      if (!existente.somenteLeitura && alvo.novoSomenteLeitura) return true;
      if (existente.permissoes === null && Array.isArray(alvo.novasPerms)) return true;
      if (!existente.estado.aparelho.euTravado && alvo.novaPessoa) return true;
      // "Ninguém em especial" trava sem pessoa: rebaixa o aparelho destravado e o que tem uma pessoa.
      if (alvo.ninguem && (!existente.estado.aparelho.euTravado || existente.estado.aparelho.eu !== null)) return true;
    }
    return false;
  }

  /**
   * Entra em uma equipe por convite (e em eventuais equipes extras em `ver`
   * como somente leitura, ou com acesso total no modo Super administrador),
   * mantendo a equipe principal do convite ativa.
   */
  async entrarComConvite(convite, { nome } = {}) {
    try {
      if (convite.superAdmin === true) {
        const principal = await this.#entrarUma(convite, {
          nome,
          somenteLeitura: false,
          permissoes: null,
          selecionar: true,
          superAdmin: true,
        });
        this.superAdmin = true;
        this.superAdminConviteId = convite.id ?? null;
        this.avisoRevogacao = null;
        for (const item of this.lista) {
          item.somenteLeitura = false;
          item.permissoes = null;
          if (item.id !== principal.id && this.estados.has(item.id)) {
            await this.estados.get(item.id).definirEu(null, { travar: false });
          }
        }
        if (Array.isArray(convite.ver)) {
          for (const extra of convite.ver) {
            await this.#entrarUma({ ...extra, app: extra.app || convite.app, ...(convite.id ? { id: convite.id } : {}) }, {
              somenteLeitura: false,
              permissoes: null,
              selecionar: false,
              superAdmin: true,
            });
          }
        }
        await this.guardar();
        return principal;
      }
      const permsPrincipal = Array.isArray(convite.perms) ? [...convite.perms] : null;
      const principal = await this.#entrarUma(convite, {
        nome,
        somenteLeitura: convite.somenteLeitura === true,
        permissoes: permsPrincipal,
        selecionar: true,
      });
      this.superAdmin = false;
      this.superAdminConviteId = null;
      this.avisoRevogacao = null;
      if (Array.isArray(convite.ver)) {
        const permsExtra = permissoesDaExtra(convite.perms);
        for (const extra of convite.ver) {
          // O nome de quem foi convidado e as permissões da extra vão para o registro do uso lá (estado.js); o id da
          // pessoa, não, porque é o da outra equipe.
          await this.#entrarUma({
            ...extra,
            app: extra.app || convite.app,
            ...(convite.id ? { id: convite.id } : {}),
            ...(convite.pessoaNome ? { pessoaNome: convite.pessoaNome } : {}),
            ...(!convite.pessoa && convite.ninguem === true ? { ninguem: true } : {}),
            perms: permsExtra,
          }, {
            somenteLeitura: true,
            permissoes: permsExtra,
            selecionar: false,
          });
        }
      }
      await this.guardar();
      // A regra de quem usa o aparelho vale já: na equipe nova, o aviso da entrada chega antes de ela ser ouvida.
      await this.ajustarIdentidades();
      return principal;
    } catch (erro) {
      if (erro instanceof ErroDeConviteRevogado && convite?.id) {
        await this.revogarPorConvite(convite.id);
      }
      throw erro;
    }
  }

  /** Serializa e aplica a revogação local de todas as equipes ligadas ao convite. */
  tratarRevogacao(equipeOrigemId, conviteId) {
    const vez = this.#filaRevogacao.then(async () => {
      const alvos = this.lista.filter((entrada) => {
        if (entrada.id === equipeOrigemId) return true;
        if (!conviteId) return false;
        const estado = this.estados.get(entrada.id);
        return entrada.conviteId === conviteId || estado?.conexao?.conviteId === conviteId;
      });
      if (alvos.length === 0) return;

      const nomes = alvos.map((entrada) => entrada.nome);
      const idsAlvos = new Set(alvos.map((entrada) => entrada.id));
      for (const alvo of alvos) {
        const estado = this.estados.get(alvo.id);
        if (estado) {
          await estado.sair();
          if (alvo.prefixo !== '') await this.armazem.apagar(estado.chave('eu'));
          else await estado.definirEu(null, { travar: false });
        }
        this.estados.delete(alvo.id);
      }
      this.lista = this.lista.filter((entrada) => !idsAlvos.has(entrada.id));

      if (this.lista.length === 0) {
        const vazia = { id: 'principal', nome: 'Principal', prefixo: '', somenteLeitura: false, permissoes: null, conviteId: null };
        this.lista = [vazia];
        await this.iniciarEstado(vazia);
        this.ativaId = 'principal';
      } else if (!this.lista.some((entrada) => entrada.id === this.ativaId)) {
        this.ativaId = this.lista[0].id;
      }

      if (this.superAdmin && (!this.algumaLigada || (conviteId && this.superAdminConviteId === conviteId))) {
        this.superAdmin = false;
        this.superAdminConviteId = null;
      }
      this.avisoRevogacao = nomes.length === 1
        ? `Seu convite para ${nomes[0]} foi revogado. O acesso neste aparelho foi encerrado.`
        : `Seu convite para ${nomes.join(', ')} foi revogado. O acesso neste aparelho foi encerrado.`;
      await this.guardar();
      this.avisar(this.ativaId, 'revogado');
    });
    this.#filaRevogacao = vez.then(() => {}, () => {});
    return vez;
  }

  /** Revoga localmente todas as equipes que entraram pelo convite informado. */
  async revogarPorConvite(conviteId) {
    if (!conviteId) return;
    const primeira = this.lista.find((entrada) => {
      const estado = this.estados.get(entrada.id);
      return entrada.conviteId === conviteId || estado?.conexao?.conviteId === conviteId;
    });
    if (primeira) await this.tratarRevogacao(primeira.id, conviteId);
  }

  /** Limpa o aviso persistente de convite revogado. */
  async limparAvisoRevogacao() {
    if (!this.avisoRevogacao) return;
    this.avisoRevogacao = null;
    await this.guardar();
    this.avisar(this.ativaId, 'equipe');
  }

  /** Sincroniza todas as equipes ligadas ao GitHub, e espera a revogação e os ajustes entre equipes que elas pedirem. */
  async sincronizarTodas() {
    await Promise.all(this.todas.filter(({ estado }) => estado.ligada).map(({ estado }) => estado.sincronizarAgora()));
    await this.#filaRevogacao;
    await this.#filaDeAjustes;
  }

  /**
   * Sincroniza as outras equipes ligadas, antes de uma decisão que confere o
   * plantão de lá (dominio/vinculos.js): a cópia de lá fica a mais nova que dá
   * para ter, e a janela da corrida entre dois arquivos fica menor. Uma falha
   * não impede a decisão: a escala que não se leu vem sem documento, e quem está
   * nela não recebe dia (escalasDeFora).
   * @param {string} [id] a equipe daqui
   */
  async sincronizarOutras(id = this.ativaId) {
    await Promise.all(this.todas
      .filter((entrada) => entrada.id !== id && entrada.estado?.ligada)
      .map((entrada) => entrada.estado.sincronizarAgora().catch((erro) => console.error(erro))));
    await this.#filaRevogacao;
  }

  /**
   * As escalas das outras equipes deste aparelho, como a conferência do
   * plantão que cruza as pede (dominio/vinculos.js): [{equipe, nome,
   * documento}], das ligadas ao GitHub, com `equipe` o arquivo e `documento` a
   * cópia local, ou null quando a última rodada não conseguiu lê-la (a chave, o
   * token, a permissão ou o arquivo falharam). Sem ela, quem está lá não recebe
   * dia aqui: falha fechada. A falta de rede, o limite do GitHub e o conflito
   * esgotado passam sozinhos e não tornam a cópia ilegível.
   * @param {string} [id] a equipe daqui
   * @returns {Array<{equipe: string, nome: string, documento: object|null}>}
   */
  escalasDeFora(id = this.ativaId) {
    const escalas = [];
    for (const item of this.lista) {
      const estado = this.estados.get(item.id);
      if (item.id === id || !estado?.ligada) continue;
      const equipe = arquivoDaEquipe(estado.conexao);
      if (equipe) escalas.push({ equipe, nome: item.nome, documento: leuEmDia(estado) ? estado.documento : null });
    }
    return escalas;
  }

  /** O lado de uma equipe na reconciliação: o arquivo, o nome e a cópia lida agora, ou null se não dá para lê-la. */
  #lado(entrada) {
    const equipe = entrada.estado?.ligada ? arquivoDaEquipe(entrada.estado.conexao) : null;
    return equipe && leuEmDia(entrada.estado) ? { equipe, nome: entrada.nome, documento: entrada.estado.documento } : null;
  }

  /**
   * Grava, nas escalas que este aparelho lê, as marcas de vínculo que faltam
   * entre elas (dominio/vinculos.js, vinculosQueFaltam): a de quem está nas
   * duas com o mesmo id, a que só existe do outro lado e o desligamento da de
   * quem saiu da outra. Cada equipe recebe uma edição só, com o que falta
   * calculado de novo dentro dela, sobre a cópia de agora.
   */
  async reconciliarVinculos() {
    for (const aqui of this.todas) {
      for (const la of this.todas) {
        if (la.id === aqui.id) continue;
        const [ladoAqui, ladoLa] = [this.#lado(aqui), this.#lado(la)];
        if (!ladoAqui || !ladoLa || ladoAqui.equipe === ladoLa.equipe || vinculosQueFaltam(ladoAqui, ladoLa).length === 0) continue;
        await aqui.estado.editar((documento, carimbo) => vinculosQueFaltam({ ...ladoAqui, documento }, ladoLa)
          .reduce((doc, { pessoa, equipe, nome, pessoaLa, ativo }) => marcarVinculo(doc, pessoa, { equipe, nome, pessoaLa, ativo }, carimbo), documento));
      }
    }
  }

  /**
   * A regra de quem usa o aparelho numa equipe que entrou por convite (veja
   * QUEM USA O APARELHO); null sem regra: a equipe sem convite na conexão. O
   * "ninguém em especial" do registro do convite na própria equipe vale mesmo
   * sem a principal. MANTER quando a principal não se lê agora ou não está
   * mais neste aparelho, ou quando a pessoa numa extra não se confere agora:
   * o caminho sem regra destravaria o "eu" vazio, e a trava se soltaria.
   * @param {object} aqui a equipe, como `todas` a dá
   * @param {object[]} todas
   * @returns {{eu: string|null, travado: boolean}|MANTER|null}
   */
  #regraDaLicenca(aqui, todas) {
    // A licença é a da conexão, e não a do item da lista: na entrada por um convite novo numa equipe que já existe, a
    // conexão muda junto com a escala, e o item só depois (o ajuste que roda no meio leria o convite velho); e a equipe
    // que saiu da escala, ou trocou a chave, deixa de ter licença, mas o item guarda o id velho.
    const licencaDe = (entrada) => entrada.estado?.conexao?.conviteId ?? null;
    const conviteId = licencaDe(aqui);
    if (!conviteId) return null;
    const principal = todas.find((entrada) => licencaDe(entrada) === conviteId && entrada.estado?.ligada
      && ehPrincipalDaLicenca(entrada.estado.documento, conviteId)) ?? null;
    const convites = aqui.estado.documento.convites ?? {};
    const proprio = Object.hasOwn(convites, conviteId) ? convites[conviteId] : null;
    let identidade = null;
    if (principal && leuEmDia(principal.estado)) identidade = identidadeDaLicenca(principal.estado.documento, conviteId);
    else if (proprio?.ninguem === true) identidade = { pessoa: null, ninguem: true };
    // A principal está aqui mas não se lê agora, ou saiu deste aparelho: quem usa o aparelho fica como está. Tirar a
    // principal não solta a trava das outras equipes da licença.
    if (!identidade) return MANTER;
    const ehPrincipal = principal?.id === aqui.id;
    const atual = { eu: aqui.estado.aparelho.eu, travado: aqui.estado.aparelho.euTravado };
    const pessoas = aqui.estado.documento.pessoas;
    if (ehPrincipal) {
      const pessoaAtiva = identidade.pessoa !== null && Object.hasOwn(pessoas, identidade.pessoa) && !pessoas[identidade.pessoa].removida;
      return euQueVale({ identidade, principal: true, pessoaAtiva, consulta: aqui.somenteLeitura, atual });
    }
    if (identidade.pessoa === null) return euQueVale({ identidade, principal: false, consulta: aqui.somenteLeitura, atual });
    // A pessoa, numa extra: a de lá que corresponde a ela, se as duas cópias se leem agora.
    const [ladoAqui, ladoPrincipal] = [this.#lado(aqui), this.#lado(principal)];
    if (!ladoAqui || !ladoPrincipal) return MANTER;
    const correspondente = pessoaCorrespondente(ladoAqui, ladoPrincipal, identidade.pessoa);
    return euQueVale({ identidade, principal: false, correspondente, consulta: aqui.somenteLeitura, atual });
  }

  /**
   * Acerta quem usa o aparelho em cada equipe (veja QUEM USA O APARELHO):
   * primeiro a regra da licença; sem ela, ou com "Qualquer pessoa" e ninguém
   * escolhido, o "eu" vazio passa a ser a pessoa que corresponde ao "eu" de
   * outra equipe (dominio/vinculos.js, pessoaCorrespondente). Só grava o que
   * muda.
   */
  async ajustarIdentidades() {
    // Uma revogação na fila apaga equipes e o "eu" delas: ajustar depois dela não grava o "eu" de quem saiu.
    await this.#filaRevogacao;
    if (this.superAdmin) return;
    for (const aqui of this.todas) {
      const { estado } = aqui;
      if (this.estados.get(aqui.id) !== estado) continue;
      if (!estado?.ligada) continue;
      const regra = this.#regraDaLicenca(aqui, this.todas);
      if (regra === MANTER) continue;
      if (regra) {
        if (estado.aparelho.eu !== regra.eu || estado.aparelho.euTravado !== regra.travado) {
          await estado.definirEu(regra.eu, { travar: regra.travado });
        }
        // Travado, ou com alguém: a regra decidiu. "Qualquer pessoa" sem ninguém escolhido ainda aceita a correspondência.
        if (regra.travado || regra.eu !== null) continue;
      }
      if (aqui.somenteLeitura || estado.aparelho.eu !== null) continue;
      const ladoAqui = this.#lado(aqui);
      let achada = null;
      for (const la of this.todas) {
        const eu = la.estado?.aparelho?.eu;
        const ladoLa = la.id === aqui.id || !eu ? null : this.#lado(la);
        const pessoa = ladoAqui && ladoLa ? pessoaCorrespondente(ladoAqui, ladoLa, eu) : null;
        if (pessoa) {
          achada = { pessoa, travar: la.estado.aparelho.euTravado };
          break;
        }
      }
      if (achada) await estado.definirEu(achada.pessoa, { travar: regra ? false : achada.travar });
      else if (estado.aparelho.euTravado) await estado.definirEu(null, { travar: false });
    }
  }
}
