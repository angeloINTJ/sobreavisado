/**
 * github_falso.mjs — um GitHub de mentira, em memória, para os testes.
 *
 * Imita só o que o app usa da API REST: ler e gravar um arquivo pela API de
 * conteúdo (com o `sha` que impede uma gravação cega por cima da de outro) e
 * ler os dados do repositório. As respostas têm o formato das reais (conteúdo
 * em base64 quebrado em linhas de 60, `sha` do blob, 409 quando o `sha` não
 * confere, 401 com token errado).
 *
 * Serve aos testes de unidade (passando `fetch` ao cliente) e ao teste de ponta
 * a ponta (tools/servir.mjs o monta sob /api-falsa).
 *
 * Os ganchos deixam o teste provocar o que é difícil de provocar no GitHub de
 * verdade: uma gravação de outro aparelho entre a leitura e a gravação
 * (`antesDaProximaGravacao`) e falhas de rede ou de permissão (`falharProxima`).
 */
import { createHash } from 'node:crypto';

/** Quebra um base64 em linhas de 60 caracteres, como a API de conteúdo devolve. */
function emLinhas(base64) {
  return base64.replace(/.{60}/g, '$&\n');
}

/**
 * @param {object} [opcoes]
 * @param {string} [opcoes.dono]
 * @param {string} [opcoes.repo]
 * @param {string} [opcoes.token]
 * @param {string} [opcoes.api] a raiz das URLs atendidas
 */
export function criarGitHubFalso({
  dono = 'dono-teste', repo = 'dados-teste', token = 'github_pat_TESTE0123456789abcdefghij', api = 'https://api.github.com',
} = {}) {
  /** caminho -> { conteudo: string (UTF-8), sha: string } */
  const arquivos = new Map();
  /** Registro de cada pedido atendido: { metodo, caminho, status }. */
  const pedidos = [];
  /** Commits gravados, com a mensagem de cada um. */
  const commits = [];
  const falhas = [];
  const ganchosDeGravacao = [];

  const shaDe = (conteudo) => createHash('sha1').update(`blob ${Buffer.byteLength(conteudo)}\0${conteudo}`).digest('hex');

  /** Grava direto no "repositório", como faria outro aparelho. */
  function gravarDireto(caminho, conteudo) {
    const sha = shaDe(conteudo);
    arquivos.set(caminho, { conteudo, sha });
    return sha;
  }

  const responder = (status, corpo, cabecalhos = {}) => new Response(corpo === null ? null : JSON.stringify(corpo), {
    status, headers: { 'content-type': 'application/json; charset=utf-8', ...cabecalhos },
  });

  async function fetchFalso(entrada, opcoes = {}) {
    const url = new URL(typeof entrada === 'string' ? entrada : entrada.url);
    const metodo = (opcoes.method ?? 'GET').toUpperCase();
    const raiz = new URL(api);
    const caminhoDaApi = url.pathname.slice(raiz.pathname.replace(/\/$/, '').length);
    const registro = { metodo, caminho: caminhoDaApi, opcoes };
    pedidos.push(registro);

    const falha = falhas.shift();
    if (falha === 'rede') throw new TypeError('Failed to fetch');
    if (falha) {
      registro.status = falha.status;
      return responder(falha.status, falha.corpo ?? { message: 'falha provocada' }, falha.cabecalhos);
    }

    const autorizacao = new Headers(opcoes.headers ?? {}).get('authorization');
    if (autorizacao !== `Bearer ${token}`) {
      registro.status = 401;
      return responder(401, { message: 'Bad credentials' });
    }

    const prefixo = `/repos/${dono}/${repo}`;
    if (caminhoDaApi === prefixo && metodo === 'GET') {
      registro.status = 200;
      return responder(200, { full_name: `${dono}/${repo}`, private: true, permissions: { pull: true, push: true } });
    }
    if (!caminhoDaApi.startsWith(`${prefixo}/contents/`)) {
      registro.status = 404;
      return responder(404, { message: 'Not Found' });
    }

    const caminho = decodeURIComponent(caminhoDaApi.slice(`${prefixo}/contents/`.length));
    const atual = arquivos.get(caminho);

    if (metodo === 'GET') {
      if (!atual) {
        registro.status = 404;
        return responder(404, { message: 'Not Found' });
      }
      registro.status = 200;
      return responder(200, {
        type: 'file', encoding: 'base64', path: caminho, sha: atual.sha,
        content: emLinhas(Buffer.from(atual.conteudo, 'utf8').toString('base64')),
      });
    }

    if (metodo === 'PUT') {
      for (const gancho of ganchosDeGravacao.splice(0)) gancho();
      const corpo = JSON.parse(opcoes.body);
      const depoisDoGancho = arquivos.get(caminho);
      if (depoisDoGancho && corpo.sha !== depoisDoGancho.sha) {
        registro.status = corpo.sha ? 409 : 422;
        return responder(registro.status, { message: corpo.sha ? `is at ${depoisDoGancho.sha} but expected ${corpo.sha}` : '"sha" wasn\'t supplied.' });
      }
      if (!depoisDoGancho && corpo.sha) {
        registro.status = 409;
        return responder(409, { message: 'the file does not exist' });
      }
      const conteudo = Buffer.from(corpo.content, 'base64').toString('utf8');
      const sha = gravarDireto(caminho, conteudo);
      commits.push({ mensagem: corpo.message, caminho });
      registro.status = depoisDoGancho ? 200 : 201;
      return responder(registro.status, { content: { path: caminho, sha }, commit: { message: corpo.message } });
    }

    registro.status = 405;
    return responder(405, { message: 'Method Not Allowed' });
  }

  return {
    fetch: fetchFalso,
    arquivos,
    pedidos,
    commits,
    gravarDireto,
    /** A próxima resposta será esta falha: 'rede' ou { status, corpo?, cabecalhos? }. */
    falharProxima(falha) { falhas.push(falha); },
    /** Roda `gancho` logo antes de atender a próxima gravação (PUT). */
    antesDaProximaGravacao(gancho) { ganchosDeGravacao.push(gancho); },
    dados: { dono, repo, token, api },
  };
}
