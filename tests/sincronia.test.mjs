/**
 * Testes de app/js/dados/sincronia.js: ler o arquivo do GitHub, decifrar,
 * mesclar com a cópia do aparelho e gravar de volta, contra o GitHub falso.
 *
 * Os casos que mais importam são os de falha: com a chave errada, um formato
 * mais novo ou um arquivo ilegível, a sincronia PARA sem gravar nada, porque
 * gravar ali seria apagar a escala de todos com a cópia de um aparelho só.
 *
 * O `aposMesclar` (a efetivação das propostas e as decisões de estado.js) roda
 * em cada tentativa, sobre a mescla recém-lida; se ele lança, nada é gravado.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cifrar, decifrar, ErroDeCifra, gerarChave } from '../app/js/dados/cripto.js';
import { ErroDoGitHub, criarClienteGitHub } from '../app/js/dados/github.js';
import { sincronizar } from '../app/js/dados/sincronia.js';
import { diasDoMes } from '../app/js/dominio/datas.js';
import { ErroDeFormato, documentoVazio, leituraExigida, maiorCarimbo } from '../app/js/dominio/escala.js';
import { mesmoConteudo } from '../app/js/dominio/mesclagem.js';
import { aceitarProposta, efetivarPropostas, salvarProposta } from '../app/js/dominio/propostas.js';
import { criarGitHubFalso } from './apoio/github_falso.mjs';

const CAMINHO = 'escala.json';
/** Quinta, 03/12/2026, ao meio-dia: janeiro inteiro está pela frente. */
const AGORA = new Date(2026, 11, 3, 12, 0);
const JAN = '2027-01';

/** Um aparelho: a cópia local e o cliente apontando para o mesmo GitHub falso. */
function aparelho(github, chave) {
  const { dono, repo, token } = github.dados;
  return {
    cliente: criarClienteGitHub({ dono, repo, caminho: CAMINHO, token }, { fetch: github.fetch }),
    chave,
    documento: documentoVazio(),
  };
}

/** Grava um dia na cópia local, como faria a tela (sem passar pelo módulo de edição). */
function marcarDia(cel, chave, pessoa, t, por) {
  cel.documento = { ...cel.documento, dias: { ...cel.documento.dias, [chave]: { p: pessoa, t, por } } };
}

async function sincronizarAparelho(cel) {
  const resultado = await sincronizar({ documento: cel.documento, cliente: cel.cliente, chave: cel.chave });
  cel.documento = resultado.documento;
  return resultado;
}

async function escalaNoGitHub(github, chave) {
  return decifrar(chave, JSON.parse(github.arquivos.get(CAMINHO).conteudo));
}

const puts = (github) => github.pedidos.filter((p) => p.metodo === 'PUT').length;

/**
 * Janeiro em rodízio diário (Ana, Bruno, Carla), com a proposta da Ana que
 * troca o 04 e o 05 entre ela e o Bruno. A Ana conta como tendo aceitado;
 * faltam o Bruno e a Carla.
 */
function comProposta() {
  const ordem = ['ana', 'bruno', 'carla'];
  const cadastro = (nome, posicao) => ({ nome, telefone: '', foto: null, ordem: posicao, removida: false, t: 1, por: 'x' });
  const documento = {
    ...documentoVazio(),
    pessoas: { ana: cadastro('Ana', 0), bruno: cadastro('Bruno', 1), carla: cadastro('Carla', 2) },
    dias: Object.fromEntries(diasDoMes(JAN).map((dia, indice) => [dia, { p: ordem[indice % 3], t: 1, por: 'x' }])),
  };
  const aceita = Object.fromEntries(diasDoMes(JAN).map((dia) => [dia, documento.dias[dia].p]));
  return salvarProposta(documento, JAN, { ...aceita, '2027-01-04': 'bruno', '2027-01-05': 'ana' }, 'ana', AGORA, { t: 2, por: 'cel-ana' });
}

test('sincronia: a primeira sincronia cria o arquivo cifrado', async () => {
  const github = criarGitHubFalso();
  const a = aparelho(github, gerarChave());
  marcarDia(a, '2026-12-01', 'ana', 10, 'cel-a');
  const resultado = await sincronizarAparelho(a);
  assert.equal(resultado.enviado, true);
  assert.equal(resultado.recebido, false);
  assert.match(resultado.sha, /^[0-9a-f]{40}$/);
  assert.equal(github.arquivos.get(CAMINHO).conteudo.includes('ana'), false, 'no GitHub só há cifra');
  assert.equal(mesmoConteudo(await escalaNoGitHub(github, a.chave), a.documento), true);
});

test('sincronia: o arquivo gravado é do formato 10 e exige só a leitura 1, a do widget 0.1.1', async () => {
  const github = criarGitHubFalso();
  const a = aparelho(github, gerarChave());
  marcarDia(a, '2026-12-01', 'ana', 10, 'cel-a');
  await sincronizarAparelho(a);
  assert.equal(JSON.parse(github.arquivos.get(CAMINHO).conteudo).formato, 1, 'o envelope da cifra não muda');
  const remoto = await escalaNoGitHub(github, a.chave);
  assert.equal(remoto.formato, 10);
  assert.equal(remoto.leitura, 1);
  // A regra que o widget aplica (Escala.java repete leituraExigida): o widget
  // 0.1.1 lê o que exige a leitura 1. O widget 0.1.0, sem essa regra, recusa.
  assert.equal(leituraExigida(remoto), 1, 'o widget 0.1.1 lê este arquivo');
});

test('sincronia: um aparelho novo recebe a escala sem regravar', async () => {
  const github = criarGitHubFalso();
  const chave = gerarChave();
  const a = aparelho(github, chave);
  marcarDia(a, '2026-12-01', 'ana', 10, 'cel-a');
  await sincronizarAparelho(a);

  const b = aparelho(github, chave);
  const antes = puts(github);
  const resultado = await sincronizarAparelho(b);
  assert.equal(resultado.recebido, true);
  assert.equal(resultado.enviado, false);
  assert.equal(puts(github), antes, 'nada mudou: nada a gravar');
  assert.equal(b.documento.dias['2026-12-01'].p, 'ana');
});

test('sincronia: dois aparelhos que editam dias diferentes convergem', async () => {
  const github = criarGitHubFalso();
  const chave = gerarChave();
  const [a, b] = [aparelho(github, chave), aparelho(github, chave)];
  await sincronizarAparelho(a);
  await sincronizarAparelho(b);

  marcarDia(a, '2026-12-01', 'ana', 20, 'cel-a');
  marcarDia(b, '2026-12-02', 'bruno', 21, 'cel-b');
  await sincronizarAparelho(a);
  await sincronizarAparelho(b);
  await sincronizarAparelho(a);

  assert.equal(mesmoConteudo(a.documento, b.documento), true);
  assert.deepEqual([a.documento.dias['2026-12-01'].p, a.documento.dias['2026-12-02'].p], ['ana', 'bruno']);
  assert.equal(mesmoConteudo(await escalaNoGitHub(github, chave), a.documento), true);
});

test('sincronia: uma gravação de outro aparelho no meio faz ler de novo, sem perder nenhuma das duas', async () => {
  const github = criarGitHubFalso();
  const chave = gerarChave();
  const [a, b] = [aparelho(github, chave), aparelho(github, chave)];
  await sincronizarAparelho(a);

  marcarDia(a, '2026-12-01', 'ana', 30, 'cel-a');
  marcarDia(b, '2026-12-02', 'bruno', 31, 'cel-b');
  // B grava entre a leitura e a gravação de A.
  const envelopeDeB = await cifrar(chave, { ...b.documento });
  github.antesDaProximaGravacao(() => github.gravarDireto(CAMINHO, JSON.stringify(envelopeDeB)));

  const resultado = await sincronizarAparelho(a);
  assert.equal(resultado.enviado, true);
  const remoto = await escalaNoGitHub(github, chave);
  assert.deepEqual([remoto.dias['2026-12-01']?.p, remoto.dias['2026-12-02']?.p], ['ana', 'bruno']);
});

test('sincronia: conflito que não passa depois das tentativas vira erro', async () => {
  const github = criarGitHubFalso();
  const chave = gerarChave();
  const a = aparelho(github, chave);
  await sincronizarAparelho(a);
  marcarDia(a, '2026-12-01', 'ana', 40, 'cel-a');
  // Toda gravação encontra um arquivo que outro aparelho acabou de mudar (os
  // espaços no fim tornam cada versão diferente da anterior).
  let contador = 0;
  const original = github.fetch;
  const cliente = criarClienteGitHub({ ...github.dados, caminho: CAMINHO }, {
    fetch: async (url, opcoes) => {
      if ((opcoes?.method ?? 'GET') === 'PUT') github.gravarDireto(CAMINHO, JSON.stringify(await cifrar(chave, documentoVazio())) + ' '.repeat(++contador));
      return original(url, opcoes);
    },
  });
  await assert.rejects(
    sincronizar({ documento: a.documento, cliente, chave, tentativas: 3 }),
    (erro) => erro instanceof ErroDoGitHub && erro.tipo === 'conflito',
  );
});

test('sincronia: o aposMesclar roda em toda tentativa: um aceite gravado no meio faz a proposta sair efetiva', async () => {
  // O aceite do Bruno está neste aparelho; o da Carla chega ao GitHub por
  // outro aparelho entre a leitura e o PUT. Só a mescla da segunda tentativa
  // tem os dois, e é sobre ela que a efetivação tem de rodar.
  // Controle negativo: aplicar o aposMesclar uma vez só, antes do laço de
  // tentativas, grava a proposta ainda pendente.
  const github = criarGitHubFalso();
  const chave = gerarChave();
  const base = comProposta();
  github.gravarDireto(CAMINHO, JSON.stringify(await cifrar(chave, base)));
  const comCarla = aceitarProposta(base, JAN, 'carla', AGORA, { t: 3, por: 'cel-carla' }).documento;
  const envelopeDaCarla = JSON.stringify(await cifrar(chave, comCarla));
  github.antesDaProximaGravacao(() => github.gravarDireto(CAMINHO, envelopeDaCarla));

  const a = aparelho(github, chave);
  a.documento = aceitarProposta(base, JAN, 'bruno', AGORA, { t: 3, por: 'cel-bruno' }).documento;
  const efetivar = (mesclado) => efetivarPropostas(mesclado, AGORA, { t: maiorCarimbo(mesclado) + 1, por: 'cel-bruno' });
  const resultado = await sincronizar({ documento: a.documento, cliente: a.cliente, chave, aposMesclar: efetivar });

  assert.equal(github.pedidos.filter((p) => p.status === 409).length, 1, 'a primeira gravação levou o 409');
  const remoto = await escalaNoGitHub(github, chave);
  assert.equal(remoto.propostas[JAN].estado, 'efetiva');
  assert.deepEqual([remoto.dias['2027-01-04'].p, remoto.dias['2027-01-05'].p], ['bruno', 'ana']);
  assert.deepEqual(Object.keys(remoto.aceites).sort(), ['2027-01/ana', '2027-01/bruno', '2027-01/carla']);
  assert.equal(mesmoConteudo(resultado.documento, remoto), true, 'o que volta é o que foi gravado');
});

test('sincronia: um aposMesclar que lança para a rodada sem gravar, e o erro sobe', async () => {
  // É assim que uma decisão recusada desiste da rodada (estado.decidir).
  // Controle negativo: seguir com a mescla quando o aposMesclar lança grava.
  const github = criarGitHubFalso();
  const a = aparelho(github, gerarChave());
  marcarDia(a, '2026-12-01', 'ana', 10, 'cel-a');
  class Recusa extends Error {}
  await assert.rejects(
    sincronizar({ documento: a.documento, cliente: a.cliente, chave: a.chave, aposMesclar: () => { throw new Recusa('recusada'); } }),
    Recusa,
  );
  assert.equal(puts(github), 0);
});

test('sincronia: com a chave errada, para sem gravar nada', async () => {
  const github = criarGitHubFalso();
  const a = aparelho(github, gerarChave());
  marcarDia(a, '2026-12-01', 'ana', 10, 'cel-a');
  await sincronizarAparelho(a);
  const original = github.arquivos.get(CAMINHO).conteudo;

  const intruso = aparelho(github, gerarChave());
  marcarDia(intruso, '2026-12-01', 'bruno', 99, 'cel-x');
  const antes = puts(github);
  await assert.rejects(sincronizarAparelho(intruso), ErroDeCifra);
  assert.equal(puts(github), antes);
  assert.equal(github.arquivos.get(CAMINHO).conteudo, original);
});

test('sincronia: escala gravada por uma versão mais nova não é regravada', async () => {
  const github = criarGitHubFalso();
  const chave = gerarChave();
  github.gravarDireto(CAMINHO, JSON.stringify(await cifrar(chave, { ...documentoVazio(), formato: 99 })));
  const a = aparelho(github, chave);
  marcarDia(a, '2026-12-01', 'ana', 10, 'cel-a');
  await assert.rejects(sincronizarAparelho(a), ErroDeFormato);
  assert.equal(puts(github), 0);
});

test('sincronia: arquivo que não é envelope para a sincronia sem gravar', async () => {
  const github = criarGitHubFalso();
  github.gravarDireto(CAMINHO, 'isto não é JSON');
  const a = aparelho(github, gerarChave());
  await assert.rejects(sincronizarAparelho(a), ErroDeCifra);
  github.gravarDireto(CAMINHO, '{"qualquer":"coisa"}');
  await assert.rejects(sincronizarAparelho(a), ErroDeCifra);
  assert.equal(puts(github), 0);
});

test('sincronia: sem rede, o erro diz rede e a cópia local fica como estava', async () => {
  const github = criarGitHubFalso();
  const a = aparelho(github, gerarChave());
  marcarDia(a, '2026-12-01', 'ana', 10, 'cel-a');
  const antes = structuredClone(a.documento);
  github.falharProxima('rede');
  await assert.rejects(sincronizarAparelho(a), (erro) => erro instanceof ErroDoGitHub && erro.tipo === 'rede');
  assert.deepEqual(a.documento, antes);
});

test('sincronia: a cópia local passa pela normalização antes de subir', async () => {
  const github = criarGitHubFalso();
  const chave = gerarChave();
  const a = aparelho(github, chave);
  a.documento = { ...documentoVazio(), lixo: 'não sobe', dias: { '2026-12-01': { p: 'ana', t: 1, por: 'a', extra: 1 } } };
  await sincronizarAparelho(a);
  const remoto = await escalaNoGitHub(github, chave);
  assert.equal('lixo' in remoto, false);
  assert.deepEqual(remoto.dias['2026-12-01'], { p: 'ana', t: 1, por: 'a' });
});
