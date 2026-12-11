/**
 * Testes de app/js/estado.js: a ponte entre as telas e os dados, com o
 * armazém em memória e o GitHub falso.
 *
 * O caso que mais importa é o da edição feita enquanto uma sincronia está no
 * ar: ela não pode sumir quando a rodada termina e troca a cópia local.
 *
 * A trava: editar não muda a escala aceita (`dias`), nem na janela entre o PUT
 * aceito de uma decisão e a gravação final dela; só a decisão muda.
 *
 * As decisões (decidir) são gravadas por compare-and-swap: a decisão muda a
 * escala aceita numa rodada que termina num PUT aceito pelo `sha`. Os testes delas
 * provocam o que acontece entre a leitura e o PUT (uma gravação de outro
 * aparelho, a rede que cai, o 409 em toda tentativa) e conferem que nada é
 * guardado nem avisado antes do PUT aceito.
 *
 * A fila das mudanças locais tem os seus: decisão sem GitHub e edição ao
 * mesmo tempo, duas edições, a edição que chega enquanto a rodada guarda o
 * resultado, e sair ou entrar em outra escala no meio de uma rodada. O
 * ArmazemLento imita a ordem das transações do IndexedDB e prende uma
 * gravação no meio, que é onde essas corridas acontecem.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ArmazemNaMemoria } from '../app/js/dados/armazem.js';
import { ErroDeCifra, cifrar, decifrar, gerarChave } from '../app/js/dados/cripto.js';
import { deBase64Url } from '../app/js/dominio/base64.js';
import { diasDoMes } from '../app/js/dominio/datas.js';
import { atribuirDias, ficarComDia, registrarConvite, revogarConvite, salvarPessoa, tirarDoRevezamento } from '../app/js/dominio/edicao.js';
import { FORMATO, documentoVazio } from '../app/js/dominio/escala.js';
import { mesmoConteudo } from '../app/js/dominio/mesclagem.js';
import { aceitarPedido, cancelarPedido } from '../app/js/dominio/pedidos.js';
import { aceitarProposta, salvarProposta } from '../app/js/dominio/propostas.js';
import { ESPERA_DEPOIS_DE_EDITAR, ErroDeConviteRevogado, ErroDeConviteUsado, Estado } from '../app/js/estado.js';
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

/** A sincronia de um aparelho fora de qualquer escala. */
const SINCRONIA_VAZIA = { sha: null, pendente: false, ultimaEm: null, erro: null };

/** Confere que o aparelho saiu da escala sem deixar nada dela, na memória e no armazém. */
function confereQueSaiu(estado, mensagem) {
  assert.equal(estado.ligada, false, mensagem);
  assert.deepEqual(estado.documento, documentoVazio(), `${mensagem}: a cópia local fica vazia`);
  assert.deepEqual(estado.sincronia, SINCRONIA_VAZIA, `${mensagem}: a sincronia fica vazia`);
  assert.deepEqual([...estado.armazem.valores.keys()], ['aparelho'], `${mensagem}: no armazém fica só o aparelho`);
}

/** Espera a condição valer, olhando a cada 5 ms por no máximo `limite` ms; diz se ela valeu. */
async function ate(condicao, limite) {
  const inicio = performance.now();
  while (!condicao()) {
    if (performance.now() - inicio > limite) return false;
    await new Promise((resolver) => { setTimeout(resolver, 5); });
  }
  return true;
}

/**
 * Um armazém lento como o IndexedDB: cada pedido é uma transação no mesmo
 * depósito, e elas terminam na ordem em que começaram. `segurar(chave)`
 * prende a próxima gravação ou apagamento dessa chave (e tudo o que vem
 * atrás) até `soltar()`; `presa` resolve quando ela começa a esperar.
 */
class ArmazemLento extends ArmazemNaMemoria {
  constructor() {
    super();
    this.ordem = Promise.resolve();
    this.trava = null;
  }

  segurar(chave) {
    let soltar;
    let chegou;
    const solta = new Promise((resolver) => { soltar = resolver; });
    const presa = new Promise((resolver) => { chegou = resolver; });
    this.trava = { chave, solta, chegou };
    return { presa, soltar };
  }

  naOrdem(trabalho) {
    const vez = this.ordem.then(trabalho);
    this.ordem = vez.catch(() => {});
    return vez;
  }

  ler(chave) {
    return this.naOrdem(() => super.ler(chave));
  }

  /** Põe a escrita na ordem, presa se a trava é desta chave. */
  escrever(chave, escrita) {
    const trava = this.trava?.chave === chave ? this.trava : null;
    if (trava) this.trava = null;
    return this.naOrdem(async () => {
      if (trava) {
        trava.chegou();
        await trava.solta;
      }
      escrita();
    });
  }

  gravar(chave, valor) {
    // O IndexedDB copia o valor no pedido, e não quando a transação roda.
    const copia = structuredClone(valor);
    return this.escrever(chave, () => { this.valores.set(chave, copia); });
  }

  apagar(chave) {
    return this.escrever(chave, () => { this.valores.delete(chave); });
  }
}

/** Um aparelho que entra pelo convite da escala de `criador`, com o armazém e o relógio dados. */
async function entraNaEscala(github, criador, { armazem, relogio: relogioDoAparelho = relogio, fetch, tempoLimite } = {}) {
  const estado = new Estado({ armazem: armazem ?? new ArmazemNaMemoria(), api: github.dados.api, fetch: fetch ?? github.fetch, relogio: relogioDoAparelho, tempoLimite });
  await estado.carregar();
  await estado.entrarComConvite({ ...criador.conexao });
  return estado;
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

test('estado: editar recusa mudar a escala aceita, e nada muda', async () => {
  // A trava: `dias` só muda por decisão, com o PUT aceito pelo sha. Uma edição que muda os dias lança TypeError, e nada é
  // guardado, avisado nem agendado; a mesma edição com os dias iguais em conteúdo (outro objeto, outra ordem) vale.
  // Controle negativo: sem a trava, a primeira edição grava o 10/12 e o teste falha no retrato.
  const github = criarGitHubFalso();
  const [, bruno] = await escalaLigada(github, escalaDeTres(), 2);
  const antes = retrato(bruno);
  const avisos = avisosDe(bruno);
  const tentativas = [
    ['atribuir um dia', (documento, carimbo) => atribuirDias(documento, ['2026-12-10'], 'ana', carimbo)],
    ['tirar um dia', (documento) => {
      const dias = { ...documento.dias };
      delete dias['2026-12-04'];
      return { ...documento, dias };
    }],
    ['regravar um dia só com outro carimbo', (documento, carimbo) => ({
      ...documento, dias: { ...documento.dias, '2026-12-04': { ...documento.dias['2026-12-04'], t: carimbo.t } },
    })],
    ['junto com outra edição', (documento, carimbo) => atribuirDias(salvarPessoa(documento, 'carla', { nome: 'Carla Souza' }, carimbo), ['2026-12-10'], 'ana', carimbo)],
  ];
  for (const [nome, transformar] of tentativas) {
    await assert.rejects(bruno.editar(transformar), TypeError, nome);
  }
  assert.deepEqual(retrato(bruno), antes, 'o documento, a sincronia e o armazém ficam iguais');
  assert.deepEqual(avisos, [], 'nenhuma tela é avisada');
  assert.equal(bruno.temporizador, null, 'nenhuma sincronia é agendada');

  await bruno.editar((documento, carimbo) => ({
    ...salvarPessoa(documento, 'carla', { nome: 'Carla Souza' }, carimbo),
    dias: Object.fromEntries(Object.entries(documento.dias).reverse()),
  }));
  clearTimeout(bruno.temporizador);
  assert.equal(bruno.documento.pessoas.carla.nome, 'Carla Souza', 'os mesmos dias, em outro objeto e em outra ordem, passam');
  assert.deepEqual(avisos, ['edicao']);
});

test('estado: a edição que tenta mudar a escala durante a gravação final de uma decisão é recusada, e a escala fica a do GitHub', async () => {
  // A janela que o passo 6 relatou: o PUT da decisão já foi aceito e a gravação final está presa no armazém quando a
  // edição chega. Sem a trava, ela parte do resultado, fica pendente e sobe na rodada seguinte, sem passar pelo sha.
  // Controle negativo: sem a trava, o 10/12 da edição chega ao GitHub.
  const github = criarGitHubFalso();
  const [ana] = await escalaLigada(github, escalaDeTres(), 1);
  const lento = new ArmazemLento();
  const bruno = await entraNaEscala(github, ana, { armazem: lento });
  const { presa, soltar } = lento.segurar('documento');
  const decisao = bruno.decidir(aceitarTroca('bruno'));
  await presa;
  const edicao = bruno.editar((documento, carimbo) => atribuirDias(documento, ['2026-12-10'], 'bruno', carimbo));
  soltar();
  assert.deepEqual(await decisao, { feito: true, motivo: null });
  await assert.rejects(edicao, TypeError, 'a edição é recusada');
  await bruno.sincronizarAgora();
  const lá = await remoto(github, bruno);
  assert.deepEqual(daTroca(lá), ['bruno', 'ana'], 'a decisão vale');
  assert.equal(lá.dias['2026-12-10'], undefined, 'o dia da edição não sobe');
  assert.equal(bruno.documento.dias['2026-12-10'], undefined, 'nem fica na cópia local');
  assert.equal(mesmoConteudo(bruno.documento, lá), true);
});

test('estado: o carimbo não anda para trás com o relógio atrasado', async () => {
  let agora = new Date(2026, 11, 3, 10, 0);
  const estado = await aparelho(criarGitHubFalso(), { relogio: () => agora });
  await estado.editar((doc, c) => salvarPessoa(doc, 'ana', { nome: 'Ana' }, c));
  agora = new Date(2026, 11, 1, 10, 0);
  await estado.editar((doc, c) => salvarPessoa(doc, 'bruno', { nome: 'Bruno' }, c));
  assert.ok(estado.documento.pessoas.bruno.t > estado.documento.pessoas.ana.t);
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
  await a.editar((doc, c) => salvarPessoa(doc, 'ana', { nome: 'Ana' }, c));

  // A edição de Bruno acontece entre a leitura e a gravação da rodada.
  github.antesDaProximaGravacao(() => {
    a.editar((doc, c) => salvarPessoa(doc, 'bruno', { nome: 'Bruno' }, c));
  });
  await a.sincronizarAgora();
  assert.equal(a.documento.pessoas.ana.nome, 'Ana');
  assert.equal(a.documento.pessoas.bruno?.nome, 'Bruno', 'a edição do meio continua na cópia local');
  assert.equal(a.sincronia.pendente, true, 'e fica pendente para a próxima rodada');

  await a.sincronizarAgora();
  const lá = await remoto(github, a);
  assert.deepEqual([lá.pessoas.ana.nome, lá.pessoas.bruno.nome], ['Ana', 'Bruno']);
});

test('estado: erro de sincronia fica registrado e a cópia local continua', async () => {
  const github = criarGitHubFalso();
  const a = await aparelho(github);
  await a.conectar(conexaoDo(github), APP);
  await a.editar((doc, c) => salvarPessoa(doc, 'ana', { nome: 'Ana' }, c));
  github.falharProxima('rede');
  await a.sincronizarAgora();
  assert.equal(a.sincronia.erro.tipo, 'rede');
  assert.equal(a.sincronia.pendente, true);
  assert.equal(a.documento.pessoas.ana.nome, 'Ana');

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

// Controle negativo: sair sem zerar quem usa o aparelho. A trava do convite desta escala (formato 10) ficaria no
// aparelho fora dela, e a equipe que ligasse outra escala não deixaria escolher a pessoa.
test('estado: sair tira quem usa o aparelho e a trava, também numa equipe com prefixo', async () => {
  const github = criarGitHubFalso();
  for (const prefixo of ['', 'equipe:x:']) {
    const armazem = new ArmazemNaMemoria();
    const a = new Estado({ armazem, fetch: github.fetch, relogio, prefixo });
    await a.carregar();
    await a.editar((doc, c) => salvarPessoa(doc, 'ana', { nome: 'Ana' }, c));
    await a.conectar(conexaoDo(github, `sair-${prefixo || 'principal'}.json`), APP);
    await a.definirEu('ana', { travar: true });
    await a.sair();
    assert.deepEqual([a.aparelho.eu, a.aparelho.euTravado], [null, false], `${prefixo || 'sem prefixo'}: sem pessoa e sem trava`);
    const guardado = prefixo === '' ? await armazem.ler('aparelho') : await armazem.ler(`${prefixo}eu`);
    assert.ok(guardado === undefined || (guardado.eu === null && !guardado.euTravado && !guardado.travado),
      `${prefixo || 'sem prefixo'}: e o guardado também`);
    const outro = new Estado({ armazem, fetch: github.fetch, relogio, prefixo });
    await outro.carregar();
    assert.deepEqual([outro.aparelho.eu, outro.aparelho.euTravado], [null, false], `${prefixo || 'sem prefixo'}: ao abrir de novo`);
  }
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

test('estado: sem GitHub ligado, três decisões ao mesmo tempo valem as três', async () => {
  // Cada uma espera a anterior na fila das mudanças locais e parte do documento que ela deixou.
  // Controle negativo: decidir no aparelho fora da fila; as três partem do mesmo documento, e só a última fica.
  const armazem = new ArmazemNaMemoria();
  await armazem.gravar('documento', aceitarProposta(escalaDeTres(), JAN, 'bruno', AGORA, { t: 3, por: 'x' }).documento);
  const aparelhoDoBruno = await aparelho(criarGitHubFalso(), { armazem, relogio });

  const resultados = await Promise.all([
    aparelhoDoBruno.decidir(aceitarTroca('bruno')),
    aparelhoDoBruno.decidir(aceitarJaneiro('carla')),
    aparelhoDoBruno.decidir((documento, carimbo, agora) => ficarComDia(documento, 'bruno', '2026-12-10', agora, carimbo)),
  ]);
  assert.deepEqual(resultados, Array(3).fill({ feito: true, motivo: null }));
  assert.deepEqual(daTroca(aparelhoDoBruno.documento), ['bruno', 'ana'], 'a primeira continua');
  assert.equal(aparelhoDoBruno.documento.propostas[JAN].estado, 'efetiva', 'a segunda também');
  assert.equal(aparelhoDoBruno.documento.dias['2026-12-10'].p, 'bruno', 'e a terceira');
  assert.deepEqual(await armazem.ler('documento'), aparelhoDoBruno.documento);
});

// --- A fila das mudanças locais: edição, decisão sem GitHub e o resultado da rodada ---

/**
 * Uma decisão sem GitHub e uma edição ao mesmo tempo. Com o armazém rápido,
 * as duas saem juntas; com o lento, a edição chega com a gravação da decisão
 * presa no armazém.
 */
async function decidirEEditarSemGitHub(armazem) {
  await armazem.gravar('documento', escalaDeTres());
  const bruno = await aparelho(criarGitHubFalso(), { armazem, relogio });
  const editarCarla = () => bruno.editar((documento, carimbo) => salvarPessoa(documento, 'carla', { nome: 'Carla Souza' }, carimbo));
  let decisao;
  let edicao;
  if (armazem instanceof ArmazemLento) {
    const { presa, soltar } = armazem.segurar('documento');
    decisao = bruno.decidir(aceitarTroca('bruno'));
    await presa;
    edicao = editarCarla();
    soltar();
  } else {
    [decisao, edicao] = [bruno.decidir(aceitarTroca('bruno')), editarCarla()];
  }
  assert.deepEqual(await decisao, { feito: true, motivo: null });
  await edicao;
  for (const [onde, documento] of [['na memória', bruno.documento], ['no armazém', await armazem.ler('documento')]]) {
    assert.equal(documento.pedidos.troca.estado, 'aceito', `a decisão fica ${onde}`);
    assert.deepEqual(daTroca(documento), ['bruno', 'ana'], `os dias da decisão ficam ${onde}`);
    assert.equal(documento.pessoas.carla.nome, 'Carla Souza', `e a edição também ${onde}`);
  }
}

test('estado: sem GitHub, decidir e editar ao mesmo tempo valem os dois (armazém rápido)', async () => {
  // A edição espera a decisão na fila das mudanças locais e parte do documento que ela deixou.
  // Controle negativo: editar fora da fila parte do documento de antes da decisão e, ao terminar
  // por último, apaga a decisão, que já tinha devolvido feito true.
  await decidirEEditarSemGitHub(new ArmazemNaMemoria());
});

test('estado: sem GitHub, decidir e editar ao mesmo tempo valem os dois (armazém lento)', async () => {
  // Controle negativo: o mesmo do armazém rápido, com a edição chegando durante a gravação da decisão.
  await decidirEEditarSemGitHub(new ArmazemLento());
});

test('estado: duas edições ao mesmo tempo valem as duas, com e sem GitHub, com o armazém rápido e o lento', async () => {
  // Controle negativo: sem a fila, as duas partem do mesmo documento, e a última a terminar apaga a primeira.
  const github = criarGitHubFalso();
  const [ana] = await escalaLigada(github, escalaDeTres(), 1);
  for (const lento of [false, true]) {
    const armazem = lento ? new ArmazemLento() : new ArmazemNaMemoria();
    await armazem.gravar('documento', escalaDeTres());
    const solto = await aparelho(github, { armazem, relogio });
    const ligado = await entraNaEscala(github, ana, { armazem: lento ? new ArmazemLento() : new ArmazemNaMemoria() });
    for (const estado of [solto, ligado]) {
      const caso = `${estado.ligada ? 'com' : 'sem'} GitHub, armazém ${lento ? 'lento' : 'rápido'}`;
      const trava = lento ? estado.armazem.segurar('documento') : null;
      const primeira = estado.editar((documento, carimbo) => salvarPessoa(documento, 'carla', { nome: 'Carla Souza' }, carimbo));
      if (trava) await trava.presa;
      const segunda = estado.editar((documento, carimbo) => salvarPessoa(documento, 'ana', { nome: 'Ana Lima' }, carimbo));
      trava?.soltar();
      await Promise.all([primeira, segunda]);
      clearTimeout(estado.temporizador);
      for (const documento of [estado.documento, await estado.armazem.ler('documento')]) {
        assert.deepEqual([documento.pessoas.carla.nome, documento.pessoas.ana.nome], ['Carla Souza', 'Ana Lima'], caso);
      }
    }
  }
});

test('estado: uma mudança que falha não trava a fila das seguintes', async () => {
  // A edição que lança devolve o erro a quem a pediu; a seguinte roda sobre a cópia de antes.
  // Controle negativo: a vez da próxima ser a promessa da que falhou, e não uma que nunca falha.
  const armazem = new ArmazemNaMemoria();
  await armazem.gravar('documento', escalaDeTres());
  const bruno = await aparelho(criarGitHubFalso(), { armazem, relogio });
  const [falha, segue] = await Promise.allSettled([
    bruno.editar(() => { throw new TypeError('edição com defeito'); }),
    bruno.editar((documento, carimbo) => salvarPessoa(documento, 'carla', { nome: 'Carla Souza' }, carimbo)),
  ]);
  assert.equal(falha.status, 'rejected');
  assert.ok(falha.reason instanceof TypeError, 'o erro volta a quem pediu a edição');
  assert.equal(segue.status, 'fulfilled', 'a seguinte roda');
  assert.equal(bruno.documento.pessoas.carla.nome, 'Carla Souza');
  assert.equal((await armazem.ler('documento')).pessoas.carla.nome, 'Carla Souza');
});

test('estado: uma edição feita enquanto a rodada guarda o resultado parte do resultado', async () => {
  // O PUT da decisão já foi aceito, e a gravação final dela está presa no armazém quando a edição chega.
  // Controle negativo: guardar o resultado fora da fila deixa a edição partir da cópia de antes da
  // rodada; ao terminar, ela tira a decisão da cópia local até a próxima sincronia.
  const github = criarGitHubFalso();
  const [ana] = await escalaLigada(github, escalaDeTres(), 1);
  const lento = new ArmazemLento();
  const bruno = await entraNaEscala(github, ana, { armazem: lento });
  const { presa, soltar } = lento.segurar('documento');
  const decisao = bruno.decidir(aceitarTroca('bruno'));
  await presa;
  const edicao = bruno.editar((documento, carimbo) => salvarPessoa(documento, 'carla', { nome: 'Carla Souza' }, carimbo));
  soltar();
  assert.deepEqual(await decisao, { feito: true, motivo: null });
  await edicao;
  for (const [onde, documento] of [['na memória', bruno.documento], ['no armazém', await lento.ler('documento')]]) {
    assert.equal(documento.pedidos.troca.estado, 'aceito', `a decisão fica ${onde}`);
    assert.deepEqual(daTroca(documento), ['bruno', 'ana'], `os dias da decisão ficam ${onde}`);
    assert.equal(documento.pessoas.carla.nome, 'Carla Souza', `e a edição também ${onde}`);
  }
  assert.equal(bruno.sincronia.pendente, true, 'a edição fica pendente');

  await bruno.sincronizarAgora();
  const lá = await remoto(github, bruno);
  assert.deepEqual([lá.pedidos.troca.estado, lá.pessoas.carla.nome], ['aceito', 'Carla Souza']);
  assert.equal(mesmoConteudo(bruno.documento, lá), true);
});

test('estado: a edição feita durante a rodada sobe logo depois dela, sem esperar a pausa das edições', async () => {
  // Ela já esperou a rodada inteira: a rodada que a leva sai assim que esta termina.
  // Controle negativo: sem pedir outra rodada ao guardar a mescla, a edição só sobe quando a
  // pausa dela (ESPERA_DEPOIS_DE_EDITAR) vence.
  const github = criarGitHubFalso();
  const a = await aparelho(github);
  await a.conectar(conexaoDo(github), APP);
  await a.editar((documento, carimbo) => salvarPessoa(documento, 'bruno', { nome: 'Bruno' }, carimbo));
  github.antesDaProximaGravacao(() => {
    a.editar((documento, carimbo) => salvarPessoa(documento, 'ana', { nome: 'Ana' }, carimbo));
  });
  await a.sincronizarAgora();
  assert.equal(a.sincronia.pendente, true, 'a edição do meio ficou pendente');
  assert.equal(await ate(() => !a.sincronia.pendente, ESPERA_DEPOIS_DE_EDITAR / 2), true, 'e subiu antes da pausa das edições');
  assert.equal((await remoto(github, a)).pessoas.ana.nome, 'Ana');
});

// --- A conexão trocada no meio: nada da escala abandonada fica ---

test('estado: sair no meio da decisão não traz a escala abandonada de volta', async () => {
  // A pessoa sai entre a leitura e o PUT: a decisão sobe para a escala de antes, e neste aparelho nada dela volta.
  // Controle negativo: guardar o resultado da rodada sem conferir a conexão traz de volta as
  // pessoas, o documento e a sincronia, na memória e no armazém.
  const github = criarGitHubFalso();
  const [ana, bruno] = await escalaLigada(github, escalaDeTres(), 2);
  let saida;
  github.antesDaProximaGravacao(() => { saida = bruno.sair(); });
  assert.deepEqual(await bruno.decidir(aceitarTroca('bruno')), { feito: true, motivo: null });
  await saida;
  confereQueSaiu(bruno, 'depois da decisão');
  assert.equal((await remoto(github, ana)).pedidos.troca.estado, 'aceito', 'a decisão subiu para a escala de antes');
});

test('estado: sair durante a gravação final da decisão não deixa nada da escala', async () => {
  // O PUT foi aceito, e a gravação do resultado está presa no armazém quando a pessoa sai.
  // Controle negativo: sair fora da fila apaga o armazém enquanto a rodada ainda grava, e a
  // sincronia da escala abandonada fica guardada depois do apagar.
  const github = criarGitHubFalso();
  const [ana] = await escalaLigada(github, escalaDeTres(), 1);
  const lento = new ArmazemLento();
  const bruno = await entraNaEscala(github, ana, { armazem: lento });
  const { presa, soltar } = lento.segurar('documento');
  const decisao = bruno.decidir(aceitarTroca('bruno'));
  await presa;
  const saida = bruno.sair();
  soltar();
  assert.deepEqual(await decisao, { feito: true, motivo: null });
  await saida;
  confereQueSaiu(bruno, 'depois de sair');
});

test('estado: sair no meio de uma rodada comum não deixa nada da escala, nem o erro da rodada', async () => {
  // A pessoa sai entre a leitura e o PUT, e a rodada termina aceita ou sem rede. No último caso,
  // o armazém é lento e ainda está apagando quando o erro da rodada chega.
  // Controle negativo: a rodada comum guardar o resultado, ou o erro, sem conferir a conexão; ou
  // guardar o erro fora da fila, que confere a conexão antes de quem sai terminar e grava depois do apagar.
  for (const [falha, lento] of [[false, false], [true, false], [true, true]]) {
    const caso = `rodada ${falha ? 'sem rede' : 'aceita'}, armazém ${lento ? 'lento' : 'rápido'}`;
    const github = criarGitHubFalso();
    const [ana] = await escalaLigada(github, escalaDeTres(), 1);
    const armazem = lento ? new ArmazemLento() : new ArmazemNaMemoria();
    const bruno = await entraNaEscala(github, ana, { armazem });
    await bruno.editar((documento, carimbo) => salvarPessoa(documento, 'carla', { nome: 'Carla Souza' }, carimbo));
    let saida;
    github.antesDaProximaGravacao(() => {
      // O apagar fica preso até a rodada ter recebido o erro: as promessas resolvem antes do temporizador.
      const trava = lento ? armazem.segurar('conexao') : null;
      saida = bruno.sair();
      if (trava) setTimeout(trava.soltar, 0);
      if (falha) throw new TypeError('Failed to fetch');
    });
    await bruno.sincronizarAgora();
    await saida;
    confereQueSaiu(bruno, caso);
  }
});

test('estado: uma edição pedida enquanto outra escala entra não mistura as duas escalas', async () => {
  // A cópia da escala nova está sendo guardada quando a edição chega: ela espera e parte da cópia nova.
  // Controle negativo: adotar a escala nova fora da fila deixa a edição partir da cópia da escala
  // de antes e, terminando por último, pô-la no lugar da nova, já com a conexão da nova: a
  // próxima rodada subiria a escala de antes para o arquivo da nova.
  const github = criarGitHubFalso();
  const [ana] = await escalaLigada(github, escalaDeTres(), 1);
  const zeca = await aparelho(github);
  await zeca.editar((documento, carimbo) => salvarPessoa(documento, 'zeca', { nome: 'Zeca' }, carimbo));
  await zeca.conectar(conexaoDo(github, 'outra.json'), APP);

  const lento = new ArmazemLento();
  const bruno = await entraNaEscala(github, ana, { armazem: lento });
  const { presa, soltar } = lento.segurar('documento');
  const entrada = bruno.entrarComConvite({ ...zeca.conexao });
  await presa;
  const edicao = bruno.editar((documento, carimbo) => salvarPessoa(documento, 'carla', { nome: 'Carla Souza' }, carimbo));
  soltar();
  await Promise.all([entrada, edicao]);
  clearTimeout(bruno.temporizador);
  assert.equal(bruno.conexao.caminho, 'outra.json');
  for (const [onde, documento] of [['na memória', bruno.documento], ['no armazém', await lento.ler('documento')]]) {
    assert.equal(documento.pessoas.zeca?.nome, 'Zeca', `${onde}, a escala nova`);
    assert.equal(documento.pessoas.ana, undefined, `${onde}, nada da escala de antes`);
  }
});

// --- As decisões: paradas, carimbos, efetivação antes da transformação e a fila delas ---

test('estado: decidir nas paradas da sincronia devolve o motivo e não grava nada', async () => {
  // Chave errada e envelope inválido são ErroDeCifra; formato mais novo é ErroDeFormato. Em
  // todos, a rodada para antes de a decisão rodar.
  // Controle negativo: sem traduzir as paradas em motivo, decidir lança em vez de devolver.
  const paradas = [
    ['chave errada', 'ErroDeCifra', async () => JSON.stringify(await cifrar(gerarChave(), escalaDeTres()))],
    ['envelope inválido', 'ErroDeCifra', async () => 'isto não é um envelope'],
    ['formato mais novo', 'ErroDeFormato', async (chave) => JSON.stringify(await cifrar(chave, { ...escalaDeTres(), formato: FORMATO + 1 }))],
  ];
  for (const [nome, motivo, arquivo] of paradas) {
    const github = criarGitHubFalso();
    const [, bruno] = await escalaLigada(github, escalaDeTres(), 2);
    github.gravarDireto(CAMINHO, await arquivo(deBase64Url(bruno.conexao.chave)));
    const conteudo = github.arquivos.get(CAMINHO).conteudo;
    const gravacoes = puts(github);
    const antes = retrato(bruno);
    const avisos = avisosDe(bruno);
    let chamadas = 0;
    const contada = (documento, carimbo, agora) => {
      chamadas += 1;
      return aceitarTroca('bruno')(documento, carimbo, agora);
    };
    assert.deepEqual(await bruno.decidir(contada), { feito: false, motivo }, nome);
    assert.equal(chamadas, 0, `${nome}: a decisão nem roda`);
    assert.deepEqual(retrato(bruno), antes, `${nome}: nada muda neste aparelho`);
    assert.equal(puts(github), gravacoes, `${nome}: nenhuma gravação`);
    assert.equal(github.arquivos.get(CAMINHO).conteudo, conteudo, `${nome}: o arquivo fica como estava`);
    assert.deepEqual(avisos, [], `${nome}: nenhuma tela é avisada`);
  }
});

test('estado: o carimbo de uma decisão vence tudo o que a leitura trouxe, mesmo com o relógio atrasado', async () => {
  // O aceite da Carla chegou ao GitHub de um aparelho com o relógio adiantado (t enorme); o
  // relógio do Bruno marca o ano 2000. O aceite dele é o último que faltava, e a mesma rodada efetiva.
  // Controle negativo: tirar o carimbo da cópia local, e não do documento recém-mesclado, na
  // transformação (o aceite fica abaixo do da Carla) ou na efetivação depois dela (a proposta
  // efetiva fica abaixo do aceite que a completou).
  const FUTURO = 5_000_000_000_000;
  const github = criarGitHubFalso();
  const [ana] = await escalaLigada(github, escalaDeTres(), 1);
  const bruno = await entraNaEscala(github, ana, { relogio: () => new Date(2000, 0, 1) });
  const comCarla = aceitarProposta(await remoto(github, ana), JAN, 'carla', AGORA, { t: FUTURO, por: 'cel-carla' }).documento;
  github.gravarDireto(CAMINHO, JSON.stringify(await cifrar(deBase64Url(ana.conexao.chave), comCarla)));

  assert.deepEqual(await bruno.decidir(aceitarJaneiro('bruno')), { feito: true, motivo: null });
  const lá = await remoto(github, bruno);
  const aceite = lá.aceites[`${JAN}/bruno`];
  const proposta = lá.propostas[JAN];
  assert.ok(aceite.t > FUTURO, `o aceite (${aceite.t}) vence o da Carla (${FUTURO})`);
  assert.equal(proposta.estado, 'efetiva');
  assert.ok(proposta.t > aceite.t, `a efetivação (${proposta.t}) vem depois do aceite (${aceite.t})`);
  for (const dia of ['2027-01-04', '2027-01-05']) assert.equal(lá.dias[dia].t, proposta.t, `${dia} leva o carimbo da efetivação`);
});

test('estado: uma proposta pronta passa a valer antes da decisão, e o pedido de um dia dela é recusado', async () => {
  // Todos aceitaram janeiro, mas a proposta ainda está pendente no GitHub (nenhuma rodada a
  // efetivou). O pedido p2 da Ana dá ao Bruno o 04/01, que a proposta já passa para ele.
  // Controle negativo: sem efetivar ANTES da transformação, o aceite do pedido muda o 04 e o 02,
  // e a proposta aceita por todos fica presa como desatualizada.
  let documento = escalaDeTres();
  documento = aceitarProposta(documento, JAN, 'bruno', AGORA, { t: 10, por: 'b' }).documento;
  documento = aceitarProposta(documento, JAN, 'carla', AGORA, { t: 11, por: 'c' }).documento;
  const p2 = { de: 'ana', para: 'bruno', entrega: ['2027-01-04'], recebe: ['2027-01-02'], estado: 'pendente', t: 12, por: 'a' };
  documento = { ...documento, pedidos: { ...documento.pedidos, p2 } };
  const github = criarGitHubFalso();
  const [, bruno] = await escalaLigada(github, documento, 2);
  assert.equal((await remoto(github, bruno)).propostas[JAN].estado, 'pendente');

  const resultado = await bruno.decidir((atual, carimbo, agora) => aceitarPedido(atual, 'p2', 'bruno', agora, carimbo));
  assert.equal(resultado.feito, false, 'o 04/01 já não é da Ana');
  assert.equal(typeof resultado.motivo, 'string');

  await bruno.sincronizarAgora();
  const lá = await remoto(github, bruno);
  assert.equal(lá.propostas[JAN].estado, 'efetiva', 'a proposta não fica presa');
  assert.deepEqual(deJaneiro(lá), ['bruno', 'ana']);
  assert.equal(lá.dias['2027-01-02'].p, 'bruno', 'o pedido não mexeu no 02');
  assert.equal(lá.pedidos.p2.estado, 'pendente');
});

test('estado: três decisões ao mesmo tempo, com GitHub, sobem uma de cada vez', async () => {
  // Cada uma espera a rodada que está no ar, e confere de novo ao acordar: nenhuma disputa o sha com outra.
  // Controle negativo: esperar uma vez só (if no lugar de while) põe duas no ar juntas, e uma leva o 409.
  const github = criarGitHubFalso();
  const [, bruno] = await escalaLigada(github, escalaDeTres(), 2);
  const desde = github.pedidos.length;
  const resultados = await Promise.all([
    bruno.decidir(aceitarTroca('bruno')),
    bruno.decidir(aceitarJaneiro('bruno')),
    bruno.decidir(aceitarJaneiro('carla')),
  ]);
  assert.deepEqual(resultados, Array(3).fill({ feito: true, motivo: null }));
  assert.deepEqual(github.pedidos.slice(desde).map((p) => `${p.metodo} ${p.status}`), ['GET 200', 'PUT 200', 'GET 200', 'PUT 200', 'GET 200', 'PUT 200']);
  const lá = await remoto(github, bruno);
  assert.equal(lá.pedidos.troca.estado, 'aceito');
  assert.equal(lá.propostas[JAN].estado, 'efetiva', 'os dois aceites e a efetivação');
  assert.equal(mesmoConteudo(bruno.documento, lá), true);
});

test('estado: uma decisão com defeito não passa o erro para a que espera atrás dela', async () => {
  // O defeito sobe para quem pediu a primeira; a segunda espera a rodada dela e roda normalmente.
  // Controle negativo: a espera de quem chega no meio ser a própria rodada, que falha, e não uma que nunca falha.
  const github = criarGitHubFalso();
  const [, bruno] = await escalaLigada(github, escalaDeTres(), 2);
  const [primeira, segunda] = await Promise.allSettled([
    bruno.decidir(() => { throw new RangeError('defeito'); }),
    bruno.decidir(aceitarTroca('bruno')),
  ]);
  assert.equal(primeira.status, 'rejected');
  assert.ok(primeira.reason instanceof RangeError, 'o defeito sobe para quem pediu');
  assert.deepEqual(segunda, { status: 'fulfilled', value: { feito: true, motivo: null } });
  assert.equal((await remoto(github, bruno)).pedidos.troca.estado, 'aceito');
});

test('estado: a decisão aceita avisa as telas uma vez, já guardada', async () => {
  // Controle negativo: guardar a decisão sem avisar deixa a tela mostrando o pedido pendente.
  const github = criarGitHubFalso();
  const [, bruno] = await escalaLigada(github, escalaDeTres(), 2);
  const guardadoAoAvisar = [];
  bruno.addEventListener('mudou', ({ detail }) => {
    guardadoAoAvisar.push([detail, bruno.armazem.valores.get('documento')?.pedidos.troca.estado]);
  });
  assert.deepEqual(await bruno.decidir(aceitarTroca('bruno')), { feito: true, motivo: null });
  assert.deepEqual(guardadoAoAvisar, [['edicao', 'aceito']]);
});

// --- O limite de tempo das chamadas ao GitHub ---

test('estado: com o GitHub mudo, a decisão desiste no limite de tempo com sem-rede, e a seguinte roda', { timeout: 10_000 }, async () => {
  // O fetch nunca responde nem obedece ao aborto, como uma conexão que não cai nem anda.
  // Controle negativo: sem limite de tempo, a primeira decisão fica no ar para sempre, e toda
  // decisão seguinte espera atrás dela.
  const github = criarGitHubFalso();
  const [ana] = await escalaLigada(github, escalaDeTres(), 1);
  let mudo = false;
  const fetch = (url, opcoes) => (mudo ? new Promise(() => {}) : github.fetch(url, opcoes));
  const bruno = await entraNaEscala(github, ana, { fetch, tempoLimite: 50 });
  const antes = retrato(bruno);
  const avisos = avisosDe(bruno);

  mudo = true;
  assert.deepEqual(await bruno.decidir(aceitarTroca('bruno')), { feito: false, motivo: 'sem-rede' });
  assert.deepEqual(retrato(bruno), antes, 'nada muda neste aparelho');
  assert.deepEqual(avisos, []);

  mudo = false;
  assert.deepEqual(await bruno.decidir(aceitarTroca('bruno')), { feito: true, motivo: null }, 'a fila não ficou presa');
  assert.equal((await remoto(github, bruno)).pedidos.troca.estado, 'aceito');
});

test('estado: convite revogado é recusado na entrada, apaga o aparelho na sincronia sem subir edições e bloqueia decisões', async () => {
  const github = criarGitHubFalso();
  const [ana] = await escalaLigada(github, escalaDeTres(), 1);
  await ana.editar((doc, c) => registrarConvite(doc, 'cid-bruno', { pessoa: 'bruno', nome: 'Bruno', criadoEm: 100 }, c));
  await ana.sincronizarAgora();

  // Bruno entra pelo convite ativo e cria uma edição local pendente.
  const bruno = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio });
  await bruno.carregar();
  await bruno.entrarComConvite({ ...ana.conexao, id: 'cid-bruno', pessoa: 'bruno' });
  assert.equal(bruno.conexao.conviteId, 'cid-bruno');
  assert.equal(bruno.aparelho.eu, 'bruno');
  assert.equal(bruno.aparelho.euTravado, true);

  // Ana revoga o convite de Bruno e sincroniza.
  await ana.editar((doc, c) => revogarConvite(doc, 'cid-bruno', 500, c));
  await ana.sincronizarAgora();

  // Bruno tenta editar offline e sincronizar: a sincronia aborta antes do PUT e limpa o aparelho.
  await bruno.editar((doc, c) => salvarPessoa(doc, 'intruso', { nome: 'Intruso' }, c));
  const gravacoesAntes = puts(github);
  const avisos = avisosDe(bruno);
  await bruno.sincronizarAgora();

  assert.equal(puts(github), gravacoesAntes, 'aparelho revogado nunca grava no GitHub');
  assert.equal(bruno.ligada, false, 'conexão apagada');
  assert.equal(bruno.aparelho.eu, null, 'identidade limpa');
  assert.equal(bruno.aparelho.euTravado, false);
  assert.equal(Object.keys(bruno.documento.pessoas).length, 0, 'documento local apagado');
  assert.equal(avisos.includes('revogado'), true);
  assert.equal((await remoto(github, ana)).pessoas.intruso, undefined, 'edição do aparelho revogado não subiu');

  // Reabrir o link revogado é recusado sem adotar nem gravar.
  const outro = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio });
  await outro.carregar();
  await assert.rejects(() => outro.entrarComConvite({ ...ana.conexao, id: 'cid-bruno', pessoa: 'bruno' }), ErroDeConviteRevogado);
  assert.equal(outro.ligada, false);

  // Convite de uso único: terceiro aparelho (e até o mesmo aparelho após sair) não consegue reutilizar o mesmo id.
  await ana.editar((doc, c) => registrarConvite(doc, 'cid-unico', { pessoa: 'bruno', nome: 'Bruno', criadoEm: 100 }, c));
  await ana.sincronizarAgora();
  const primeiro = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio });
  await primeiro.carregar();
  await primeiro.entrarComConvite({ ...ana.conexao, id: 'cid-unico', pessoa: 'bruno' });
  assert.equal((await remoto(github, ana)).convites['cid-unico'].usadoPor, primeiro.aparelho.id);

  const segundo = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio });
  await segundo.carregar();
  await assert.rejects(() => segundo.entrarComConvite({ ...ana.conexao, id: 'cid-unico', pessoa: 'bruno' }), ErroDeConviteUsado);
  assert.equal(segundo.ligada, false);

  await primeiro.sair();
  await assert.rejects(() => primeiro.entrarComConvite({ ...ana.conexao, id: 'cid-unico', pessoa: 'bruno' }), ErroDeConviteUsado);
  assert.equal(primeiro.ligada, false);

  // Corrida simultânea pelo mesmo convite de uso único (CAS): apenas um vence.
  await ana.editar((doc, c) => registrarConvite(doc, 'cid-corrida', { nome: 'Aberto', criadoEm: 100 }, c));
  await ana.sincronizarAgora();
  const c1 = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio });
  const c2 = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio });
  await Promise.all([c1.carregar(), c2.carregar()]);
  const resultadosCorrida = await Promise.allSettled([
    c1.entrarComConvite({ ...ana.conexao, id: 'cid-corrida' }),
    c2.entrarComConvite({ ...ana.conexao, id: 'cid-corrida' }),
  ]);
  const sucessos = resultadosCorrida.filter((r) => r.status === 'fulfilled');
  const falhas = resultadosCorrida.filter((r) => r.status === 'rejected');
  assert.equal(sucessos.length, 1);
  assert.equal(falhas.length, 1);
  assert.ok(falhas[0].reason instanceof ErroDeConviteUsado);

  // Decisão em aparelho revogado também aborta sem gravar e limpa a cópia local.
  const carla = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio });
  await carla.carregar();
  await ana.editar((doc, c) => registrarConvite(doc, 'cid-carla', { pessoa: 'carla', nome: 'Carla', criadoEm: 100 }, c));
  await ana.sincronizarAgora();
  await carla.entrarComConvite({ ...ana.conexao, id: 'cid-carla', pessoa: 'carla' });
  await ana.editar((doc, c) => revogarConvite(doc, 'cid-carla', 600, c));
  await ana.sincronizarAgora();

  const decisao = await carla.decidir((doc, c, agora) => ficarComDia(doc, 'carla', '2026-12-20', agora, c));
  assert.deepEqual(decisao, { feito: false, motivo: 'ErroDeConviteRevogado' });
  assert.equal(carla.ligada, false);
});

test('estado: trocarChave revoga convites ativos e limpa conviteId da conexão atual', async () => {
  const github = criarGitHubFalso();
  const [ana] = await escalaLigada(github, escalaDeTres(), 1);
  ana.conexao = { ...ana.conexao, conviteId: 'cid-proprio' };
  await ana.editar((doc, c) => registrarConvite(doc, 'cid-1', { nome: 'Colega', criadoEm: 100 }, c));
  await ana.trocarChave();
  assert.equal(ana.documento.convites['cid-1'].revogado, true);
  assert.equal(Object.hasOwn(ana.conexao, 'conviteId'), false);
});

// Controle negativo: tirar de `editar` a volta antecipada da edição que devolve o mesmo documento. Ela gravaria,
// ficaria pendente e avisaria 'edicao' sem nada ter mudado, e quem reage a 'edicao' com outra edição que também não
// muda nada (a reconciliação das marcas de vínculo, em equipes.js) entraria num laço que não termina.
test('estado: a edição que devolve o mesmo documento não grava, não fica pendente nem avisa', async () => {
  const github = criarGitHubFalso();
  const a = await aparelho(github);
  await a.conectar(conexaoDo(github), APP);
  await a.editar((doc, c) => salvarPessoa(doc, 'ana', { nome: 'Ana' }, c));
  await a.sincronizarAgora();
  assert.equal(a.sincronia.pendente, false);
  const antes = retrato(a);
  const avisos = avisosDe(a);
  await a.editar((documento) => documento);
  assert.deepEqual(retrato(a), antes, 'o documento, a sincronia e o armazém ficam iguais');
  assert.deepEqual(avisos, []);
});

// Controles negativos: entrar destravado pelo convite "ninguém em especial", ou não levar o ninguém ao registro do uso
// (sem ele, a lista de convites e a regra de quem usa o aparelho o tomariam por um convite aberto).
test('estado: o convite "ninguém em especial" entra sem pessoa e travado, e o uso grava o ninguém no registro', async () => {
  const github = criarGitHubFalso();
  const [ana] = await escalaLigada(github, escalaDeTres(), 1);
  const armazem = new ArmazemNaMemoria();
  const visitante = new Estado({ armazem, fetch: github.fetch, relogio });
  await visitante.carregar();
  await visitante.entrarComConvite({ ...ana.conexao, id: 'cid-fora', ninguem: true });
  assert.deepEqual([visitante.aparelho.eu, visitante.aparelho.euTravado], [null, true]);
  assert.equal(visitante.documento.convites['cid-fora'].ninguem, true, 'o registro do uso leva o ninguém');
  assert.equal((await remoto(github, ana)).convites['cid-fora'].ninguem, true, 'e ele sobe');
  const deNovo = new Estado({ armazem, fetch: github.fetch, relogio });
  await deNovo.carregar();
  assert.deepEqual([deNovo.aparelho.eu, deNovo.aparelho.euTravado], [null, true], 'recarregado, continua sem pessoa e travado');
});
