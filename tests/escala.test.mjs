/**
 * Testes de app/js/dominio/escala.js: o formato do documento e a porta de
 * entrada dele. Todo documento que chega de fora (o GitHub, um convite) passa
 * por normalizarDocumento, que descarta o que não conhece e o que está fora
 * do formato, e recusa um formato mais novo que o do app, que ele não saberia
 * regravar sem perder campos.
 *
 * O formato 2 trouxe pedidos, propostas, aceites e ausências, e o formato 3,
 * os feriados. Cada regra de descarte dessas coleções tem um caso que viola
 * só aquela regra: tirar a regra do código faz o caso dela falhar. O formato
 * 3 também tirou a semana modelo (`modelo`): os testes do fim do arquivo
 * provam que a de um documento antigo cai na normalização e não volta.
 *
 * O formato 8 trouxe `acessos` (o acesso de cada convite, por equipe) e
 * `vinculos` (a marca de quem também está na escala de outra equipe), e a
 * permissão `livre`: os testes deles também violam uma regra por caso. O
 * formato 9 trouxe `descricoes` (a descrição de cada convite emitido, para
 * quem convida lembrar a quem o mandou), com o mesmo cuidado. O formato 10
 * trouxe `identidades` (quem usa o aparelho de cada convite, que muda depois
 * de emitido) e o `ninguem` do registro do convite.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { somarDias } from '../app/js/dominio/datas.js';
import {
  AJUSTES_PADRAO, EXPORTACAO_PADRAO, ErroDeFormato, FORMATO, LEITURA, LIMITE_DA_AUSENCIA, LIMITE_DA_DESCRICAO, LIMITE_DO_PEDIDO,
  ajustesDe, chaveDoVinculo, conviteRevogado, conviteUsado, conviteUsadoPorOutro, convitesDoDocumento, descricaoDe, documentoVazio,
  exportacaoDe, leituraExigida, lerChaveDoVinculo, maiorCarimbo, nomeDe, normalizarDocumento, ordemDoRodizio,
  pessoasAtivas, validarPessoa,
} from '../app/js/dominio/escala.js';
import { mesclar } from '../app/js/dominio/mesclagem.js';

const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
const COLECOES_NOVAS = [
  'pedidos', 'propostas', 'aceites', 'ausencias', 'feriados', 'aceitesHora', 'convites', 'acessos', 'vinculos', 'descricoes',
  'identidades',
];

/** O arquivo da escala da Predial no GitHub: a identidade dela em qualquer aparelho. */
const PREDIAL = 'angelo/sobreavisado-dados/predial.json';

/** `quantos` dias seguidos a partir de `inicio`. */
function seguidos(inicio, quantos) {
  return Array.from({ length: quantos }, (_, indice) => somarDias(inicio, indice));
}

/** Os 28 dias de fevereiro de 2027, o mês da proposta e do aceite daqui. */
const FEVEREIRO = seguidos('2027-02-01', 28);

/** Uma troca pendente: o dia 1 da Ana pelo dia 3 do Bruno. */
function pedido() {
  return { de: 'ana', para: 'bruno', entrega: ['2026-12-01'], recebe: ['2026-12-03'], estado: 'pendente', t: 8, por: 'cel-a' };
}

/** A proposta de fevereiro de 2027 sobre um mês sem ninguém: Ana, Bruno e um dia vago, em rodízio. */
function proposta() {
  const rodizio = ['ana', 'bruno', null];
  return {
    autor: 'ana',
    dias: Object.fromEntries(FEVEREIRO.map((dia, indice) => [dia, rodizio[indice % 3]])),
    base: Object.fromEntries(FEVEREIRO.map((dia) => [dia, null])),
    estado: 'pendente',
    t: 8,
    por: 'cel-a',
  };
}

/** O aceite da Ana à proposta de fevereiro: os dias dela naquela versão. */
function aceite() {
  return { dias: FEVEREIRO.filter((_, indice) => indice % 3 === 0), t: 8, por: 'cel-a' };
}

/** As férias do Bruno na virada do ano. */
function ausencia() {
  return { pessoa: 'bruno', inicio: '2026-12-20', fim: '2027-01-05', tipo: 'ferias', removida: false, t: 8, por: 'cel-b' };
}

/** O Natal desligado: o registro que tira da conta um feriado embutido. */
function feriado() {
  return { nome: 'Natal', ativo: false, t: 8, por: 'cel-a' };
}

/** O acesso do convite c1 nesta equipe: participa, monta e publica sem aceite. */
function acesso() {
  return { somenteLeitura: false, perms: ['montar', 'livre', 'widget'], t: 8, por: 'cel-a' };
}

/** A Ana também está na escala da Predial, com o mesmo id. */
function vinculo() {
  return { nome: 'Predial', pessoa: 'ana', ativo: true, t: 8, por: 'cel-a' };
}

/** A descrição do convite c1: a quem quem convidou o mandou. */
function descricao() {
  return { texto: 'Celular novo do Bruno', t: 8, por: 'cel-a' };
}

/** Quem usa o aparelho do convite c1: Ana, travado nela. */
function identidade() {
  return { pessoa: 'ana', ninguem: false, t: 8, por: 'cel-a' };
}

function valido() {
  return {
    formato: 10,
    leitura: 1,
    pessoas: {
      ana: { nome: 'Ana', telefone: '5511911110001', foto: FOTO, ordem: 1, removida: false, t: 3, por: 'cel-a' },
      bruno: { nome: 'Bruno', telefone: '', foto: null, ordem: 0, removida: false, t: 2, por: 'cel-a' },
      velho: { nome: 'Velho', telefone: '', foto: null, ordem: 2, removida: true, t: 9, por: 'cel-b' },
    },
    dias: {
      '2026-12-01': { p: 'ana', t: 4, por: 'cel-a' },
      '2026-12-02': { p: null, t: 5, por: 'cel-b' },
    },
    ajustes: { horaPassagem: '07:30', primeiroDia: 0, t: 6, por: 'cel-a' },
    pedidos: {
      troca: pedido(),
      passagem: { de: 'bruno', para: 'ana', entrega: ['2026-12-24', '2026-12-25'], recebe: [], estado: 'aceito', t: 7, por: 'cel-b' },
    },
    propostas: { '2027-02': proposta() },
    aceites: { '2027-02/ana': aceite() },
    ausencias: { 'ferias-bruno': ausencia() },
    feriados: {
      '2026-12-24': { nome: 'Ponto facultativo', ativo: true, t: 8, por: 'cel-b' },
      '2026-12-25': feriado(),
    },
    propostaHora: null,
    aceitesHora: {},
    convites: {},
    exportacao: null,
    acessos: { c1: acesso() },
    vinculos: { [`ana/${PREDIAL}`]: vinculo() },
    // Não vazia: cruComId põe o registro com o id herdado logo depois da chave da coleção, e numa vazia sobraria uma vírgula.
    descricoes: { c1: descricao() },
    identidades: { c1: identidade() },
  };
}

/**
 * A semana modelo que os formatos 1 e 2 gravavam (a de antes do construtor
 * justo), preenchida, com o maior carimbo do documento: o formato 3 não a tem.
 */
function semanaModelo() {
  return { semana: [null, 'ana', 'bruno', 'ana', 'bruno', 'ana', null], girar: true, ancora: '2026-12-07', t: 70, por: 'cel-b' };
}

/** O mesmo documento como o formato 1 o gravava: sem leitura, sem as coleções novas e com a semana modelo. */
function doFormato1() {
  const { pessoas, dias, ajustes } = valido();
  return { formato: 1, pessoas, dias, ajustes, modelo: semanaModelo() };
}

/** O mesmo documento como o formato 2 o gravava: sem os feriados e com a semana modelo. */
function doFormato2() {
  const documento = { ...valido(), formato: 2, modelo: semanaModelo() };
  delete documento.feriados;
  delete documento.propostaHora;
  delete documento.aceitesHora;
  delete documento.convites;
  delete documento.exportacao;
  delete documento.acessos;
  delete documento.vinculos;
  delete documento.descricoes;
  delete documento.identidades;
  return documento;
}

test('escala: o documento vazio tem o formato atual e nada dentro', () => {
  assert.deepEqual(documentoVazio(), {
    formato: FORMATO, leitura: LEITURA, pessoas: {}, dias: {}, ajustes: null,
    pedidos: {}, propostas: {}, aceites: {}, ausencias: {}, feriados: {},
    propostaHora: null, aceitesHora: {}, convites: {}, exportacao: null, acessos: {}, vinculos: {}, descricoes: {},
    identidades: {},
  });
  assert.notEqual(documentoVazio().dias, documentoVazio().dias, 'cada chamada é um objeto novo');
  assert.notEqual(documentoVazio().pedidos, documentoVazio().pedidos, 'cada chamada é um objeto novo');
});

test('escala: um documento válido atravessa a normalização igual', () => {
  assert.deepEqual(normalizarDocumento(valido()), valido());
});

test('escala: o formato 1 vira o formato 10, e os dias dele passam a ser a escala aceita', () => {
  const antigo = doFormato1();
  const documento = normalizarDocumento(antigo);
  assert.equal(documento.formato, 10);
  assert.equal(documento.leitura, 1, 'quem lê o formato 1 continua lendo pessoas, dias e ajustes');
  for (const campo of ['pessoas', 'dias', 'ajustes']) assert.deepEqual(documento[campo], antigo[campo], campo);
  for (const colecao of COLECOES_NOVAS) assert.deepEqual(documento[colecao], {}, colecao);
  assert.equal(documento.propostaHora, null);
  assert.equal(documento.exportacao, null);
  assert.equal(Object.hasOwn(documento, 'modelo'), false, 'a semana modelo do formato 1 cai na normalização');
});

test('escala: o formato é o 10, a leitura continua 1, e o 11 é recusado', () => {
  assert.equal(FORMATO, 10);
  assert.equal(LEITURA, 1, 'as identidades, como as descrições e os acessos, não mudam o sentido de pessoas, dias e ajustes');
  const documento = normalizarDocumento(valido());
  assert.equal(documento.formato, 10);
  assert.equal(documento.leitura, 1);
  assert.equal(leituraExigida(documento), 1, 'o widget, que é a leitura 1, lê o documento que o app grava');
  assert.throws(() => normalizarDocumento({ ...valido(), formato: 11 }), ErroDeFormato);
});

// Controle negativo: a normalização que não cria uma coleção nova num documento que não a tem.
test('escala: os formatos 8 e 9 viram o 10 sem conversão, com as coleções novas vazias', () => {
  const { descricoes, identidades, ...doFormato8 } = { ...valido(), formato: 8 };
  assert.notDeepEqual(descricoes, {}, 'o documento do formato 8 perde uma coleção que o válido tem');
  assert.deepEqual(normalizarDocumento(doFormato8), { ...doFormato8, formato: 10, descricoes: {}, identidades: {} });
  const { identidades: semIdentidades, ...doFormato9 } = { ...valido(), formato: 9 };
  assert.notDeepEqual(semIdentidades, {}, 'o documento do formato 9 perde a coleção que o válido tem');
  assert.deepEqual(normalizarDocumento(doFormato9), { ...doFormato9, formato: 10, identidades: {} });
});

// Controles negativos: a normalização que ainda copia `modelo` (ou o documento vazio com `modelo: null`).
test('escala: o formato 2 vira o formato 10 sem conversão, com os feriados vazios e sem a semana modelo', () => {
  const antigo = doFormato2();
  assert.notEqual(antigo.modelo, null, 'o documento do formato 2 tem a semana modelo preenchida');
  const documento = normalizarDocumento(antigo);
  const { modelo, ...resto } = antigo;
  assert.deepEqual(documento, {
    ...resto, formato: 10, feriados: {}, propostaHora: null, aceitesHora: {}, convites: {}, exportacao: null, acessos: {}, vinculos: {},
    descricoes: {}, identidades: {},
  }, 'o resto fica igual');
  assert.equal(Object.hasOwn(documento, 'modelo'), false, 'a semana modelo cai na normalização, como campo desconhecido');
});

// Controles negativos: o mesclar que ainda junta `modelo` (dá `modelo: null`), ou o maiorCarimbo que ainda o lê.
test('escala: dois documentos do formato 2 com a semana modelo mesclam sem ela, e o carimbo dela não conta', () => {
  const [a, b] = [normalizarDocumento(doFormato2()), normalizarDocumento({ ...doFormato2(), modelo: { ...semanaModelo(), t: 99 } })];
  const mesclado = mesclar(a, b);
  assert.equal(Object.hasOwn(mesclado, 'modelo'), false, 'a mesclagem não traz a semana modelo de volta');
  assert.deepEqual(mesclado, a, 'sem a semana modelo, as duas cópias são a mesma');
  assert.equal(maiorCarimbo(a), 9, 'o maior carimbo é o de uma pessoa, e não o da semana modelo (70)');
  assert.equal(maiorCarimbo({ ...a, modelo: semanaModelo() }), 9, 'uma semana modelo que sobrasse no documento não contaria');
});

test('escala: o que não é documento vira documento vazio', () => {
  for (const bruto of [null, undefined, 42, 'texto', [], { formato: 1 }]) {
    assert.deepEqual(normalizarDocumento(bruto), documentoVazio(), JSON.stringify(bruto));
  }
});

test('escala: formato mais novo que o do app é recusado, não reescrito', () => {
  assert.throws(() => normalizarDocumento({ ...valido(), formato: FORMATO + 1 }), ErroDeFormato);
});

test('escala: campos desconhecidos saem, em todos os níveis', () => {
  const bruto = valido();
  bruto.extra = 1;
  bruto.pessoas.ana.senha = 'x';
  bruto.dias['2026-12-01'].obs = 'y';
  bruto.ajustes.tema = 'escuro';
  // A semana modelo dos formatos 1 e 2 é, no formato 3, um campo desconhecido como os outros.
  bruto.modelo = semanaModelo();
  bruto.pedidos.troca.motivo = 'texto livre';
  bruto.propostas['2027-02'].nota = 'z';
  bruto.aceites['2027-02/ana'].assinatura = 'w';
  bruto.ausencias['ferias-bruno'].motivo = 'viagem';
  bruto.feriados['2026-12-25'].tipo = 'nacional';
  assert.deepEqual(normalizarDocumento(bruto), valido());
});

test('escala: dias com chave inválida ou pessoa malformada saem', () => {
  const bruto = valido();
  bruto.dias['2026-02-30'] = { p: 'ana', t: 1, por: 'x' };
  bruto.dias['ontem'] = { p: 'ana', t: 1, por: 'x' };
  bruto.dias['2026-12-03'] = { p: 42, t: 1, por: 'x' };
  bruto.dias['2026-12-04'] = 'ana';
  assert.deepEqual(Object.keys(normalizarDocumento(bruto).dias), ['2026-12-01', '2026-12-02']);
});

test('escala: pessoas com id inválido saem; campos ruins ganham o padrão', () => {
  const bruto = valido();
  bruto.pessoas['com espaço'] = { nome: 'X', t: 1, por: 'x' };
  bruto.pessoas.ana = {
    nome: '  Ana Maria da Silva Pereira Santos de Oliveira  ', telefone: '+55 (11) 9', foto: 'http://exemplo.com/a.jpg',
    ordem: 'primeira', removida: 'sim', t: -5, por: 7,
  };
  const pessoa = normalizarDocumento(bruto).pessoas.ana;
  assert.deepEqual(pessoa, {
    nome: 'Ana Maria da Silva Pereira Santos de Oli', telefone: '55119', foto: null, ordem: 0, removida: false, t: 0, por: '',
  });
  assert.equal(pessoa.nome.length <= 40, true);
  assert.equal(normalizarDocumento(bruto).pessoas['com espaço'], undefined);
});

test('escala: foto só em data: de imagem e dentro do limite', () => {
  const bruto = valido();
  bruto.pessoas.ana.foto = `data:image/jpeg;base64,${'A'.repeat(300_000)}`;
  assert.equal(normalizarDocumento(bruto).pessoas.ana.foto, null);
  bruto.pessoas.ana.foto = 'data:text/html;base64,PHNjcmlwdD4=';
  assert.equal(normalizarDocumento(bruto).pessoas.ana.foto, null);
  bruto.pessoas.ana.foto = 'data:image/webp;base64,UklGRg==';
  assert.equal(normalizarDocumento(bruto).pessoas.ana.foto, 'data:image/webp;base64,UklGRg==');
});

test('escala: ajustes inválidos viram null', () => {
  const bruto = valido();
  bruto.ajustes.horaPassagem = '25:00';
  assert.equal(normalizarDocumento(bruto).ajustes, null);
});

/** A proposta de fevereiro com um dos mapas (`dias` ou `base`) mudado; undefined tira o dia. */
function propostaCom(mapa, mudanca) {
  const registro = proposta();
  registro[mapa] = { ...registro[mapa], ...mudanca };
  for (const [dia, valor] of Object.entries(mudanca)) if (valor === undefined) delete registro[mapa][dia];
  return registro;
}

/** Uma lista de três dias com o do meio apagado: um buraco, que `every` pula e `[...lista]` lê como undefined. */
function comBuraco(primeiro, ultimo) {
  const lista = [primeiro, '2000-01-01', ultimo];
  delete lista[1];
  return lista;
}

/**
 * Um caso por regra de descarte: [motivo, coleção, chave, registro]. Cada
 * caso é um registro válido de valido() com UM defeito, no registro ou na
 * chave, e por isso só aquela regra o derruba.
 */
const DESCARTES = [
  ['pedido com id fora do padrão', 'pedidos', 'com espaço', pedido()],
  ['pedido que não é objeto', 'pedidos', 'troca', null],
  ['pedido com de inválido', 'pedidos', 'troca', { ...pedido(), de: 'com espaço' }],
  ['pedido para ninguém', 'pedidos', 'troca', { ...pedido(), para: null }],
  ['pedido de alguém para si mesmo', 'pedidos', 'troca', { ...pedido(), para: 'ana' }],
  ['pedido sem dia a entregar', 'pedidos', 'troca', { ...pedido(), entrega: [] }],
  ['pedido com recebe que não é lista', 'pedidos', 'troca', { ...pedido(), recebe: '2026-12-03' }],
  ['pedido com dia inválido na entrega', 'pedidos', 'troca', { ...pedido(), entrega: ['2026-12-01', '2026-02-30'] }],
  ['pedido com dia inválido no recebe', 'pedidos', 'troca', { ...pedido(), recebe: ['2026-12-32'] }],
  ['pedido com o mesmo dia na entrega e no recebe', 'pedidos', 'troca', { ...pedido(), recebe: ['2026-12-01'] }],
  ['pedido com 63 dias somando entrega e recebe', 'pedidos', 'troca', { ...pedido(), entrega: seguidos('2026-12-01', 32), recebe: seguidos('2027-01-02', 31) }],
  ['pedido com estado desconhecido', 'pedidos', 'troca', { ...pedido(), estado: 'aprovado' }],
  ['pedido com buraco na lista de entrega', 'pedidos', 'troca', { ...pedido(), entrega: comBuraco('2026-12-01', '2026-12-05') }],
  ['pedido com buraco na lista de recebe', 'pedidos', 'troca', { ...pedido(), recebe: comBuraco('2026-12-03', '2026-12-09') }],

  ['proposta com chave que não é mês', 'propostas', 'fevereiro', proposta()],
  ['proposta que não é objeto', 'propostas', '2027-02', null],
  ['proposta sem um dia do mês', 'propostas', '2027-02', propostaCom('dias', { '2027-02-28': undefined })],
  ['proposta com um dia a mais', 'propostas', '2027-02', propostaCom('dias', { '2027-03-01': null })],
  ['proposta com dia de outro mês no lugar de um do mês', 'propostas', '2027-02', propostaCom('dias', { '2027-02-28': undefined, '2027-03-01': null })],
  ['proposta com pessoa inválida num dia', 'propostas', '2027-02', propostaCom('dias', { '2027-02-01': 'com espaço' })],
  ['proposta sem a base', 'propostas', '2027-02', { ...proposta(), base: undefined }],
  ['proposta com base sem um dia do mês', 'propostas', '2027-02', propostaCom('base', { '2027-02-28': undefined })],
  ['proposta com pessoa inválida na base', 'propostas', '2027-02', propostaCom('base', { '2027-02-01': 42 })],
  ['proposta com estado desconhecido', 'propostas', '2027-02', { ...proposta(), estado: 'aceita' }],
  ['proposta com autor inválido', 'propostas', '2027-02', { ...proposta(), autor: null }],

  ['aceite com mês inválido na chave', 'aceites', '2027-13/ana', { ...aceite(), dias: [] }],
  ['aceite com pessoa inválida na chave', 'aceites', '2027-02/com espaço', aceite()],
  ['aceite com chave sem a barra', 'aceites', '2027-02a', aceite()],
  ['aceite que não é objeto', 'aceites', '2027-02/ana', null],
  ['aceite com dias que não são lista', 'aceites', '2027-02/ana', { ...aceite(), dias: '2027-02-01' }],
  ['aceite com dia inválido', 'aceites', '2027-02/ana', { ...aceite(), dias: ['2027-02-29'] }],
  ['aceite com dia fora do mês da chave', 'aceites', '2027-02/ana', { ...aceite(), dias: ['2027-03-01'] }],
  ['aceite com buraco na lista de dias', 'aceites', '2027-02/ana', { ...aceite(), dias: comBuraco('2027-02-01', '2027-02-10') }],

  ['ausência com id fora do padrão', 'ausencias', 'com espaço', ausencia()],
  ['ausência que não é objeto', 'ausencias', 'ferias-bruno', null],
  ['ausência com pessoa inválida', 'ausencias', 'ferias-bruno', { ...ausencia(), pessoa: 'com espaço' }],
  ['ausência com início inválido', 'ausencias', 'ferias-bruno', { ...ausencia(), inicio: '2026-12-32' }],
  ['ausência com fim inválido', 'ausencias', 'ferias-bruno', { ...ausencia(), fim: '2026-12-32' }],
  ['ausência que termina antes de começar', 'ausencias', 'ferias-bruno', { ...ausencia(), fim: '2026-12-19' }],
  ['ausência com 63 dias', 'ausencias', 'ferias-bruno', { ...ausencia(), inicio: '2026-12-01', fim: '2027-02-01' }],
  ['ausência com tipo desconhecido', 'ausencias', 'ferias-bruno', { ...ausencia(), tipo: 'licenca' }],
  ['ausência com removida que não é boolean', 'ausencias', 'ferias-bruno', { ...ausencia(), removida: 'sim' }],

  ['feriado num dia que não existe', 'feriados', '2027-02-30', feriado()],
  ['feriado que não é objeto', 'feriados', '2026-12-25', null],
  ['feriado com ativo que não é boolean', 'feriados', '2026-12-25', { ...feriado(), ativo: 'sim' }],
  ['feriado com nome que não é texto', 'feriados', '2026-12-25', { ...feriado(), nome: 42 }],
  ['feriado sem nome', 'feriados', '2026-12-25', { ativo: false, t: 8, por: 'cel-a' }],
];

for (const [motivo, colecao, chave, registro] of DESCARTES) {
  test(`escala: descarta ${motivo} sem mexer no resto`, () => {
    const bruto = valido();
    bruto[colecao][chave] = registro;
    const esperado = valido();
    delete esperado[colecao][chave];
    assert.deepEqual(normalizarDocumento(bruto), esperado);
  });
}

test('escala: o nome do feriado sai aparado e com até 40 letras, e o carimbo ruim ganha o padrão', () => {
  const bruto = valido();
  bruto.feriados['2026-12-24'] = { nome: 'A'.repeat(50), ativo: true, t: 8, por: 'cel-b' };
  bruto.feriados['2026-12-25'] = { nome: '  Natal  ', ativo: false, t: -5, por: 7 };
  // O nome vazio vale: no dia de um feriado embutido o registro só liga e desliga, e o nome vem da regra.
  bruto.feriados['2027-01-01'] = { nome: '   ', ativo: false, t: 8, por: 'cel-a' };
  assert.deepEqual(normalizarDocumento(bruto).feriados, {
    '2026-12-24': { nome: 'A'.repeat(40), ativo: true, t: 8, por: 'cel-b' },
    '2026-12-25': { nome: 'Natal', ativo: false, t: 0, por: '' },
    '2027-01-01': { nome: '', ativo: false, t: 8, por: 'cel-a' },
  });
});

test('escala: os limites de 62 dias contam os dois extremos', () => {
  assert.equal(LIMITE_DO_PEDIDO, 62);
  assert.equal(LIMITE_DA_AUSENCIA, 62);
  const bruto = valido();
  bruto.pedidos.troca = { ...pedido(), entrega: seguidos('2026-12-01', 31), recebe: seguidos('2027-01-01', 31) };
  bruto.pedidos.passagem = { ...pedido(), entrega: seguidos('2026-12-01', 62), recebe: [] };
  bruto.ausencias['ferias-bruno'] = { ...ausencia(), inicio: '2026-12-01', fim: '2027-01-31' };
  const documento = normalizarDocumento(bruto);
  assert.equal(documento.pedidos.troca?.entrega.length, 31, 'troca de 31 por 31');
  assert.equal(documento.pedidos.passagem?.entrega.length, 62, 'passagem de 62 dias');
  assert.equal(documento.ausencias['ferias-bruno']?.fim, '2027-01-31', 'ausência de 62 dias');
});

test('escala: as listas de dias saem em ordem e sem repetição', () => {
  const bruto = valido();
  bruto.pedidos.troca = { ...pedido(), entrega: ['2026-12-05', '2026-12-01', '2026-12-05'], recebe: ['2026-12-09', '2026-12-03', '2026-12-09'] };
  bruto.aceites['2027-02/ana'] = { ...aceite(), dias: ['2027-02-10', '2027-02-01', '2027-02-10'] };
  const documento = normalizarDocumento(bruto);
  assert.deepEqual(documento.pedidos.troca.entrega, ['2026-12-01', '2026-12-05']);
  assert.deepEqual(documento.pedidos.troca.recebe, ['2026-12-03', '2026-12-09']);
  assert.deepEqual(documento.aceites['2027-02/ana'].dias, ['2027-02-01', '2027-02-10']);
});

test('escala: a proposta cobre o mês inteiro, de 28 a 31 dias', () => {
  const mapa = (dias) => Object.fromEntries(dias.map((dia) => [dia, null]));
  const registro = (dias) => ({ ...proposta(), dias: mapa(dias), base: mapa(dias) });
  for (const [mes, tamanho] of [['2027-02', 28], ['2028-02', 29], ['2026-11', 30], ['2026-12', 31]]) {
    const todos = seguidos(`${mes}-01`, tamanho);
    const completo = normalizarDocumento({ propostas: { [mes]: registro(todos) } });
    assert.deepEqual(Object.keys(completo.propostas[mes]?.dias ?? {}), todos, `${mes} com os ${tamanho} dias`);
    const incompleto = normalizarDocumento({ propostas: { [mes]: registro(todos.slice(0, -1)) } });
    assert.equal(mes in incompleto.propostas, false, `${mes} sem o último dia`);
  }
});

test('escala: coleção nova que não é mapa vira mapa vazio', () => {
  for (const ruim of [null, [], 'texto', 42]) {
    const todasRuins = Object.fromEntries(COLECOES_NOVAS.map((colecao) => [colecao, ruim]));
    const documento = normalizarDocumento({ ...valido(), ...todasRuins });
    for (const colecao of COLECOES_NOVAS) assert.deepEqual(documento[colecao], {}, `${colecao} = ${JSON.stringify(ruim)}`);
  }
});

test('escala: ajustesDe completa com o padrão', () => {
  assert.deepEqual(ajustesDe(documentoVazio()), AJUSTES_PADRAO);
  assert.deepEqual(ajustesDe(valido()), { horaPassagem: '07:30', primeiroDia: 0 });
});

test('escala: pessoas ativas em ordem de rodízio, sem as removidas', () => {
  assert.deepEqual(pessoasAtivas(valido()).map((p) => p.id), ['bruno', 'ana']);
  assert.deepEqual(ordemDoRodizio(valido()), ['bruno', 'ana']);
  assert.equal(pessoasAtivas(valido())[1].nome, 'Ana');
});

test('escala: empate de ordem desempata pelo nome', () => {
  const doc = valido();
  doc.pessoas.ana.ordem = 0;
  assert.deepEqual(ordemDoRodizio(doc), ['ana', 'bruno']);
});

test('escala: nomeDe diz o nome, inclusive de quem saiu', () => {
  assert.equal(nomeDe(valido(), 'ana'), 'Ana');
  assert.equal(nomeDe(valido(), 'velho'), 'Velho');
  assert.equal(nomeDe(valido(), 'fantasma'), 'Pessoa desconhecida');
  assert.equal(nomeDe(valido(), null), 'Ninguém');
});

test('escala: maiorCarimbo olha pessoas, dias e ajustes', () => {
  assert.equal(maiorCarimbo(valido()), 9);
  assert.equal(maiorCarimbo(documentoVazio()), 0);
});

test('escala: maiorCarimbo vê pedidos, propostas, aceites, ausências, feriados, acessos, vínculos, descrições e identidades', () => {
  // Em valido() o maior carimbo é 9; em cada caso, o maior está numa coleção só.
  const casos = {
    pedidos: { troca: { ...pedido(), t: 50 } },
    propostas: { '2027-02': { ...proposta(), t: 51 } },
    aceites: { '2027-02/ana': { ...aceite(), t: 52 } },
    ausencias: { 'ferias-bruno': { ...ausencia(), t: 53 } },
    feriados: { '2026-12-25': { ...feriado(), t: 54 } },
    acessos: { c1: { ...acesso(), t: 55 } },
    vinculos: { [`ana/${PREDIAL}`]: { ...vinculo(), t: 56 } },
    descricoes: { c1: { ...descricao(), t: 57 } },
    identidades: { c1: { ...identidade(), t: 58 } },
  };
  for (const [colecao, registros] of Object.entries(casos)) {
    const [registro] = Object.values(registros);
    assert.equal(maiorCarimbo({ ...valido(), [colecao]: registros }), registro.t, colecao);
  }
});

test('escala: validarPessoa cobra o nome e o tamanho dele', () => {
  assert.deepEqual(validarPessoa({ nome: 'Ana' }), {});
  assert.match(validarPessoa({ nome: '   ' }).nome, /nome/);
  assert.match(validarPessoa({ nome: 'A'.repeat(41) }).nome, /40/);
});

// leituraExigida: a menor versão de leitor capaz de ler pessoas, dias e ajustes.
// O widget a confere (recusa só o que exige mais que ele tem); o Java a repete, e
// tests/vetores/leitura.json, gerado por tools/gen_vetores.mjs, confere os dois.

test('escala: leituraExigida devolve a leitura que o documento declara', () => {
  assert.equal(leituraExigida({ formato: 2, leitura: 1 }), 1, 'formato 2 que um leitor 1 lê');
  assert.equal(leituraExigida({ formato: 3, leitura: 1 }), 1, 'formato 3 que um leitor 1 lê');
  assert.equal(leituraExigida({ formato: 2, leitura: 2 }), 2, 'formato 2 que pede um leitor 2');
  assert.equal(leituraExigida({ leitura: 4 }), 4, 'sem formato, a leitura vale');
  assert.equal(leituraExigida({ formato: 1, leitura: 3 }), 3, 'a leitura manda, mesmo maior que o formato');
});

test('escala: sem leitura, vale o formato (a regra de antes)', () => {
  assert.equal(leituraExigida({ formato: 1 }), 1);
  assert.equal(leituraExigida({ formato: 2 }), 2);
  assert.equal(leituraExigida({ formato: 99, pessoas: {} }), 99);
});

test('escala: sem leitura nem formato, vale 1', () => {
  for (const bruto of [{}, { pessoas: {}, dias: {} }, { formato: null, leitura: null }]) {
    assert.equal(leituraExigida(bruto), 1, JSON.stringify(bruto));
  }
});

test('escala: o que não é documento exige a leitura 1, sem lançar exceção', () => {
  for (const bruto of [null, undefined, 42, 'texto', true, []]) {
    assert.equal(leituraExigida(bruto), 1, JSON.stringify(bruto));
  }
});

test('escala: leitura e formato só contam como inteiros seguros', () => {
  // Texto e número quebrado na leitura não contam: vale o formato.
  assert.equal(leituraExigida({ formato: 2, leitura: '1' }), 2, 'o texto "1" não é a leitura 1');
  assert.equal(leituraExigida({ formato: 2, leitura: 1.5 }), 2, '1.5 não é inteiro');
  // E também não viram a leitura exigida: vale o formato, que aqui é 1.
  assert.equal(leituraExigida({ formato: 1, leitura: '2' }), 1, 'o texto "2" não é a leitura 2');
  assert.equal(leituraExigida({ formato: 1, leitura: 1.5 }), 1, '1.5 não vira a leitura exigida');
  const naoInteiros = [
    ['NaN', NaN], ['Infinity', Infinity], ['2^53', 2 ** 53], ['null', null], ['true', true], ['lista', [1]], ['objeto', { n: 1 }],
  ];
  for (const [nome, valor] of naoInteiros) {
    assert.equal(leituraExigida({ formato: 2, leitura: valor }), 2, `leitura ${nome} cai no formato`);
    assert.equal(leituraExigida({ formato: valor }), 1, `formato ${nome} cai no 1`);
  }
  assert.equal(leituraExigida({ formato: '2' }), 1, 'o texto "2" não é o formato 2');
  assert.equal(leituraExigida({ formato: 2.5 }), 1, '2.5 não é inteiro');
});

test('escala: leitura e formato abaixo de 1 não contam', () => {
  // Nenhuma versão é 0 ou negativa. Um documento corrompido com leitura 0 não
  // pode destravar um formato que o widget não conhece.
  assert.equal(leituraExigida({ formato: 99, leitura: 0 }), 99, 'leitura 0 não destrava o formato 99');
  assert.equal(leituraExigida({ formato: 2, leitura: -1 }), 2, 'leitura negativa cai no formato');
  assert.equal(leituraExigida({ leitura: 0 }), 1, 'leitura 0 sem formato: vale 1');
  assert.equal(leituraExigida({ formato: 0 }), 1, 'formato 0 cai no 1');
  assert.equal(leituraExigida({ formato: -5, leitura: -5 }), 1);
});

/**
 * Os nomes que todo objeto já tem, por Object.prototype: nenhum pode ser id.
 * "__proto__" troca o protótipo do mapa quando entra como chave
 * (`mapa[id] = registro`); os outros fazem `mapa[id]` devolver a função
 * herdada quando ninguém gravou a chave.
 */
const IDS_HERDADOS = ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf'];

/**
 * O documento válido como texto, com `id` como primeira chave de uma coleção.
 * Sai de um texto, e não de um literal, porque `{ __proto__: x }` num literal
 * já trocaria o protótipo na hora de montá-lo: JSON.parse cria a chave
 * "__proto__" como qualquer outra, e o que a trataria como o protótipo é a
 * atribuição `mapa[id] = registro` da normalização.
 */
function cruComId(colecao, id, registro) {
  const marca = `"${colecao}":{`;
  const texto = JSON.stringify(valido());
  assert.equal(texto.split(marca).length, 2, `${colecao}: a marca aparece uma vez no texto`);
  return JSON.parse(texto.replace(marca, () => `${marca}${JSON.stringify(id)}:${JSON.stringify(registro)},`));
}

const COM_ID_HERDADO = [
  ['pessoas', { nome: 'Intruso', telefone: '', foto: null, ordem: 9, removida: false, t: 1, por: 'cel-a' }],
  ['pedidos', pedido()],
  ['ausencias', ausencia()],
  // A chave de um feriado é um dia, e nenhum nome herdado tem a forma de um dia.
  ['feriados', feriado()],
  ['acessos', acesso()],
  // A chave de um vínculo tem barras, e nenhum nome herdado as tem: ele sai por não ter a forma da chave.
  ['vinculos', vinculo()],
  ['descricoes', descricao()],
  ['identidades', identidade()],
];

for (const id of IDS_HERDADOS) {
  for (const [colecao, registro] of COM_ID_HERDADO) {
    test(`escala: o id ${id} sai de ${colecao}, o mapa mantém o protótipo e os outros registros ficam`, () => {
      const cru = cruComId(colecao, id, registro);
      assert.equal(Object.hasOwn(cru[colecao], id), true, 'o documento cru traz a chave, como chave comum');
      const documento = normalizarDocumento(cru);
      assert.equal(Object.getPrototypeOf(documento[colecao]), Object.prototype);
      assert.equal(Object.hasOwn(documento[colecao], id), false);
      assert.deepEqual(documento, valido(), 'o resto do documento fica intacto');
    });
  }
}

/**
 * Cada lugar onde o id de uma pessoa entra num registro: [onde, como o id
 * entra, se o registro sobrou no documento normalizado]. Cada caso troca UM
 * lugar, e o id legítimo "carla" no mesmo lugar dá um registro válido (o
 * teste confere), então só o nome herdado derruba o registro.
 */
const LUGARES_DE_ID = [
  ['a pessoa de um dia', (b, id) => { b.dias['2026-12-03'] = { p: id, t: 1, por: 'x' }; }, (d) => Object.hasOwn(d.dias, '2026-12-03')],
  ['quem entrega num pedido', (b, id) => { b.pedidos.troca = { ...pedido(), de: id }; }, (d) => Object.hasOwn(d.pedidos, 'troca')],
  ['quem recebe num pedido', (b, id) => { b.pedidos.troca = { ...pedido(), para: id }; }, (d) => Object.hasOwn(d.pedidos, 'troca')],
  ['a pessoa de uma ausência', (b, id) => { b.ausencias['ferias-bruno'] = { ...ausencia(), pessoa: id }; }, (d) => Object.hasOwn(d.ausencias, 'ferias-bruno')],
  ['o autor de uma proposta', (b, id) => { b.propostas['2027-02'] = { ...proposta(), autor: id }; }, (d) => Object.hasOwn(d.propostas, '2027-02')],
  ['um dia de uma proposta', (b, id) => { b.propostas['2027-02'] = propostaCom('dias', { '2027-02-01': id }); }, (d) => Object.hasOwn(d.propostas, '2027-02')],
  ['um dia da base de uma proposta', (b, id) => { b.propostas['2027-02'] = propostaCom('base', { '2027-02-01': id }); }, (d) => Object.hasOwn(d.propostas, '2027-02')],
  ['a pessoa de um aceite', (b, id) => { b.aceites[`2027-02/${id}`] = aceite(); }, (d, id) => Object.hasOwn(d.aceites, `2027-02/${id}`)],
  ['a pessoa daqui na chave de um vínculo', (b, id) => { b.vinculos[`${id}/${PREDIAL}`] = vinculo(); }, (d, id) => Object.hasOwn(d.vinculos, `${id}/${PREDIAL}`)],
  ['a pessoa de lá num vínculo', (b, id) => { b.vinculos[`ana/${PREDIAL}`] = { ...vinculo(), pessoa: id }; }, (d) => Object.hasOwn(d.vinculos, `ana/${PREDIAL}`)],
];

for (const [onde, aplicar, sobrou] of LUGARES_DE_ID) {
  test(`escala: um nome herdado de Object.prototype não vale como id em ${onde}`, () => {
    const legitimo = valido();
    aplicar(legitimo, 'carla');
    assert.equal(sobrou(normalizarDocumento(legitimo), 'carla'), true, 'o id legítimo, no mesmo lugar, dá um registro válido');
    for (const id of IDS_HERDADOS) {
      const bruto = valido();
      aplicar(bruto, id);
      assert.equal(sobrou(normalizarDocumento(bruto), id), false, id);
    }
  });
}

test('escala: normalizarConvite descarta registros inválidos e helpers leem uso único, revogação e ordem', () => {
  const bom = {
    pessoa: 'ana', nome: 'Ana', superAdmin: false, criadoEm: 1000,
    usadoPor: null, usadoEm: null, revogado: false, revogadoEm: null, t: 10, por: 'a',
  };
  const usado = {
    pessoa: 'bruno', nome: 'Bruno', superAdmin: false, criadoEm: 950,
    usadoPor: 'ap-bruno', usadoEm: 1200, revogado: false, revogadoEm: null, t: 12, por: 'ap-bruno',
  };
  const rev = {
    pessoa: null, nome: 'Super administrador', superAdmin: true, criadoEm: 900,
    usadoPor: 'ap-1', usadoEm: 1100, revogado: true, revogadoEm: 1500, t: 15, por: 'a',
  };
  const bruto = {
    ...valido(),
    convites: {
      c1: bom,
      c2: usado,
      c3: rev,
      ruimPessoa: { ...bom, pessoa: 'constructor' },
      ruimNome: { ...bom, nome: 123 },
      ruimSuper: { ...bom, superAdmin: 'sim' },
      ruimCriado: { ...bom, criadoEm: -1 },
      ruimUsadoVazio: { ...bom, usadoPor: '', usadoEm: 123 },
      ruimUsadoSemData: { ...bom, usadoPor: 'ap-2', usadoEm: null },
      ruimNaoUsadoComData: { ...bom, usadoPor: null, usadoEm: 123 },
      ruimRev: { ...bom, revogado: true, revogadoEm: null },
      ruimAtivoComRevEm: { ...bom, revogado: false, revogadoEm: 123 },
      ruimPerm: { ...bom, perms: ['widget', 'desconhecida'] },
      ruimOcultoAtivo: { ...bom, oculto: true },
      ocultoRev: { ...rev, oculto: true },
    },
  };
  const norm = normalizarDocumento(bruto);
  assert.deepEqual(Object.keys(norm.convites).sort(), ['c1', 'c2', 'c3', 'ocultoRev']);
  assert.equal(conviteUsado(norm, 'c1'), false);
  assert.equal(conviteUsado(norm, 'c2'), true);
  assert.equal(conviteUsadoPorOutro(norm, 'c2', 'ap-bruno'), false);
  assert.equal(conviteUsadoPorOutro(norm, 'c2', 'ap-outro'), true);
  assert.equal(conviteRevogado(norm, 'c2'), false);
  assert.equal(conviteRevogado(norm, 'c3'), true);
  assert.equal(conviteRevogado(norm, 'ocultoRev'), true, 'convite revogado e oculto continua bloqueado');
  assert.equal(conviteRevogado(norm, 'inexistente'), false);
  assert.equal(maiorCarimbo({ ...documentoVazio(), convites: { c3: rev } }), 15);
  assert.deepEqual(convitesDoDocumento(norm).map((c) => c.id), ['c1', 'c2', 'c3'], 'ocultos não entram na lista padrão');
  assert.deepEqual(convitesDoDocumento(norm, { incluirOcultos: true }).map((c) => c.id), ['c1', 'c2', 'c3', 'ocultoRev']);
});

test('escala: normalizarExportacao preserva campos e logo JPEG, descarta logo inválido e conta no maiorCarimbo', () => {
  assert.deepEqual(exportacaoDe(documentoVazio()), EXPORTACAO_PADRAO);
  const norm = normalizarDocumento({
    ...valido(),
    exportacao: {
      tipo: 'empresa',
      area: '  MANUTENÇÃO  ',
      tituloLinha1: 'SISTEMA DE GESTÃO DA QUALIDADE',
      tituloLinha2: 'SOBREAVISO',
      codigo: '0123',
      revisao: '01',
      dataFormulario: '10/01/2026',
      telefone: '(11) 99999-0000',
      logo: FOTO,
      t: 42,
      por: 'ap-admin',
    },
  });
  assert.equal(norm.exportacao.area, 'MANUTENÇÃO');
  assert.equal(norm.exportacao.logo, FOTO);
  assert.equal(maiorCarimbo(norm), 42);
  assert.deepEqual(exportacaoDe(norm), {
    tipo: 'empresa',
    area: 'MANUTENÇÃO',
    tituloLinha1: 'SISTEMA DE GESTÃO DA QUALIDADE',
    tituloLinha2: 'SOBREAVISO',
    codigo: '0123',
    revisao: '01',
    dataFormulario: '10/01/2026',
    telefone: '(11) 99999-0000',
    logo: FOTO,
  });

  const comLogoPng = normalizarDocumento({
    ...valido(),
    exportacao: { tipo: 'empresa', logo: 'data:image/png;base64,AAAA', t: 10, por: 'a' },
  });
  assert.equal(comLogoPng.exportacao.logo, null);
});

// Controles negativos: aceitar um acesso com permissão desconhecida (ele passaria a valer para quem não a conhece),
// aceitar `somenteLeitura` que não é booleano, ou não pôr as permissões na ordem de PERMISSOES_DO_CONVITE.
test('escala: o acesso de um convite sai inteiro quando malformado, e as permissões saem em ordem e sem repetição', () => {
  const bom = acesso();
  const norm = normalizarDocumento({
    ...valido(),
    acessos: {
      c1: { ...bom, perms: ['widget', 'livre', 'montar', 'livre'] },
      consulta: { somenteLeitura: true, perms: [], t: 9, por: 'cel-b' },
      carimboRuim: { ...bom, t: -3, por: 7 },
      'id ruim': bom,
      leituraTexto: { ...bom, somenteLeitura: 'sim' },
      semLeitura: { perms: ['widget'], t: 1, por: 'a' },
      permsTexto: { ...bom, perms: 'montar' },
      permsSemLista: { somenteLeitura: false, t: 1, por: 'a' },
      permDesconhecida: { ...bom, perms: ['montar', 'pilotar'] },
      permNaoTexto: { ...bom, perms: ['montar', 3] },
      naoObjeto: 'participa',
    },
  });
  assert.deepEqual(Object.keys(norm.acessos).sort(), ['c1', 'carimboRuim', 'consulta']);
  assert.deepEqual(norm.acessos.c1, { somenteLeitura: false, perms: ['montar', 'livre', 'widget'], t: 8, por: 'cel-a' });
  assert.deepEqual(norm.acessos.consulta, { somenteLeitura: true, perms: [], t: 9, por: 'cel-b' });
  assert.deepEqual(norm.acessos.carimboRuim, { somenteLeitura: false, perms: ['montar', 'livre', 'widget'], t: 0, por: '' },
    'o carimbo ruim ganha o padrão, como nas outras coleções');
});

// Controles negativos: aceitar uma chave sem o arquivo inteiro, um caminho que sobe de pasta, um `ativo` que não é
// booleano ou uma pessoa de lá que não é id.
test('escala: o vínculo confere as quatro partes da chave e sai inteiro quando malformado', () => {
  const bom = vinculo();
  const norm = normalizarDocumento({
    ...valido(),
    vinculos: {
      [`ana/${PREDIAL}`]: { ...bom, nome: '  Predial e Obras civis da unidade central de manutenção  ' },
      'bruno/angelo/sobreavisado-dados/equipes/frota.json': { ...bom, pessoa: 'bruno-frota', ativo: false },
      'ana/angelo/sobreavisado-dados': bom,
      'ana/angelo/sobreavisado-dados/../segredo.json': bom,
      'ana/angelo/sobreavisado-dados//predial.json': bom,
      'ana/-angelo/sobreavisado-dados/predial.json': bom,
      'ana/angelo/../predial.json': bom,
      'ana/angelo/sobre avisado/predial.json': bom,
      'a b/angelo/sobreavisado-dados/predial.json': bom,
      'carla/angelo/sobreavisado-dados/predial.json': { ...bom, ativo: 'sim' },
      'davi/angelo/sobreavisado-dados/predial.json': { ...bom, pessoa: 'a b' },
      'eva/angelo/sobreavisado-dados/predial.json': { ...bom, nome: 42 },
      'fabio/angelo/sobreavisado-dados/predial.json': { ativo: true, t: 1, por: 'a' },
    },
  });
  assert.deepEqual(Object.keys(norm.vinculos).sort(), [`ana/${PREDIAL}`, 'bruno/angelo/sobreavisado-dados/equipes/frota.json']);
  assert.equal(norm.vinculos[`ana/${PREDIAL}`].nome, 'Predial e Obras civis da unidade central',
    'o nome sai aparado e com até 40 letras');
  assert.deepEqual(norm.vinculos['bruno/angelo/sobreavisado-dados/equipes/frota.json'],
    { nome: 'Predial', pessoa: 'bruno-frota', ativo: false, t: 8, por: 'cel-a' }, 'um caminho com pastas vale');
});

test('escala: a chave do vínculo vai e volta, e a que não forma um arquivo válido é null', () => {
  const equipe = { dono: 'angelo', repo: 'sobreavisado-dados', caminho: 'equipes/frota.json' };
  const chave = chaveDoVinculo('bruno', equipe);
  assert.equal(chave, 'bruno/angelo/sobreavisado-dados/equipes/frota.json');
  assert.deepEqual(lerChaveDoVinculo(chave), { pessoa: 'bruno', equipe: 'angelo/sobreavisado-dados/equipes/frota.json', ...equipe });
  assert.equal(chaveDoVinculo('constructor', equipe), null, 'um nome herdado não é id');
  assert.equal(chaveDoVinculo('bruno', { ...equipe, caminho: '../x.json' }), null);
  assert.equal(chaveDoVinculo('bruno', { ...equipe, repo: '..' }), null);
  for (const ruim of ['', 'bruno', 'bruno/angelo', 'bruno/angelo/sobreavisado-dados', '/angelo/repo/x.json', 42, null]) {
    assert.equal(lerChaveDoVinculo(ruim), null, JSON.stringify(ruim));
  }
});

// Controles negativos: aceitar texto que não é texto (com String(), o 42 viraria "42"), não aparar, não cortar em
// LIMITE_DA_DESCRICAO, ou descartar o texto vazio, que é a lápide de quem tirou a descrição.
test('escala: a descrição de um convite sai aparada e cortada, o vazio fica como lápide, e o malformado sai inteiro', () => {
  const bom = descricao();
  const longo = `  ${'Celular da manutenção, turno B, '.repeat(3)}  `;
  const norm = normalizarDocumento({
    ...valido(),
    descricoes: {
      c1: { ...bom, texto: '  Celular novo do Bruno  ' },
      longo: { ...bom, texto: longo },
      apagada: { ...bom, texto: '   ', t: 12 },
      carimboRuim: { ...bom, t: -3, por: 7 },
      'id ruim': bom,
      numero: { ...bom, texto: 42 },
      nulo: { ...bom, texto: null },
      semTexto: { t: 1, por: 'a' },
      naoObjeto: 'Celular do Bruno',
    },
  });
  assert.deepEqual(Object.keys(norm.descricoes).sort(), ['apagada', 'c1', 'carimboRuim', 'longo']);
  assert.deepEqual(norm.descricoes.c1, descricao(), 'o texto sai aparado');
  assert.equal(LIMITE_DA_DESCRICAO, 60);
  assert.equal(norm.descricoes.longo.texto, longo.trim().slice(0, LIMITE_DA_DESCRICAO).trim(), 'o texto sai com até 60 letras');
  assert.equal(norm.descricoes.longo.texto.length <= LIMITE_DA_DESCRICAO, true);
  assert.notEqual(norm.descricoes.longo.texto, longo.trim(), 'o caso de fato passa do limite');
  assert.deepEqual(norm.descricoes.apagada, { texto: '', t: 12, por: 'cel-a' }, 'o vazio é a lápide de quem apagou');
  assert.deepEqual(norm.descricoes.carimboRuim, { texto: 'Celular novo do Bruno', t: 0, por: '' },
    'o carimbo ruim ganha o padrão, como nas outras coleções');
});

// Controles negativos: descricaoDe que devolve a função herdada para "constructor", ou que não trata a lápide.
test('escala: descricaoDe diz a descrição do convite, e o texto vazio quando não há', () => {
  assert.equal(descricaoDe(valido(), 'c1'), 'Celular novo do Bruno');
  assert.equal(descricaoDe(valido(), 'c2'), '', 'sem registro');
  assert.equal(descricaoDe({ ...valido(), descricoes: { c1: { ...descricao(), texto: '' } } }, 'c1'), '', 'na lápide');
  for (const ruim of ['constructor', '__proto__', 'id ruim', 42, null, undefined]) {
    assert.equal(descricaoDe(valido(), ruim), '', JSON.stringify(ruim));
  }
  assert.equal(descricaoDe(documentoVazio(), 'c1'), '');
  const herdada = Object.create({ c9: { texto: 'Herdada', t: 1, por: 'a' } });
  assert.equal(descricaoDe({ ...valido(), descricoes: herdada }, 'c9'), '', 'só o registro do próprio mapa conta, nunca um herdado');
});

// Controles negativos: aceitar a pessoa e o "ninguém" juntos (o aparelho não saberia qual vale), aceitar `ninguem` que
// não é booleano, ou uma pessoa que não é id (um nome herdado de Object.prototype viraria quem usa o aparelho).
test('escala: a identidade de um convite é uma pessoa, ninguém ou qualquer pessoa, e a malformada sai inteira', () => {
  const norm = normalizarDocumento({
    ...valido(),
    identidades: {
      c1: identidade(),
      semPessoa: { pessoa: null, ninguem: true, t: 9, por: 'cel-b' },
      qualquer: { pessoa: null, ninguem: false, t: 10, por: 'cel-a' },
      carimboRuim: { ...identidade(), t: -1, por: 3 },
      'id ruim': identidade(),
      asDuas: { pessoa: 'ana', ninguem: true, t: 1, por: 'a' },
      pessoaRuim: { pessoa: 'a b', ninguem: false, t: 1, por: 'a' },
      pessoaHerdada: { pessoa: 'constructor', ninguem: false, t: 1, por: 'a' },
      ninguemTexto: { pessoa: null, ninguem: 'sim', t: 1, por: 'a' },
      semNinguem: { pessoa: 'ana', t: 1, por: 'a' },
      semPessoaCampo: { ninguem: true, t: 1, por: 'a' },
      naoObjeto: 'ana',
    },
  });
  assert.deepEqual(Object.keys(norm.identidades).sort(), ['c1', 'carimboRuim', 'qualquer', 'semPessoa']);
  assert.deepEqual(norm.identidades.c1, identidade());
  assert.deepEqual(norm.identidades.semPessoa, { pessoa: null, ninguem: true, t: 9, por: 'cel-b' });
  assert.deepEqual(norm.identidades.qualquer, { pessoa: null, ninguem: false, t: 10, por: 'cel-a' });
  assert.deepEqual(norm.identidades.carimboRuim, { pessoa: 'ana', ninguem: false, t: 0, por: '' }, 'o carimbo ruim ganha o padrão');
});

// Controles negativos: ignorar o `ninguem` do registro do convite (o convite sem pessoa viraria um convite aberto na
// lista e na entrada), ou aceitá-lo junto de uma pessoa ou do Super administrador.
test('escala: o registro do convite leva o "ninguém em especial" só sem pessoa e sem Super administrador', () => {
  const bom = {
    pessoa: null, nome: 'Ninguém em especial', superAdmin: false, criadoEm: 1000,
    usadoPor: null, usadoEm: null, revogado: false, revogadoEm: null, t: 10, por: 'a',
  };
  const norm = normalizarDocumento({
    ...valido(),
    convites: {
      semPessoa: { ...bom, ninguem: true },
      aberto: { ...bom, nome: 'Convite aberto', ninguem: false },
      antigo: { ...bom, nome: 'Convite aberto' },
      comPessoa: { ...bom, pessoa: 'ana', ninguem: true },
      comSuper: { ...bom, superAdmin: true, ninguem: true },
      ninguemTexto: { ...bom, ninguem: 'sim' },
    },
  });
  assert.deepEqual(Object.keys(norm.convites).sort(), ['aberto', 'antigo', 'semPessoa']);
  assert.equal(norm.convites.semPessoa.ninguem, true);
  assert.equal(Object.hasOwn(norm.convites.aberto, 'ninguem'), false, 'o falso não é gravado: o registro de antes fica igual');
  assert.deepEqual(norm.convites.antigo, norm.convites.aberto, 'sem o campo ou com ele falso, o registro é o mesmo');
});
