/**
 * convite.js — o link que leva a escala a outro aparelho.
 *
 * O convite é um link do próprio app com tudo o que outro aparelho precisa
 * para ler e editar a escala, no fragmento (depois do #):
 *
 *   https://dono.github.io/sobreavisado/#convite=<base64url de {v, dono, repo, caminho, token, chave, app}>
 *
 * O navegador nunca manda o fragmento ao servidor, então o GitHub Pages que
 * serve o app não fica sabendo do token nem da chave. Mesmo assim, O CONVITE
 * É UMA SENHA: quem tem o link lê e edita a escala. Ele vai pelo WhatsApp do
 * grupo, e "Trocar a chave" (em Ajustes) é como se revoga.
 *
 * O QUE A LEITURA RECUSA
 * ----------------------
 * Tudo o que não passa nas mesmas regras que validam o formulário de conexão,
 * e o que viria de uma versão mais nova do app. Campos a mais são ignorados,
 * nunca repassados: um convite forjado não pode, por exemplo, apontar a
 * sincronia para outro servidor (e a política de segurança da página também
 * não deixaria).
 *
 * AS VERSÕES
 * ----------
 * O convite "Ninguém em especial" (`ninguem`, formato 10 da escala) vai na
 * versão 2: o app de antes dela ignoraria o campo e entraria destravado, e
 * assim ele recusa o link e pede para atualizar. Todo outro convite continua
 * na versão 1, inclusive o do widget, que só lê a 1 (Convite.java): o
 * `ninguem` nunca vai para ele.
 */
import { deBase64Url, paraBase64Url } from './base64.js';

/** A maior versão do convite que o app lê (veja AS VERSÕES). */
export const VERSAO_DO_CONVITE = 2;

/** O pacote do app Android do widget (android/AndroidManifest.xml). */
export const PACOTE_ANDROID = 'br.com.angelo.sobreavisado';

/**
 * Permissões que um convite pode liberar no aparelho do convidado, na ordem em
 * que toda lista delas é gravada (no link, no aparelho e no documento).
 *
 * Uma permissão nova sobe o FORMATO do documento (escala.js): a normalização
 * de um app que não a conhece tira o acesso e o convite que a citam, e um app
 * antigo que regravasse o arquivo os apagaria para todos.
 */
export const PERMISSOES_DO_CONVITE = [
  'equipes',
  'escala',
  'feriados',
  'pessoas',
  'montar',
  'livre',
  'sincronia',
  'convidar',
  'widget',
  'admin',
];

/** Permissões padrão para um convite de usuário comum. */
export const PERMISSOES_PADRAO = ['widget'];

const DONO = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO = /^[A-Za-z0-9._-]{1,100}$/;
/** Um pedaço do caminho entre barras. O caminho inteiro é conferido pedaço a pedaço (caminhoValido). */
const SEGMENTO = /^[A-Za-z0-9._-]+$/;
/** Tamanho máximo do caminho do arquivo e do código do convite (um link de WhatsApp cabe folgado). */
const MAXIMO_DO_CAMINHO = 255;
const MAXIMO_DO_CODIGO = 8192;
const MAXIMO_DE_VER = 10;
const TOKEN = /^(?:github_pat_[A-Za-z0-9_]{20,255}|gh[pousr]_[A-Za-z0-9]{30,255})$/;
const CHAVE = /^[A-Za-z0-9_-]{43}$/;
const ID_PESSOA = /^[A-Za-z0-9_-]{1,64}$/;
const ID_CONVITE = /^[A-Za-z0-9_-]{1,40}$/;

function pessoaValida(valor) {
  return typeof valor === 'string' && ID_PESSOA.test(valor) && !(valor in Object.prototype);
}

function conviteIdValido(valor) {
  return typeof valor === 'string' && ID_CONVITE.test(valor) && !(valor in Object.prototype);
}

function textoCurto(valor, maximo) {
  return typeof valor === 'string' ? valor.trim().replace(/\s+/g, ' ').slice(0, maximo) : '';
}

const INCOMPLETO = 'O convite está incompleto. Peça o link de novo a quem o enviou.';
const NAO_EH_CONVITE = 'Este texto não é um convite do Sobreavisado. Cole o link inteiro que chegou pelo WhatsApp.';

/**
 * Diz se um caminho de arquivo é relativo, curto e não sobe de pasta. Conferido
 * pedaço a pedaço, e não com um padrão de grupo repetido: no Java do widget,
 * esse padrão estoura a pilha com um caminho de milhares de pastas (achado da
 * revisão de 2026-12-03), e as duas implementações seguem a mesma regra.
 */
function caminhoValido(caminho) {
  if (typeof caminho !== 'string' || caminho.length === 0 || caminho.length > MAXIMO_DO_CAMINHO) return false;
  return caminho.split('/').every((parte) => SEGMENTO.test(parte) && parte !== '.' && parte !== '..');
}

/** Diz se o endereço do app é HTTPS (ou localhost, para desenvolver) e termina em barra. */
function appValido(app) {
  if (typeof app !== 'string' || !app.endsWith('/')) return false;
  try {
    const url = new URL(app);
    const local = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
    return (url.protocol === 'https:' || local) && !url.hash && !url.search && !url.username;
  } catch {
    return false;
  }
}

/**
 * Confere os campos da conexão com o GitHub (o formulário de Ajustes).
 * @param {{dono?: string, repo?: string, caminho?: string, token?: string}} dados
 * @returns {Record<string, string>} campo -> o que fazer; vazio quando está tudo certo
 */
export function validarConexao({ dono, repo, caminho, token }) {
  const erros = errosDoArquivo({ dono, repo, caminho });
  if (!TOKEN.test(token ?? '')) erros.token = 'Cole o token do GitHub inteiro; um token refinado começa com github_pat_.';
  return erros;
}

/** Confere dono, repositório e caminho, as três partes que dizem qual arquivo é a escala. */
function errosDoArquivo({ dono, repo, caminho }) {
  const erros = {};
  if (typeof dono !== 'string' || !DONO.test(dono)) erros.dono = 'Informe o dono do repositório, como aparece no endereço do GitHub.';
  if (typeof repo !== 'string' || !REPO.test(repo) || repo === '.' || repo === '..') erros.repo = 'Informe o nome do repositório, sem espaços.';
  if (!caminhoValido(caminho)) erros.caminho = 'Informe o caminho do arquivo dentro do repositório, como escala.json.';
  return erros;
}

/**
 * A identidade de uma equipe entre aparelhos: o arquivo da escala no GitHub,
 * "dono/repo/caminho". O nome da equipe é de cada aparelho (equipes.js), e só
 * o arquivo é o mesmo em todos; é ele que o vínculo de uma pessoa com outra
 * equipe guarda (escala.js, `vinculos`). Dono e repositório vão em minúsculas,
 * porque o GitHub não os distingue pela caixa: a mesma equipe ligada com
 * "Angelo" num aparelho e "angelo" noutro é uma só. O caminho do arquivo fica
 * como está, porque lá a caixa distingue.
 * @param {{dono?: string, repo?: string, caminho?: string}} [conexao]
 * @returns {string|null} null se dono, repositório ou caminho não valeriam numa conexão
 */
export function arquivoDaEquipe({ dono, repo, caminho } = {}) {
  if (Object.keys(errosDoArquivo({ dono, repo, caminho })).length > 0) return null;
  return `${dono.toLowerCase()}/${repo.toLowerCase()}/${caminho}`;
}

/**
 * Lê de volta o texto de arquivoDaEquipe: o dono e o repositório são os dois
 * primeiros pedaços, e o caminho, que pode ter pastas, é o resto. Só a forma
 * que arquivoDaEquipe escreve vale (dono e repositório em minúsculas).
 * @param {unknown} texto
 * @returns {{dono: string, repo: string, caminho: string}|null}
 */
export function lerArquivoDaEquipe(texto) {
  if (typeof texto !== 'string') return null;
  const partes = texto.split('/');
  if (partes.length < 3) return null;
  const [dono, repo, ...resto] = partes;
  const conexao = { dono, repo, caminho: resto.join('/') };
  return arquivoDaEquipe(conexao) === texto ? conexao : null;
}

function camposDaConexao(dados) {
  const { dono, repo, caminho, token, chave } = dados ?? {};
  const valido = Object.keys(validarConexao({ dono, repo, caminho, token })).length === 0
    && typeof chave === 'string' && CHAVE.test(chave) && deBase64Url(chave).length === 32;
  if (!valido) return null;
  const item = { dono, repo, caminho, token, chave };
  if (conviteIdValido(dados?.id)) item.id = dados.id;
  const equipe = textoCurto(dados?.equipe, 40);
  if (equipe) item.equipe = equipe;
  return item;
}

/** Os campos do convite, na ordem em que vão no link, já conferidos. */
function camposConferidos(dados) {
  const conexao = camposDaConexao(dados);
  if (!conexao || !appValido(dados?.app)) return null;
  const base = {
    dono: conexao.dono,
    repo: conexao.repo,
    caminho: conexao.caminho,
    token: conexao.token,
    chave: conexao.chave,
    app: dados.app,
  };
  if (conexao.id) base.id = conexao.id;
  const superAdmin = dados?.superAdmin === true;
  if (superAdmin) {
    base.superAdmin = true;
  } else {
    if (pessoaValida(dados?.pessoa)) {
      base.pessoa = dados.pessoa;
      const pessoaNome = textoCurto(dados?.pessoaNome, 60);
      if (pessoaNome) base.pessoaNome = pessoaNome;
    } else if (dados?.ninguem === true) {
      // "Ninguém em especial": sem pessoa da escala, e travado assim (dominio/identidades.js).
      base.ninguem = true;
    }
    if (dados?.somenteLeitura === true) base.somenteLeitura = true;
    if (Array.isArray(dados?.perms)) {
      const escolhidas = new Set(dados.perms.filter((item) => typeof item === 'string'));
      base.perms = PERMISSOES_DO_CONVITE.filter((item) => escolhidas.has(item));
    }
  }
  if (conexao.equipe) base.equipe = conexao.equipe;
  if (Array.isArray(dados?.ver)) {
    const vistos = new Set([`${base.dono}/${base.repo}/${base.caminho}`]);
    const ver = [];
    for (const item of dados.ver) {
      if (ver.length >= MAXIMO_DE_VER) break;
      const extra = camposDaConexao(item);
      if (!extra) continue;
      const chaveUnica = `${extra.dono}/${extra.repo}/${extra.caminho}`;
      if (vistos.has(chaveUnica)) continue;
      vistos.add(chaveUnica);
      ver.push(extra);
    }
    if (ver.length > 0) base.ver = ver;
  }
  return base;
}

/**
 * O código do convite (o que vai depois de "#convite=").
 * @param {{dono: string, repo: string, caminho: string, token: string, chave: string, app: string}} dados
 *   `chave` em base64 de URL (32 bytes)
 * @returns {string}
 * @throws {Error} se algum campo não formaria um convite válido
 */
export function criarConvite(dados) {
  const campos = camposConferidos(dados);
  if (!campos) throw new Error('Não foi possível criar o convite: confira a conexão com o GitHub em Ajustes.');
  return paraBase64Url(new TextEncoder().encode(JSON.stringify({ v: campos.ninguem ? 2 : 1, ...campos })));
}

/**
 * O link do convite, para mandar pelo WhatsApp.
 * @param {object} dados os mesmos de criarConvite
 * @returns {string}
 */
export function linkDoConvite(dados) {
  return `${dados.app}#convite=${criarConvite(dados)}`;
}

/**
 * O link que entrega o convite ao app Android do widget. O Chrome no Android
 * abre um link intent:// com o app do pacote indicado.
 * @param {object} dados os mesmos de criarConvite
 * @returns {string}
 */
export function linkParaWidget(dados) {
  const idPrincipal = conviteIdValido(dados?.id) ? dados.id : (conviteIdValido(dados?.conviteId) ? dados.conviteId : undefined);
  const ver = Array.isArray(dados?.ver) && dados.ver.length > 0
    ? dados.ver.map((item) => {
      const idExtra = conviteIdValido(item?.id) ? item.id : (conviteIdValido(item?.conviteId) ? item.conviteId : undefined);
      return {
        dono: item.dono,
        repo: item.repo,
        caminho: item.caminho,
        token: item.token,
        chave: item.chave,
        ...(item.equipe ? { equipe: item.equipe } : {}),
        ...(idExtra ? { id: idExtra } : {}),
      };
    })
    : undefined;
  const base = {
    dono: dados.dono,
    repo: dados.repo,
    caminho: dados.caminho,
    token: dados.token,
    chave: dados.chave,
    app: dados.app,
    ...(idPrincipal ? { id: idPrincipal } : {}),
    ...(dados?.equipe ? { equipe: dados.equipe } : {}),
    ...(ver ? { ver } : {}),
  };
  return `intent://convite/${criarConvite(base)}#Intent;scheme=sobreavisado;package=${PACOTE_ANDROID};end`;
}

/**
 * Lê um convite: o link inteiro, só o fragmento ou só o código. Espaços e
 * quebras de linha no meio (um app de mensagem que quebrou o link) são
 * ignorados.
 * @param {unknown} texto
 * @returns {{dono: string, repo: string, caminho: string, token: string, chave: string, app: string}}
 * @throws {Error} com uma frase que diz o que fazer
 */
export function lerConvite(texto) {
  if (typeof texto !== 'string') throw new Error(NAO_EH_CONVITE);
  const limpo = texto.replace(/\s+/g, '');
  const marca = limpo.indexOf('#convite=');
  const codigo = marca >= 0 ? limpo.slice(marca + '#convite='.length) : limpo;
  if (!codigo || codigo.length > MAXIMO_DO_CODIGO || !/^[A-Za-z0-9_-]+$/.test(codigo)) throw new Error(NAO_EH_CONVITE);

  let dados;
  try {
    dados = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(deBase64Url(codigo)));
  } catch {
    throw new Error(NAO_EH_CONVITE);
  }
  if (typeof dados !== 'object' || dados === null || !Number.isSafeInteger(dados.v)) throw new Error(NAO_EH_CONVITE);
  if (dados.v > VERSAO_DO_CONVITE) {
    throw new Error('Este convite é de uma versão mais nova do app. Atualize o app e abra o link de novo.');
  }
  const campos = camposConferidos(dados);
  if (!campos) throw new Error(INCOMPLETO);
  return campos;
}
