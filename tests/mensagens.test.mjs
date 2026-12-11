/**
 * Testes de app/js/dominio/mensagens.js: as mensagens que a pessoa manda pelo WhatsApp. O pedido de troca ou de
 * passar, a resposta a ele e o pedido de aceite da escala do mês.
 *
 * Cada frase é conferida inteira, porque o texto é o produto: quem recebe lê exatamente isto. As mensagens levam só o
 * link do pedido ou da proposta, e nada do convite, que é uma senha.
 *
 * 04/12/2026 é sexta: 4 sex, 5 sáb, 6 dom, 7 seg, 8 ter, 9 qua.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { normalizarDocumento } from '../app/js/dominio/escala.js';
import { mensagemDaResposta, mensagemDoAceiteDoMes, mensagemDoPedido } from '../app/js/dominio/mensagens.js';

const APP = 'https://exemplo.github.io/escala/';

const cadastro = (nome, telefone = '') => ({ nome, telefone, foto: null, ordem: 0, removida: false, t: 1, por: 'x' });
const pedido = (de, para, entrega, recebe, estado = 'pendente') => ({ de, para, entrega, recebe, estado, t: 10, por: 'x' });

function base() {
  return {
    formato: 10,
    leitura: 1,
    pessoas: { ana: cadastro('Ana Souza', '5511911110001'), bruno: cadastro('Bruno Alves', '5511911110002'), carla: cadastro('Carla') },
    dias: {},
    ajustes: null,
    pedidos: {
      troca: pedido('ana', 'bruno', ['2026-12-04'], ['2026-12-05']),
      trocaLonga: pedido('ana', 'bruno', ['2026-12-04', '2026-12-05'], ['2026-12-08', '2026-12-09']),
      umDia: pedido('ana', 'bruno', ['2026-12-04'], []),
      seguidos: pedido('ana', 'bruno', ['2026-12-04', '2026-12-05', '2026-12-06'], []),
      alternados: pedido('ana', 'bruno', ['2026-12-04', '2026-12-06'], []),
      tres: pedido('ana', 'bruno', ['2026-12-04', '2026-12-06', '2026-12-08'], []),
      misto: pedido('ana', 'bruno', ['2026-12-04', '2026-12-05', '2026-12-07'], []),
      trocaAceita: pedido('ana', 'bruno', ['2026-12-04'], ['2026-12-05'], 'aceito'),
      trocaLongaAceita: pedido('ana', 'bruno', ['2026-12-04', '2026-12-05'], ['2026-12-08', '2026-12-09'], 'aceito'),
      passarAceito: pedido('ana', 'bruno', ['2026-12-04'], [], 'aceito'),
      seguidosAceito: pedido('ana', 'bruno', ['2026-12-04', '2026-12-05', '2026-12-06'], [], 'aceito'),
      recusado: pedido('ana', 'bruno', ['2026-12-04'], ['2026-12-05'], 'recusado'),
      recusadoSeguidos: pedido('ana', 'bruno', ['2026-12-04', '2026-12-05', '2026-12-06'], [], 'recusado'),
      cancelado: pedido('ana', 'bruno', ['2026-12-04'], ['2026-12-05'], 'cancelado'),
    },
    propostas: {},
    aceites: {},
    propostaHora: null,
    aceitesHora: {},
    ausencias: {},
    feriados: {},
    convites: {},
    exportacao: null,
    acessos: {},
    vinculos: {},
    descricoes: {},
    identidades: {},
  };
}

const LINK_DA_TROCA = `${APP}#/pedido/troca`;
const PEDIR = 'Abra o pedido para aceitar ou recusar';

test('mensagens: o documento de referência é um documento válido', () => {
  // Confere o arnês: o documento passa pela normalização, e cada mensagem sai de pedidos que o app leria.
  assert.deepEqual(normalizarDocumento(base()), base());
});

// --- o pedido ---

test('mensagens: o pedido de troca diz quem fica com qual dia, e leva o link do pedido', () => {
  assert.equal(mensagemDoPedido(base(), 'troca', APP),
    `Bruno, pedido de troca de sobreaviso: você fica com sex, 4 de dez, que é meu, e eu fico com sáb, 5 de dez, que é seu. ${PEDIR}: ${LINK_DA_TROCA}`);
});

test('mensagens: a troca de vários dias concorda no plural', () => {
  assert.equal(mensagemDoPedido(base(), 'trocaLonga', APP),
    `Bruno, pedido de troca de sobreaviso: você fica com sex, 4 a sáb, 5 de dez, que são meus, e eu fico com ter, 8 a qua, 9 de dez, que são seus. ${PEDIR}: ${APP}#/pedido/trocaLonga`);
});

test('mensagens: o pedido para passar pergunta se a pessoa pode ficar com os dias', () => {
  assert.equal(mensagemDoPedido(base(), 'umDia', APP),
    `Bruno, pedido de sobreaviso: você pode ficar com sex, 4 de dez, que é meu? ${PEDIR}: ${APP}#/pedido/umDia`);
  assert.equal(mensagemDoPedido(base(), 'seguidos', APP),
    `Bruno, pedido de sobreaviso: você pode ficar com sex, 4 a dom, 6 de dez, que são meus? ${PEDIR}: ${APP}#/pedido/seguidos`);
});

test('mensagens: dias que não são seguidos entram um a um, e os seguidos viram um intervalo', () => {
  assert.equal(mensagemDoPedido(base(), 'alternados', APP),
    `Bruno, pedido de sobreaviso: você pode ficar com sex, 4 de dez e dom, 6 de dez, que são meus? ${PEDIR}: ${APP}#/pedido/alternados`);
  assert.equal(mensagemDoPedido(base(), 'tres', APP),
    `Bruno, pedido de sobreaviso: você pode ficar com sex, 4 de dez; dom, 6 de dez e ter, 8 de dez, que são meus? ${PEDIR}: ${APP}#/pedido/tres`);
  assert.equal(mensagemDoPedido(base(), 'misto', APP),
    `Bruno, pedido de sobreaviso: você pode ficar com sex, 4 a sáb, 5 de dez e seg, 7 de dez, que são meus? ${PEDIR}: ${APP}#/pedido/misto`);
});

test('mensagens: a saudação usa o primeiro nome de quem recebe', () => {
  // "Bruno Alves" vira "Bruno"; quem pede ("Ana Souza") não aparece: a mensagem sai do celular dela.
  const mensagem = mensagemDoPedido(base(), 'troca', APP);
  assert.ok(mensagem.startsWith('Bruno, '));
  assert.ok(!mensagem.includes('Alves') && !mensagem.includes('Ana'));
});

// --- a resposta ---

test('mensagens: a resposta de quem aceitou, recusou ou cancelou, na voz de quem responde', () => {
  assert.equal(mensagemDaResposta(base(), 'trocaAceita', APP), 'Ana, aceitei a troca: sex, 4 de dez fica comigo e sáb, 5 de dez fica com você.');
  assert.equal(mensagemDaResposta(base(), 'trocaLongaAceita', APP),
    'Ana, aceitei a troca: sex, 4 a sáb, 5 de dez ficam comigo e ter, 8 a qua, 9 de dez ficam com você.');
  assert.equal(mensagemDaResposta(base(), 'passarAceito', APP), 'Ana, aceitei o pedido: sex, 4 de dez fica comigo.');
  assert.equal(mensagemDaResposta(base(), 'seguidosAceito', APP), 'Ana, aceitei o pedido: sex, 4 a dom, 6 de dez ficam comigo.');
  assert.equal(mensagemDaResposta(base(), 'recusado', APP), 'Ana, recusei o pedido de sex, 4 de dez.');
  assert.equal(mensagemDaResposta(base(), 'recusadoSeguidos', APP), 'Ana, recusei o pedido de sex, 4 a dom, 6 de dez.');
  // Quem cancela é quem pediu: a mensagem vai para quem recebeu o pedido.
  assert.equal(mensagemDaResposta(base(), 'cancelado', APP), 'Bruno, cancelei o pedido de sex, 4 de dez.');
});

test('mensagens: um pedido que ainda espera resposta, ou que não existe, não tem resposta', () => {
  assert.equal(mensagemDaResposta(base(), 'troca', APP), null);
  assert.equal(mensagemDaResposta(base(), 'nao-existe', APP), null);
});

// --- o aceite do mês ---

test('mensagens: o pedido de aceite do mês diz o mês, o que vale e leva o link da proposta', () => {
  assert.equal(mensagemDoAceiteDoMes(base(), '2027-01', 'bruno', APP),
    `Bruno, a escala de janeiro de 2027 espera o seu aceite e só vale quando todos aceitarem. Abra a proposta para ver os seus dias e aceitar: ${APP}#/proposta/2027-01`);
  assert.equal(mensagemDoAceiteDoMes(base(), '2026-03', 'carla', APP),
    `Carla, a escala de março de 2026 espera o seu aceite e só vale quando todos aceitarem. Abra a proposta para ver os seus dias e aceitar: ${APP}#/proposta/2026-03`);
});

test('mensagens: mês que não existe, pessoa que não está no documento e endereço vazio não geram mensagem', () => {
  for (const mes of ['2027-13', '2027-00', '2027-1', 'janeiro', '', undefined, 'constructor']) {
    assert.equal(mensagemDoAceiteDoMes(base(), mes, 'bruno', APP), null, `mês ${String(mes)}`);
  }
  for (const pessoa of ['fantasma', 'constructor', '__proto__', null, undefined]) {
    assert.equal(mensagemDoAceiteDoMes(base(), '2027-01', pessoa, APP), null, `pessoa ${String(pessoa)}`);
  }
  for (const app of ['', undefined, null, '#convite=abc']) {
    assert.equal(mensagemDoAceiteDoMes(base(), '2027-01', 'bruno', app), null, `app ${String(app)}`);
    assert.equal(mensagemDoPedido(base(), 'troca', app), null, `pedido com app ${String(app)}`);
  }
});

// --- o que vale para todas ---

/** Todas as mensagens que o documento de referência gera, de cada tipo. */
function todas() {
  const doc = base();
  return [
    ...Object.keys(doc.pedidos).map((id) => mensagemDoPedido(doc, id, APP)),
    ...Object.keys(doc.pedidos).map((id) => mensagemDaResposta(doc, id, APP)).filter((mensagem) => mensagem !== null),
    mensagemDoAceiteDoMes(doc, '2027-01', 'bruno', APP),
  ];
}

test('mensagens: nenhuma tem exclamação, emoji, nem o convite, e todas são frases inteiras', () => {
  const mensagens = todas();
  assert.equal(mensagens.length, 14 + 7 + 1, 'o arnês: 14 pedidos, 7 respostas e o aceite do mês');
  for (const mensagem of mensagens) {
    assert.equal(typeof mensagem, 'string');
    assert.ok(!mensagem.includes('!'), `sem exclamação: ${mensagem}`);
    assert.ok(!mensagem.includes('#convite='), `sem o convite: ${mensagem}`);
    assert.ok(!/\p{Extended_Pictographic}/u.test(mensagem), `sem emoji: ${mensagem}`);
    assert.ok(!/  /.test(mensagem), `sem espaço dobrado: ${mensagem}`);
    assert.match(mensagem, /^\p{Lu}[\p{L}]*, /u, `começa com o nome: ${mensagem}`);
  }
});

test('mensagens: o pedido termina no link do pedido, e a proposta no link da proposta', () => {
  const doc = base();
  for (const id of Object.keys(doc.pedidos)) {
    assert.ok(mensagemDoPedido(doc, id, APP).endsWith(`: ${APP}#/pedido/${id}`), `pedido ${id}`);
  }
  assert.ok(mensagemDoAceiteDoMes(doc, '2027-01', 'bruno', APP).endsWith(`: ${APP}#/proposta/2027-01`));
  // O link é o único "#" da mensagem, e a resposta, que não pede nada, não leva link.
  for (const mensagem of todas()) assert.ok((mensagem.match(/#/g) ?? []).length <= 1, mensagem);
  assert.ok(!mensagemDaResposta(doc, 'recusado', APP).includes(APP));
});

test('mensagens: o convite que sobrar no endereço do app nunca vai para a mensagem', () => {
  // O endereço é só o do app (terminado em /). Se alguém passar a barra de endereço inteira, com o convite, que é uma
  // senha, a mensagem fica com o link limpo.
  const comConvite = `${APP}#convite=segredo123`;
  const doc = base();
  const mensagens = [
    mensagemDoPedido(doc, 'troca', comConvite),
    mensagemDoPedido(doc, 'umDia', comConvite),
    mensagemDaResposta(doc, 'recusado', comConvite),
    mensagemDoAceiteDoMes(doc, '2027-01', 'bruno', comConvite),
  ];
  for (const mensagem of mensagens) {
    assert.ok(!mensagem.includes('convite') && !mensagem.includes('segredo123'), mensagem);
  }
  assert.equal(mensagens[0], mensagemDoPedido(doc, 'troca', APP), 'o mesmo texto de quando o endereço vem limpo');
  assert.equal(mensagens[3], mensagemDoAceiteDoMes(doc, '2027-01', 'bruno', APP));
});

test('mensagens: um id herdado de Object.prototype, vindo da barra de endereço, não gera mensagem', () => {
  for (const id of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
    assert.equal(mensagemDoPedido(base(), id, APP), null, `pedido ${id}`);
    assert.equal(mensagemDaResposta(base(), id, APP), null, `resposta ${id}`);
  }
});

test('mensagens: quem não tem nome não recebe mensagem, porque a frase começa pelo nome', () => {
  // Controle: com o nome lido por nomeDe, que troca o vazio por "Pessoa desconhecida", a mensagem começaria por "Pessoa,".
  const doc = base();
  doc.pessoas.bruno.nome = '';
  assert.equal(mensagemDoPedido(doc, 'troca', APP), null, 'pedido para quem não tem nome');
  assert.equal(mensagemDoAceiteDoMes(doc, '2027-01', 'bruno', APP), null, 'aceite do mês de quem não tem nome');
  assert.equal(mensagemDaResposta(doc, 'cancelado', APP), null, 'aviso de cancelamento para quem não tem nome');
  doc.pessoas.ana.nome = '   ';
  assert.equal(mensagemDaResposta(doc, 'recusado', APP), null, 'resposta para quem tem só espaços no nome');
});

test('mensagens: o endereço do app perde os espaços das pontas, e só espaços não é endereço', () => {
  // Controle: sem o trim, o link levaria os espaços, e " #convite=abc" daria a mensagem com o link " #/pedido/troca".
  const doc = base();
  assert.equal(mensagemDoPedido(doc, 'troca', `  ${APP}  `), mensagemDoPedido(doc, 'troca', APP));
  assert.equal(mensagemDoAceiteDoMes(doc, '2027-01', 'bruno', ` ${APP}\n`), mensagemDoAceiteDoMes(doc, '2027-01', 'bruno', APP));
  for (const app of ['   ', ' #convite=abc', '\n']) {
    assert.equal(mensagemDoPedido(doc, 'troca', app), null, `pedido com app ${JSON.stringify(app)}`);
    assert.equal(mensagemDoAceiteDoMes(doc, '2027-01', 'bruno', app), null, `aceite com app ${JSON.stringify(app)}`);
  }
});

test('mensagens: pedido cuja pessoa saiu do documento não gera mensagem', () => {
  const doc = base();
  delete doc.pessoas.bruno;
  assert.equal(mensagemDoPedido(doc, 'troca', APP), null, 'sem quem recebe, não há a quem escrever');
  delete doc.pessoas.ana;
  assert.equal(mensagemDaResposta(doc, 'recusado', APP), null, 'sem quem pediu, não há a quem responder');
});
