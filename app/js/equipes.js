/**
 * equipes.js — gerencia múltiplas equipes independentes no mesmo aparelho.
 *
 * Cada equipe tem sua própria planilha (documento, conexão, sincronia e "eu")
 * isolada no armazém por um prefixo, mantendo compatibilidade total com o
 * armazenamento 0.3.0 (prefixo vazio para a primeira equipe) e com o formato 3
 * / leitura 1 do widget Android.
 */
import { API_DO_GITHUB } from './dados/github.js';
import { PERMISSOES_DO_CONVITE } from './dominio/convite.js';
import { pessoasAtivas } from './dominio/escala.js';
import { ErroDeConviteRevogado, Estado, novoId } from './estado.js';

const CONJUNTO_PERMISSOES = new Set(PERMISSOES_DO_CONVITE);

function normalizarPermissoes(bruto) {
  if (!Array.isArray(bruto)) return null;
  const validas = new Set(bruto.filter((item) => typeof item === 'string' && CONJUNTO_PERMISSOES.has(item)));
  return PERMISSOES_DO_CONVITE.filter((item) => validas.has(item));
}

export const MAXIMO_DO_NOME = 40;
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
  }

  #filaRevogacao;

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
    estado.addEventListener('mudou', ({ detail: motivo }) => {
      if (motivo === 'revogado') {
        this.tratarRevogacao(item.id, estado.ultimoConviteRevogado);
        return;
      }
      this.avisar(item.id, motivo);
    });
    this.estados.set(item.id, estado);
    return estado;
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

  /** Entrada da equipe ativa com seu Estado. */
  get ativa() {
    const item = this.lista.find((entrada) => entrada.id === this.ativaId) ?? this.lista[0];
    return { ...item, estado: this.estados.get(item.id) };
  }

  /** Estado da equipe ativa. */
  get estado() {
    return this.ativa.estado;
  }

  /** Todas as equipes na ordem da lista, com seus Estados. */
  get todas() {
    return this.lista.map((item) => ({ ...item, estado: this.estados.get(item.id) }));
  }

  /** Verdadeiro se alguma equipe está ligada ao GitHub. */
  get algumaLigada() {
    return this.todas.some(({ estado }) => estado.ligada);
  }

  /** Verdadeiro se este aparelho está em modo Super administrador global. */
  get ehSuperAdmin() {
    return this.superAdmin === true;
  }

  /** Verdadeiro se a equipe informada (ou ativa) foi entrada como somente leitura. */
  ehSomenteLeitura(id = this.ativaId) {
    if (this.superAdmin) return false;
    return this.lista.find((entrada) => entrada.id === id)?.somenteLeitura === true;
  }

  /** Lista de permissões da equipe informada (ou ativa), ou null quando irrestrita. */
  permissoes(id = this.ativaId) {
    if (this.superAdmin) return null;
    return this.lista.find((entrada) => entrada.id === id)?.permissoes ?? null;
  }

  /** Busca uma equipe pelo id, ou null. */
  porId(id) {
    const item = this.lista.find((entrada) => entrada.id === id);
    return item ? { ...item, estado: this.estados.get(item.id) } : null;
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
    estado.addEventListener('mudou', ({ detail: motivo }) => {
      if (motivo === 'revogado') {
        this.tratarRevogacao(id, estado.ultimoConviteRevogado);
        return;
      }
      this.avisar(id, motivo);
    });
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
    }];
    if (Array.isArray(convite.ver)) {
      const permsExtra = Array.isArray(convite.perms) ? convite.perms.filter((p) => p === 'admin') : null;
      for (const extra of convite.ver) {
        alvos.push({
          conexao: extra,
          novoSomenteLeitura: true,
          novasPerms: permsExtra,
          novaPessoa: false,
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
        const permsExtra = Array.isArray(convite.perms) ? convite.perms.filter((p) => p === 'admin') : null;
        for (const extra of convite.ver) {
          await this.#entrarUma({ ...extra, app: extra.app || convite.app, ...(convite.id ? { id: convite.id } : {}) }, {
            somenteLeitura: true,
            permissoes: permsExtra,
            selecionar: false,
          });
        }
      }
      await this.guardar();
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

  /** Sincroniza todas as equipes ligadas ao GitHub. */
  async sincronizarTodas() {
    await Promise.all(this.todas.filter(({ estado }) => estado.ligada).map(({ estado }) => estado.sincronizarAgora()));
    await this.#filaRevogacao;
  }
}
