/**
 * Testes de app/js/dominio/feriados.js: a Páscoa, os feriados embutidos de
 * Montenegro-RS, os que os usuários ligam, desligam e acrescentam, e a
 * conferência e a gravação deles.
 *
 * Os documentos daqui são escritos à mão e só passam por normalizarDocumento
 * nos testes da ida e volta e do acrescentado sem nome. O módulo também
 * precisa ler o documento do formato 2, que ainda não tem a coleção
 * `feriados` (deHoje).
 *
 * O que se espera está escrito à mão, de um calendário, e não sai das contas do
 * módulo: as datas da Páscoa, a lista de 2027 e as frases. Os documentos vão
 * congelados: uma função que alterasse o que recebeu lançaria TypeError, porque
 * os módulos são estritos.
 *
 * Dias da semana de referência: 2000-04-21 é sexta, 2026-12-24 é quinta,
 * 2026-12-25 é sexta e 2027-12-25 é sábado.
 *
 * Cada regra tem um caso que a viola sozinha. O controle negativo de cada teste
 * (a mutação do código que o faz falhar) vem no comentário dele.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { diaDaSemana, ehChave } from '../app/js/dominio/datas.js';
import { normalizarDocumento } from '../app/js/dominio/escala.js';
import {
  ehFeriado, feriadosDoAno, feriadosEntre, gravarFeriado, juntarRegras, pascoa, validarFeriado,
} from '../app/js/dominio/feriados.js';

const C = { t: 900, por: 'eu' };

/** Congela o valor por inteiro, para o teste pegar quem altera o que recebeu. */
function congelar(valor) {
  if (valor !== null && typeof valor === 'object') {
    Object.values(valor).forEach(congelar);
    Object.freeze(valor);
  }
  return valor;
}

const registro = (nome, ativo) => ({ nome, ativo, t: 1, por: 'x' });

/** O documento do formato 2: ainda sem a coleção `feriados`. */
const deHoje = () => congelar({ formato: 2, leitura: 1, pessoas: {}, dias: {}, ajustes: null, modelo: null });

/** Um documento com a coleção `feriados`, como o formato 3 a traz. */
const comRegistros = (feriados) => congelar({ ...deHoje(), formato: 3, feriados });

/** Os feriados de 2027 inteiros, de um calendário: [dia, nome, tipo]. A Páscoa de 2027 é 28/3. */
const LISTA_DE_2027 = [
  ['2027-01-01', 'Confraternização Universal', 'nacional'],
  ['2027-02-08', 'Carnaval', 'municipal'],
  ['2027-02-09', 'Carnaval', 'municipal'],
  ['2027-03-26', 'Paixão de Cristo', 'nacional'],
  ['2027-04-21', 'Tiradentes', 'nacional'],
  ['2027-05-01', 'Dia do Trabalho', 'nacional'],
  ['2027-05-05', 'Emancipação de Montenegro', 'municipal'],
  ['2027-05-27', 'Corpus Christi', 'municipal'],
  ['2027-06-24', 'São João Batista', 'municipal'],
  ['2027-09-07', 'Independência do Brasil', 'nacional'],
  ['2027-09-20', 'Revolução Farroupilha', 'estadual'],
  ['2027-10-12', 'Nossa Senhora Aparecida', 'nacional'],
  ['2027-11-02', 'Finados', 'nacional'],
  ['2027-11-15', 'Proclamação da República', 'nacional'],
  ['2027-11-20', 'Consciência Negra', 'nacional'],
  ['2027-12-25', 'Natal', 'nacional'],
].map(([dia, nome, tipo]) => ({ dia, nome, tipo, embutido: true, ativo: true }));

// ---------------------------------------------------------------- A Páscoa

/**
 * As datas da Páscoa: as sete do passo; as mais cedo e mais tarde possíveis
 * (22/3 em 1818 e 2285, 25/4 em 1943 e 2038); e 1954 e 1981, os anos em que a
 * correção do termo `m` do algoritmo muda a data (sem ela sairiam 25/4 e 26/4).
 */
const PASCOAS = [
  [2026, '2026-04-05'], [2027, '2027-03-28'], [2028, '2028-04-16'], [2029, '2029-04-01'], [2030, '2030-04-21'],
  [2000, '2000-04-23'], [2038, '2038-04-25'],
  [1818, '1818-03-22'], [1943, '1943-04-25'], [2285, '2285-03-22'],
  [1954, '1954-04-18'], [1981, '1981-04-19'],
];

test('feriados: a Páscoa, nas datas conhecidas', () => {
  // Controle negativo: errar um termo do algoritmo (o 15 do h, o 32 do l, o termo m ou o g) faz algum ano falhar.
  for (const [ano, esperada] of PASCOAS) assert.equal(pascoa(ano), esperada, `Páscoa de ${ano}`);
});

/** As constantes M e N da conta de Gauss, por faixa de anos: [de, até, M, N]. */
const GAUSS = [
  [1583, 1699, 22, 2], [1700, 1799, 23, 3], [1800, 1899, 23, 4], [1900, 2099, 24, 5], [2100, 2199, 24, 6], [2200, 2299, 25, 0],
];

/** A Páscoa pela conta de Gauss, escrita à parte do módulo: uma segunda fórmula, e não uma cópia da primeira. */
function pascoaDeGauss(ano) {
  const [, , m, n] = GAUSS.find(([de, ate]) => ano >= de && ano <= ate);
  const a = ano % 19;
  const d = (19 * a + m) % 30;
  const e = (2 * (ano % 4) + 4 * (ano % 7) + 6 * d + n) % 7;
  // Dias contados de 1.º de março; as duas exceções da conta empurram 26/4 para 19/4 e 25/4 para 18/4.
  let dia = 22 + d + e;
  if (d === 29 && e === 6) dia = 31 + 19;
  else if (d === 28 && e === 6 && a > 10) dia = 31 + 18;
  const doisDigitos = (numero) => String(numero).padStart(2, '0');
  return dia <= 31 ? `${ano}-03-${doisDigitos(dia)}` : `${ano}-04-${doisDigitos(dia - 31)}`;
}

test('feriados: a Páscoa cai num domingo entre 22/3 e 25/4 e bate com a conta de Gauss, de 1583 a 2299', () => {
  // Controle negativo: o termo f (os séculos), que as datas conhecidas não pegam, só falha aqui, nos anos 1700.
  for (let ano = 1583; ano <= 2299; ano += 1) {
    const dia = pascoa(ano);
    assert.equal(diaDaSemana(dia), 0, `Páscoa de ${ano} (${dia}) não é domingo`);
    assert.ok(dia >= `${ano}-03-22` && dia <= `${ano}-04-25`, `Páscoa de ${ano} (${dia}) fora de 22/3 a 25/4`);
    assert.equal(dia, pascoaDeGauss(ano), `Páscoa de ${ano}: o módulo diz ${dia}, a conta de Gauss diz ${pascoaDeGauss(ano)}`);
  }
});

test('feriados: pascoa recusa o que não é um ano', () => {
  for (const ruim of [NaN, Infinity, 2026.5, '2026', null, undefined, 50]) {
    assert.throws(() => pascoa(ruim), TypeError, String(ruim));
  }
});

// ------------------------------------------------------ Os embutidos, por regra

test('feriados: a lista de 2027 inteira, com nomes e tipos, para o documento sem a coleção e para o com ela vazia', () => {
  // Controle negativo: mudar o dia de uma regra (24/6 para 25/6) ou o deslocamento do Carnaval (-48 para -49) falha aqui.
  for (const documento of [deHoje(), { ...deHoje(), feriados: null }, comRegistros({})]) {
    assert.deepEqual(feriadosDoAno(documento, 2027), LISTA_DE_2027);
  }
  assert.equal(LISTA_DE_2027.length, 16);
});

test('feriados: Carnaval, Paixão de Cristo e Corpus Christi andam com a Páscoa', () => {
  // [ano, Carnaval na segunda, Carnaval na terça, Paixão, Corpus Christi], contados à mão de um calendário.
  const moveis = [
    [2026, '2026-02-16', '2026-02-17', '2026-04-03', '2026-06-04'],
    [2027, '2027-02-08', '2027-02-09', '2027-03-26', '2027-05-27'],
    [2028, '2028-02-28', '2028-02-29', '2028-04-14', '2028-06-15'],
  ];
  for (const [ano, segunda, terca, paixao, corpus] of moveis) {
    assert.deepEqual([segunda, terca, paixao, corpus].map(diaDaSemana), [1, 2, 5, 4], `os dias da semana de ${ano}`);
    const lista = feriadosDoAno(deHoje(), ano);
    const diasDe = (nome) => lista.filter((feriado) => feriado.nome === nome).map((feriado) => feriado.dia);
    assert.deepEqual(diasDe('Carnaval'), [segunda, terca], `Carnaval de ${ano}`);
    assert.deepEqual(diasDe('Paixão de Cristo'), [paixao], `Paixão de ${ano}`);
    assert.deepEqual(diasDe('Corpus Christi'), [corpus], `Corpus Christi de ${ano}`);
  }
});

test('feriados: duas regras no mesmo dia viram um feriado só, com os nomes juntos (2000 e 2038)', () => {
  // Controle negativo: sem juntar, o dia sai com o nome de uma regra só (ou duas vezes) e a lista perde um feriado.
  assert.equal(diaDaSemana('2000-04-21'), 5);
  const de2000 = feriadosDoAno(deHoje(), 2000);
  assert.deepEqual(de2000.filter((feriado) => feriado.dia === '2000-04-21'), [
    { dia: '2000-04-21', nome: 'Paixão de Cristo e Tiradentes', tipo: 'nacional', embutido: true, ativo: true },
  ]);
  assert.equal(de2000.length, 15);

  const de2038 = feriadosDoAno(deHoje(), 2038);
  assert.deepEqual(de2038.filter((feriado) => feriado.dia === '2038-06-24'), [
    { dia: '2038-06-24', nome: 'Corpus Christi e São João Batista', tipo: 'municipal', embutido: true, ativo: true },
  ]);
  assert.equal(de2038.length, 15);
});

test('feriados: juntarRegras fica com o tipo mais amplo (nacional, estadual, municipal) e a ordem das regras', () => {
  // Nenhum ano real junta tipos diferentes; sem este caso, o tipo mais amplo não teria teste.
  // Controle negativo: inverter a precedência (trocar < por >) ou deixar de juntar falha aqui.
  const regras = [
    { dia: '2027-03-01', nome: 'A', tipo: 'municipal' },
    { dia: '2027-03-01', nome: 'B', tipo: 'nacional' },
    { dia: '2027-03-02', nome: 'C', tipo: 'municipal' },
    { dia: '2027-03-02', nome: 'D', tipo: 'estadual' },
    { dia: '2027-03-03', nome: 'E', tipo: 'estadual' },
    { dia: '2027-03-03', nome: 'F', tipo: 'nacional' },
    { dia: '2027-03-03', nome: 'G', tipo: 'municipal' },
    { dia: '2027-03-04', nome: 'H', tipo: 'municipal' },
    { dia: '2027-03-05', nome: 'I', tipo: 'estadual' },
    { dia: '2027-03-05', nome: 'I', tipo: 'estadual' },
  ];
  assert.deepEqual(juntarRegras(regras), [
    { dia: '2027-03-01', nome: 'A e B', tipo: 'nacional' },
    { dia: '2027-03-02', nome: 'C e D', tipo: 'estadual' },
    { dia: '2027-03-03', nome: 'E, F e G', tipo: 'nacional' },
    { dia: '2027-03-04', nome: 'H', tipo: 'municipal' },
    { dia: '2027-03-05', nome: 'I', tipo: 'estadual' },
  ]);
  assert.deepEqual(juntarRegras([...regras].reverse()).map((feriado) => feriado.dia), ['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-04', '2027-03-05'], 'sai em ordem de dia');
});

test('feriados: de 1583 a 2299 a lista vem em ordem, sem dia repetido, e só 23/4 e 25/4 na Páscoa juntam regras', () => {
  const tipos = new Set(['nacional', 'estadual', 'municipal']);
  for (let ano = 1583; ano <= 2299; ano += 1) {
    const lista = feriadosDoAno(deHoje(), ano);
    const dias = lista.map((feriado) => feriado.dia);
    assert.deepEqual(dias, [...new Set(dias)].sort(), `os dias de ${ano} em ordem e sem repetir`);
    assert.ok(dias.every((dia) => ehChave(dia) && dia.startsWith(`${ano}-`)), `os dias de ${ano} existem e são do ano`);
    assert.ok(lista.every((feriado) => feriado.nome.length <= 40 && tipos.has(feriado.tipo) && feriado.embutido && feriado.ativo), `os nomes e tipos de ${ano}`);
    const seEncontram = pascoa(ano).endsWith('-04-23') || pascoa(ano).endsWith('-04-25');
    assert.equal(lista.length, seEncontram ? 15 : 16, `quantos feriados em ${ano}`);
  }
});

// ----------------------------------------------------- Os registros do documento

test('feriados: os registros desligam, religam, acrescentam e removem', () => {
  // Controle negativo: ler a coleção como {} (ignorar os registros) faz este teste e os de gravação falharem; ignorar só o
  // liga e desliga do embutido, ou só os acrescentados, falha aqui também.
  const documento = comRegistros({
    '2027-12-25': registro('Natal', false),
    '2027-09-07': registro('Outro nome', true),
    '2027-12-24': registro('Ponto facultativo', true),
    '2027-12-31': registro('Recesso', false),
    '2027-02-30': registro('Dia que não existe', true),
    '2027-12-23': { nome: 'Malformado', ativo: 'sim', t: 1, por: 'x' },
  });
  assert.deepEqual(feriadosEntre(documento, '2027-12-20', '2027-12-31'), [
    { dia: '2027-12-24', nome: 'Ponto facultativo', tipo: 'marcado', embutido: false, ativo: true },
    { dia: '2027-12-25', nome: 'Natal', tipo: 'nacional', embutido: true, ativo: false },
  ]);
  assert.deepEqual(feriadosEntre(documento, '2027-09-07', '2027-09-07'), [
    { dia: '2027-09-07', nome: 'Independência do Brasil', tipo: 'nacional', embutido: true, ativo: true },
  ]);
  assert.equal(ehFeriado(documento, '2027-12-25'), false, 'o embutido desligado não conta');
  assert.equal(ehFeriado(documento, '2027-12-24'), true, 'o acrescentado conta');
  assert.equal(ehFeriado(documento, '2027-12-31'), false, 'o acrescentado removido não conta');
  assert.equal(ehFeriado(documento, '2027-09-07'), true, 'o embutido religado conta');
  assert.equal(ehFeriado(documento, '2027-12-23'), false, 'um registro malformado não vira feriado');
  assert.equal(feriadosDoAno(documento, 2027).length, 17, 'as 16 regras, desligada ou não, e o acrescentado');
});

test('feriados: só vale o registro do próprio documento, não o herdado', () => {
  // Controle negativo: ler a chave sem Object.hasOwn faz o Natal herdado valer como desligado.
  const herdado = Object.create({ '2027-12-25': registro('Natal', false), '2027-12-24': registro('Ponto facultativo', true) });
  const documento = { ...deHoje(), feriados: herdado };
  assert.equal(ehFeriado(documento, '2027-12-25'), true);
  assert.equal(ehFeriado(documento, '2027-12-24'), false);
});

test('feriados: feriadosEntre atravessa o ano e inclui as duas pontas', () => {
  const documento = comRegistros({ '2026-12-25': registro('Natal', false), '2026-12-31': registro('Recesso', true) });
  assert.deepEqual(feriadosEntre(documento, '2026-12-20', '2027-01-02').map((f) => [f.dia, f.nome, f.tipo, f.ativo]), [
    ['2026-12-25', 'Natal', 'nacional', false],
    ['2026-12-31', 'Recesso', 'marcado', true],
    ['2027-01-01', 'Confraternização Universal', 'nacional', true],
  ]);
  assert.deepEqual(feriadosEntre(documento, '2026-12-25', '2026-12-25').map((f) => f.dia), ['2026-12-25'], 'a ponta do começo entra');
  assert.deepEqual(feriadosEntre(documento, '2027-01-01', '2027-01-01').map((f) => f.dia), ['2027-01-01'], 'a ponta do fim entra');
  assert.deepEqual(feriadosEntre(documento, '2027-01-02', '2027-02-07'), [], 'sem feriado no meio');
  assert.deepEqual(feriadosEntre(documento, '2027-01-02', '2027-01-01'), [], 'o intervalo ao contrário é vazio');

  const longo = feriadosEntre(deHoje(), '2026-12-31', '2028-01-01');
  assert.equal(longo.length, 17, '2027 inteiro e o 1/1 de 2028');
  assert.deepEqual([longo[0].dia, longo.at(-1).dia], ['2027-01-01', '2028-01-01']);
});

// ------------------------------------------------------------------- A gravação

test('feriados: gravarFeriado carimba só o dia gravado e não altera o documento recebido', () => {
  // Controle negativo: carimbar todos os registros (e não só o gravado) troca o objeto dos outros e falha aqui.
  const documento = comRegistros({ '2027-12-25': registro('Natal', false), '2027-12-24': registro('Ponto facultativo', true) });
  const novo = gravarFeriado(documento, '2027-12-31', { nome: 'Recesso', ativo: true }, C);
  assert.deepEqual(novo.feriados['2027-12-31'], { nome: 'Recesso', ativo: true, t: 900, por: 'eu' });
  assert.equal(novo.feriados['2027-12-25'], documento.feriados['2027-12-25'], 'o outro registro é o mesmo objeto, sem carimbo novo');
  assert.equal(novo.feriados['2027-12-24'], documento.feriados['2027-12-24']);
  assert.deepEqual(Object.keys(novo.feriados).sort(), ['2027-12-24', '2027-12-25', '2027-12-31']);
  assert.equal(novo.pessoas, documento.pessoas, 'o resto do documento é o mesmo');
  assert.deepEqual(Object.keys(documento.feriados).sort(), ['2027-12-24', '2027-12-25'], 'o documento recebido não ganhou o dia');
});

test('feriados: gravarFeriado sem mudança de conteúdo devolve o mesmo documento', () => {
  // Controle negativo: tirar o atalho do embutido (ou do acrescentado) devolve um documento novo e falha aqui.
  const documento = comRegistros({
    '2027-12-25': registro('Natal', false),
    '2027-12-24': registro('Ponto facultativo', true),
    '2027-12-31': registro('Recesso', false),
  });
  const iguais = [
    ['2027-12-25', { nome: 'Natal', ativo: false }, 'o embutido já está desligado'],
    ['2027-12-25', { nome: 'Outro nome', ativo: false }, 'num dia embutido o nome não conta'],
    ['2027-12-24', { nome: 'Ponto facultativo', ativo: true }, 'o mesmo acrescentado'],
    ['2027-12-24', { nome: '  Ponto facultativo  ', ativo: true }, 'o nome aparado é o mesmo'],
    ['2027-12-31', { nome: 'Recesso', ativo: false }, 'já está removido'],
    ['2027-12-20', { nome: 'Nada', ativo: false }, 'remover o que não existe'],
    ['2027-11-15', { nome: 'Proclamação da República', ativo: true }, 'religar o que já está ligado, sem registro'],
  ];
  for (const [dia, dados, motivo] of iguais) assert.equal(gravarFeriado(documento, dia, dados, C), documento, `${dia}: ${motivo}`);

  const hoje = deHoje();
  assert.equal(gravarFeriado(hoje, '2027-11-15', { nome: 'Proclamação da República', ativo: true }, C), hoje);
  assert.equal(gravarFeriado(hoje, '2027-12-24', { nome: 'Recesso', ativo: false }, C), hoje);
});

test('feriados: gravarFeriado desliga, religa, acrescenta e remove, e quem lê vê a mudança', () => {
  const hoje = deHoje();
  const desligado = gravarFeriado(hoje, '2027-12-25', { nome: 'Natal', ativo: false }, { t: 10, por: 'a' });
  assert.deepEqual(desligado.feriados, { '2027-12-25': { nome: 'Natal', ativo: false, t: 10, por: 'a' } }, 'o documento sem a coleção ganha a coleção');
  assert.equal(ehFeriado(desligado, '2027-12-25'), false);
  assert.equal(feriadosEntre(desligado, '2027-12-25', '2027-12-25')[0].ativo, false);

  const religado = gravarFeriado(desligado, '2027-12-25', { nome: 'Natal', ativo: true }, { t: 20, por: 'b' });
  assert.notEqual(religado, desligado);
  assert.deepEqual(religado.feriados['2027-12-25'], { nome: 'Natal', ativo: true, t: 20, por: 'b' });
  assert.equal(ehFeriado(religado, '2027-12-25'), true);

  const marcado = gravarFeriado(religado, '2027-12-24', { nome: '  Ponto facultativo  ', ativo: true }, { t: 30, por: 'a' });
  assert.deepEqual(marcado.feriados['2027-12-24'], { nome: 'Ponto facultativo', ativo: true, t: 30, por: 'a' });
  assert.deepEqual(feriadosEntre(marcado, '2027-12-24', '2027-12-24'), [
    { dia: '2027-12-24', nome: 'Ponto facultativo', tipo: 'marcado', embutido: false, ativo: true },
  ]);

  const removido = gravarFeriado(marcado, '2027-12-24', { nome: 'Ponto facultativo', ativo: false }, { t: 40, por: 'b' });
  assert.deepEqual(removido.feriados['2027-12-24'], { nome: 'Ponto facultativo', ativo: false, t: 40, por: 'b' }, 'a lápide fica, com o nome');
  assert.deepEqual(feriadosEntre(removido, '2027-12-24', '2027-12-24'), []);
  assert.equal(ehFeriado(removido, '2027-12-24'), false);

  const deNovo = gravarFeriado(removido, '2027-12-24', { nome: 'Recesso', ativo: true }, { t: 50, por: 'a' });
  assert.deepEqual(feriadosEntre(deNovo, '2027-12-24', '2027-12-24').map((feriado) => feriado.nome), ['Recesso'], 'marcar de novo o dia removido o traz de volta');
});

test('feriados: o nome gravado é o da regra no dia embutido e o do feriado na lápide, e não o recebido', () => {
  // Controle negativo: gravar o nome recebido no dia embutido, ou na lápide do acrescentado removido, falha aqui.
  const desligado = gravarFeriado(deHoje(), '2027-12-25', { nome: 'Outro', ativo: false }, C);
  assert.equal(desligado.feriados['2027-12-25'].nome, 'Natal');
  const desligadoSemNome = gravarFeriado(deHoje(), '2027-12-25', { ativo: false }, C);
  assert.equal(desligadoSemNome.feriados['2027-12-25'].nome, 'Natal', 'a tela pode desligar sem mandar o nome');

  const marcado = gravarFeriado(deHoje(), '2027-12-24', { nome: 'Ponto facultativo', ativo: true }, C);
  const removido = gravarFeriado(marcado, '2027-12-24', { nome: 'Outro', ativo: false }, { t: 901, por: 'eu' });
  assert.equal(removido.feriados['2027-12-24'].nome, 'Ponto facultativo');
  const removidoSemNome = gravarFeriado(marcado, '2027-12-24', { ativo: false }, { t: 901, por: 'eu' });
  assert.equal(removidoSemNome.feriados['2027-12-24'].nome, 'Ponto facultativo');
});

test('feriados: o que gravarFeriado escreve atravessa a normalização igual', () => {
  // Controle negativo: a normalização descartar o registro desligado ou a lápide, ou gravarFeriado escrever um
  // registro que ela não guarda igual, falha aqui.
  let documento = normalizarDocumento({ formato: 3, leitura: 1, pessoas: {}, dias: {}, ajustes: null, feriados: {} });
  const gravacoes = [
    ['2027-12-25', { nome: 'Natal', ativo: false }],
    ['2027-12-24', { nome: '  Ponto facultativo  ', ativo: true }],
    ['2027-11-15', { ativo: false }],
    ['2027-12-31', { nome: 'B'.repeat(50), ativo: true }],
    ['2027-12-24', { nome: 'Ponto facultativo', ativo: false }],
    ['2027-12-25', { nome: 'Natal', ativo: true }],
  ];
  gravacoes.forEach(([dia, dados], i) => { documento = gravarFeriado(documento, dia, dados, { t: 100 + i, por: 'eu' }); });
  assert.equal(Object.keys(documento.feriados).length, 4, 'as seis gravações mudaram quatro dias');

  const relido = normalizarDocumento(JSON.parse(JSON.stringify(documento)));
  assert.deepEqual(relido.feriados, documento.feriados);
  assert.deepEqual(feriadosDoAno(relido, 2027), feriadosDoAno(documento, 2027));
});

test('feriados: o acrescentado sem nome, que só um documento de fora traz, não é feriado', () => {
  // gravarFeriado nunca grava um acrescentado sem nome, mas a normalização guarda o registro com o nome vazio.
  // Controle negativo: listar o acrescentado sem conferir o nome (feriadosEntre) falha aqui.
  const documento = normalizarDocumento({
    formato: 3, leitura: 1, pessoas: {}, dias: {}, ajustes: null,
    feriados: { '2027-12-24': { nome: '   ', ativo: true, t: 1, por: 'x' } },
  });
  assert.equal(documento.feriados['2027-12-24'].nome, '', 'a normalização guarda o registro');
  assert.deepEqual(feriadosEntre(documento, '2027-12-24', '2027-12-24'), []);
  assert.equal(ehFeriado(documento, '2027-12-24'), false);
  assert.deepEqual(validarFeriado(documento, { dia: '2027-12-24', nome: 'Ponto facultativo' }), {});
  const marcado = gravarFeriado(documento, '2027-12-24', { nome: 'Ponto facultativo', ativo: true }, C);
  assert.deepEqual(feriadosEntre(marcado, '2027-12-24', '2027-12-24').map((feriado) => feriado.nome), ['Ponto facultativo']);
});

test('feriados: gravarFeriado apara o nome e corta em 40 letras', () => {
  // Controle negativo: tirar o corte, ou o último aparo, falha aqui.
  const longo = gravarFeriado(deHoje(), '2027-12-24', { nome: `  ${'A'.repeat(45)}  `, ativo: true }, C);
  assert.equal(longo.feriados['2027-12-24'].nome, 'A'.repeat(40));
  // O corte que deixa um espaço na ponta é aparado de novo, como a normalização do nome faz.
  const ponta = gravarFeriado(deHoje(), '2027-12-24', { nome: `${'B'.repeat(39)} C`, ativo: true }, C);
  assert.equal(ponta.feriados['2027-12-24'].nome, 'B'.repeat(39));
});

test('feriados: gravarFeriado não grava feriado sem nome nem um ativo que não é booleano', () => {
  const documento = deHoje();
  assert.equal(gravarFeriado(documento, '2027-12-24', { nome: '   ', ativo: true }, C), documento);
  assert.equal(gravarFeriado(documento, '2027-12-24', { nome: 'Recesso' }, C), documento);
  assert.equal(gravarFeriado(documento, '2027-12-24', { nome: 'Recesso', ativo: 'sim' }, C), documento);
});

// ------------------------------------------------------------- A conferência

test('feriados: validarFeriado diz o que corrigir, com as frases do plano', () => {
  // Controle negativo: contar 40 como longo (> trocado por >=), não aparar antes de medir, ou tratar o desligado como
  // ligado, falha aqui.
  const semRegistros = deHoje();
  const natalDesligado = comRegistros({ '2026-12-25': registro('Natal', false) });
  const comMarcado = comRegistros({ '2026-12-24': registro('Ponto facultativo', true), '2026-12-31': registro('Recesso', false) });
  const quarenta = 'A'.repeat(40);

  assert.deepEqual(validarFeriado(semRegistros, { dia: '', nome: 'Recesso' }), { dia: 'Escolha o dia do feriado.' });
  assert.deepEqual(validarFeriado(semRegistros, { dia: '2026-12-23', nome: '' }), { nome: 'Escreva o nome do feriado.' });
  assert.deepEqual(validarFeriado(semRegistros, { dia: '2026-12-23', nome: '   ' }), { nome: 'Escreva o nome do feriado.' });
  assert.deepEqual(validarFeriado(semRegistros, { dia: '2026-12-23' }), { nome: 'Escreva o nome do feriado.' });
  assert.deepEqual(validarFeriado(semRegistros, { dia: '2026-12-23', nome: `${quarenta}A` }), { nome: 'Use até 40 letras no nome.' });
  assert.deepEqual(validarFeriado(semRegistros, { dia: '2026-12-23', nome: quarenta }), {}, '40 letras cabem');
  assert.deepEqual(validarFeriado(semRegistros, { dia: '2026-12-23', nome: `  ${quarenta}   ` }), {}, 'os espaços das pontas não contam');
  assert.deepEqual(validarFeriado(semRegistros, { dia: '2026-12-23', nome: 'Recesso' }), {});

  assert.deepEqual(validarFeriado(semRegistros, { dia: '2026-12-25', nome: 'Recesso' }), { dia: 'Sex, 25 de dez já é feriado: Natal.' });
  assert.deepEqual(validarFeriado(natalDesligado, { dia: '2026-12-25', nome: 'Recesso' }), {
    dia: 'Sex, 25 de dez já tem o feriado Natal, que está desligado. Ligue-o na lista.',
  });
  assert.deepEqual(validarFeriado(comMarcado, { dia: '2026-12-24', nome: 'Outro' }), { dia: 'Qui, 24 de dez já é feriado: Ponto facultativo.' });
  assert.deepEqual(validarFeriado(comMarcado, { dia: '2026-12-31', nome: 'Recesso' }), {}, 'o dia de um feriado removido pode ser marcado de novo');
  assert.deepEqual(validarFeriado(semRegistros, { dia: '2000-04-21', nome: 'Recesso' }), {
    dia: 'Sex, 21 de abr já é feriado: Paixão de Cristo e Tiradentes.',
  }, 'o nome do feriado de duas regras vem junto');
  assert.deepEqual(validarFeriado(semRegistros, { dia: '2026-12-25', nome: '' }), {
    dia: 'Sex, 25 de dez já é feriado: Natal.', nome: 'Escreva o nome do feriado.',
  }, 'dia e nome se conferem à parte');
});

// ------------------------------------------------------- O que vem de fora

const DE_FORA = ['constructor', '__proto__', 'toString', 'hasOwnProperty', '2027-02-30', '2027-13-01', '2027-1-1', '', null, undefined, 20271225, ['2027-12-25']];
const ANOS_DE_FORA = [NaN, 'constructor', null, undefined, 2027.5, -5, 99, 10000];

test('feriados: um id vindo de fora dá vazio, recusa ou falso, sem lançar', () => {
  // Controle negativo: tirar a conferência do dia (ehChave) de feriadosEntre ou de gravarFeriado falha aqui.
  const hostil = congelar({
    ...deHoje(),
    feriados: JSON.parse('{"__proto__": {"nome": "x", "ativo": true, "t": 1, "por": "x"}, "constructor": {"nome": "y", "ativo": true, "t": 1, "por": "x"}}'),
  });
  for (const documento of [deHoje(), hostil]) {
    for (const id of DE_FORA) {
      const rotulo = String(id);
      assert.equal(ehFeriado(documento, id), false, rotulo);
      assert.deepEqual(feriadosEntre(documento, id, '2027-12-31'), [], rotulo);
      assert.deepEqual(feriadosEntre(documento, '2027-01-01', id), [], rotulo);
      assert.deepEqual(validarFeriado(documento, { dia: id, nome: 'Recesso' }), { dia: 'Escolha o dia do feriado.' }, rotulo);
      assert.equal(gravarFeriado(documento, id, { nome: 'Recesso', ativo: true }, C), documento, rotulo);
      assert.equal(gravarFeriado(documento, id, { nome: 'Recesso', ativo: false }, C), documento, rotulo);
    }
    for (const ano of ANOS_DE_FORA) assert.deepEqual(feriadosDoAno(documento, ano), [], String(ano));
    assert.deepEqual(feriadosDoAno(documento, 2027), LISTA_DE_2027, 'as chaves hostis do documento não viram feriado');
  }
  assert.equal({}.ativo, undefined, 'nenhum registro foi parar no protótipo');
});

// ------------------------------------------------------------------ Domínio puro

test('feriados: nada aqui lê o relógio nem sorteia', () => {
  // Controle negativo: um Date.now() em qualquer função exportada faz este teste lançar.
  const DataReal = Date;
  const sorteioReal = Math.random;
  globalThis.Date = class extends DataReal {
    constructor(...argumentos) {
      if (argumentos.length === 0) throw new Error('new Date() sem argumento');
      super(...argumentos);
    }

    static now() {
      throw new Error('Date.now()');
    }
  };
  Math.random = () => {
    throw new Error('Math.random()');
  };
  try {
    const documento = comRegistros({ '2027-12-24': registro('Ponto facultativo', true), '2027-12-25': registro('Natal', false) });
    pascoa(2027);
    feriadosDoAno(documento, 2027);
    feriadosEntre(documento, '2026-12-01', '2028-03-01');
    ehFeriado(documento, '2027-12-24');
    validarFeriado(documento, { dia: '2027-12-25', nome: 'Natal' });
    gravarFeriado(documento, '2027-12-31', { nome: 'Recesso', ativo: true }, C);
    gravarFeriado(documento, '2027-12-25', { nome: 'Natal', ativo: true }, C);
  } finally {
    globalThis.Date = DataReal;
    Math.random = sorteioReal;
  }
});
