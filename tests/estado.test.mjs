/**
 * Testes de app/js/estado.js: a ponte entre as telas e os dados, com o
 * armazém em memória e o GitHub falso.
 *
 * O caso que mais importa é o da edição feita enquanto uma sincronia está no
 * ar: ela não pode sumir quando a rodada termina e troca a cópia local.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ArmazemNaMemoria } from '../app/js/dados/armazem.js';
import { ErroDeCifra, decifrar } from '../app/js/dados/cripto.js';
import { deBase64Url } from '../app/js/dominio/base64.js';
import { atribuirDias, salvarPessoa } from '../app/js/dominio/edicao.js';
import { Estado } from '../app/js/estado.js';
import { criarGitHubFalso } from './apoio/github_falso.mjs';

const APP = 'http://localhost:8080/';

/** Um aparelho com armazém próprio, falando com o GitHub falso. */
async function aparelho(github, { armazem = new ArmazemNaMemoria(), relogio } = {}) {
  const estado = new Estado({ armazem, api: github.dados.api, fetch: github.fetch, relogio });
  await estado.carregar();
  return estado;
}

function conexaoDo(github, caminho = 'escala.json') {
  const { dono, repo, token } = github.dados;
  return { dono, repo, caminho, token };
}

async function remoto(github, estado) {
  return decifrar(deBase64Url(estado.conexao.chave), JSON.parse(github.arquivos.get(estado.conexao.caminho).conteudo));
}

test('estado: carregar cria um id de aparelho e o guarda', async () => {
  const armazem = new ArmazemNaMemoria();
  const primeiro = await aparelho(criarGitHubFalso(), { armazem });
  assert.match(primeiro.aparelho.id, /^[A-Za-z0-9]{12}$/);
  const segundo = await aparelho(criarGitHubFalso(), { armazem });
  assert.equal(segundo.aparelho.id, primeiro.aparelho.id, 'o mesmo aparelho, o mesmo id');
});

test('estado: editar guarda antes de avisar e carimba com o id do aparelho', async () => {
  const armazem = new ArmazemNaMemoria();
  const estado = await aparelho(criarGitHubFalso(), { armazem, relogio: () => new Date(2026, 11, 3, 10, 0) });
  // O que estava guardado no momento de CADA aviso (o armazém em memória
  // responde na hora, então a leitura vê o estado daquele instante).
  const guardadoAoAvisar = [];
  estado.addEventListener('mudou', () => { guardadoAoAvisar.push(armazem.ler('documento')); });
  await estado.editar((doc, c) => salvarPessoa(doc, 'ana', { nome: 'Ana' }, c));
  assert.equal(estado.documento.pessoas.ana.por, estado.aparelho.id);
  assert.equal(estado.documento.pessoas.ana.t, new Date(2026, 11, 3, 10, 0).getTime());
  const lidos = await Promise.all(guardadoAoAvisar);
  assert.ok(lidos.length > 0);
  for (const lido of lidos) assert.equal(lido?.pessoas?.ana?.nome, 'Ana', 'todo aviso já encontra a edição guardada');
  assert.equal(estado.sincronia.pendente, false, 'sem conexão não há o que ficar pendente');
});

test('estado: o carimbo não anda para trás com o relógio atrasado', async () => {
  let agora = new Date(2026, 11, 3, 10, 0);
  const estado = await aparelho(criarGitHubFalso(), { relogio: () => agora });
  await estado.editar((doc, c) => salvarPessoa(doc, 'ana', { nome: 'Ana' }, c));
  agora = new Date(2026, 11, 1, 10, 0);
  await estado.editar((doc, c) => atribuirDias(doc, ['2026-12-05'], 'ana', c));
  assert.ok(estado.documento.dias['2026-12-05'].t > estado.documento.pessoas.ana.t);
});

test('estado: conectar cria a escala no GitHub e outro aparelho entra pelo convite', async () => {
  const github = criarGitHubFalso();
  const a = await aparelho(github);
  await a.editar((doc, c) => salvarPessoa(doc, 'ana', { nome: 'Ana' }, c));
  await a.conectar(conexaoDo(github), APP);
  assert.equal(a.ligada, true);
  assert.equal((await remoto(github, a)).pessoas.ana.nome, 'Ana');

  const b = await aparelho(github);
  await b.entrarComConvite({ ...a.conexao });
  assert.equal(b.documento.pessoas.ana.nome, 'Ana');
  assert.equal(b.sincronia.erro, null);
});

test('estado: conectar a um arquivo de outra escala é recusado sem gravar', async () => {
  const github = criarGitHubFalso();
  const a = await aparelho(github);
  await a.conectar(conexaoDo(github), APP);
  const original = github.arquivos.get('escala.json').conteudo;

  const intruso = await aparelho(github);
  await intruso.editar((doc, c) => salvarPessoa(doc, 'zeca', { nome: 'Zeca' }, c));
  await assert.rejects(intruso.conectar(conexaoDo(github), APP), (erro) => erro instanceof ErroDeCifra && /convite/.test(erro.message));
  assert.equal(intruso.ligada, false);
  assert.equal(github.arquivos.get('escala.json').conteudo, original);
});

test('estado: uma edição feita durante a sincronia não se perde', async () => {
  const github = criarGitHubFalso();
  const a = await aparelho(github);
  await a.conectar(conexaoDo(github), APP);
  await a.editar((doc, c) => atribuirDias(doc, ['2026-12-01'], 'ana', c));

  // A edição de 02/12 acontece entre a leitura e a gravação da rodada.
  github.antesDaProximaGravacao(() => {
    a.editar((doc, c) => atribuirDias(doc, ['2026-12-02'], 'bruno', c));
  });
  await a.sincronizarAgora();
  assert.equal(a.documento.dias['2026-12-01'].p, 'ana');
  assert.equal(a.documento.dias['2026-12-02'].p, 'bruno', 'a edição do meio continua na cópia local');
  assert.equal(a.sincronia.pendente, true, 'e fica pendente para a próxima rodada');

  await a.sincronizarAgora();
  const lá = await remoto(github, a);
  assert.deepEqual([lá.dias['2026-12-01'].p, lá.dias['2026-12-02'].p], ['ana', 'bruno']);
});

test('estado: erro de sincronia fica registrado e a cópia local continua', async () => {
  const github = criarGitHubFalso();
  const a = await aparelho(github);
  await a.conectar(conexaoDo(github), APP);
  await a.editar((doc, c) => atribuirDias(doc, ['2026-12-01'], 'ana', c));
  github.falharProxima('rede');
  await a.sincronizarAgora();
  assert.equal(a.sincronia.erro.tipo, 'rede');
  assert.equal(a.sincronia.pendente, true);
  assert.equal(a.documento.dias['2026-12-01'].p, 'ana');

  await a.sincronizarAgora();
  assert.equal(a.sincronia.erro, null, 'a rodada seguinte limpa o erro');
  assert.equal(a.sincronia.pendente, false);
});

test('estado: trocar a chave regrava a escala e o convite velho deixa de abrir', async () => {
  const github = criarGitHubFalso();
  const a = await aparelho(github);
  await a.editar((doc, c) => salvarPessoa(doc, 'ana', { nome: 'Ana' }, c));
  await a.conectar(conexaoDo(github), APP);
  const conviteVelho = { ...a.conexao };

  await a.trocarChave();
  assert.notEqual(a.conexao.chave, conviteVelho.chave);
  assert.equal((await remoto(github, a)).pessoas.ana.nome, 'Ana');

  const atrasado = await aparelho(github);
  await assert.rejects(atrasado.entrarComConvite(conviteVelho), ErroDeCifra);
});

test('estado: entrar numa escala diferente troca a cópia local; na mesma, mescla', async () => {
  const github = criarGitHubFalso();
  const dono = await aparelho(github);
  await dono.editar((doc, c) => salvarPessoa(doc, 'ana', { nome: 'Ana' }, c));
  await dono.conectar(conexaoDo(github), APP);

  const b = await aparelho(github);
  await b.editar((doc, c) => salvarPessoa(doc, 'rascunho', { nome: 'Rascunho local' }, c));
  await b.entrarComConvite({ ...dono.conexao });
  assert.equal(b.documento.pessoas.rascunho, undefined, 'outra escala: a cópia local sai');

  await b.editar((doc, c) => salvarPessoa(doc, 'bruno', { nome: 'Bruno' }, c));
  await b.entrarComConvite({ ...dono.conexao });
  assert.equal(b.documento.pessoas.bruno?.nome, 'Bruno', 'mesma escala: a edição local fica');
});

test('estado: sair apaga a conexão e a cópia local, e mantém o id do aparelho', async () => {
  const github = criarGitHubFalso();
  const armazem = new ArmazemNaMemoria();
  const a = await aparelho(github, { armazem });
  await a.conectar(conexaoDo(github), APP);
  const id = a.aparelho.id;
  await a.sair();
  assert.equal(a.ligada, false);
  assert.equal(await armazem.ler('conexao'), undefined);
  assert.equal(await armazem.ler('documento'), undefined);
  assert.equal((await armazem.ler('aparelho')).id, id);
});

test('estado: trocar o token mantém a chave e a escala, e confere o token antes', async () => {
  const github = criarGitHubFalso();
  const a = await aparelho(github);
  await a.editar((doc, c) => salvarPessoa(doc, 'ana', { nome: 'Ana' }, c));
  await a.conectar(conexaoDo(github), APP);
  const chave = a.conexao.chave;

  await assert.rejects(a.trocarToken('github_pat_ERRADO0123456789abcdefghij'), (erro) => erro.tipo === 'token');
  assert.equal(a.conexao.token, github.dados.token, 'token recusado não é guardado');

  // O GitHub falso só conhece um token; "trocar" pelo mesmo valor percorre o caminho inteiro.
  github.falharProxima({ status: 401 });
  await a.sincronizarAgora();
  assert.equal(a.sincronia.erro.tipo, 'token');
  await a.trocarToken(github.dados.token);
  assert.equal(a.conexao.chave, chave, 'a chave fica');
  assert.equal(a.sincronia.erro, null);
  assert.equal(a.documento.pessoas.ana.nome, 'Ana');
});
