/**
 * Testes de app/js/estado.js: a ponte entre as telas e os dados, com o
 * armazém em memória e o GitHub falso.
 *
 * O caso que mais importa é o da edição feita enquanto uma sincronia está no
 * ar: ela não pode sumir quando a rodada termina e troca a cópia local.
 *
 * As decisões (decidir) são gravadas por compare-and-swap: a escala aceita só
 * muda numa rodada que termina num PUT aceito pelo `sha`. Os testes delas
 * provocam o que acontece entre a leitura e o PUT (uma gravação de outro
 * aparelho, a rede que cai, o 409 em toda tentativa) e conferem que nada é
 * guardado nem avisado antes do PUT aceito.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ArmazemNaMemoria } from '../app/js/dados/armazem.js';
import { ErroDeCifra, cifrar, decifrar } from '../app/js/dados/cripto.js';
import { deBase64Url } from '../app/js/dominio/base64.js';
import { diasDoMes } from '../app/js/dominio/datas.js';
import { atribuirDias, salvarPessoa, tirarDoRevezamento } from '../app/js/dominio/edicao.js';
import { documentoVazio } from '../app/js/dominio/escala.js';
import { mesmoConteudo } from '../app/js/dominio/mesclagem.js';
import { aceitarPedido, cancelarPedido } from '../app/js/dominio/pedidos.js';
import { aceitarProposta, salvarProposta } from '../app/js/dominio/propostas.js';
import { Estado } from '../app/js/estado.js';
import { criarGitHubFalso } from './apoio/github_falso.mjs';

const APP = 'http://localhost:8080/';
const CAMINHO = 'escala.json';
/** Quinta, 03/12/2026, ao meio-dia, com a passagem às 08:00: nenhum dia das decisões acabou. */
const AGORA = new Date(2026, 11, 3, 12, 0);
const relogio = () => AGORA;
const JAN = '2027-01';

/** Um aparelho com armazém próprio, falando com o GitHub falso (ou com o `fetch` dado, que fala com ele). */
async function aparelho(github, { armazem = new ArmazemNaMemoria(), relogio: relogioDoAparelho, fetch = github.fetch } = {}) {
  const estado = new Estado({ armazem, api: github.dados.api, fetch, relogio: relogioDoAparelho });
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

const puts = (github) => github.pedidos.filter((p) => p.metodo === 'PUT').length;
const conflitos = (github) => github.pedidos.filter((p) => p.status === 409).length;

/**
 * A escala das decisões, de três pessoas:
 *   - 04/12 é da Ana e 05/12 do Bruno, e o pedido "troca" da Ana pede ao
 *     Bruno um pelo outro;
 *   - janeiro em rodízio diário (Ana, Bruno, Carla), com a proposta da Ana
 *     que troca o 04 e o 05 entre ela e o Bruno; a Ana conta como tendo
 *     aceitado, e faltam o Bruno e a Carla.
 */
function escalaDeTres() {
  const ordem = ['ana', 'bruno', 'carla'];
  const cadastro = (nome, posicao) => ({ nome, telefone: '', foto: null, ordem: posicao, removida: false, t: 1, por: 'x' });
  const dia = (p) => ({ p, t: 1, por: 'x' });
  const documento = {
    ...documentoVazio(),
    pessoas: { ana: cadastro('Ana', 0), bruno: cadastro('Bruno', 1), carla: cadastro('Carla', 2) },
    dias: {
      '2026-12-04': dia('ana'),
      '2026-12-05': dia('bruno'),
      ...Object.fromEntries(diasDoMes(JAN).map((chave, indice) => [chave, dia(ordem[indice % 3])])),
    },
    pedidos: { troca: { de: 'ana', para: 'bruno', entrega: ['2026-12-04'], recebe: ['2026-12-05'], estado: 'pendente', t: 1, por: 'x' } },
  };
  const aceita = Object.fromEntries(diasDoMes(JAN).map((chave) => [chave, documento.dias[chave].p]));
  return salvarProposta(documento, JAN, { ...aceita, '2027-01-04': 'bruno', '2027-01-05': 'ana' }, 'ana', AGORA, { t: 2, por: 'x' });
}

/** As decisões dos testes, no formato de decidir. */
const aceitarTroca = (pessoa) => (documento, carimbo, agora) => aceitarPedido(documento, 'troca', pessoa, agora, carimbo);
const aceitarJaneiro = (pessoa) => (documento, carimbo, agora) => aceitarProposta(documento, JAN, pessoa, agora, carimbo);

/** Quem fica com os dias da troca de dezembro e com os dias da proposta de janeiro. */
const daTroca = (documento) => [documento.dias['2026-12-04'].p, documento.dias['2026-12-05'].p];
const deJaneiro = (documento) => [documento.dias['2027-01-04'].p, documento.dias['2027-01-05'].p];

/**
 * A escala ligada ao GitHub: o primeiro aparelho a cria com o documento dado,
 * e os outros entram pelo convite (com o `fetch` dado, se vier). Todos com o
 * relógio parado em AGORA.
 */
async function escalaLigada(github, documento, quantos, { fetch } = {}) {
  const armazem = new ArmazemNaMemoria();
  await armazem.gravar('documento', documento);
  const criador = await aparelho(github, { armazem, relogio });
  await criador.conectar(conexaoDo(github, CAMINHO), APP);
  const aparelhos = [criador];
  while (aparelhos.length < quantos) {
    const outro = await aparelho(github, { relogio, fetch });
    await outro.entrarComConvite({ ...criador.conexao });
    aparelhos.push(outro);
  }
  return aparelhos;
}

/** O que o aparelho mostra e guarda, para conferir que nada mudou. */
function retrato(estado) {
  return structuredClone({ documento: estado.documento, sincronia: estado.sincronia, armazem: Object.fromEntries(estado.armazem.valores) });
}

/** Os avisos às telas a partir de agora. */
function avisosDe(estado) {
  const avisos = [];
  estado.addEventListener('mudou', ({ detail }) => avisos.push(detail));
  return avisos;
}

/**
 * Um fetch que, armado, segura cada PUT até `quantas` leituras terem saído:
 * as rodadas de dois aparelhos leem a mesma versão do arquivo, e a segunda a
 * gravar leva o 409. Desarmado, só repassa.
 */
function comPortao(github) {
  let faltam = 0;
  let abrir = () => {};
  let aberto = Promise.resolve();
  return {
    armar(quantas) {
      faltam = quantas;
      aberto = new Promise((resolver) => { abrir = resolver; });
    },
    async fetch(url, opcoes = {}) {
      const metodo = (opcoes.method ?? 'GET').toUpperCase();
      if (metodo === 'GET' && faltam > 0) {
        faltam -= 1;
        if (faltam === 0) abrir();
      }
      if (metodo === 'PUT') await aberto;
      return github.fetch(url, opcoes);
    },
  };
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

// --- A rodada que efetiva propostas e as decisões gravadas por compare-and-swap ---

test('estado: a sincronia comum efetiva uma proposta que ficou pronta', async () => {
  // O aceite do Bruno está neste aparelho, esperando subir; o da Carla chegou
  // ao GitHub por outro aparelho. Só a mescla junta os dois.
  // Controle negativo: a rodada sem efetivação (ou efetivando só a cópia
  // local, antes de mesclar) deixa a proposta pendente.
  const github = criarGitHubFalso();
  const [ana, bruno] = await escalaLigada(github, escalaDeTres(), 2);
  const comCarla = aceitarProposta(ana.documento, JAN, 'carla', AGORA, { t: AGORA.getTime(), por: 'cel-carla' }).documento;
  github.gravarDireto(CAMINHO, JSON.stringify(await cifrar(deBase64Url(ana.conexao.chave), comCarla)));
  await bruno.editar((documento, carimbo) => aceitarProposta(documento, JAN, 'bruno', AGORA, carimbo).documento);

  await bruno.sincronizarAgora();
  const lá = await remoto(github, bruno);
  assert.equal(lá.propostas[JAN].estado, 'efetiva');
  assert.deepEqual(deJaneiro(lá), ['bruno', 'ana']);
  assert.equal(mesmoConteudo(bruno.documento, lá), true, 'a cópia local é a que subiu');
  assert.equal(bruno.sincronia.pendente, false);
});

test('estado: decidir sem rede não muda nada e devolve sem-rede', async () => {
  // Controle negativo: guardar a decisão antes do PUT aceito.
  const github = criarGitHubFalso();
  const [, bruno] = await escalaLigada(github, escalaDeTres(), 2);
  const antes = retrato(bruno);
  const arquivo = github.arquivos.get(CAMINHO).conteudo;
  const avisos = avisosDe(bruno);

  // Sem rede desde a leitura.
  github.falharProxima('rede');
  assert.deepEqual(await bruno.decidir(aceitarTroca('bruno')), { feito: false, motivo: 'sem-rede' });
  // A rede cai no PUT, com a decisão já aplicada à mescla.
  github.antesDaProximaGravacao(() => { throw new TypeError('Failed to fetch'); });
  assert.deepEqual(await bruno.decidir(aceitarTroca('bruno')), { feito: false, motivo: 'sem-rede' });

  assert.deepEqual(retrato(bruno), antes, 'o documento, a sincronia e o armazém ficam iguais');
  assert.deepEqual(daTroca(bruno.documento), ['ana', 'bruno']);
  assert.equal(github.arquivos.get(CAMINHO).conteudo, arquivo);
  assert.deepEqual(avisos, [], 'nenhuma tela é avisada');
});

test('estado: um cancelamento gravado no meio da rodada faz o aceite voltar com o motivo, e os dias ficam', async () => {
  // A Ana cancela o pedido no aparelho dela, e a gravação chega ao GitHub
  // entre a leitura e o PUT da decisão do Bruno: o 409 faz ler de novo, e o
  // aceite é refeito sobre o documento com o pedido cancelado.
  // Controle negativo: aplicar o aceite uma vez só, sobre o documento antigo.
  const github = criarGitHubFalso();
  const [ana, bruno] = await escalaLigada(github, escalaDeTres(), 2);
  const cancelado = cancelarPedido(ana.documento, 'troca', 'ana', AGORA, ana.carimbo()).documento;
  const envelope = JSON.stringify(await cifrar(deBase64Url(ana.conexao.chave), cancelado));
  github.antesDaProximaGravacao(() => github.gravarDireto(CAMINHO, envelope));
  const antes = retrato(bruno);
  const avisos = avisosDe(bruno);

  const resultado = await bruno.decidir(aceitarTroca('bruno'));
  assert.deepEqual(resultado, { feito: false, motivo: 'Este pedido já foi cancelado.' });
  assert.equal(conflitos(github), 1, 'a primeira gravação levou o 409');
  const lá = await remoto(github, bruno);
  assert.equal(lá.pedidos.troca.estado, 'cancelado');
  assert.deepEqual(daTroca(lá), ['ana', 'bruno'], 'os dias da troca ficam no GitHub');
  assert.deepEqual(retrato(bruno), antes, 'e neste aparelho nada muda');
  assert.deepEqual(avisos, []);
});

test('estado: dois aparelhos aceitam a mesma proposta ao mesmo tempo e terminam iguais, com uma só efetivação', async () => {
  // O Bruno e a Carla dão os dois aceites que faltam, lendo a mesma versão.
  // Quem grava primeiro leva o seu aceite; quem leva o 409 lê de novo, vê os
  // dois e efetiva na mesma rodada.
  // Controle negativo: sem a efetivação depois da transformação, a proposta
  // sai pendente das duas decisões.
  const github = criarGitHubFalso();
  const portao = comPortao(github);
  const [ana, bruno, carla] = await escalaLigada(github, escalaDeTres(), 3, { fetch: portao.fetch });

  portao.armar(2);
  const resultados = await Promise.all([bruno.decidir(aceitarJaneiro('bruno')), carla.decidir(aceitarJaneiro('carla'))]);
  assert.deepEqual(resultados, [{ feito: true, motivo: null }, { feito: true, motivo: null }]);
  assert.equal(conflitos(github), 1, 'as duas leram a mesma versão, e uma levou o 409');
  const efetivada = await remoto(github, ana);
  assert.equal(efetivada.propostas[JAN].estado, 'efetiva', 'quem levou o 409 viu os dois aceites e efetivou');
  assert.deepEqual(deJaneiro(efetivada), ['bruno', 'ana']);

  const gravacoes = puts(github);
  for (const estado of [ana, bruno, carla]) await estado.sincronizarAgora();
  assert.equal(puts(github), gravacoes, 'ninguém efetiva de novo: nenhuma gravação depois das decisões');
  assert.equal(mesmoConteudo(bruno.documento, carla.documento), true, 'os dois terminam iguais');
  assert.equal(mesmoConteudo(ana.documento, carla.documento), true);
  assert.equal(mesmoConteudo(await remoto(github, ana), carla.documento), true);
  // Uma só efetivação: os dias que mudaram levam o carimbo da proposta efetiva, o da rodada que efetivou.
  const { t, por } = efetivada.propostas[JAN];
  for (const dia of ['2027-01-04', '2027-01-05']) {
    assert.deepEqual([carla.documento.dias[dia].t, carla.documento.dias[dia].por], [t, por], `${dia} carimbado uma vez`);
  }
  assert.equal(carla.documento.dias['2027-01-01'].t, 1, 'o dia que não muda não é carimbado');
});

test('estado: com o conflito esgotado, decidir devolve conflito e nada muda', async () => {
  // Outro aparelho grava antes de cada PUT: as três tentativas levam o 409.
  // Controle negativo: guardar a decisão que não subiu.
  const github = criarGitHubFalso();
  const [, bruno] = await escalaLigada(github, escalaDeTres(), 2);
  const antes = retrato(bruno);
  const noGitHub = await remoto(github, bruno);
  const avisos = avisosDe(bruno);
  let regravacoes = 0;
  let outroGrava = true;
  const regravar = () => {
    if (!outroGrava) return;
    const { conteudo } = github.arquivos.get(CAMINHO);
    github.gravarDireto(CAMINHO, `${conteudo.trimEnd()}${' '.repeat((regravacoes += 1))}`);
    github.antesDaProximaGravacao(regravar);
  };
  github.antesDaProximaGravacao(regravar);

  const resultado = await bruno.decidir(aceitarTroca('bruno'));
  outroGrava = false;
  assert.deepEqual(resultado, { feito: false, motivo: 'conflito' });
  assert.equal(conflitos(github), 3, 'as três tentativas levaram o 409');
  assert.deepEqual(retrato(bruno), antes, 'o documento, a sincronia e o armazém ficam iguais');
  assert.equal(mesmoConteudo(await remoto(github, bruno), noGitHub), true, 'nada da decisão chegou ao GitHub');
  assert.deepEqual(avisos, []);
});

test('estado: uma edição feita durante a decisão não se perde', async () => {
  // Controle negativo: guardar o resultado da rodada sem mesclar a cópia do momento.
  const github = criarGitHubFalso();
  const [, bruno] = await escalaLigada(github, escalaDeTres(), 2);
  github.antesDaProximaGravacao(() => {
    bruno.editar((documento, carimbo) => salvarPessoa(documento, 'carla', { nome: 'Carla Souza' }, carimbo));
  });

  assert.deepEqual(await bruno.decidir(aceitarTroca('bruno')), { feito: true, motivo: null });
  assert.equal(bruno.documento.pessoas.carla.nome, 'Carla Souza', 'a edição do meio continua na cópia local');
  assert.equal(bruno.documento.pedidos.troca.estado, 'aceito', 'junto com a decisão');
  assert.deepEqual(daTroca(bruno.documento), ['bruno', 'ana']);
  assert.equal((await bruno.armazem.ler('documento')).pessoas.carla.nome, 'Carla Souza', 'e guardada');
  assert.equal(bruno.sincronia.pendente, true, 'a edição fica pendente para a próxima rodada');

  await bruno.sincronizarAgora();
  const lá = await remoto(github, bruno);
  assert.equal(lá.pessoas.carla.nome, 'Carla Souza');
  assert.equal(lá.pedidos.troca.estado, 'aceito');
  assert.deepEqual(daTroca(lá), ['bruno', 'ana']);
});

test('estado: sem GitHub ligado, decidir aplica e efetiva no aparelho', async () => {
  // Controle negativo: sem a efetivação no aparelho, a proposta fica pendente.
  const github = criarGitHubFalso();
  const armazem = new ArmazemNaMemoria();
  await armazem.gravar('documento', aceitarProposta(escalaDeTres(), JAN, 'bruno', AGORA, { t: 3, por: 'x' }).documento);
  const carla = await aparelho(github, { armazem, relogio });
  const avisos = avisosDe(carla);

  assert.deepEqual(await carla.decidir(aceitarJaneiro('carla')), { feito: true, motivo: null });
  assert.equal(carla.documento.propostas[JAN].estado, 'efetiva', 'o último aceite efetiva a proposta');
  assert.deepEqual(deJaneiro(carla.documento), ['bruno', 'ana']);
  assert.deepEqual(await armazem.ler('documento'), carla.documento, 'guardada');
  assert.deepEqual(avisos, ['edicao']);

  // Recusada, nada muda.
  const antes = retrato(carla);
  assert.deepEqual(await carla.decidir(aceitarTroca('ana')), { feito: false, motivo: 'Este pedido é para Bruno. Neste aparelho está Ana.' });
  assert.deepEqual(retrato(carla), antes);
  assert.deepEqual(avisos, ['edicao']);
  assert.equal(github.pedidos.length, 0, 'nada vai para a rede');
});

test('estado: decidir espera a rodada que está no ar', async () => {
  // A rodada comum leva uma edição pendente; a decisão pedida no meio dela só
  // lê depois que ela grava, e não disputa o sha com ela.
  // Controle negativo: sem a espera, as duas leem a mesma versão e uma leva o 409.
  const github = criarGitHubFalso();
  const [, bruno] = await escalaLigada(github, escalaDeTres(), 2);
  await bruno.editar((documento, carimbo) => salvarPessoa(documento, 'carla', { nome: 'Carla Souza' }, carimbo));
  const desde = github.pedidos.length;

  const [, decisao] = await Promise.all([bruno.sincronizarAgora(), bruno.decidir(aceitarTroca('bruno'))]);
  assert.deepEqual(decisao, { feito: true, motivo: null });
  assert.deepEqual(github.pedidos.slice(desde).map((p) => `${p.metodo} ${p.status}`), ['GET 200', 'PUT 200', 'GET 200', 'PUT 200']);
  const lá = await remoto(github, bruno);
  assert.equal(lá.pessoas.carla.nome, 'Carla Souza');
  assert.deepEqual(daTroca(lá), ['bruno', 'ana']);
});

test('estado: uma decisão que não diz motivo vale, como a de tirarDoRevezamento', async () => {
  // tirarDoRevezamento devolve só {documento}: sem motivo, null ou ausente, a decisão vale.
  // Controle negativo: tratar só o motivo null como decisão feita.
  const github = criarGitHubFalso();
  const [, bruno] = await escalaLigada(github, escalaDeTres(), 2);
  const resultado = await bruno.decidir((documento, carimbo, agora) => tirarDoRevezamento(documento, 'carla', agora, carimbo));
  assert.deepEqual(resultado, { feito: true, motivo: null });
  const lá = await remoto(github, bruno);
  assert.equal(lá.pessoas.carla.removida, true);
  assert.equal(lá.dias['2027-01-03'].p, null, 'o dia futuro da Carla fica sem ninguém');
  assert.equal(mesmoConteudo(bruno.documento, lá), true);
});

test('estado: sem GitHub ligado, duas decisões ao mesmo tempo valem as duas', async () => {
  // A segunda espera a primeira e parte do documento que ela deixou.
  // Controle negativo: decidir no aparelho sem pôr a decisão no ar perde a primeira.
  const armazem = new ArmazemNaMemoria();
  await armazem.gravar('documento', aceitarProposta(escalaDeTres(), JAN, 'bruno', AGORA, { t: 3, por: 'x' }).documento);
  const aparelhoDoBruno = await aparelho(criarGitHubFalso(), { armazem, relogio });

  const resultados = await Promise.all([aparelhoDoBruno.decidir(aceitarTroca('bruno')), aparelhoDoBruno.decidir(aceitarJaneiro('carla'))]);
  assert.deepEqual(resultados, [{ feito: true, motivo: null }, { feito: true, motivo: null }]);
  assert.deepEqual(daTroca(aparelhoDoBruno.documento), ['bruno', 'ana'], 'a primeira continua');
  assert.equal(aparelhoDoBruno.documento.propostas[JAN].estado, 'efetiva', 'e a segunda também');
  assert.deepEqual(await armazem.ler('documento'), aparelhoDoBruno.documento);
});
