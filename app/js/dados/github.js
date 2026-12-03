/**
 * github.js — ler e gravar o arquivo da escala pela API de conteúdo do GitHub.
 *
 * O repositório de dados é privado e só guarda o envelope cifrado
 * (dados/cripto.js). O token é refinado, com permissão só de conteúdo e só
 * nesse repositório (docs/PLANO.md §6).
 *
 * POR QUE O `sha`
 * ---------------
 * A API de conteúdo só aceita gravar por cima de um arquivo quando o pedido
 * informa o `sha` da versão que está lá. Se outro aparelho gravou depois da
 * nossa leitura, o GitHub responde 409 e nada é sobrescrito: é o que deixa a
 * sincronia ler de novo e mesclar, em vez de apagar a edição do outro.
 *
 * ERROS
 * -----
 * Toda falha vira um ErroDoGitHub com um `tipo` que a tela sabe explicar
 * (rede, token, permissao, limite, nao-encontrado, conflito, inesperado) e uma
 * mensagem que diz o que fazer. A mensagem de commit é fixa e não diz nada da
 * escala: o histórico do repositório só mostra QUANDO ela mudou.
 *
 * LIMITE DE TEMPO
 * ---------------
 * Cada chamada tem até TEMPO_LIMITE para chegar inteira, da ida até o fim do
 * corpo da resposta. Estourado o limite, o pedido é abortado e a chamada
 * falha como 'rede': para quem chama, a rede não respondeu. Um PUT abortado
 * pode ter chegado ao GitHub mesmo assim; a próxima leitura mostra.
 */
import { base64ParaTexto, textoParaBase64 } from '../dominio/base64.js';

/** A mensagem de todo commit do app. */
export const MENSAGEM_DE_COMMIT = 'Atualiza a escala';

/** A raiz da API do GitHub. O teste de ponta a ponta usa um GitHub falso (app.js). */
export const API_DO_GITHUB = 'https://api.github.com';

/**
 * Quanto esperar por uma chamada ao GitHub antes de desistir, em ms. Sem
 * limite, uma conexão que não responde nem cai (rede móvel fraca, Wi-Fi que
 * pede login) prenderia a rodada no ar para sempre, e com ela toda decisão
 * que espera atrás dela (estado.js). A API responde em menos de um segundo
 * numa rede boa, e o arquivo da escala tem de dezenas a poucas centenas de KB
 * (as fotos são de 256 px): 20 s cobrem uma rede lenta sem deixar a pessoa
 * esperando uma resposta que não vem.
 */
export const TEMPO_LIMITE = 20_000;

const MENSAGENS = {
  rede: 'Sem conexão com o GitHub. A escala continua neste aparelho e sobe quando a rede voltar.',
  token: 'O GitHub recusou o token: ele venceu ou foi revogado. Gere um token novo e mande um convite novo ao grupo.',
  permissao: 'O token não tem permissão para gravar neste repositório. Gere um token com acesso de leitura e escrita em Contents.',
  limite: 'O GitHub pediu uma pausa nos pedidos. A sincronia tenta de novo em alguns minutos.',
  'nao-encontrado': 'Repositório não encontrado. Confira o dono e o nome, e se o token tem acesso a ele.',
  conflito: 'Outro aparelho gravou a escala ao mesmo tempo. Sincronize de novo.',
};

/** Uma falha ao falar com o GitHub, com o tipo que a tela explica. */
export class ErroDoGitHub extends Error {
  /**
   * @param {'rede'|'token'|'permissao'|'limite'|'nao-encontrado'|'conflito'|'inesperado'} tipo
   * @param {number} [status] o status HTTP, quando houve resposta
   */
  constructor(tipo, status) {
    super(MENSAGENS[tipo] ?? `O GitHub respondeu com erro ${status}. Tente de novo em alguns minutos.`);
    this.name = 'ErroDoGitHub';
    this.tipo = tipo;
    this.status = status;
  }
}

/** O tipo de erro de uma resposta que não deu certo. */
function tipoDoErro(resposta) {
  if (resposta.status === 401) return 'token';
  if (resposta.status === 403 || resposta.status === 429) {
    return resposta.headers.get('x-ratelimit-remaining') === '0' || resposta.status === 429 ? 'limite' : 'permissao';
  }
  if (resposta.status === 404) return 'nao-encontrado';
  if (resposta.status === 409 || resposta.status === 422) return 'conflito';
  return 'inesperado';
}

/**
 * Um cliente para um arquivo de um repositório.
 *
 * @param {{dono: string, repo: string, caminho: string, token: string}} conexao
 * @param {{fetch?: typeof fetch, api?: string, tempoLimite?: number}} [opcoes]
 *   `fetch`, `api` e `tempoLimite` (em ms) existem para os testes
 * @returns {{
 *   ler: () => Promise<{sha: string|null, conteudo: string|null}>,
 *   gravar: (conteudo: string, sha: string|null) => Promise<string>,
 *   conferir: () => Promise<void>,
 * }}
 */
export function criarClienteGitHub(
  { dono, repo, caminho, token },
  { fetch: buscar = globalThis.fetch, api = API_DO_GITHUB, tempoLimite = TEMPO_LIMITE } = {},
) {
  const raiz = `${api}/repos/${encodeURIComponent(dono)}/${encodeURIComponent(repo)}`;
  const doArquivo = `${raiz}/contents/${caminho.split('/').map(encodeURIComponent).join('/')}`;
  const cabecalhos = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  /**
   * Faz o pedido e passa a resposta a `ler`, tudo dentro do tempo limite.
   * Sem resposta, ou sem ela inteira dentro do limite, lança o erro de rede.
   * O limite é um setTimeout com AbortController, e não AbortSignal.timeout,
   * que navegador antigo não tem. Ele aborta o pedido e falha na hora, sem
   * esperar o `fetch` obedecer ao aborto.
   * @template T
   * @param {string} url
   * @param {RequestInit} opcoes
   * @param {(resposta: Response) => Promise<T>} ler
   * @returns {Promise<T>}
   */
  async function pedir(url, opcoes, ler) {
    const controle = new AbortController();
    let temporizador;
    const estouro = new Promise((_, rejeitar) => {
      temporizador = setTimeout(() => {
        controle.abort();
        rejeitar(new ErroDoGitHub('rede'));
      }, tempoLimite);
    });
    const pedido = (async () => {
      let resposta;
      try {
        resposta = await buscar(url, {
          ...opcoes, headers: { ...cabecalhos, ...opcoes.headers }, cache: 'no-store', signal: controle.signal,
        });
      } catch {
        throw new ErroDoGitHub('rede');
      }
      try {
        return await ler(resposta);
      } catch (erro) {
        if (erro instanceof ErroDoGitHub) throw erro;
        // A leitura do corpo também falha por fora do app: a rede que cai no meio
        // chega como TypeError, e um corpo que não é JSON (um portal de wi-fi no
        // caminho) como SyntaxError. São falhas que a tela explica, não defeitos.
        throw new ErroDoGitHub(erro instanceof SyntaxError ? 'inesperado' : 'rede', resposta.status);
      }
    })();
    // Se o limite vence, o que o pedido der depois não tem mais quem espere.
    pedido.catch(() => {});
    try {
      return await Promise.race([pedido, estouro]);
    } finally {
      clearTimeout(temporizador);
    }
  }

  return {
    /** Lê o arquivo; um arquivo que ainda não existe volta como {sha: null, conteudo: null}. */
    async ler() {
      return pedir(doArquivo, {}, async (resposta) => {
        if (resposta.status === 404) return { sha: null, conteudo: null };
        if (!resposta.ok) throw new ErroDoGitHub(tipoDoErro(resposta), resposta.status);
        const corpo = await resposta.json();
        if (corpo.type !== 'file' || corpo.encoding !== 'base64') throw new ErroDoGitHub('inesperado', resposta.status);
        return { sha: corpo.sha, conteudo: base64ParaTexto(corpo.content) };
      });
    },

    /** Grava o arquivo por cima da versão `sha` (null para criar). Devolve o sha novo. */
    async gravar(conteudo, sha) {
      const corpo = { message: MENSAGEM_DE_COMMIT, content: textoParaBase64(conteudo) };
      if (sha) corpo.sha = sha;
      const opcoes = { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) };
      return pedir(doArquivo, opcoes, async (resposta) => {
        if (!resposta.ok) throw new ErroDoGitHub(tipoDoErro(resposta), resposta.status);
        return (await resposta.json()).content.sha;
      });
    },

    /** Confere se o repositório existe e o token o alcança. */
    async conferir() {
      await pedir(raiz, {}, async (resposta) => {
        if (!resposta.ok) throw new ErroDoGitHub(tipoDoErro(resposta), resposta.status);
      });
    },
  };
}
