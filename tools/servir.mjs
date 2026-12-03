#!/usr/bin/env node
/**
 * servir.mjs — serve a pasta app/ em http://localhost:8080, sem dependência.
 *
 * Para desenvolver e para os testes de ponta a ponta. O app é só arquivo
 * estático; qualquer servidor serve. Este existe para o projeto não pedir
 * nenhum pacote instalado.
 *
 *   node tools/servir.mjs [porta]            # só o app
 *   node tools/servir.mjs [porta] --github   # e um GitHub falso em /api-falsa
 *
 * localhost conta como contexto seguro para o navegador, então WebCrypto,
 * IndexedDB e o service worker funcionam aqui como funcionam em HTTPS.
 *
 * O GITHUB FALSO
 * --------------
 * Com `apiFalsa`, os pedidos a /api-falsa/... vão para um GitHub em memória
 * (tests/apoio/github_falso.mjs). O app só fala com ele quando roda em
 * localhost E a preferência `sobreavisado:api` aponta para lá (app.js): é como
 * o teste de ponta a ponta sincroniza dois "aparelhos" sem tocar no GitHub.
 */
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'app');

/** O prefixo das rotas do GitHub falso. */
export const PREFIXO_DA_API_FALSA = '/api-falsa';

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.apk': 'application/vnd.android.package-archive',
};

/** Lê o corpo inteiro de um pedido. */
function corpoDe(pedido) {
  return new Promise((resolver, rejeitar) => {
    const partes = [];
    pedido.on('data', (parte) => partes.push(parte));
    pedido.on('end', () => resolver(Buffer.concat(partes)));
    pedido.on('error', rejeitar);
  });
}

/**
 * Atende um pedido ao GitHub falso: traduz o pedido do Node para o `fetch`
 * do falso e a Response dele de volta.
 */
async function atenderApiFalsa(apiFalsa, pedido, resposta) {
  const url = `https://api.github.com${pedido.url.slice(PREFIXO_DA_API_FALSA.length)}`;
  const corpo = ['GET', 'HEAD'].includes(pedido.method) ? undefined : (await corpoDe(pedido)).toString('utf8');
  const devolvida = await apiFalsa(url, { method: pedido.method, headers: pedido.headers, body: corpo });
  resposta.writeHead(devolvida.status, { 'Content-Type': devolvida.headers.get('content-type') ?? 'application/json', 'Cache-Control': 'no-store' });
  resposta.end(Buffer.from(await devolvida.arrayBuffer()));
}

/**
 * Cria o servidor (sem começar a ouvir).
 * @param {object} [opcoes]
 * @param {(caminho: string) => string|null} [opcoes.substituir] recebe o
 *   caminho pedido ("/sw.js") e devolve o texto a servir no lugar do arquivo,
 *   ou null para servir o arquivo. É como o teste publica uma "versão nova".
 * @param {(url: string, opcoes: object) => Promise<Response>} [opcoes.apiFalsa]
 *   o `fetch` de um GitHub falso, montado em /api-falsa
 * @returns {import('node:http').Server}
 */
export function criarServidor({ substituir, apiFalsa } = {}) {
  return createServer((pedido, resposta) => {
    if (apiFalsa && pedido.url.startsWith(`${PREFIXO_DA_API_FALSA}/`)) {
      atenderApiFalsa(apiFalsa, pedido, resposta).catch((erro) => {
        resposta.writeHead(500).end(String(erro));
      });
      return;
    }

    const caminho = decodeURIComponent(new URL(pedido.url, 'http://localhost').pathname);
    let arquivo = normalize(join(APP, caminho));

    // Nada fora da pasta app/ é servido, mesmo com ".." no caminho.
    if (arquivo !== APP && !arquivo.startsWith(APP + sep)) {
      resposta.writeHead(403).end();
      return;
    }

    try {
      if (statSync(arquivo).isDirectory()) arquivo = join(arquivo, 'index.html');
      statSync(arquivo);
    } catch {
      resposta.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Não encontrado');
      return;
    }

    resposta.writeHead(200, {
      'Content-Type': TIPOS[extname(arquivo)] ?? 'application/octet-stream',
      // Em desenvolvimento, o navegador sempre revalida.
      'Cache-Control': 'no-cache',
    });
    const trocado = substituir?.(caminho) ?? null;
    if (trocado !== null) {
      resposta.end(trocado);
      return;
    }
    createReadStream(arquivo).pipe(resposta);
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const porta = Number(process.argv[2]) || 8080;
  let apiFalsa;
  if (process.argv.includes('--github')) {
    const { criarGitHubFalso } = await import('../tests/apoio/github_falso.mjs');
    const github = criarGitHubFalso();
    apiFalsa = github.fetch;
    console.log(`GitHub falso em ${PREFIXO_DA_API_FALSA}: dono ${github.dados.dono}, repositório ${github.dados.repo}, token ${github.dados.token}`);
  }
  criarServidor({ apiFalsa }).listen(porta, () => console.log(`Sobreavisado em http://localhost:${porta}`));
}
