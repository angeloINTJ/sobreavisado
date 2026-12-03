/**
 * Testes de app/js/dados/github.js: o cliente da API de conteúdo do GitHub,
 * contra o GitHub falso de tests/apoio/github_falso.mjs.
 *
 * Confere o que o app promete a quem usa: cada falha vira um tipo que a tela
 * sabe explicar (rede, token, permissão, limite, repositório, conflito), a
 * mensagem de commit não diz nada da escala, e nenhuma chamada fica esperando
 * além do limite de tempo, nem quando o `fetch` não obedece ao aborto.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ErroDoGitHub, MENSAGEM_DE_COMMIT, TEMPO_LIMITE, criarClienteGitHub } from '../app/js/dados/github.js';
import { criarGitHubFalso } from './apoio/github_falso.mjs';

function montar(caminho = 'escala.json') {
  const github = criarGitHubFalso();
  const { dono, repo, token } = github.dados;
  const cliente = criarClienteGitHub({ dono, repo, caminho, token }, { fetch: github.fetch });
  return { github, cliente };
}

/** Confere que a promessa falha com um ErroDoGitHub do tipo esperado. */
async function falhaCom(promessa, tipo) {
  await assert.rejects(promessa, (erro) => erro instanceof ErroDoGitHub && erro.tipo === tipo);
}

test('github: arquivo que ainda não existe é lido como vazio', async () => {
  const { cliente } = montar();
  assert.deepEqual(await cliente.ler(), { sha: null, conteudo: null });
});

test('github: grava, lê de volta com acentos e o sha muda a cada gravação', async () => {
  const { cliente, github } = montar();
  const primeiro = await cliente.gravar('{"nome":"Conceição"}', null);
  assert.deepEqual(await cliente.ler(), { sha: primeiro, conteudo: '{"nome":"Conceição"}' });
  const segundo = await cliente.gravar('{"nome":"João"}', primeiro);
  assert.notEqual(segundo, primeiro);
  assert.equal(github.arquivos.get('escala.json').conteudo, '{"nome":"João"}');
});

test('github: gravar com sha velho é conflito, e nada é sobrescrito', async () => {
  const { cliente, github } = montar();
  const velho = await cliente.gravar('a', null);
  await cliente.gravar('b', velho);
  await falhaCom(cliente.gravar('c', velho), 'conflito');
  await falhaCom(cliente.gravar('c', null), 'conflito');
  assert.equal(github.arquivos.get('escala.json').conteudo, 'b');
});

test('github: cada falha vira um tipo que a tela sabe explicar', async () => {
  const { cliente, github } = montar();
  github.falharProxima('rede');
  await falhaCom(cliente.ler(), 'rede');
  github.falharProxima({ status: 401 });
  await falhaCom(cliente.ler(), 'token');
  github.falharProxima({ status: 403, cabecalhos: { 'x-ratelimit-remaining': '0' } });
  await falhaCom(cliente.ler(), 'limite');
  github.falharProxima({ status: 403 });
  await falhaCom(cliente.gravar('x', null), 'permissao');
  github.falharProxima({ status: 500 });
  await assert.rejects(cliente.ler(), (erro) => erro.tipo === 'inesperado' && /500/.test(erro.message));
});

test('github: token errado de verdade é recusado como token', async () => {
  const github = criarGitHubFalso();
  const { dono, repo } = github.dados;
  const cliente = criarClienteGitHub({ dono, repo, caminho: 'escala.json', token: 'github_pat_OUTRO0123456789abcdefghij' }, { fetch: github.fetch });
  await falhaCom(cliente.ler(), 'token');
});

test('github: conferir acha o repositório ou diz que ele não existe', async () => {
  const { cliente, github } = montar();
  await cliente.conferir();
  const { token } = github.dados;
  const errado = criarClienteGitHub({ dono: 'outro', repo: 'nada', caminho: 'escala.json', token }, { fetch: github.fetch });
  await falhaCom(errado.conferir(), 'nao-encontrado');
});

test('github: os pedidos não usam cache e se identificam como a API pede', async () => {
  const { cliente, github } = montar('pasta/escala.json');
  await cliente.ler();
  const [{ caminho, opcoes }] = github.pedidos;
  assert.equal(caminho, '/repos/dono-teste/dados-teste/contents/pasta/escala.json');
  assert.equal(opcoes.cache, 'no-store');
  const cabecalhos = new Headers(opcoes.headers);
  assert.equal(cabecalhos.get('accept'), 'application/vnd.github+json');
  assert.equal(cabecalhos.get('x-github-api-version'), '2022-11-28');
});

test('github: a mensagem de commit é sempre a mesma e não fala da escala', async () => {
  const { cliente, github } = montar();
  await cliente.gravar('{"segredo":"Ana de sobreaviso"}', null);
  assert.deepEqual(github.commits.map((c) => c.mensagem), [MENSAGEM_DE_COMMIT]);
  assert.equal(/Ana|sobreaviso de/i.test(MENSAGEM_DE_COMMIT), false);
});

test('github: as mensagens dos erros dizem o que fazer, sem pedir desculpas', async () => {
  const { cliente, github } = montar();
  github.falharProxima({ status: 401 });
  await assert.rejects(cliente.ler(), (erro) => /token/.test(erro.message) && !/desculp/i.test(erro.message));
});

// --- O limite de tempo ---

const CONEXAO = { dono: 'dono-teste', repo: 'dados-teste', caminho: 'escala.json', token: 'github_pat_TESTE0123456789abcdefghij' };

test('github: um pedido sem resposta dentro do limite vira erro de rede, e é abortado', { timeout: 5000 }, async () => {
  // O fetch nunca responde nem obedece ao aborto, como uma conexão que não cai nem anda.
  // Controle negativo: sem limite, a promessa nunca termina (e o teste estoura o tempo dele).
  const sinais = [];
  const mudo = (url, opcoes) => {
    sinais.push(opcoes.signal);
    return new Promise(() => {});
  };
  const cliente = criarClienteGitHub(CONEXAO, { fetch: mudo, tempoLimite: 20 });
  await falhaCom(cliente.ler(), 'rede');
  await falhaCom(cliente.gravar('x', null), 'rede');
  await falhaCom(cliente.conferir(), 'rede');
  assert.equal(sinais.length, 3);
  assert.ok(sinais.every((sinal) => sinal?.aborted), 'cada pedido estourado é abortado');
});

test('github: uma resposta que não termina de chegar também estoura o limite', { timeout: 5000 }, async () => {
  // Os cabeçalhos chegam e o corpo para no meio: o limite vale até a resposta inteira.
  // Controle negativo: desligar o limite quando os cabeçalhos chegam deixa a leitura do corpo presa.
  const corpoMudo = async () => new Response(new ReadableStream({ start() {} }), { status: 200 });
  const cliente = criarClienteGitHub(CONEXAO, { fetch: corpoMudo, tempoLimite: 20 });
  await falhaCom(cliente.ler(), 'rede');
  await falhaCom(cliente.gravar('x', null), 'rede');
});

test('github: sem limite injetado, cada pedido espera até TEMPO_LIMITE', async () => {
  // O temporizador é observado, e não esperado: são 20 s.
  // Controle negativo: outro padrão para o limite, ou nenhum.
  const { cliente } = montar();
  const esperas = [];
  const original = globalThis.setTimeout;
  globalThis.setTimeout = (funcao, espera, ...resto) => {
    esperas.push(espera);
    return original(funcao, espera, ...resto);
  };
  try {
    await cliente.ler();
  } finally {
    globalThis.setTimeout = original;
  }
  assert.ok(esperas.includes(TEMPO_LIMITE), `as esperas armadas foram ${esperas.join(', ')}`);
});

test('github: cada pedido tem o seu limite, e o que terminou não é abortado depois', async () => {
  // Controle negativo: não desligar o temporizador de um pedido que terminou (ele dispara depois
  // e aborta à toa), ou contar o limite desde a criação do cliente, e não desde cada pedido.
  const github = criarGitHubFalso();
  const sinais = [];
  const anotado = (url, opcoes) => {
    sinais.push(opcoes.signal);
    return github.fetch(url, opcoes);
  };
  const LIMITE = 100;
  const esperar = (ms) => new Promise((resolver) => { setTimeout(resolver, ms); });
  const cliente = criarClienteGitHub(CONEXAO, { fetch: anotado, tempoLimite: LIMITE });
  const sha = await cliente.gravar('a', null);
  await esperar(LIMITE * 1.5);
  await cliente.gravar('b', sha);
  await cliente.ler();
  await cliente.conferir();
  await esperar(LIMITE * 1.5);
  assert.deepEqual(sinais.map((sinal) => sinal.aborted), [false, false, false, false], 'nenhum pedido terminado foi abortado');
  assert.equal(github.arquivos.get('escala.json').conteudo, 'b');
});

test('github: o corpo que falha no meio é rede, e o que não é JSON é inesperado', async () => {
  // A rede que cai no meio do corpo chega como TypeError; um portal de wi-fi no
  // caminho devolve uma página que não é JSON (SyntaxError). Os dois são falhas
  // que a tela sabe explicar, e não defeitos do app: em `decidir`, um defeito
  // sobe como exceção, e a falha vira motivo.
  // Controle negativo: sem traduzir o erro da leitura, sai TypeError e SyntaxError crus.
  const corpoQueCai = async () => new Response(new ReadableStream({
    start(controle) { controle.error(new TypeError('network error')); },
  }), { status: 200 });
  const cai = criarClienteGitHub(CONEXAO, { fetch: corpoQueCai, tempoLimite: 1000 });
  await falhaCom(cai.ler(), 'rede');
  await falhaCom(cai.gravar('x', null), 'rede');

  const portal = async () => new Response('<html>Entre na rede do hotel</html>', { status: 200 });
  const naoJson = criarClienteGitHub(CONEXAO, { fetch: portal, tempoLimite: 1000 });
  await falhaCom(naoJson.ler(), 'inesperado');
  await falhaCom(naoJson.gravar('x', null), 'inesperado');
});
