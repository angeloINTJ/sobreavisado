/**
 * Testes de app/js/dominio/pedidos.js: pedidos de troca e de passar dias entre colegas. Criar, aceitar, recusar e
 * cancelar; a situação de cada pedido; as listas de uma pessoa; os dias que ela pode passar.
 *
 * O "agora" é a quinta 03/12/2026, às 12:00, com a passagem às 08:00: o dia de plantão em curso é o 03/12 e o 02/12 já
 * está encerrado. 01/12 é terça.
 *
 * A escala de referência:
 *   02/12 ana (encerrado) · 03/12 ana (em curso) · 04/12 ana · 05/12 bruno · 06/12 ana · 07/12 carla ·
 *   08/12 bruno · 09/12 carla · 10/12 registro de ninguém · 11/12 sem registro
 *   velho saiu do revezamento.
 *
 * Cada regra tem um caso que viola só ela: tirar a regra do código faz o caso dela falhar. O documento de entrada vai
 * congelado, então uma edição que o alterasse lançaria TypeError; e toda recusa confere que o documento volta o mesmo
 * (a mesma referência) e que o motivo é uma frase da tela, com maiúscula e ponto.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { somarDias } from '../app/js/dominio/datas.js';
import { LIMITE_DO_PEDIDO, normalizarDocumento } from '../app/js/dominio/escala.js';
import {
  aceitarPedido, cancelarPedido, criarPedido, diasDaPessoa, pedidoGravado, pedidosDe, pedidosPara, recusarPedido,
  situacaoDoPedido,
} from '../app/js/dominio/pedidos.js';
import { fimDoDia } from '../app/js/dominio/plantao.js';

const C = { t: 500, por: 'eu' };
const AGORA = new Date(2026, 11, 3, 12, 0);

const cadastro = (nome, ordem, removida = false) => ({ nome, telefone: '', foto: null, ordem, removida, t: 1, por: 'x' });
const escalado = (p) => ({ p, t: 1, por: 'x' });
const ausencia = (pessoa, inicio, fim, tipo = 'ferias', removida = false) => ({ pessoa, inicio, fim, tipo, removida, t: 1, por: 'x' });
const pedido = (de, para, entrega, recebe, estado = 'pendente', t = 10) => ({ de, para, entrega, recebe, estado, t, por: 'x' });

function base() {
  return {
    formato: 10,
    leitura: 1,
    pessoas: { ana: cadastro('Ana', 0), bruno: cadastro('Bruno', 1), carla: cadastro('Carla', 2), velho: cadastro('Velho', 3, true) },
    dias: {
      '2026-12-02': escalado('ana'), '2026-12-03': escalado('ana'), '2026-12-04': escalado('ana'), '2026-12-05': escalado('bruno'),
      '2026-12-06': escalado('ana'), '2026-12-07': escalado('carla'), '2026-12-08': escalado('bruno'), '2026-12-09': escalado('carla'),
      '2026-12-10': escalado(null),
    },
    ajustes: { horaPassagem: '08:00', primeiroDia: 1, t: 1, por: 'x' },
    pedidos: {},
    propostas: {},
    aceites: {},
    ausencias: {},
    feriados: {},
    propostaHora: null,
    aceitesHora: {},
    convites: {},
    exportacao: null,
    acessos: {},
    vinculos: {},
    descricoes: {},
    identidades: {},
  };
}

/** O documento de referência com outros pedidos no lugar dos dele. */
const comPedidos = (pedidos) => ({ ...base(), pedidos });

/** A troca da Ana com o Bruno, pendente: o 04 da Ana pelo 05 do Bruno. */
const docComTroca = () => comPedidos({ troca: pedido('ana', 'bruno', ['2026-12-04'], ['2026-12-05']) });

const TROCA = { de: 'ana', para: 'bruno', entrega: ['2026-12-04'], recebe: ['2026-12-05'] };

/** Congela o valor por dentro: uma gravação nele lança TypeError, e o teste conhece quem mexeu na entrada. */
function congelar(valor) {
  if (valor && typeof valor === 'object' && !Object.isFrozen(valor)) {
    Object.freeze(valor);
    Object.values(valor).forEach(congelar);
  }
  return valor;
}

/** O documento com uma edição à mão (a que o código testado não faz), já congelado. */
function com(doc, editar) {
  const copia = structuredClone(doc);
  editar(copia);
  return congelar(copia);
}

/** As chaves (coleção/chave) dos registros carimbados com C, em ordem: o que a edição de fato carimbou. */
function carimbados(doc) {
  const achados = [];
  for (const colecao of ['pessoas', 'dias', 'pedidos', 'propostas', 'aceites', 'ausencias']) {
    for (const [chave, registro] of Object.entries(doc[colecao])) if (registro.t === C.t) achados.push(`${colecao}/${chave}`);
  }
  if (doc.ajustes?.t === C.t) achados.push('ajustes');
  return achados.sort();
}

/** Confere uma recusa: nada gravado (o documento volta o mesmo) e um motivo que é uma frase da tela. */
function assertRecusa(resultado, doc, esperado, rotulo) {
  assert.equal(resultado.documento, doc, `${rotulo}: nada é gravado, e o documento volta o mesmo`);
  assert.equal(typeof resultado.motivo, 'string', `${rotulo}: o motivo é uma frase`);
  assert.match(resultado.motivo, /^\p{Lu}.*\.$/u, `${rotulo}: maiúscula no começo e ponto no fim`);
  assert.doesNotMatch(resultado.motivo, /!/, `${rotulo}: sem exclamação`);
  if (esperado instanceof RegExp) assert.match(resultado.motivo, esperado, rotulo);
  else assert.equal(resultado.motivo, esperado, rotulo);
}

const NAO_CRIOU = 'Este pedido não pôde ser criado. Tente de novo.';
const SEM_PEDIDO = 'Este pedido ainda não chegou a este aparelho. Sincronize e tente de novo.';

test('pedidos: o documento de referência é um documento válido', () => {
  // Confere o arnês: se a referência não atravessasse a normalização, a ida e volta dos casos abaixo não provaria nada.
  assert.deepEqual(normalizarDocumento(base()), base());
  assert.deepEqual(normalizarDocumento(docComTroca()), docComTroca());
});

// --- criarPedido ---

test('pedidos: criar grava o pedido pendente, carimba só ele e deixa a escala como está', () => {
  const doc = congelar(base());
  const { documento, motivo } = criarPedido(doc, 'p1', TROCA, AGORA, C);
  assert.equal(motivo, null);
  assert.deepEqual(documento.pedidos.p1, { ...TROCA, estado: 'pendente', t: 500, por: 'eu' });
  assert.deepEqual({ ...documento, pedidos: {} }, base(), 'só o pedido entrou');
  assert.deepEqual(carimbados(documento), ['pedidos/p1']);
  assert.deepEqual(normalizarDocumento(documento), documento, 'o registro sobrevive à normalização');
});

test('pedidos: criar para passar dias leva recebe vazio, e as listas ficam em ordem e sem repetição', () => {
  const dados = { de: 'ana', para: 'bruno', entrega: ['2026-12-06', '2026-12-04', '2026-12-06'] };
  const { documento, motivo } = criarPedido(congelar(base()), 'p1', dados, AGORA, C);
  assert.equal(motivo, null);
  assert.deepEqual(documento.pedidos.p1.entrega, ['2026-12-04', '2026-12-06']);
  assert.deepEqual(documento.pedidos.p1.recebe, []);
  assert.deepEqual(normalizarDocumento(documento), documento);
});

test('pedidos: criar recusa quem não é dono do dia que entrega, nem do dia que recebe', () => {
  const doc = congelar(base());
  const recusar = (dados, esperado, rotulo) => assertRecusa(criarPedido(doc, 'p1', { ...TROCA, ...dados }, AGORA, C), doc, esperado, rotulo);
  // Quem lê é quem cria: o fato sobre o dia leva o que fazer.
  recusar({ entrega: ['2026-12-05'] }, 'Sáb, 5 de dez agora é de Bruno. Escolha outra pessoa ou outro dia.', 'entrega um dia do outro');
  recusar({ entrega: ['2026-12-04', '2026-12-07'] }, 'Seg, 7 de dez agora é de Carla. Escolha outra pessoa ou outro dia.', 'entrega um dia de um terceiro');
  recusar({ recebe: ['2026-12-07'] }, 'Seg, 7 de dez agora é de Carla. Escolha outra pessoa ou outro dia.', 'recebe um dia que não é do outro');
  recusar({ recebe: ['2026-12-10'] }, 'Qui, 10 de dez agora está sem ninguém. Escolha outra pessoa ou outro dia.', 'recebe um dia de ninguém');
  recusar({ recebe: ['2026-12-11'] }, 'Sex, 11 de dez agora está sem ninguém. Escolha outra pessoa ou outro dia.', 'recebe um dia sem registro');
  // O mesmo dia nos dois lados: um dia não é de duas pessoas.
  recusar({ recebe: ['2026-12-04'] }, /^Sex, 4 de dez agora é de .*\. Escolha outra pessoa ou outro dia\.$/, 'o mesmo dia nos dois lados');
});

test('pedidos: criar recusa dia encerrado, e o dia acaba na passagem seguinte, não à meia-noite', () => {
  const doc = congelar(base());
  assertRecusa(criarPedido(doc, 'p1', { ...TROCA, entrega: ['2026-12-02'] }, AGORA, C), doc, 'Qua, 2 de dez já passou.', 'dia de ontem');
  // O dia 03 acaba às 08:00 do 04.
  const fim = fimDoDia('2026-12-03', '08:00');
  const hoje = { ...TROCA, entrega: ['2026-12-03'] };
  assert.equal(criarPedido(doc, 'p1', hoje, new Date(fim.getTime() - 1), C).motivo, null, '1 ms antes do fim, o dia ainda vale');
  assertRecusa(criarPedido(doc, 'p1', hoje, fim, C), doc, 'Qui, 3 de dez já passou.', 'no instante do fim');
  // O dia que se recebe também conta: o 01 é do Bruno e já passou.
  const comOntem = com(base(), (d) => { d.dias['2026-12-01'] = escalado('bruno'); });
  assertRecusa(criarPedido(comOntem, 'p1', { ...TROCA, recebe: ['2026-12-01'] }, AGORA, C), comOntem, 'Ter, 1 de dez já passou.', 'recebe um dia encerrado');
});

test('pedidos: criar recusa de igual a para e pessoa fora do revezamento', () => {
  const doc = congelar(base());
  const recusar = (dados, esperado, rotulo) => assertRecusa(criarPedido(doc, 'p1', { ...TROCA, ...dados }, AGORA, C), doc, esperado, rotulo);
  recusar({ para: 'ana', recebe: [] }, 'Escolha outra pessoa para receber o pedido.', 'de igual a para');
  recusar({ para: 'velho' }, 'Velho não está no revezamento. Escolha outra pessoa ou outro dia.', 'quem recebe saiu');
  // Quem entrega é quem cria, o "eu" do aparelho: a frase fala com ele.
  recusar({ de: 'velho' }, 'Você não está no revezamento. Escolha quem usa este aparelho.', 'quem entrega saiu');
  recusar({ para: 'fantasma' }, 'Pessoa desconhecida não está no revezamento. Escolha outra pessoa ou outro dia.', 'quem recebe não existe');
});

test('pedidos: criar confere os limites do formato: pelo menos um dia que vai, e até 62 no total', () => {
  const dias = (inicio, quantos) => Array.from({ length: quantos }, (_, indice) => somarDias(inicio, indice));
  const doDono = (lista, p) => Object.fromEntries(lista.map((dia) => [dia, escalado(p)]));
  const doc = com(base(), (d) => {
    Object.assign(d.dias, doDono(dias('2027-01-01', LIMITE_DO_PEDIDO + 1), 'ana'), doDono(dias('2027-04-01', 31), 'bruno'));
  });
  const criar = (entrega, recebe) => criarPedido(doc, 'p1', { de: 'ana', para: 'bruno', entrega, recebe }, AGORA, C);
  const limite = `Um pedido leva até ${LIMITE_DO_PEDIDO} dias. Divida em mais de um pedido.`;

  assertRecusa(criar([], ['2026-12-05']), doc, 'Escolha pelo menos um dia seu para passar.', 'sem dia que vai');
  const noLimite = criar(dias('2027-01-01', LIMITE_DO_PEDIDO), []);
  assert.equal(noLimite.motivo, null, '62 dias passam');
  assert.equal(Object.hasOwn(normalizarDocumento(noLimite.documento).pedidos, 'p1'), true, 'e a normalização os mantém');
  assertRecusa(criar(dias('2027-01-01', LIMITE_DO_PEDIDO + 1), []), doc, limite, '63 dias');
  assert.equal(criar(dias('2027-01-01', 31), dias('2027-04-01', 31)).motivo, null, '31 e 31 dão 62');
  assertRecusa(criar(dias('2027-01-01', 32), dias('2027-04-01', 31)), doc, limite, '32 e 31 dão 63: o limite soma os dois lados');
});

test('pedidos: criar recusa dia que não existe, lista que não é lista e id que não vale', () => {
  const doc = congelar(base());
  const recusar = (dados, esperado, rotulo, id = 'p1') => assertRecusa(criarPedido(doc, id, { ...TROCA, ...dados }, AGORA, C), doc, esperado, rotulo);
  const dia = 'Escolha dias que existam no calendário.';
  recusar({ entrega: ['2026-02-30'] }, dia, 'dia que não existe');
  recusar({ entrega: '2026-12-04' }, dia, 'texto no lugar da lista');
  recusar({ entrega: new Array(1) }, dia, 'lista com buraco');
  recusar({ recebe: [undefined] }, dia, 'dia undefined');
  for (const id of ['constructor', '__proto__', 'toString', 'com espaço', '', 'x'.repeat(41)]) recusar({}, NAO_CRIOU, `id ${JSON.stringify(id)}`, id);
  recusar({ de: undefined }, NAO_CRIOU, 'sem quem entrega');
  // Um id que já tem pedido não é sobrescrito: o pedido só muda de estado.
  const jaTem = congelar(docComTroca());
  assertRecusa(criarPedido(jaTem, 'troca', { de: 'ana', para: 'carla', entrega: ['2026-12-06'], recebe: [] }, AGORA, C), jaTem, NAO_CRIOU, 'id repetido');
});

test('pedidos: ninguém recebe dia em que está ausente na criação, e quem entrega pode estar ausente', () => {
  const comAusencia = (id, registro) => com(base(), (d) => { d.ausencias[id] = registro; });
  const criar = (doc, dados = TROCA) => criarPedido(doc, 'p1', dados, AGORA, C);
  // Bruno recebe o 04 da Ana: as férias dele no 04 impedem.
  const bruno = comAusencia('f1', ausencia('bruno', '2026-12-04', '2026-12-04'));
  // A ausência da outra pessoa fica na 3ª pessoa, com o que fazer: escolher outra pessoa ou outro dia.
  assertRecusa(criar(bruno), bruno, 'Bruno marcou férias em sex, 4 de dez. Escolha outra pessoa ou outro dia.', 'quem recebe o dia que entra');
  // Ana recebe o 05 do Bruno: ser indisponível no 05 impede. Quem cria o pedido é ela, e a frase fala com ela.
  const ana = comAusencia('i1', ausencia('ana', '2026-12-05', '2026-12-06', 'indisponivel'));
  assertRecusa(criar(ana), ana, 'Você marcou que está indisponível em sáb, 5 de dez. Cancele a ausência ou escolha outro dia.', 'quem recebe o dia de volta');
  // Quem entrega o dia pode estar ausente nele: passar o dia das férias é o jeito de resolver.
  assert.equal(criar(comAusencia('f2', ausencia('ana', '2026-12-04', '2026-12-04'))).motivo, null, 'Ana ausente no dia que passa');
  assert.equal(criar(comAusencia('f3', ausencia('bruno', '2026-12-05', '2026-12-05'))).motivo, null, 'Bruno ausente no dia que dá');
  // A ausência cancelada, a de uma terceira pessoa e a de outros dias não contam.
  assert.equal(criar(comAusencia('f4', ausencia('bruno', '2026-12-04', '2026-12-04', 'ferias', true))).motivo, null, 'cancelada');
  assert.equal(criar(comAusencia('f5', ausencia('carla', '2026-12-04', '2026-12-05'))).motivo, null, 'de outra pessoa');
  assert.equal(criar(comAusencia('f6', ausencia('bruno', '2026-12-06', '2026-12-09'))).motivo, null, 'de outros dias');
});

test('pedidos: não se cria um segundo pedido pendente no mesmo dia, de entrega ou de recebe', () => {
  const doc = congelar(docComTroca());
  const criar = (dados) => criarPedido(doc, 'p2', dados, AGORA, C);
  // O 04 é o dia que a Ana entrega no pedido que já existe.
  assertRecusa(criar({ de: 'ana', para: 'carla', entrega: ['2026-12-04'], recebe: ['2026-12-07'] }), doc,
    'Sex, 4 de dez já tem um pedido esperando resposta.', 'o mesmo dia de entrega');
  // O 05 é o dia que o Bruno recebe da Ana... e que ele entrega agora a outra pessoa: o dia já está num pedido.
  assertRecusa(criar({ de: 'bruno', para: 'carla', entrega: ['2026-12-05'], recebe: [] }), doc,
    'Sáb, 5 de dez já tem um pedido esperando resposta.', 'o mesmo dia, do outro lado');
  // O 06 não está em pedido nenhum.
  const livre = criar({ de: 'ana', para: 'carla', entrega: ['2026-12-06'], recebe: [] });
  assert.equal(livre.motivo, null, 'um dia livre vale');
  assert.deepEqual(Object.keys(livre.documento.pedidos).sort(), ['p2', 'troca']);
});

test('pedidos: só o pedido pendente e em vigor ocupa o dia: decidido, vencido e desatualizado deixam pedir de novo', () => {
  for (const estado of ['recusado', 'cancelado', 'aceito']) {
    const doc = congelar(comPedidos({ velho: pedido('ana', 'bruno', ['2026-12-04'], ['2026-12-05'], estado) }));
    assert.equal(criarPedido(doc, 'p2', TROCA, AGORA, C).motivo, null, `pedido ${estado}`);
  }
  // Vencido: o 02 já passou, mas o 06 do mesmo pedido ainda vem.
  const vencido = congelar(comPedidos({ velho: pedido('ana', 'bruno', ['2026-12-02', '2026-12-06'], []) }));
  assert.equal(situacaoDoPedido(vencido, 'velho', AGORA).estado, 'vencido', 'o arnês: o pedido está vencido');
  assert.equal(criarPedido(vencido, 'p2', { de: 'ana', para: 'carla', entrega: ['2026-12-06'], recebe: [] }, AGORA, C).motivo, null, 'vencido');
  // Desatualizado: o 04 passou da Ana para a Carla, que agora pede o dia ao Bruno.
  const desatualizado = com(comPedidos({ velho: pedido('ana', 'bruno', ['2026-12-04'], []) }), (d) => { d.dias['2026-12-04'] = escalado('carla'); });
  assert.equal(situacaoDoPedido(desatualizado, 'velho', AGORA).estado, 'desatualizado', 'o arnês: o pedido está desatualizado');
  assert.equal(criarPedido(desatualizado, 'p2', { de: 'carla', para: 'bruno', entrega: ['2026-12-04'], recebe: [] }, AGORA, C).motivo, null, 'desatualizado');
});

// --- situacaoDoPedido ---

test('pedidos: a situação de um pedido gravado é o estado dele, e a de um que não existe é inexistente', () => {
  const doc = congelar(comPedidos({
    pendente: pedido('ana', 'bruno', ['2026-12-04'], ['2026-12-05']),
    aceito: pedido('ana', 'bruno', ['2026-12-04'], [], 'aceito'),
    recusado: pedido('ana', 'bruno', ['2026-12-04'], [], 'recusado'),
    cancelado: pedido('ana', 'bruno', ['2026-12-04'], [], 'cancelado'),
  }));
  for (const estado of ['pendente', 'aceito', 'recusado', 'cancelado']) {
    assert.deepEqual(situacaoDoPedido(doc, estado, AGORA), { estado, pedido: doc.pedidos[estado], motivo: null }, estado);
  }
  assert.deepEqual(situacaoDoPedido(doc, 'nao-existe', AGORA), { estado: 'inexistente', pedido: null, motivo: null });
});

test('pedidos: o pedido pendente vence no fim do dia de plantão, e conta o dia que se entrega e o que se recebe', () => {
  const fim = fimDoDia('2026-12-03', '08:00');
  const antes = new Date(fim.getTime() - 1);
  const entrega = congelar(comPedidos({ p: pedido('ana', 'bruno', ['2026-12-03'], ['2026-12-05']) }));
  assert.equal(situacaoDoPedido(entrega, 'p', antes).estado, 'pendente', '1 ms antes do fim');
  assert.deepEqual(situacaoDoPedido(entrega, 'p', fim),
    { estado: 'vencido', pedido: entrega.pedidos.p, motivo: 'Este pedido venceu: qui, 3 de dez já passou.' }, 'no instante do fim');
  // O dia vencido é o de recebe: o Bruno entrega o 05 e recebe o 03 da Ana.
  const recebe = congelar(comPedidos({ p: pedido('bruno', 'ana', ['2026-12-05'], ['2026-12-03']) }));
  assert.equal(situacaoDoPedido(recebe, 'p', antes).estado, 'pendente');
  assert.equal(situacaoDoPedido(recebe, 'p', fim).estado, 'vencido');
  // A hora da passagem vem dos ajustes do documento: às 00:00 o dia 03 acaba na virada.
  const meiaNoite = com(entrega, (d) => { d.ajustes.horaPassagem = '00:00'; });
  assert.equal(situacaoDoPedido(meiaNoite, 'p', new Date(2026, 11, 3, 23, 59, 59, 999)).estado, 'pendente');
  assert.equal(situacaoDoPedido(meiaNoite, 'p', new Date(2026, 11, 4, 0, 0)).estado, 'vencido');
  // Só o pedido que espera resposta vence: o que já foi decidido fica como foi.
  for (const estado of ['aceito', 'recusado', 'cancelado']) {
    const decidido = congelar(comPedidos({ p: pedido('ana', 'bruno', ['2026-12-02'], [], estado) }));
    assert.equal(situacaoDoPedido(decidido, 'p', AGORA).estado, estado, estado);
  }
});

test('pedidos: pedido pendente cujo dono de um dia mudou está desatualizado, e diz quem é o dono agora', () => {
  const casos = [
    ['um dia de entrega foi para a Carla', (d) => { d.dias['2026-12-04'] = escalado('carla'); }, 'Sex, 4 de dez agora é de Carla.'],
    ['um dia de recebe foi para a Carla', (d) => { d.dias['2026-12-05'] = escalado('carla'); }, 'Sáb, 5 de dez agora é de Carla.'],
    ['um dia de entrega ficou sem ninguém', (d) => { d.dias['2026-12-04'] = escalado(null); }, 'Sex, 4 de dez agora está sem ninguém.'],
    ['um dia de entrega perdeu o registro', (d) => { delete d.dias['2026-12-04']; }, 'Sex, 4 de dez agora está sem ninguém.'],
    ['os dois dias foram trocados à mão', (d) => { d.dias['2026-12-04'] = escalado('bruno'); d.dias['2026-12-05'] = escalado('ana'); }, 'Sex, 4 de dez agora é de Bruno.'],
  ];
  for (const [rotulo, editar, motivo] of casos) {
    const doc = com(docComTroca(), editar);
    assert.deepEqual(situacaoDoPedido(doc, 'troca', AGORA), { estado: 'desatualizado', pedido: doc.pedidos.troca, motivo }, rotulo);
  }
  // O dia vencido vem antes do dono mudado.
  const vencido = com(comPedidos({ p: pedido('ana', 'bruno', ['2026-12-02'], []) }), (d) => { d.dias['2026-12-02'] = escalado('carla'); });
  assert.equal(situacaoDoPedido(vencido, 'p', AGORA).estado, 'vencido');
  // O pedido decidido não fica desatualizado: foi o que valeu.
  const aceito = com(docComTroca(), (d) => { d.pedidos.troca.estado = 'aceito'; d.dias['2026-12-04'] = escalado('carla'); });
  assert.equal(situacaoDoPedido(aceito, 'troca', AGORA).estado, 'aceito');
});

test('pedidos: o pedido cujo dia mudou depois dele fica desatualizado para sempre, mesmo que o dia volte ao dono', () => {
  // A ressurreição: o 04 vai da Ana para a Carla e volta para a Ana, e o link velho do pedido valeria de novo.
  // Controle: sem comparar o carimbo do dia com o do pedido, o pedido volta a ficar pendente e o aceite troca os dias.
  const foi = com(docComTroca(), (d) => { d.dias['2026-12-04'] = { p: 'carla', t: 20, por: 'x' }; });
  assert.equal(situacaoDoPedido(foi, 'troca', AGORA).estado, 'desatualizado', 'o arnês: com o dia na Carla');
  const voltou = com(foi, (d) => { d.dias['2026-12-04'] = { p: 'ana', t: 30, por: 'x' }; });
  const motivo = 'Sex, 4 de dez mudou depois deste pedido.';
  assert.deepEqual(situacaoDoPedido(voltou, 'troca', AGORA), { estado: 'desatualizado', pedido: voltou.pedidos.troca, motivo });
  assertRecusa(aceitarPedido(voltou, 'troca', 'bruno', AGORA, C), voltou, motivo, 'aceitar o pedido que voltou');
  assert.deepEqual(pedidosPara(voltou, 'bruno', AGORA).map(({ estado }) => estado), ['desatualizado']);
  // O dia de recebe conta do mesmo jeito; um carimbo igual ao do pedido não é mudança depois dele.
  const recebe = com(docComTroca(), (d) => { d.dias['2026-12-05'] = { p: 'bruno', t: 11, por: 'x' }; });
  assert.equal(situacaoDoPedido(recebe, 'troca', AGORA).motivo, 'Sáb, 5 de dez mudou depois deste pedido.');
  const mesmo = com(docComTroca(), (d) => { d.dias['2026-12-04'] = { p: 'ana', t: 10, por: 'x' }; });
  assert.equal(situacaoDoPedido(mesmo, 'troca', AGORA).estado, 'pendente');
  // Desatualizado, o pedido não ocupa mais o dia, e ainda se recusa e se cancela.
  assert.equal(criarPedido(voltou, 'p2', { de: 'ana', para: 'carla', entrega: ['2026-12-04'], recebe: [] }, AGORA, C).motivo, null);
  assert.equal(recusarPedido(voltou, 'troca', 'bruno', AGORA, C).motivo, null);
  assert.equal(cancelarPedido(voltou, 'troca', 'ana', AGORA, C).motivo, null);
});

test('pedidos: o pendente que não pode ser aceito continua pendente, com o motivo do aceite, e sem carimbar nada', () => {
  // O documento vai congelado: uma leitura que gravasse lançaria TypeError. Controle: sem a validação do aceite na
  // leitura, a situação viria sem motivo e a tela ofereceria Aceitar.
  const casos = [
    ['quem recebe saiu do revezamento', (d) => { d.pessoas.bruno = cadastro('Bruno', 1, true); }, 'Bruno não está no revezamento.'],
    ['quem pediu saiu do revezamento', (d) => { d.pessoas.ana = cadastro('Ana', 0, true); }, 'Ana não está no revezamento.'],
    ['quem recebe está ausente num dia de entrega', (d) => { d.ausencias.f1 = ausencia('bruno', '2026-12-04', '2026-12-04'); },
      'Bruno marcou férias em sex, 4 de dez.'],
    ['quem pediu está ausente num dia de recebe', (d) => { d.ausencias.i1 = ausencia('ana', '2026-12-05', '2026-12-05', 'indisponivel'); },
      'Ana marcou que está indisponível em sáb, 5 de dez.'],
  ];
  for (const [rotulo, editar, motivo] of casos) {
    const doc = com(docComTroca(), editar);
    assert.deepEqual(situacaoDoPedido(doc, 'troca', AGORA), { estado: 'pendente', pedido: doc.pedidos.troca, motivo }, rotulo);
    const aceite = aceitarPedido(doc, 'troca', 'bruno', AGORA, C);
    assert.equal(aceite.documento, doc, `${rotulo}: o aceite também recusa`);
  }
  // Quem entrega pode estar ausente no dia que entrega: não é motivo.
  const anaNoDia = com(docComTroca(), (d) => { d.ausencias.f2 = ausencia('ana', '2026-12-04', '2026-12-04'); });
  assert.deepEqual(situacaoDoPedido(anaNoDia, 'troca', AGORA).motivo, null);
});

test('pedidos: a frase da ausência fala com quem lê quando é a própria pessoa, e diz o que fazer', () => {
  // Controles: sem saber quem lê, o Bruno leria a própria ausência na 3ª pessoa; com o "você" para todos, a Ana leria
  // "você" sobre as férias do Bruno.
  const brunoAusente = com(docComTroca(), (d) => { d.ausencias.f1 = ausencia('bruno', '2026-12-04', '2026-12-04'); });
  const anaAusente = com(docComTroca(), (d) => { d.ausencias.i1 = ausencia('ana', '2026-12-05', '2026-12-05', 'indisponivel'); });
  const paraBruno = 'Você marcou férias em sex, 4 de dez. Cancele a ausência ou recuse o pedido.';
  assert.deepEqual(pedidosPara(brunoAusente, 'bruno', AGORA).map(({ estado, motivo }) => [estado, motivo]), [['pendente', paraBruno]]);
  assert.equal(situacaoDoPedido(brunoAusente, 'troca', AGORA, 'bruno').motivo, paraBruno);
  assert.equal(pedidosDe(brunoAusente, 'ana', AGORA)[0].motivo, 'Bruno marcou férias em sex, 4 de dez.');
  assert.equal(pedidosDe(anaAusente, 'ana', AGORA)[0].motivo, 'Você marcou que está indisponível em sáb, 5 de dez. Cancele a ausência ou o pedido.');
  assert.equal(pedidosPara(anaAusente, 'bruno', AGORA)[0].motivo, 'Ana marcou que está indisponível em sáb, 5 de dez.');
  assert.equal(situacaoDoPedido(anaAusente, 'troca', AGORA, 'carla').motivo, 'Ana marcou que está indisponível em sáb, 5 de dez.', 'um terceiro');
});

// --- aceitarPedido ---

test('pedidos: aceitar põe os dias de entrega com quem recebe e os de recebe com quem entrega, e carimba só o pedido e esses dias', () => {
  const doc = congelar(docComTroca());
  const { documento, motivo } = aceitarPedido(doc, 'troca', 'bruno', AGORA, C);
  assert.equal(motivo, null);
  assert.deepEqual(documento.dias['2026-12-04'], { p: 'bruno', t: 500, por: 'eu' });
  assert.deepEqual(documento.dias['2026-12-05'], { p: 'ana', t: 500, por: 'eu' });
  assert.deepEqual(documento.pedidos.troca, { ...doc.pedidos.troca, estado: 'aceito', t: 500, por: 'eu' });
  assert.deepEqual(carimbados(documento), ['dias/2026-12-04', 'dias/2026-12-05', 'pedidos/troca'], 'só o pedido e os dias dele');
  const semOsDias = (d) => ({
    ...d, dias: Object.fromEntries(Object.entries(d.dias).filter(([dia]) => dia !== '2026-12-04' && dia !== '2026-12-05')), pedidos: {},
  });
  assert.deepEqual(semOsDias(documento), semOsDias(doc), 'o resto do documento fica como estava');
  assert.deepEqual(normalizarDocumento(documento), documento);
});

test('pedidos: aceitar um pedido de passar dias põe só os dias de entrega com quem recebe', () => {
  const doc = congelar(comPedidos({ passar: pedido('ana', 'bruno', ['2026-12-04', '2026-12-06'], []) }));
  const { documento, motivo } = aceitarPedido(doc, 'passar', 'bruno', AGORA, C);
  assert.equal(motivo, null);
  assert.equal(documento.dias['2026-12-04'].p, 'bruno');
  assert.equal(documento.dias['2026-12-06'].p, 'bruno');
  assert.deepEqual(carimbados(documento), ['dias/2026-12-04', 'dias/2026-12-06', 'pedidos/passar']);
  assert.equal(documento.pedidos.passar.estado, 'aceito');
});

test('pedidos: aceitar 1 ms antes do fim do dia passa, e exatamente no fim o pedido venceu', () => {
  const doc = congelar(comPedidos({ p: pedido('ana', 'bruno', ['2026-12-03'], ['2026-12-05']) }));
  const fim = fimDoDia('2026-12-03', '08:00');
  const antes = aceitarPedido(doc, 'p', 'bruno', new Date(fim.getTime() - 1), C);
  assert.equal(antes.motivo, null, '1 ms antes do fim');
  assert.equal(antes.documento.dias['2026-12-03'].p, 'bruno');
  assertRecusa(aceitarPedido(doc, 'p', 'bruno', fim, C), doc, 'Este pedido venceu: qui, 3 de dez já passou.', 'no instante do fim');
  assert.equal(situacaoDoPedido(doc, 'p', fim).estado, 'vencido');
});

test('pedidos: aceitar não grava um pedido desatualizado, e os dias ficam como estavam', () => {
  const casos = [
    ['um dia de entrega foi para a Carla', (d) => { d.dias['2026-12-04'] = escalado('carla'); }, 'Sex, 4 de dez agora é de Carla.'],
    ['um dia de recebe ficou sem ninguém', (d) => { d.dias['2026-12-05'] = escalado(null); }, 'Sáb, 5 de dez agora está sem ninguém.'],
  ];
  for (const [rotulo, editar, motivo] of casos) {
    const doc = com(docComTroca(), editar);
    const antes = structuredClone(doc.dias);
    const resultado = aceitarPedido(doc, 'troca', 'bruno', AGORA, C);
    assertRecusa(resultado, doc, motivo, rotulo);
    assert.deepEqual(resultado.documento.dias, antes, `${rotulo}: os dias ficam como estavam`);
    assert.equal(resultado.documento.pedidos.troca.estado, 'pendente', `${rotulo}: o pedido continua pendente`);
  }
});

test('pedidos: só quem recebe aceita, e só um pedido pendente', () => {
  const doc = congelar(docComTroca());
  assertRecusa(aceitarPedido(doc, 'troca', 'ana', AGORA, C), doc, 'Este pedido é para Bruno. Neste aparelho está Ana.', 'quem pediu');
  assertRecusa(aceitarPedido(doc, 'troca', 'carla', AGORA, C), doc, 'Este pedido é para Bruno. Neste aparelho está Carla.', 'um terceiro');
  assertRecusa(aceitarPedido(doc, 'troca', null, AGORA, C), doc, 'Este pedido é para Bruno. Escolha quem usa este aparelho.', 'ninguém neste aparelho');
  assertRecusa(aceitarPedido(doc, 'troca', 'constructor', AGORA, C), doc, 'Este pedido é para Bruno. Escolha quem usa este aparelho.', 'pessoa que não existe');
  for (const estado of ['aceito', 'recusado', 'cancelado']) {
    const fechado = congelar(comPedidos({ troca: pedido('ana', 'bruno', ['2026-12-04'], ['2026-12-05'], estado) }));
    assertRecusa(aceitarPedido(fechado, 'troca', 'bruno', AGORA, C), fechado, `Este pedido já foi ${estado}.`, `pedido ${estado}`);
  }
});

test('pedidos: ninguém recebe dia em que está ausente no aceite, e quem entrega pode estar ausente', () => {
  const comAusencia = (id, registro) => com(docComTroca(), (d) => { d.ausencias[id] = registro; });
  const aceitar = (doc) => aceitarPedido(doc, 'troca', 'bruno', AGORA, C);
  // Quem aceita é o Bruno: a ausência dele fala com ele e diz o que fazer; a da Ana fica na 3ª pessoa.
  const bruno = comAusencia('f1', ausencia('bruno', '2026-12-04', '2026-12-04'));
  assertRecusa(aceitar(bruno), bruno, 'Você marcou férias em sex, 4 de dez. Cancele a ausência ou recuse o pedido.', 'quem recebe o dia que entra');
  const brunoIndisponivel = comAusencia('i2', ausencia('bruno', '2026-12-04', '2026-12-04', 'indisponivel'));
  assertRecusa(aceitar(brunoIndisponivel), brunoIndisponivel,
    'Você marcou que está indisponível em sex, 4 de dez. Cancele a ausência ou recuse o pedido.', 'quem recebe, indisponível');
  const ana = comAusencia('i1', ausencia('ana', '2026-12-05', '2026-12-06', 'indisponivel'));
  assertRecusa(aceitar(ana), ana, 'Ana marcou que está indisponível em sáb, 5 de dez.', 'quem recebe o dia de volta');
  assert.equal(aceitar(comAusencia('f2', ausencia('ana', '2026-12-04', '2026-12-04'))).motivo, null, 'Ana ausente no dia que passa');
  assert.equal(aceitar(comAusencia('f3', ausencia('bruno', '2026-12-04', '2026-12-04', 'ferias', true))).motivo, null, 'cancelada');
  assert.equal(aceitar(comAusencia('f4', ausencia('carla', '2026-12-04', '2026-12-05'))).motivo, null, 'de outra pessoa');
});

test('pedidos: aceitar confere que as duas pessoas ainda estão no revezamento', () => {
  // O pedido continua pendente e os dias ainda são de quem eram, mas a pessoa saiu do revezamento.
  const semAna = com(docComTroca(), (d) => { d.pessoas.ana = cadastro('Ana', 0, true); });
  assertRecusa(aceitarPedido(semAna, 'troca', 'bruno', AGORA, C), semAna, 'Ana não está no revezamento.', 'quem pediu saiu');
  const semBruno = com(docComTroca(), (d) => { d.pessoas.bruno = cadastro('Bruno', 1, true); });
  assertRecusa(aceitarPedido(semBruno, 'troca', 'bruno', AGORA, C), semBruno, 'Bruno não está no revezamento.', 'quem recebe saiu');
});

test('pedidos: aceitar confere a forma do formato 2, mesmo num pedido que a normalização não deixaria passar', () => {
  // Só chega assim quem contorna a normalização: sem dia que vai, com mais de 62 dias, ou de uma pessoa para ela mesma.
  const dias = Array.from({ length: LIMITE_DO_PEDIDO + 1 }, (_, indice) => somarDias('2027-01-01', indice));
  const grande = com(base(), (d) => { for (const dia of dias) d.dias[dia] = escalado('ana'); });
  // 32 dias da Ana e 31 do Bruno: cada lado cabe, e os dois somam 63.
  const somados = com(base(), (d) => { dias.forEach((dia, indice) => { d.dias[dia] = escalado(indice < 32 ? 'ana' : 'bruno'); }); });
  const incompleto = 'Este pedido não está completo. Peça a quem o fez que crie outro.';
  const casos = [
    ['sem dia que vai', comPedidos({ p: pedido('ana', 'bruno', [], ['2026-12-05']) }), 'bruno'],
    ['com 63 dias', com(grande, (d) => { d.pedidos.p = pedido('ana', 'bruno', dias, []); }), 'bruno'],
    ['somando os dois lados', com(somados, (d) => { d.pedidos.p = pedido('ana', 'bruno', dias.slice(0, 32), dias.slice(32)); }), 'bruno'],
    ['de uma pessoa para ela mesma', comPedidos({ p: pedido('ana', 'ana', ['2026-12-04'], []) }), 'ana'],
  ];
  for (const [rotulo, doc, pessoa] of casos) {
    assertRecusa(aceitarPedido(congelar(doc), 'p', pessoa, AGORA, C), doc, incompleto, rotulo);
  }
});

// --- recusarPedido e cancelarPedido ---

test('pedidos: só quem recebe recusa um pedido pendente, e só o pedido é carimbado', () => {
  const doc = congelar(docComTroca());
  const { documento, motivo } = recusarPedido(doc, 'troca', 'bruno', AGORA, C);
  assert.equal(motivo, null);
  assert.deepEqual(documento.pedidos.troca, { ...doc.pedidos.troca, estado: 'recusado', t: 500, por: 'eu' });
  assert.deepEqual(carimbados(documento), ['pedidos/troca']);
  assert.deepEqual({ ...documento, pedidos: {} }, { ...doc, pedidos: {} }, 'a escala não muda');
  assert.deepEqual(normalizarDocumento(documento), documento);
  assertRecusa(recusarPedido(doc, 'troca', 'ana', AGORA, C), doc, 'Este pedido é para Bruno. Neste aparelho está Ana.', 'quem pediu não recusa');
  assertRecusa(recusarPedido(doc, 'troca', 'carla', AGORA, C), doc, 'Este pedido é para Bruno. Neste aparelho está Carla.', 'um terceiro');
  for (const estado of ['aceito', 'recusado', 'cancelado']) {
    const fechado = congelar(comPedidos({ troca: pedido('ana', 'bruno', ['2026-12-04'], ['2026-12-05'], estado) }));
    assertRecusa(recusarPedido(fechado, 'troca', 'bruno', AGORA, C), fechado, `Este pedido já foi ${estado}.`, `pedido ${estado}`);
  }
});

test('pedidos: só quem pediu cancela um pedido pendente, e só o pedido é carimbado', () => {
  const doc = congelar(docComTroca());
  const { documento, motivo } = cancelarPedido(doc, 'troca', 'ana', AGORA, C);
  assert.equal(motivo, null);
  assert.deepEqual(documento.pedidos.troca, { ...doc.pedidos.troca, estado: 'cancelado', t: 500, por: 'eu' });
  assert.deepEqual(carimbados(documento), ['pedidos/troca']);
  assert.deepEqual({ ...documento, pedidos: {} }, { ...doc, pedidos: {} }, 'a escala não muda');
  assert.deepEqual(normalizarDocumento(documento), documento);
  assertRecusa(cancelarPedido(doc, 'troca', 'bruno', AGORA, C), doc, 'Só Ana pode cancelar este pedido.', 'quem recebe não cancela');
  assertRecusa(cancelarPedido(doc, 'troca', 'carla', AGORA, C), doc, 'Só Ana pode cancelar este pedido.', 'um terceiro');
  const aceito = congelar(comPedidos({ troca: pedido('ana', 'bruno', ['2026-12-04'], ['2026-12-05'], 'aceito') }));
  assertRecusa(cancelarPedido(aceito, 'troca', 'ana', AGORA, C), aceito, 'Bruno já tinha aceitado: a troca está feita.', 'pedido aceito');
  for (const estado of ['recusado', 'cancelado']) {
    const fechado = congelar(comPedidos({ troca: pedido('ana', 'bruno', ['2026-12-04'], ['2026-12-05'], estado) }));
    assertRecusa(cancelarPedido(fechado, 'troca', 'ana', AGORA, C), fechado, `Este pedido já foi ${estado}.`, `pedido ${estado}`);
  }
});

test('pedidos: recusar e cancelar não revalidam os dias: o pedido vencido ou desatualizado ainda se encerra', () => {
  const vencido = congelar(comPedidos({ p: pedido('ana', 'bruno', ['2026-12-02'], []) }));
  const desatualizado = com(docComTroca(), (d) => { d.dias['2026-12-04'] = escalado('carla'); });
  for (const [doc, id, estado] of [[vencido, 'p', 'vencido'], [desatualizado, 'troca', 'desatualizado']]) {
    assert.equal(situacaoDoPedido(doc, id, AGORA).estado, estado, `o arnês: o pedido está ${estado}`);
    assert.equal(recusarPedido(doc, id, 'bruno', AGORA, C).documento.pedidos[id].estado, 'recusado', `recusar o pedido ${estado}`);
    assert.equal(cancelarPedido(doc, id, 'ana', AGORA, C).documento.pedidos[id].estado, 'cancelado', `cancelar o pedido ${estado}`);
  }
});

// --- o fluxo, ponta a ponta ---

test('pedidos: Ana pede, Bruno aceita, e os dias trocam de mãos sem um segundo aceite', () => {
  const criado = criarPedido(congelar(base()), 'p1', TROCA, AGORA, C);
  assert.equal(criado.motivo, null);
  const aceito = aceitarPedido(congelar(criado.documento), 'p1', 'bruno', AGORA, { t: 600, por: 'cel-b' });
  assert.equal(aceito.motivo, null);
  assert.deepEqual(aceito.documento.dias['2026-12-04'], { p: 'bruno', t: 600, por: 'cel-b' });
  assert.deepEqual(aceito.documento.dias['2026-12-05'], { p: 'ana', t: 600, por: 'cel-b' });
  assert.equal(situacaoDoPedido(aceito.documento, 'p1', AGORA).estado, 'aceito');
  assertRecusa(aceitarPedido(congelar(aceito.documento), 'p1', 'bruno', AGORA, { t: 700, por: 'cel-b' }), aceito.documento, 'Este pedido já foi aceito.', 'aceitar de novo');
  assert.deepEqual(normalizarDocumento(aceito.documento), aceito.documento);
});

// --- as listas ---

test('pedidos: pedidosPara e pedidosDe trazem só os da pessoa, com a situação de cada um e os pendentes primeiro', () => {
  const doc = congelar(comPedidos({
    tarde: pedido('ana', 'bruno', ['2026-12-06'], [], 'pendente', 11),
    cedo: pedido('ana', 'bruno', ['2026-12-04'], ['2026-12-05'], 'pendente', 12),
    daCarla: pedido('carla', 'bruno', ['2026-12-07'], [], 'pendente', 13),
    aceito: pedido('ana', 'bruno', ['2026-12-04'], [], 'aceito', 30),
    cancelado: pedido('carla', 'bruno', ['2026-12-07'], [], 'cancelado', 40),
    vencido: pedido('ana', 'bruno', ['2026-12-02'], [], 'pendente', 20),
    desatualizado: pedido('ana', 'bruno', ['2026-12-10'], [], 'pendente', 25),
    outros: pedido('bruno', 'carla', ['2026-12-08'], [], 'pendente', 50),
  }));
  // Os que esperam resposta, o de dia mais próximo primeiro; depois os demais, o mais recente primeiro.
  assert.deepEqual(pedidosPara(doc, 'bruno', AGORA).map(({ id, estado }) => `${id}:${estado}`),
    ['cedo:pendente', 'tarde:pendente', 'daCarla:pendente', 'cancelado:cancelado', 'aceito:aceito', 'desatualizado:desatualizado', 'vencido:vencido']);
  assert.deepEqual(pedidosDe(doc, 'ana', AGORA).map(({ id }) => id), ['cedo', 'tarde', 'aceito', 'desatualizado', 'vencido']);
  assert.deepEqual(pedidosDe(doc, 'bruno', AGORA).map(({ id }) => id), ['outros']);
  // Cada item é a situação do pedido, com o id.
  const [primeiro] = pedidosPara(doc, 'bruno', AGORA);
  assert.deepEqual(primeiro, { id: 'cedo', estado: 'pendente', pedido: doc.pedidos.cedo, motivo: null });
  const vencido = pedidosPara(doc, 'bruno', AGORA).find(({ id }) => id === 'vencido');
  assert.equal(vencido.motivo, 'Este pedido venceu: qua, 2 de dez já passou.');
  assert.deepEqual(pedidosPara(doc, 'ana', AGORA), [], 'quem só pediu não recebe pedido');
  assert.deepEqual(pedidosPara(doc, 'ninguem', AGORA), []);
});

test('pedidos: no empate, a lista segue a ordem do id', () => {
  const doc = congelar(comPedidos({
    b: pedido('ana', 'bruno', ['2026-12-04'], [], 'pendente', 1),
    a: pedido('ana', 'bruno', ['2026-12-04'], [], 'pendente', 2),
    d: pedido('ana', 'bruno', ['2026-12-04'], [], 'aceito', 5),
    c: pedido('ana', 'bruno', ['2026-12-04'], [], 'recusado', 5),
  }));
  assert.deepEqual(pedidosPara(doc, 'bruno', AGORA).map(({ id }) => id), ['a', 'b', 'c', 'd']);
});

// --- diasDaPessoa ---

test('pedidos: diasDaPessoa traz os dias da pessoa que não acabaram, dentro do intervalo e em ordem', () => {
  const doc = congelar(base());
  assert.deepEqual(diasDaPessoa(doc, 'ana', '2026-12-01', '2026-12-31', AGORA), ['2026-12-03', '2026-12-04', '2026-12-06'], 'o 02 já acabou');
  assert.deepEqual(diasDaPessoa(doc, 'ana', '2026-12-04', '2026-12-06', AGORA), ['2026-12-04', '2026-12-06'], 'os extremos entram');
  assert.deepEqual(diasDaPessoa(doc, 'ana', '2026-12-05', '2026-12-05', AGORA), [], 'o dia do Bruno não é dela');
  assert.deepEqual(diasDaPessoa(doc, 'bruno', '2026-12-01', '2026-12-31', AGORA), ['2026-12-05', '2026-12-08']);
  assert.deepEqual(diasDaPessoa(doc, 'ana', '2026-12-06', '2026-12-04', AGORA), [], 'fim antes do início');
  assert.deepEqual(diasDaPessoa(doc, 'ninguem', '2026-12-01', '2026-12-31', AGORA), []);
  // O dia acaba na passagem seguinte: o 03 ainda vale às 07:59 do 04, e não vale às 08:00.
  const fim = fimDoDia('2026-12-03', '08:00');
  assert.deepEqual(diasDaPessoa(doc, 'ana', '2026-12-01', '2026-12-04', new Date(fim.getTime() - 1)), ['2026-12-03', '2026-12-04']);
  assert.deepEqual(diasDaPessoa(doc, 'ana', '2026-12-01', '2026-12-04', fim), ['2026-12-04']);
});

// --- ids vindos de fora ---

const IDS_DE_FORA = ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf'];

test('pedidos: um id herdado de Object.prototype, vindo da barra de endereço, não acha pedido nenhum', () => {
  const doc = congelar(docComTroca());
  for (const id of IDS_DE_FORA) {
    assert.deepEqual(situacaoDoPedido(doc, id, AGORA), { estado: 'inexistente', pedido: null, motivo: null }, `situação de ${id}`);
    assert.equal(pedidoGravado(doc, id), undefined, `pedidoGravado de ${id}`);
    for (const decidir of [aceitarPedido, recusarPedido, cancelarPedido]) {
      assertRecusa(decidir(doc, id, 'bruno', AGORA, C), doc, SEM_PEDIDO, `${decidir.name} com ${id}`);
    }
    assertRecusa(criarPedido(doc, id, { de: 'ana', para: 'carla', entrega: ['2026-12-06'], recebe: [] }, AGORA, C), doc, NAO_CRIOU, `criar com ${id}`);
  }
  assert.equal(pedidoGravado(doc, 'troca'), doc.pedidos.troca, 'o id gravado acha o pedido');
});

// --- as outras equipes: ninguém fica de sobreaviso em duas ao mesmo tempo ---
//
// A pessoa daqui está também na equipe Predial quando o mesmo id aparece na escala lida de lá, ou quando uma marca ativa
// diz isso (vinculos.js). Aqui e lá a passagem é às 08:00, e por isso só o mesmo dia cruza. Quem tem de estar livre em
// cada dia do pedido é quem o recebe: `para` recebe os de entrega, e `de`, os de recebe. Cada teste traz, no comentário
// logo acima, o controle negativo: a mutação do código que o faz falhar.

const PREDIAL = 'angelo/sobreavisado-dados/predial.json';

/** A escala lida da equipe Predial: os mesmos ids de pessoa, a passagem na hora dada e o plantão de lá ({dia: id}). */
function daPredial(dias, hora = '08:00') {
  return {
    equipe: PREDIAL,
    nome: 'Predial',
    documento: {
      ...base(),
      ajustes: { horaPassagem: hora, primeiroDia: 1, t: 1, por: 'x' },
      dias: Object.fromEntries(Object.entries(dias).map(([dia, p]) => [dia, escalado(p)])),
    },
  };
}

/** O documento com a marca ativa de que a pessoa também está na Predial: sem a escala de lá, o aparelho não a lê. */
const comMarca = (doc, pessoa) => com(doc, (d) => {
  d.vinculos[`${pessoa}/${PREDIAL}`] = { nome: 'Predial', pessoa, ativo: true, t: 1, por: 'x' };
});

// Controle negativo (do arnês): dar à marca uma chave que não é de vínculo, ou à escala de lá um dia que não existe: a
// normalização os descarta e a igualdade falha. Confere o instrumento antes de culpar o alvo.
test('pedidos: a marca de vínculo e a escala da outra equipe, como os testes as montam, atravessam a normalização', () => {
  assert.deepEqual(normalizarDocumento(comMarca(base(), 'bruno')), comMarca(base(), 'bruno'));
  const { documento } = daPredial({ '2026-12-04': 'bruno' });
  assert.deepEqual(normalizarDocumento(documento), documento);
});

// Controle negativo: tirar de criarPedido a conferência de motivoDeFora (nenhuma recusa de fora sai), ou trocar quem
// recebe cada dia (o 04 iria para a Ana, que lá não tem plantão, e o pedido passaria).
test('pedidos: criar recusa quando quem recebe ganharia um dia que cruza com o plantão dele em outra equipe', () => {
  const doc = congelar(base());
  // O Bruno ganha o 04 da Ana, e na Predial ele está de plantão no 04: com a mesma passagem, o mesmo dia cruza.
  assertRecusa(criarPedido(doc, 'p1', TROCA, AGORA, C, [daPredial({ '2026-12-04': 'bruno' })]), doc,
    'Bruno já está de sobreaviso na equipe Predial em sex, 4 de dez.', 'quem recebe o dia que entra');
  // O plantão de lá de outra pessoa, o de outro dia, a equipe sem plantão e a falta das escalas deixam o pedido valer.
  const livres = [
    ['plantão de lá de outra pessoa', [daPredial({ '2026-12-04': 'carla' })]],
    ['plantão de lá em outro dia', [daPredial({ '2026-12-06': 'bruno' })]],
    ['equipe sem plantão', [daPredial({})]],
    ['sem escalas', []],
  ];
  for (const [rotulo, escalas] of livres) assert.equal(criarPedido(doc, 'p1', TROCA, AGORA, C, escalas).motivo, null, rotulo);
  assert.equal(criarPedido(doc, 'p1', TROCA, AGORA, C).motivo, null, 'sem o argumento das escalas, como antes');
});

// Controle negativo: montar as atribuições só com os dias de entrega (o dia de recebe ficaria sem conferência), ou
// chamar motivoDeFora sem `de` como quem lê (a frase sairia com o nome dela, e não com "Você").
test('pedidos: criar recusa quando quem pede receberia um dia que cruza com o plantão dele em outra equipe', () => {
  const doc = congelar(base());
  // A Ana recebe o 05 do Bruno, e na Predial ela está de plantão no 05. Quem cria é ela, e a frase fala com ela.
  assertRecusa(criarPedido(doc, 'p1', TROCA, AGORA, C, [daPredial({ '2026-12-05': 'ana' })]), doc,
    'Você já está de sobreaviso na equipe Predial em sáb, 5 de dez.', 'quem pede o dia que volta');
  // Quem entrega um dia não o recebe: o plantão de lá da Ana no 04, que ela passa, e o do Bruno no 05, que ele dá, não pesam.
  const saindo = [daPredial({ '2026-12-04': 'ana', '2026-12-05': 'bruno' })];
  assert.equal(criarPedido(doc, 'p1', TROCA, AGORA, C, saindo).motivo, null, 'cada um só responde pelo dia que recebe');
});

// Controle negativo: tratar a escala que falta como "sem conflito" (a marca ativa deixaria de bloquear), ou conferir
// também quem só entrega (o Bruno, que passa o dia e não recebe nada, seria recusado).
test('pedidos: criar recusa quem tem marca de vínculo ativa e a escala de lá que o aparelho não tem, e pede a consulta', () => {
  const doc = comMarca(base(), 'bruno');
  const consulta = 'Bruno também está na escala da equipe Predial, que este aparelho não lê. '
    + 'Para escalar Bruno, peça a quem administra as equipes um convite de consulta à equipe Predial.';
  assertRecusa(criarPedido(doc, 'p1', TROCA, AGORA, C), doc, consulta, 'sem o argumento das escalas');
  assertRecusa(criarPedido(doc, 'p1', TROCA, AGORA, C, []), doc, consulta, 'sem escalas');
  // A escala que o aparelho tem e não conseguiu ler (null) também recusa: falha fechada.
  assertRecusa(criarPedido(doc, 'p1', TROCA, AGORA, C, [{ equipe: PREDIAL, nome: 'Predial', documento: null }]), doc,
    'Bruno também está na escala da equipe Predial, e este aparelho ainda não conseguiu ler essa escala. Sincronize e tente de novo.',
    'escala ilegível');
  // Com a escala lida e sem plantão que cruze, o pedido vale. E a marca só pesa para quem ganha um dia: o Bruno que só passa o 05 não é conferido.
  assert.equal(criarPedido(doc, 'p1', TROCA, AGORA, C, [daPredial({ '2026-12-06': 'bruno' })]).motivo, null, 'escala lida');
  const soEntrega = { de: 'bruno', para: 'carla', entrega: ['2026-12-05'], recebe: [] };
  assert.equal(criarPedido(doc, 'p1', soEntrega, AGORA, C).motivo, null, 'quem só entrega não é conferido');
});

// Controle negativo: conferir as outras equipes antes da ausência, ou antes do dia que já está num pedido (a frase de
// fora ganharia das duas).
test('pedidos: criar confere as outras equipes por último, depois de todas as regras que já existiam', () => {
  const escalas = [daPredial({ '2026-12-04': 'bruno' })];
  const ferias = com(base(), (d) => { d.ausencias.f1 = ausencia('bruno', '2026-12-04', '2026-12-04'); });
  assertRecusa(criarPedido(ferias, 'p1', TROCA, AGORA, C, escalas), ferias,
    'Bruno marcou férias em sex, 4 de dez. Escolha outra pessoa ou outro dia.', 'a ausência vem antes');
  const ocupado = congelar(docComTroca());
  const outro = { de: 'ana', para: 'bruno', entrega: ['2026-12-04'], recebe: [] };
  assertRecusa(criarPedido(ocupado, 'p2', outro, AGORA, C, escalas), ocupado,
    'Sex, 4 de dez já tem um pedido esperando resposta.', 'o dia ocupado vem antes');
});

// Controle negativo: aceitarPedido sem passar `escalas` à situação do pedido (o aceite deixaria de olhar as outras equipes).
test('pedidos: aceitar recusa o dia que cruza com o plantão de quem o recebe em outra equipe, e aceita quando o dia de lá é de outra pessoa', () => {
  const doc = congelar(docComTroca());
  // O Bruno aceita o 04 da Ana, e na Predial ele está de plantão no 04. Quem aceita é ele, e a frase fala com ele.
  const cruza = aceitarPedido(doc, 'troca', 'bruno', AGORA, C, [daPredial({ '2026-12-04': 'bruno' })]);
  assertRecusa(cruza, doc, 'Você já está de sobreaviso na equipe Predial em sex, 4 de dez.', 'o dia que o Bruno recebe');
  assert.equal(cruza.documento.pedidos.troca.estado, 'pendente', 'o pedido continua pendente');
  // O dia que a Ana recebe de volta conta do mesmo jeito, e para quem aceita ela fica na 3ª pessoa.
  assertRecusa(aceitarPedido(doc, 'troca', 'bruno', AGORA, C, [daPredial({ '2026-12-05': 'ana' })]), doc,
    'Ana já está de sobreaviso na equipe Predial em sáb, 5 de dez.', 'o dia que a Ana recebe');
  // O plantão de lá é de outra pessoa: nada cruza, e o aceite vale, carimbando só o pedido e os dias dele.
  const livre = aceitarPedido(doc, 'troca', 'bruno', AGORA, C, [daPredial({ '2026-12-04': 'carla', '2026-12-05': 'carla' })]);
  assert.equal(livre.motivo, null);
  assert.equal(livre.documento.dias['2026-12-04'].p, 'bruno');
  assert.deepEqual(carimbados(livre.documento), ['dias/2026-12-04', 'dias/2026-12-05', 'pedidos/troca']);
  // Sem `escalas`, o aceite é o de antes.
  assert.equal(aceitarPedido(doc, 'troca', 'bruno', AGORA, C).motivo, null, 'sem o argumento das escalas');
});

// Controle negativo: situacaoDoPedido sem o motivoDeFora no impedimento (o pendente viria sem motivo, e a tela
// ofereceria Aceitar), ou com ele antes do de pessoas ou do de ausências.
test('pedidos: o pendente que cruza com outra equipe continua pendente, com o motivo dito a quem lê, depois dos de pessoas e de ausências', () => {
  const doc = congelar(docComTroca());
  const escalas = [daPredial({ '2026-12-04': 'bruno' })];
  assert.deepEqual(situacaoDoPedido(doc, 'troca', AGORA, 'bruno', escalas),
    { estado: 'pendente', pedido: doc.pedidos.troca, motivo: 'Você já está de sobreaviso na equipe Predial em sex, 4 de dez.' });
  const dele = 'Bruno já está de sobreaviso na equipe Predial em sex, 4 de dez.';
  assert.equal(situacaoDoPedido(doc, 'troca', AGORA, 'ana', escalas).motivo, dele, 'quem pediu lê o nome dele');
  assert.equal(situacaoDoPedido(doc, 'troca', AGORA, undefined, escalas).motivo, dele, 'sem quem lê');
  assert.equal(situacaoDoPedido(doc, 'troca', AGORA, 'bruno').motivo, null, 'sem o argumento das escalas, como antes');
  // A ordem do impedimento: o revezamento, depois a ausência, depois as outras equipes.
  const saiu = com(docComTroca(), (d) => { d.pessoas.bruno = cadastro('Bruno', 1, true); });
  assert.equal(situacaoDoPedido(saiu, 'troca', AGORA, 'bruno', escalas).motivo, 'Bruno não está no revezamento.', 'o revezamento vem antes');
  const ferias = com(docComTroca(), (d) => { d.ausencias.f1 = ausencia('bruno', '2026-12-04', '2026-12-04'); });
  assert.equal(situacaoDoPedido(ferias, 'troca', AGORA, 'bruno', escalas).motivo,
    'Você marcou férias em sex, 4 de dez. Cancele a ausência ou recuse o pedido.', 'a ausência vem antes');
  // O motivo de fora é só do pendente: o desatualizado e o decidido ficam como eram.
  const desatualizado = com(docComTroca(), (d) => { d.dias['2026-12-04'] = escalado('carla'); });
  assert.equal(situacaoDoPedido(desatualizado, 'troca', AGORA, 'bruno', escalas).estado, 'desatualizado');
  const aceito = com(docComTroca(), (d) => { d.pedidos.troca.estado = 'aceito'; });
  assert.deepEqual(situacaoDoPedido(aceito, 'troca', AGORA, 'bruno', escalas), { estado: 'aceito', pedido: aceito.pedidos.troca, motivo: null });
});

// Controle negativo: pedidosPara e pedidosDe sem passar `escalas` a situacaoDoPedido (a lista "Esperando você" mostraria
// Aceitar num pedido que o aceite recusaria).
test('pedidos: as listas dizem, no pendente, o motivo de fora a quem não pode aceitá-lo agora', () => {
  const { documento } = criarPedido(base(), 'novo', TROCA, AGORA, C);
  const escalas = [daPredial({ '2026-12-04': 'bruno' })];
  const paraBruno = pedidosPara(documento, 'bruno', AGORA, escalas).find((item) => item.id === 'novo');
  assert.equal(paraBruno.estado, 'pendente');
  assert.equal(paraBruno.motivo, 'Você já está de sobreaviso na equipe Predial em sex, 4 de dez.');
  assert.equal(pedidosPara(documento, 'bruno', AGORA).find((item) => item.id === 'novo').motivo, null, 'sem as escalas de fora, nada muda');
  const deAna = pedidosDe(documento, 'ana', AGORA, escalas).find((item) => item.id === 'novo');
  assert.equal(deAna.motivo, 'Bruno já está de sobreaviso na equipe Predial em sex, 4 de dez.');
});
