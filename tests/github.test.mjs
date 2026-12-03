/**
 * Testes de app/js/dados/github.js: o cliente da API de conteúdo do GitHub,
 * contra o GitHub falso de tests/apoio/github_falso.mjs.
 *
 * Confere o que o app promete a quem usa: cada falha vira um tipo que a tela
 * sabe explicar (rede, token, permissão, limite, repositório, conflito), e a
 * mensagem de commit não diz nada da escala.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ErroDoGitHub, MENSAGEM_DE_COMMIT, criarClienteGitHub } from '../app/js/dados/github.js';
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
