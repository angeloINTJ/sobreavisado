/**
 * Testes de app/js/dominio/mesclagem.js: juntar duas cópias da escala.
 *
 * A garantia que importa é que a ordem em que as cópias se encontram não
 * muda o resultado (comutativa, associativa, idempotente): os três celulares
 * sincronizam em qualquer ordem e terminam com a mesma escala. Além dos
 * casos escritos à mão, um gerador com semente fixa sorteia cópias com
 * conflitos e empates e confere as três propriedades.
 *
 * Nos pedidos o estado vem antes do carimbo (venceNoPedido): o sorteio cobre
 * os quatro estados, para a ordem dos pedidos também ser posta à prova. Os
 * feriados (formato 3) vão pelo carimbo, e o sorteio os liga, desliga e põe
 * diferentes nas duas cópias. Os acessos e os vínculos (formato 8), as
 * descrições dos convites (formato 9) e as identidades (formato 10) também vão
 * pelo carimbo, e o sorteio os põe diferentes nas duas cópias.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { documentoVazio, normalizarDocumento } from '../app/js/dominio/escala.js';
import { canonico, mesclar, mesmoConteudo, venceNoConvite, venceNoPedido } from '../app/js/dominio/mesclagem.js';
import { sorteador } from './apoio/sorteio.mjs';

const pessoa = (nome, t, por, extra = {}) => ({ nome, telefone: '', foto: null, ordem: 0, removida: false, t, por, ...extra });
const pedido = (estado, t, por) => ({ de: 'ana', para: 'bruno', entrega: ['2026-12-01'], recebe: ['2026-12-03'], estado, t, por });

/** Um documento do formato atual com as partes dadas; o resto, vazio. */
function doc(partes = {}) {
  return { ...documentoVazio(), ...partes };
}

test('mesclagem: dias diferentes se somam', () => {
  const a = doc({ dias: { '2026-12-01': { p: 'ana', t: 5, por: 'a' } } });
  const b = doc({ dias: { '2026-12-02': { p: 'bruno', t: 3, por: 'b' } } });
  assert.deepEqual(mesclar(a, b).dias, {
    '2026-12-01': { p: 'ana', t: 5, por: 'a' },
    '2026-12-02': { p: 'bruno', t: 3, por: 'b' },
  });
});

test('mesclagem: no mesmo dia vale o carimbo maior', () => {
  const a = doc({ dias: { '2026-12-01': { p: 'ana', t: 5, por: 'a' } } });
  const b = doc({ dias: { '2026-12-01': { p: 'bruno', t: 7, por: 'b' } } });
  assert.equal(mesclar(a, b).dias['2026-12-01'].p, 'bruno');
  assert.equal(mesclar(b, a).dias['2026-12-01'].p, 'bruno');
});

test('mesclagem: empate no carimbo desempata pelo aparelho', () => {
  // O aparelho "bbb" vence "aaa" mesmo com o conteúdo "zeca" vindo depois de
  // "ana": o desempate é pelo aparelho, não pelo conteúdo.
  const a = doc({ dias: { '2026-12-01': { p: 'zeca', t: 5, por: 'aaa' } } });
  const b = doc({ dias: { '2026-12-01': { p: 'ana', t: 5, por: 'bbb' } } });
  assert.equal(mesclar(a, b).dias['2026-12-01'].p, 'ana');
  assert.equal(mesclar(b, a).dias['2026-12-01'].p, 'ana');
});

test('mesclagem: "ninguém" mais novo vence uma pessoa mais velha', () => {
  const a = doc({ dias: { '2026-12-01': { p: 'ana', t: 5, por: 'a' } } });
  const b = doc({ dias: { '2026-12-01': { p: null, t: 6, por: 'b' } } });
  assert.equal(mesclar(a, b).dias['2026-12-01'].p, null);
});

test('mesclagem: a remoção de uma pessoa não é desfeita por uma cópia velha', () => {
  const a = doc({ pessoas: { ana: pessoa('Ana', 9, 'a', { removida: true }) } });
  const b = doc({ pessoas: { ana: pessoa('Ana', 5, 'b') } });
  assert.equal(mesclar(a, b).pessoas.ana.removida, true);
  assert.equal(mesclar(b, a).pessoas.ana.removida, true);
});

test('mesclagem: os ajustes ficam com o mais novo, e null perde', () => {
  const ajustesVelhos = { horaPassagem: '08:00', primeiroDia: 1, t: 2, por: 'a' };
  const ajustesNovos = { horaPassagem: '07:00', primeiroDia: 1, t: 3, por: 'b' };
  assert.deepEqual(mesclar(doc({ ajustes: ajustesVelhos }), doc({ ajustes: ajustesNovos })).ajustes, ajustesNovos);
  assert.deepEqual(mesclar(doc({ ajustes: ajustesVelhos }), doc()).ajustes, ajustesVelhos);
  assert.deepEqual(mesclar(doc(), doc()).ajustes, null);
});

test('mesclagem: não altera as cópias recebidas', () => {
  const a = doc({ dias: { '2026-12-01': { p: 'ana', t: 5, por: 'a' } } });
  const b = doc({ dias: { '2026-12-01': { p: 'bruno', t: 7, por: 'b' } } });
  const [antesA, antesB] = [structuredClone(a), structuredClone(b)];
  const resultado = mesclar(a, b);
  resultado.dias['2026-12-01'].p = 'mexido';
  assert.deepEqual(a, antesA);
  assert.deepEqual(b, antesB);
});

test('mesclagem: documento vazio é o elemento neutro', () => {
  const a = doc({ pessoas: { ana: pessoa('Ana', 1, 'a') }, dias: { '2026-12-01': { p: 'ana', t: 5, por: 'a' } } });
  assert.deepEqual(mesclar(a, documentoVazio()), a);
  assert.deepEqual(mesclar(documentoVazio(), a), a);
});

test('mesclagem: formato e leitura saem como o maior dos dois', () => {
  const resultado = mesclar({ ...doc(), formato: 2, leitura: 1 }, { ...doc(), formato: 1, leitura: 2 });
  assert.equal(resultado.formato, 2);
  assert.equal(resultado.leitura, 2);
});

test('mesclagem: no pedido o estado vem antes do carimbo', () => {
  // pendente < recusado = cancelado < aceito; o perdedor de cada par tem o carimbo maior.
  assert.equal(venceNoPedido(pedido('aceito', 1, 'a'), pedido('cancelado', 9, 'b')), true);
  assert.equal(venceNoPedido(pedido('aceito', 1, 'a'), pedido('recusado', 9, 'b')), true);
  assert.equal(venceNoPedido(pedido('recusado', 1, 'a'), pedido('pendente', 9, 'b')), true);
  assert.equal(venceNoPedido(pedido('cancelado', 1, 'a'), pedido('pendente', 9, 'b')), true);
  assert.equal(venceNoPedido(pedido('pendente', 9, 'b'), pedido('cancelado', 1, 'a')), false);
  // Recusado e cancelado têm o mesmo posto: entre eles, vale o carimbo.
  assert.equal(venceNoPedido(pedido('recusado', 9, 'a'), pedido('cancelado', 1, 'b')), true);
  assert.equal(venceNoPedido(pedido('cancelado', 9, 'a'), pedido('recusado', 1, 'b')), true);
  // No mesmo estado, vale o carimbo, como em vence.
  assert.equal(venceNoPedido(pedido('pendente', 2, 'a'), pedido('pendente', 1, 'b')), true);
});

test('mesclagem: pedido aceito vence o cancelado, mesmo com carimbo menor', () => {
  // Bruno aceitou (e com isso a escala aceita já mudou); Ana cancelou depois,
  // num celular que ainda não tinha visto o aceite.
  const a = doc({ pedidos: { p1: pedido('aceito', 5, 'cel-b') } });
  const b = doc({ pedidos: { p1: pedido('cancelado', 9, 'cel-a') } });
  assert.equal(mesclar(a, b).pedidos.p1.estado, 'aceito');
  assert.equal(mesclar(b, a).pedidos.p1.estado, 'aceito');
});

test('mesclagem: aceites de duas pessoas no mesmo mês ficam os dois', () => {
  const daAna = { dias: ['2027-02-01'], t: 5, por: 'cel-a' };
  const doBruno = { dias: ['2027-02-02'], t: 7, por: 'cel-b' };
  const a = doc({ aceites: { '2027-02/ana': daAna } });
  const b = doc({ aceites: { '2027-02/bruno': doBruno } });
  const esperado = { '2027-02/ana': daAna, '2027-02/bruno': doBruno };
  assert.deepEqual(mesclar(a, b).aceites, esperado);
  assert.deepEqual(mesclar(b, a).aceites, esperado);
});

test('mesclagem: ausência removida não volta com uma cópia velha', () => {
  const ferias = { pessoa: 'ana', inicio: '2026-12-20', fim: '2027-01-05', tipo: 'ferias', removida: false, t: 5, por: 'cel-a' };
  const a = doc({ ausencias: { f1: { ...ferias, removida: true, t: 9 } } });
  const b = doc({ ausencias: { f1: ferias } });
  assert.equal(mesclar(a, b).ausencias.f1.removida, true);
  assert.equal(mesclar(b, a).ausencias.f1.removida, true);
});

test('mesclagem: no feriado vale o carimbo, e o religado mais novo vence o desligado', () => {
  // Ao contrário do pedido, o feriado não tem estado que só anda para a frente: desligar e religar são edições
  // do mesmo registro, e vale a mais nova, nos dois sentidos.
  const natal = (ativo, t, por) => ({ nome: 'Natal', ativo, t, por });
  const desligado = [natal(true, 5, 'a'), natal(false, 9, 'b')];
  const religado = [natal(false, 9, 'b'), natal(true, 12, 'a')];
  for (const [velho, novo] of [desligado, religado]) {
    const a = doc({ feriados: { '2026-12-25': velho } });
    const b = doc({ feriados: { '2026-12-25': novo } });
    assert.deepEqual(mesclar(a, b).feriados, { '2026-12-25': novo }, `ativo: ${novo.ativo}`);
    assert.deepEqual(mesclar(b, a).feriados, { '2026-12-25': novo }, `ativo: ${novo.ativo}, na outra ordem`);
  }
});

test('mesclagem: canonico ignora a ordem das chaves', () => {
  assert.equal(canonico({ b: 1, a: { d: 2, c: [3, { f: 4, e: 5 }] } }), canonico({ a: { c: [3, { e: 5, f: 4 }], d: 2 }, b: 1 }));
  assert.equal(mesmoConteudo({ x: 1, y: 2 }, { y: 2, x: 1 }), true);
  assert.equal(mesmoConteudo({ x: 1 }, { x: 2 }), false);
});

const ESTADOS_DO_PEDIDO = ['pendente', 'aceito', 'recusado', 'cancelado'];

/** Fevereiro de 2027 inteiro, com a pessoa que `quem` escolher para cada dia (1 a 28). */
function fevereiro(quem) {
  return Object.fromEntries(Array.from({ length: 28 }, (_, indice) => [`2027-02-${String(indice + 1).padStart(2, '0')}`, quem(indice + 1)]));
}
const RODIZIO = fevereiro((dia) => ['ana', 'bruno', 'carla'][dia % 3]);
const VAGO = fevereiro(() => null);

/**
 * Uma cópia sorteada, com poucos valores possíveis para forçar conflitos e
 * empates. Os feriados saem de um gerador à parte, `sorteDosFeriados`:
 * sorteados do mesmo, eles deslocariam o sorteio de tudo o que vem depois, e
 * os casos de antes do formato 3 deixariam de sair iguais.
 */
function copiaSorteada(sorte, sorteDosFeriados, sorteDosConvites, sorteDosAcessos, sorteDasDescricoes, sorteDasIdentidades) {
  const ids = ['ana', 'bruno', 'carla'];
  const aparelhos = ['a', 'b', 'c'];
  const carimbo = () => ({ t: sorte.inteiro(4), por: sorte.escolher(aparelhos) });
  const pessoas = {};
  for (const id of ids) {
    if (sorte.inteiro(2)) {
      pessoas[id] = pessoa(sorte.escolher(['Ana', 'Bia', 'Caio']), sorte.inteiro(4), sorte.escolher(aparelhos), { removida: Boolean(sorte.inteiro(2)) });
    }
  }
  const dias = {};
  for (let dia = 1; dia <= 6; dia += 1) {
    if (sorte.inteiro(2)) {
      dias[`2026-12-0${dia}`] = { p: sorte.escolher([...ids, null]), t: sorte.inteiro(4), por: sorte.escolher(aparelhos) };
    }
  }
  const ajustes = sorte.inteiro(2)
    ? { horaPassagem: sorte.escolher(['07:00', '08:00']), primeiroDia: sorte.inteiro(2), t: sorte.inteiro(3), por: sorte.escolher(aparelhos) }
    : null;
  const pedidos = {};
  for (const id of ['p1', 'p2']) {
    if (sorte.inteiro(2)) {
      pedidos[id] = {
        de: 'ana', para: 'bruno', entrega: ['2026-12-01'], recebe: sorte.escolher([[], ['2026-12-03']]),
        estado: sorte.escolher(ESTADOS_DO_PEDIDO), ...carimbo(),
      };
    }
  }
  const propostas = {};
  if (sorte.inteiro(2)) {
    propostas['2027-02'] = {
      autor: sorte.escolher(ids), dias: { ...sorte.escolher([RODIZIO, VAGO]) }, base: { ...sorte.escolher([RODIZIO, VAGO]) },
      estado: sorte.escolher(['pendente', 'efetiva', 'descartada']), ...carimbo(),
    };
  }
  const aceites = {};
  for (const id of ids) {
    if (sorte.inteiro(2)) aceites[`2027-02/${id}`] = { dias: sorte.escolher([[], ['2027-02-01'], ['2027-02-01', '2027-02-04']]), ...carimbo() };
  }
  const ausencias = {};
  for (const id of ['f1', 'f2']) {
    if (sorte.inteiro(2)) {
      ausencias[id] = {
        pessoa: sorte.escolher(ids), inicio: '2026-12-20', fim: sorte.escolher(['2026-12-20', '2027-01-05']),
        tipo: sorte.escolher(['ferias', 'indisponivel']), removida: Boolean(sorte.inteiro(2)), ...carimbo(),
      };
    }
  }
  const feriados = {};
  for (const dia of ['2026-12-24', '2026-12-25']) {
    if (sorteDosFeriados.inteiro(2)) {
      feriados[dia] = {
        nome: sorteDosFeriados.escolher(['Natal', 'Ponto facultativo']), ativo: Boolean(sorteDosFeriados.inteiro(2)),
        t: sorteDosFeriados.inteiro(4), por: sorteDosFeriados.escolher(aparelhos),
      };
    }
  }
  const convites = {};
  for (const id of ['c1', 'c2']) {
    if (sorteDosConvites.inteiro(2)) {
      const usado = Boolean(sorteDosConvites.inteiro(2));
      const revogado = Boolean(sorteDosConvites.inteiro(2));
      convites[id] = {
        pessoa: sorteDosConvites.escolher([...ids, null]),
        nome: sorteDosConvites.escolher(['Ana', 'Convite aberto']),
        superAdmin: Boolean(sorteDosConvites.inteiro(2)),
        perms: null,
        equipesExtras: [],
        criadoEm: 100,
        usadoPor: usado ? sorteDosConvites.escolher(aparelhos) : null,
        usadoEm: usado ? 150 : null,
        revogado,
        revogadoEm: revogado ? 200 : null,
        oculto: revogado && Boolean(sorteDosConvites.inteiro(2)),
        t: sorteDosConvites.inteiro(4),
        por: sorteDosConvites.escolher(aparelhos),
      };
    }
  }
  // Os acessos e os vínculos (formato 8) saem de um gerador à parte, pelo mesmo motivo dos feriados.
  const acessos = {};
  for (const id of ['c1', 'c2']) {
    if (sorteDosAcessos.inteiro(2)) {
      acessos[id] = {
        somenteLeitura: Boolean(sorteDosAcessos.inteiro(2)),
        perms: sorteDosAcessos.escolher([[], ['widget'], ['montar', 'livre'], ['montar', 'livre', 'admin']]),
        t: sorteDosAcessos.inteiro(4),
        por: sorteDosAcessos.escolher(aparelhos),
      };
    }
  }
  const vinculos = {};
  for (const chave of ['ana/angelo/dados/predial.json', 'bruno/angelo/dados/predial.json']) {
    if (sorteDosAcessos.inteiro(2)) {
      vinculos[chave] = {
        nome: sorteDosAcessos.escolher(['Predial', 'Obras']),
        pessoa: sorteDosAcessos.escolher(['ana', 'bruno', 'outra']),
        ativo: Boolean(sorteDosAcessos.inteiro(2)),
        t: sorteDosAcessos.inteiro(4),
        por: sorteDosAcessos.escolher(aparelhos),
      };
    }
  }
  // As descrições (formato 9) também saem de um gerador à parte. Os textos já vêm limpos, como a normalização os deixa.
  const descricoes = {};
  for (const id of ['c1', 'c2']) {
    if (sorteDasDescricoes.inteiro(2)) {
      descricoes[id] = {
        texto: sorteDasDescricoes.escolher(['', 'Ana', 'Celular do Bruno']),
        t: sorteDasDescricoes.inteiro(4),
        por: sorteDasDescricoes.escolher(aparelhos),
      };
    }
  }
  // As identidades (formato 10) também saem de um gerador à parte: uma pessoa, ninguém ou qualquer pessoa.
  const identidades = {};
  for (const id of ['c1', 'c2']) {
    if (sorteDasIdentidades.inteiro(2)) {
      const [pessoa, ninguem] = sorteDasIdentidades.escolher([['ana', false], ['bruno', false], [null, true], [null, false]]);
      identidades[id] = { pessoa, ninguem, t: sorteDasIdentidades.inteiro(4), por: sorteDasIdentidades.escolher(aparelhos) };
    }
  }
  return doc({ pessoas, dias, ajustes, pedidos, propostas, aceites, ausencias, feriados, convites, acessos, vinculos, descricoes, identidades });
}

test('mesclagem: comutativa, associativa e idempotente em 300 casos sorteados', () => {
  const sorte = sorteador(20261203);
  const sorteDosFeriados = sorteador(20270101);
  const sorteDosConvites = sorteador(20270202);
  const sorteDosAcessos = sorteador(20261210);
  const sorteDasDescricoes = sorteador(20261211);
  const sorteDasIdentidades = sorteador(20261212);
  const sortear = () => copiaSorteada(sorte, sorteDosFeriados, sorteDosConvites, sorteDosAcessos, sorteDasDescricoes, sorteDasIdentidades);
  // O sorteio só põe a ordem dos pedidos à prova se o mesmo pedido aparece em
  // estados diferentes nas duas cópias, e se todos os estados aparecem; a dos
  // feriados, se o mesmo dia aparece diferente nas duas, ligado e desligado.
  const estadosVistos = new Set();
  let conflitosDeEstado = 0;
  const ativosVistos = new Set();
  let conflitosDeFeriado = 0;
  let conflitosDeAcesso = 0;
  let conflitosDeVinculo = 0;
  let conflitosDeDescricao = 0;
  let conflitosDeIdentidade = 0;
  for (let caso = 0; caso < 300; caso += 1) {
    const [a, b, c] = [sortear(), sortear(), sortear()];
    // A mesclagem recebe documentos normalizados: uma cópia com um registro que a normalização tira não diria nada
    // sobre ela.
    for (const [nome, copia] of [['a', a], ['b', b], ['c', c]]) {
      const mensagem = `a cópia ${nome} atravessa a normalização igual, caso ${caso}`;
      assert.equal(canonico(normalizarDocumento(copia)), canonico(copia), mensagem);
    }
    assert.equal(canonico(mesclar(a, b)), canonico(mesclar(b, a)), `comutativa, caso ${caso}`);
    assert.equal(canonico(mesclar(mesclar(a, b), c)), canonico(mesclar(a, mesclar(b, c))), `associativa, caso ${caso}`);
    assert.equal(canonico(mesclar(a, a)), canonico(a), `idempotente, caso ${caso}`);
    for (const [id, registro] of Object.entries(a.pedidos)) {
      estadosVistos.add(registro.estado);
      if (b.pedidos[id] && b.pedidos[id].estado !== registro.estado) conflitosDeEstado += 1;
    }
    for (const [dia, registro] of Object.entries(a.feriados)) {
      ativosVistos.add(registro.ativo);
      if (b.feriados[dia] && !mesmoConteudo(b.feriados[dia], registro)) conflitosDeFeriado += 1;
    }
    for (const [id, registro] of Object.entries(a.acessos)) {
      if (b.acessos[id] && !mesmoConteudo(b.acessos[id], registro)) conflitosDeAcesso += 1;
    }
    for (const [chave, registro] of Object.entries(a.vinculos)) {
      if (b.vinculos[chave] && !mesmoConteudo(b.vinculos[chave], registro)) conflitosDeVinculo += 1;
    }
    for (const [id, registro] of Object.entries(a.descricoes)) {
      if (b.descricoes[id] && !mesmoConteudo(b.descricoes[id], registro)) conflitosDeDescricao += 1;
    }
    for (const [id, registro] of Object.entries(a.identidades)) {
      if (b.identidades[id] && !mesmoConteudo(b.identidades[id], registro)) conflitosDeIdentidade += 1;
    }
  }
  assert.deepEqual([...estadosVistos].sort(), [...ESTADOS_DO_PEDIDO].sort(), 'o sorteio cobre os quatro estados de pedido');
  assert.ok(conflitosDeEstado > 0, 'o sorteio põe o mesmo pedido em estados diferentes');
  assert.deepEqual([...ativosVistos].sort(), [false, true], 'o sorteio liga e desliga feriados');
  assert.ok(conflitosDeFeriado > 0, 'o sorteio põe o mesmo feriado diferente nas duas cópias');
  assert.ok(conflitosDeAcesso > 0, 'o sorteio põe o mesmo acesso diferente nas duas cópias');
  assert.ok(conflitosDeVinculo > 0, 'o sorteio põe o mesmo vínculo diferente nas duas cópias');
  assert.ok(conflitosDeDescricao > 0, 'o sorteio põe a mesma descrição diferente nas duas cópias');
  assert.ok(conflitosDeIdentidade > 0, 'o sorteio põe a mesma identidade diferente nas duas cópias');
});

/** Nomes que Object.prototype tem e que servem de chave num literal (`__proto__`, num literal, trocaria o protótipo). */
const NOMES_HERDADOS = ['constructor', 'toString', 'hasOwnProperty', 'valueOf'];

test('mesclagem: uma chave com nome herdado de Object.prototype, só de um lado, não lança e a mescla segue comutativa', () => {
  // Sem Object.hasOwn, o lado que não tem a chave devolve a função herdada, e o structuredClone dela lança
  // DataCloneError; no outro sentido a mescla não lança, e a ordem das cópias passaria a mudar o resultado.
  const ausencia = { pessoa: 'ana', inicio: '2026-12-01', fim: '2026-12-02', tipo: 'ferias', removida: false, t: 5, por: 'a' };
  for (const nome of NOMES_HERDADOS) {
    const comChave = doc({
      pessoas: { [nome]: pessoa('Intruso', 5, 'a') },
      pedidos: { [nome]: pedido('pendente', 5, 'a') },
      ausencias: { [nome]: ausencia },
    });
    const ida = mesclar(doc(), comChave);
    const volta = mesclar(comChave, doc());
    assert.deepEqual(ida, volta, `${nome}: comutativa`);
    for (const mapa of ['pessoas', 'pedidos', 'ausencias']) {
      assert.equal(Object.hasOwn(ida[mapa], nome), true, `${nome} em ${mapa}: a chave de um lado só fica`);
      assert.deepEqual(ida[mapa][nome], comChave[mapa][nome], `${nome} em ${mapa}: com o registro como estava`);
    }
  }
});

test('mesclagem: um estado de pedido com nome herdado de Object.prototype não tem posto, e vale o carimbo', () => {
  // Sem Object.hasOwn, o posto de "toString" seria a função herdada, e quem decidiria seria a ordem do texto das
  // funções, não a do carimbo.
  const velho = pedido('toString', 1, 'a');
  const novo = pedido('constructor', 9, 'a');
  assert.equal(venceNoPedido(novo, velho), true);
  assert.equal(venceNoPedido(velho, novo), false);
});

test('mesclagem: convite segue ordem monotônica disponível < usado < revogado independente do carimbo', () => {
  const ativo = { pessoa: 'ana', nome: 'Ana', superAdmin: false, criadoEm: 10, usadoPor: null, usadoEm: null, revogado: false, revogadoEm: null, t: 99, por: 'z' };
  const usado = { ...ativo, usadoPor: 'ap-1', usadoEm: 15, t: 5 };
  const revogado = { ...ativo, revogado: true, revogadoEm: 20, t: 1, por: 'a' };
  assert.equal(venceNoConvite(usado, ativo), true);
  assert.equal(venceNoConvite(ativo, usado), false);
  assert.equal(venceNoConvite(revogado, usado), true);
  assert.equal(venceNoConvite(usado, revogado), false);
  assert.equal(venceNoConvite(revogado, ativo), true);
  const a = doc({ convites: { c1: ativo } });
  const b = doc({ convites: { c1: usado } });
  const c = doc({ convites: { c1: revogado } });
  assert.equal(mesclar(a, b).convites.c1.usadoPor, 'ap-1');
  assert.equal(mesclar(b, c).convites.c1.revogado, true);
  assert.equal(mesclar(c, b).convites.c1.revogado, true);
  const oculto = { ...revogado, oculto: true, t: 1, por: 'a' };
  const d = doc({ convites: { c1: oculto } });
  assert.equal(venceNoConvite(oculto, revogado), true);
  assert.equal(venceNoConvite(revogado, oculto), false);
  assert.equal(mesclar(c, d).convites.c1.oculto, true);
  assert.equal(mesclar(d, c).convites.c1.oculto, true);
});

test('mesclagem: exportacao vence pelo maior carimbo nos dois sentidos', () => {
  const antigo = { tipo: 'padrao', area: 'A', tituloLinha1: '', tituloLinha2: '', codigo: '', revisao: '', dataFormulario: '', telefone: '', logo: null, t: 10, por: 'cel-a' };
  const novo = { tipo: 'empresa', area: 'MANUTENÇÃO', tituloLinha1: 'Q', tituloLinha2: 'S', codigo: '0123', revisao: '01', dataFormulario: '10/01/2026', telefone: '(11) 99999-0000', logo: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==', t: 20, por: 'cel-b' };
  const a = doc({ exportacao: antigo });
  const b = doc({ exportacao: novo });
  assert.deepEqual(mesclar(a, b).exportacao, novo);
  assert.deepEqual(mesclar(b, a).exportacao, novo);
  assert.deepEqual(mesclar(a, doc()).exportacao, antigo);
  assert.deepEqual(mesclar(doc(), a).exportacao, antigo);
});

// Controle negativo: deixar `acessos` ou `vinculos` fora de `mesclar` (some da mescla).
test('mesclagem: acesso e vínculo vencem pelo maior carimbo, nos dois sentidos', () => {
  const acessoVelho = { somenteLeitura: true, perms: [], t: 5, por: 'a' };
  const acessoNovo = { somenteLeitura: false, perms: ['montar', 'livre'], t: 9, por: 'b' };
  const vinculoVelho = { nome: 'Predial', pessoa: 'ana', ativo: true, t: 5, por: 'a' };
  const vinculoNovo = { nome: 'Predial', pessoa: 'ana', ativo: false, t: 9, por: 'b' };
  const a = doc({ acessos: { c1: acessoVelho }, vinculos: { 'ana/angelo/dados/predial.json': vinculoVelho } });
  const b = doc({ acessos: { c1: acessoNovo }, vinculos: { 'ana/angelo/dados/predial.json': vinculoNovo } });
  for (const [x, y] of [[a, b], [b, a]]) {
    const mescla = mesclar(x, y);
    assert.deepEqual(mescla.acessos.c1, acessoNovo);
    assert.deepEqual(mescla.vinculos['ana/angelo/dados/predial.json'], vinculoNovo, 'o vínculo desligado mais novo vence');
  }
  assert.deepEqual(mesclar(a, doc()).acessos, { c1: acessoVelho }, 'a chave que só uma cópia tem fica como está');
  assert.deepEqual(mesclar(doc(), b).vinculos, { 'ana/angelo/dados/predial.json': vinculoNovo });
});

// Controle negativo: deixar `descricoes` fora de `mesclar` (some da mescla), ou mesclá-la pelo estado do convite.
test('mesclagem: a descrição vence pelo maior carimbo, a lápide nova apaga a velha, e o uso do convite não a leva', () => {
  const velha = { texto: 'Celular do Bruno', t: 5, por: 'a' };
  const nova = { texto: 'Celular novo do Bruno', t: 9, por: 'b' };
  const apagada = { texto: '', t: 12, por: 'a' };
  const a = doc({ descricoes: { c1: velha } });
  const b = doc({ descricoes: { c1: nova } });
  const c = doc({ descricoes: { c1: apagada } });
  for (const [x, y] of [[a, b], [b, a]]) assert.deepEqual(mesclar(x, y).descricoes.c1, nova);
  for (const [x, y] of [[b, c], [c, b]]) assert.deepEqual(mesclar(x, y).descricoes.c1, apagada, 'quem apagou por último vence');
  assert.deepEqual(mesclar(a, doc()).descricoes, { c1: velha }, 'a chave que só uma cópia tem fica como está');
  assert.deepEqual(mesclar(doc(), b).descricoes, { c1: nova });
  // O convite usado noutro aparelho, com carimbo menor, e a descrição nova gravada aqui: os dois ficam.
  const usado = {
    pessoa: null, nome: 'Convite aberto', superAdmin: false, perms: [], equipesExtras: [], criadoEm: 1,
    usadoPor: 'ap-2', usadoEm: 3, revogado: false, revogadoEm: null, oculto: false, t: 3, por: 'ap-2',
  };
  const disponivel = { ...usado, usadoPor: null, usadoEm: null, t: 1, por: 'a' };
  const aqui = doc({ convites: { c1: disponivel }, descricoes: { c1: nova } });
  const la = doc({ convites: { c1: usado } });
  for (const [x, y] of [[aqui, la], [la, aqui]]) {
    const mescla = mesclar(x, y);
    assert.equal(mescla.convites.c1.usadoPor, 'ap-2', 'o uso do convite vale');
    assert.deepEqual(mescla.descricoes.c1, nova, 'e a descrição gravada ao mesmo tempo também');
  }
});

// Controle negativo: deixar `identidades` fora de `mesclar` (some da mescla), ou juntá-la ao registro de acesso (a
// mudança de pessoa num aparelho e a de acesso noutro disputariam um carimbo só, e uma delas sumiria).
test('mesclagem: a identidade vence pelo maior carimbo, e a mudança de acesso gravada ao mesmo tempo também fica', () => {
  const velha = { pessoa: 'ana', ninguem: false, t: 5, por: 'a' };
  const nova = { pessoa: null, ninguem: true, t: 9, por: 'b' };
  const a = doc({ identidades: { c1: velha } });
  const b = doc({ identidades: { c1: nova } });
  for (const [x, y] of [[a, b], [b, a]]) assert.deepEqual(mesclar(x, y).identidades.c1, nova);
  assert.deepEqual(mesclar(a, doc()).identidades, { c1: velha }, 'a chave que só uma cópia tem fica como está');
  // A pessoa mudou aqui, com carimbo menor; o acesso mudou lá, com carimbo maior: as duas mudanças ficam.
  const aqui = doc({ identidades: { c1: { pessoa: 'bruno', ninguem: false, t: 6, por: 'a' } } });
  const la = doc({ acessos: { c1: { somenteLeitura: true, perms: [], t: 8, por: 'b' } } });
  for (const [x, y] of [[aqui, la], [la, aqui]]) {
    const mescla = mesclar(x, y);
    assert.equal(mescla.identidades.c1.pessoa, 'bruno', 'a pessoa nova fica');
    assert.equal(mescla.acessos.c1.somenteLeitura, true, 'e o acesso novo também');
  }
});
