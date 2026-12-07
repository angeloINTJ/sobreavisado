/**
 * Testes de app/js/dominio/edicao.js: as edições da escala. Cada uma devolve
 * um documento novo, carimba só o que mudou e nunca altera o que recebeu.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  atribuirDias, consumirConvite, definirDias, ficarComDia, ocultarConviteRevogado, ocultarConvitesRevogados,
  proximoCarimbo, registrarConvite, removerPessoa, reordenarPessoas, revogarConvite, revogarTodosConvitesAtivos,
  salvarAjustes, salvarExportacao, salvarPessoa, tirarDoRevezamento,
} from '../app/js/dominio/edicao.js';
import { fimDoDia } from '../app/js/dominio/plantao.js';

const C = { t: 200, por: 'eu' };

function base() {
  return {
    formato: 1,
    pessoas: {
      ana: { nome: 'Ana', telefone: '5511911110001', foto: 'data:image/jpeg;base64,AAAA', ordem: 0, removida: false, t: 1, por: 'x' },
      bruno: { nome: 'Bruno', telefone: '', foto: null, ordem: 1, removida: false, t: 1, por: 'x' },
      carla: { nome: 'Carla', telefone: '', foto: null, ordem: 2, removida: false, t: 1, por: 'x' },
    },
    dias: {
      '2026-12-01': { p: 'ana', t: 1, por: 'x' },
      '2026-12-02': { p: 'ana', t: 1, por: 'x' },
      '2026-12-03': { p: 'bruno', t: 1, por: 'x' },
    },
    ajustes: null,
  };
}

/** Roda uma edição e confere que o documento de entrada não mudou. */
function semAlterarEntrada(editar) {
  const doc = base();
  const antes = structuredClone(doc);
  const resultado = editar(doc);
  assert.deepEqual(doc, antes, 'a entrada não pode mudar');
  return resultado;
}

test('edição: o carimbo nunca anda para trás, mesmo com o relógio atrasado', () => {
  assert.deepEqual(proximoCarimbo(10, 5, 'a'), { t: 11, por: 'a' });
  assert.deepEqual(proximoCarimbo(10, 50, 'a'), { t: 50, por: 'a' });
  assert.deepEqual(proximoCarimbo(0, 0, 'b'), { t: 1, por: 'b' });
});

test('edição: atribuirDias grava a pessoa (ou ninguém) nos dias pedidos', () => {
  const novo = semAlterarEntrada((doc) => atribuirDias(doc, ['2026-12-10', '2026-12-11'], 'carla', C));
  assert.deepEqual(novo.dias['2026-12-10'], { p: 'carla', t: 200, por: 'eu' });
  assert.deepEqual(novo.dias['2026-12-11'], { p: 'carla', t: 200, por: 'eu' });
  assert.deepEqual(novo.dias['2026-12-01'], { p: 'ana', t: 1, por: 'x' });

  const limpo = atribuirDias(base(), ['2026-12-01'], null, C);
  assert.deepEqual(limpo.dias['2026-12-01'], { p: null, t: 200, por: 'eu' });
});

test('edição: atribuirDias recusa um dia que não existe', () => {
  assert.throws(() => atribuirDias(base(), ['2026-02-30'], 'ana', C), TypeError);
});

test('edição: salvarPessoa cria no fim da ordem e atualiza mantendo a ordem', () => {
  const novo = semAlterarEntrada((doc) => salvarPessoa(doc, 'davi', { nome: 'Davi', telefone: '5511999990004', foto: null }, C));
  assert.deepEqual(novo.pessoas.davi, {
    nome: 'Davi', telefone: '5511999990004', foto: null, ordem: 3, removida: false, t: 200, por: 'eu',
  });

  const editado = salvarPessoa(base(), 'ana', { nome: 'Ana Paula' }, C);
  assert.deepEqual(editado.pessoas.ana, {
    nome: 'Ana Paula', telefone: '5511911110001', foto: 'data:image/jpeg;base64,AAAA', ordem: 0, removida: false, t: 200, por: 'eu',
  }, 'o que não veio fica como estava');

  const semFoto = salvarPessoa(base(), 'ana', { foto: null }, C);
  assert.equal(semFoto.pessoas.ana.foto, null, 'foto null apaga a foto');
});

test('edição: removerPessoa marca como removida, sem foto nem telefone, e mantém o nome', () => {
  const novo = semAlterarEntrada((doc) => removerPessoa(doc, 'ana', C));
  assert.deepEqual(novo.pessoas.ana, {
    nome: 'Ana', telefone: '', foto: null, ordem: 0, removida: true, t: 200, por: 'eu',
  });
  assert.deepEqual(novo.dias['2026-12-01'], { p: 'ana', t: 1, por: 'x' }, 'os dias ficam');
});

test('edição: salvarPessoa numa removida a traz de volta, no fim da ordem', () => {
  const removida = removerPessoa(base(), 'ana', { t: 150, por: 'eu' });
  const devolvida = salvarPessoa(removida, 'ana', { nome: 'Ana', telefone: '5511911110001', foto: null }, C);
  assert.equal(devolvida.pessoas.ana.removida, false);
  assert.equal(devolvida.pessoas.ana.ordem, 3, 'depois de bruno (1) e carla (2)');
});

test('edição: salvarPessoa e removerPessoa não leem o que todo objeto herda', () => {
  // Um id vindo da URL (#/pessoas/constructor) não pode achar a função herdada
  // de Object.prototype como se fosse uma pessoa já cadastrada.
  const nova = salvarPessoa(base(), 'constructor', { nome: 'Nova' }, C);
  assert.deepEqual(nova.pessoas.constructor, {
    nome: 'Nova', telefone: '', foto: null, ordem: 3, removida: false, t: 200, por: 'eu',
  }, 'entra como pessoa nova, no fim da ordem');
  const removida = removerPessoa(base(), 'toString', C);
  assert.equal(Object.hasOwn(removida.pessoas, 'toString'), false, 'não inventa uma pessoa removida');
});

test('edição: reordenarPessoas carimba só quem mudou de posição', () => {
  const novo = semAlterarEntrada((doc) => reordenarPessoas(doc, ['bruno', 'ana', 'carla'], C));
  assert.deepEqual([novo.pessoas.bruno.ordem, novo.pessoas.ana.ordem, novo.pessoas.carla.ordem], [0, 1, 2]);
  assert.equal(novo.pessoas.bruno.t, 200);
  assert.equal(novo.pessoas.ana.t, 200);
  assert.equal(novo.pessoas.carla.t, 1, 'carla continua na posição 2');
  assert.deepEqual(reordenarPessoas(base(), ['ana', 'bruno', 'carla'], C), base());
});

test('edição: salvarAjustes grava o registro inteiro com o carimbo', () => {
  const ajustado = semAlterarEntrada((doc) => salvarAjustes(doc, { horaPassagem: '07:00', primeiroDia: 1 }, C));
  assert.deepEqual(ajustado.ajustes, { horaPassagem: '07:00', primeiroDia: 1, t: 200, por: 'eu' });
});

// --- ficarComDia e tirarDoRevezamento ---
//
// Estas duas olham as ausências e o fim do dia, que só o formato 2 tem, e por isso têm a sua referência. O "agora" é
// a quinta 03/12/2026, às 12:00, com a passagem às 08:00: o dia 03 está em curso e o 02 já está encerrado.
//   02/12 ana (encerrado) · 03/12 ana (em curso) · 04/12 bruno · 05/12 registro de ninguém · 06/12 e 01/12 sem registro
//   07/12 ana · 08/12 carla · velho saiu do revezamento
// O documento de entrada vai congelado: uma edição que o alterasse lançaria TypeError.

const AGORA = new Date(2026, 11, 3, 12, 0);

function base2() {
  return {
    formato: 2,
    leitura: 1,
    pessoas: {
      ana: { nome: 'Ana', telefone: '5511911110001', foto: 'data:image/jpeg;base64,AAAA', ordem: 0, removida: false, t: 1, por: 'x' },
      bruno: { nome: 'Bruno', telefone: '', foto: null, ordem: 1, removida: false, t: 1, por: 'x' },
      carla: { nome: 'Carla', telefone: '', foto: null, ordem: 2, removida: false, t: 1, por: 'x' },
      velho: { nome: 'Velho', telefone: '', foto: null, ordem: 3, removida: true, t: 1, por: 'x' },
    },
    dias: {
      '2026-12-02': { p: 'ana', t: 1, por: 'x' },
      '2026-12-03': { p: 'ana', t: 1, por: 'x' },
      '2026-12-04': { p: 'bruno', t: 1, por: 'x' },
      '2026-12-05': { p: null, t: 1, por: 'x' },
      '2026-12-07': { p: 'ana', t: 1, por: 'x' },
      '2026-12-08': { p: 'carla', t: 1, por: 'x' },
    },
    ajustes: { horaPassagem: '08:00', primeiroDia: 1, t: 1, por: 'x' },
    pedidos: {},
    propostas: {},
    aceites: {},
    ausencias: {},
  };
}

/** Congela o valor por dentro: uma gravação nele lança TypeError. */
function congelar(valor) {
  if (valor && typeof valor === 'object' && !Object.isFrozen(valor)) {
    Object.freeze(valor);
    Object.values(valor).forEach(congelar);
  }
  return valor;
}

/** A referência com uma edição à mão (a que o código testado não faz), já congelada. */
function base2Com(editar) {
  const doc = base2();
  editar(doc);
  return congelar(doc);
}

const ausenciaDe = (pessoa, inicio, fim, tipo = 'ferias', removida = false) => ({ pessoa, inicio, fim, tipo, removida, t: 1, por: 'x' });

/** As chaves (coleção/chave) dos registros carimbados com C, em ordem: o que a edição de fato carimbou. */
function carimbados(doc) {
  const achados = [];
  for (const colecao of ['pessoas', 'dias', 'pedidos', 'propostas', 'aceites', 'ausencias']) {
    for (const [chave, registro] of Object.entries(doc[colecao])) if (registro.t === C.t) achados.push(`${colecao}/${chave}`);
  }
  return achados.sort();
}

/** Confere uma recusa: nada gravado (o documento volta o mesmo) e um motivo que é uma frase da tela. */
function assertRecusa(resultado, doc, esperado) {
  assert.equal(resultado.documento, doc, 'nada é gravado, e o documento volta o mesmo');
  assert.match(resultado.motivo, /^\p{Lu}.*\.$/u, 'maiúscula no começo e ponto no fim');
  assert.equal(resultado.motivo, esperado);
}

test('edição: ficarComDia põe a pessoa num dia sem registro e num dia de ninguém, e carimba só esse dia', () => {
  for (const [dia, pessoa] of [['2026-12-06', 'bruno'], ['2026-12-05', 'carla']]) {
    const { documento, motivo } = ficarComDia(congelar(base2()), pessoa, dia, AGORA, C);
    assert.equal(motivo, null, dia);
    assert.deepEqual(documento.dias[dia], { p: pessoa, t: 200, por: 'eu' }, dia);
    assert.deepEqual(carimbados(documento), [`dias/${dia}`], `${dia}: só esse dia é carimbado`);
  }
});

test('edição: ficarComDia recusa um dia que já tem dono, inclusive o da própria pessoa', () => {
  const doc = congelar(base2());
  assertRecusa(ficarComDia(doc, 'carla', '2026-12-04', AGORA, C), doc, 'Sex, 4 de dez já é de Bruno.');
  assertRecusa(ficarComDia(doc, 'bruno', '2026-12-04', AGORA, C), doc, 'Sex, 4 de dez já é de Bruno.');
  assertRecusa(ficarComDia(doc, 'bruno', '2026-12-07', AGORA, C), doc, 'Seg, 7 de dez já é de Ana.');
});

test('edição: ficarComDia recusa um dia encerrado, que acaba na passagem seguinte e não à meia-noite', () => {
  const doc = congelar(base2());
  assertRecusa(ficarComDia(doc, 'bruno', '2026-12-01', AGORA, C), doc, 'Ter, 1 de dez já passou.');
  // O dia 06 está vazio e acaba às 08:00 do 07.
  const fim = fimDoDia('2026-12-06', '08:00');
  assert.equal(ficarComDia(doc, 'bruno', '2026-12-06', new Date(fim.getTime() - 1), C).motivo, null, '1 ms antes do fim');
  assertRecusa(ficarComDia(doc, 'bruno', '2026-12-06', fim, C), doc, 'Dom, 6 de dez já passou.');
});

test('edição: ficarComDia recusa quem está ausente nesse dia, falando com a própria pessoa', () => {
  // Quem fica com o dia é o "eu" do aparelho: a frase fala com ele e diz o que fazer.
  const comAusencia = (registro) => base2Com((d) => { d.ausencias.a1 = registro; });
  const ausente = comAusencia(ausenciaDe('bruno', '2026-12-06', '2026-12-06'));
  assertRecusa(ficarComDia(ausente, 'bruno', '2026-12-06', AGORA, C), ausente,
    'Você marcou férias em dom, 6 de dez. Cancele a ausência para ficar com o dia.');
  const indisponivel = comAusencia(ausenciaDe('bruno', '2026-12-05', '2026-12-06', 'indisponivel'));
  assertRecusa(ficarComDia(indisponivel, 'bruno', '2026-12-06', AGORA, C), indisponivel,
    'Você marcou que está indisponível em dom, 6 de dez. Cancele a ausência para ficar com o dia.');
  // A ausência cancelada, a de outra pessoa e a de outros dias não impedem.
  for (const registro of [
    ausenciaDe('bruno', '2026-12-06', '2026-12-06', 'ferias', true),
    ausenciaDe('carla', '2026-12-06', '2026-12-06'),
    ausenciaDe('bruno', '2026-12-07', '2026-12-09'),
  ]) {
    assert.equal(ficarComDia(comAusencia(registro), 'bruno', '2026-12-06', AGORA, C).motivo, null);
  }
});

test('edição: ficarComDia recusa pessoa fora do revezamento e dia que não existe', () => {
  const doc = congelar(base2());
  for (const pessoa of ['velho', 'fantasma', 'constructor', '__proto__', null]) {
    assertRecusa(ficarComDia(doc, pessoa, '2026-12-06', AGORA, C), doc, 'Escolha quem usa este aparelho.');
  }
  assertRecusa(ficarComDia(doc, 'bruno', '2026-02-30', AGORA, C), doc, 'Escolha um dia do calendário.');
});

test('edição: tirarDoRevezamento esvazia os dias da pessoa que ainda não acabaram e a marca como removida', () => {
  const doc = congelar(base2());
  const resultado = tirarDoRevezamento(doc, 'ana', AGORA, C);
  // O mesmo formato de ficarComDia e das decisões de pedidos.js: as duas vão pela mesma decisão na tela.
  assert.deepEqual(Object.keys(resultado), ['documento', 'motivo']);
  assert.equal(resultado.motivo, null);
  const { documento } = resultado;
  assert.deepEqual(documento.dias['2026-12-03'], { p: null, t: 200, por: 'eu' }, 'o dia em curso esvazia');
  assert.deepEqual(documento.dias['2026-12-07'], { p: null, t: 200, por: 'eu' });
  assert.deepEqual(documento.dias['2026-12-02'], doc.dias['2026-12-02'], 'o dia encerrado continua com o nome dela');
  assert.deepEqual(documento.pessoas.ana, { nome: 'Ana', telefone: '', foto: null, ordem: 0, removida: true, t: 200, por: 'eu' });
  assert.deepEqual(carimbados(documento), ['dias/2026-12-03', 'dias/2026-12-07', 'pessoas/ana'], 'os dias dos outros não são carimbados');
  assert.deepEqual(documento.dias['2026-12-04'], doc.dias['2026-12-04']);
});

test('edição: tirarDoRevezamento não toca em dia encerrado: o dia vai até a passagem seguinte, e não até a meia-noite', () => {
  const doc = congelar(base2());
  // 04/12 às 03:00: o calendário já está no dia 04, mas o dia de plantão 03 só acaba às 08:00.
  const cedo = tirarDoRevezamento(doc, 'ana', new Date(2026, 11, 4, 3, 0), C).documento;
  assert.deepEqual(cedo.dias['2026-12-03'], { p: null, t: 200, por: 'eu' }, 'o dia 03 ainda não acabou');
  assert.deepEqual(cedo.dias['2026-12-02'], doc.dias['2026-12-02'], 'o dia 02 já tinha acabado');
  // 04/12 às 08:00: o dia 03 acabou, e fica como estava.
  const depois = tirarDoRevezamento(doc, 'ana', new Date(2026, 11, 4, 8, 0), C).documento;
  assert.deepEqual(depois.dias['2026-12-03'], doc.dias['2026-12-03']);
  assert.deepEqual(carimbados(depois), ['dias/2026-12-07', 'pessoas/ana']);
});

test('edição: tirarDoRevezamento de quem não existe, ou de quem já saiu sem dia a esvaziar, não muda nada', () => {
  const doc = congelar(base2());
  // O id vem da barra de endereço (#/pessoas/<id>): "constructor" existe em todo objeto.
  for (const id of ['fantasma', 'constructor', '__proto__', 'toString']) {
    assert.equal(tirarDoRevezamento(doc, id, AGORA, C).documento, doc, id);
    assert.equal(tirarDoRevezamento(doc, id, AGORA, C).motivo, null, `${id}: nada a recusar`);
  }
  assert.deepEqual(tirarDoRevezamento(doc, 'velho', AGORA, C), { documento: doc, motivo: null }, 'já tinha saído');
  assert.equal(tirarDoRevezamento(doc, 'velho', AGORA, C).documento, doc, 'já tinha saído: o mesmo documento');
  // Já tinha saído, mas ficou com um dia que não acabou: o dia esvazia, e o cadastro não é carimbado de novo.
  const comDia = base2Com((d) => { d.dias['2026-12-09'] = { p: 'velho', t: 1, por: 'x' }; });
  const { documento } = tirarDoRevezamento(comDia, 'velho', AGORA, C);
  assert.deepEqual(documento.dias['2026-12-09'], { p: null, t: 200, por: 'eu' });
  assert.deepEqual(carimbados(documento), ['dias/2026-12-09']);
});

test('edição: definirDias altera dias passados e futuros e carimba só o que mudou', () => {
  const doc = congelar(base2());
  const { documento, motivo } = definirDias(doc, {
    '2026-11-05': 'ana',
    '2026-12-02': 'ana', // já era ana: não deve recarimbar
    '2026-12-03': null,
    '2026-12-09': 'velho', // pessoa removida do histórico também vale
  }, C);
  assert.equal(motivo, null);
  assert.deepEqual(documento.dias['2026-11-05'], { p: 'ana', t: 200, por: 'eu' });
  assert.deepEqual(documento.dias['2026-12-02'], doc.dias['2026-12-02']);
  assert.deepEqual(documento.dias['2026-12-03'], { p: null, t: 200, por: 'eu' });
  assert.deepEqual(documento.dias['2026-12-09'], { p: 'velho', t: 200, por: 'eu' });
  assert.deepEqual(carimbados(documento), ['dias/2026-11-05', 'dias/2026-12-03', 'dias/2026-12-09']);

  const semMudanca = definirDias(doc, { '2026-12-02': 'ana' }, C);
  assert.equal(semMudanca.documento, doc);
  assert.equal(semMudanca.motivo, null);
});

test('edição: definirDias recusa dia inválido e pessoa desconhecida sem alterar o documento', () => {
  const doc = congelar(base2());
  const diaRuim = definirDias(doc, { '2026-02-30': 'ana' }, C);
  assert.equal(diaRuim.documento, doc);
  assert.equal(diaRuim.motivo, 'Escolha dias que existam no calendário.');

  for (const id of ['fantasma', 'constructor', '__proto__']) {
    const pessoaRuim = definirDias(doc, { '2026-11-05': id }, C);
    assert.equal(pessoaRuim.documento, doc, id);
    assert.equal(pessoaRuim.motivo, 'Escolha uma pessoa cadastrada na escala.', id);
  }
});

test('edição: registrarConvite, consumirConvite, revogarConvite e revogarTodosConvitesAtivos mantêm uso único e revogação', () => {
  const doc = congelar({ ...base2(), convites: {} });
  const comConvite = registrarConvite(doc, 'conv-1', { pessoa: 'ana', nome: 'Ana', superAdmin: false, criadoEm: 100 }, C);
  assert.deepEqual(comConvite.convites['conv-1'], {
    pessoa: 'ana', nome: 'Ana', superAdmin: false, perms: null, equipesExtras: [], criadoEm: 100,
    usadoPor: null, usadoEm: null, revogado: false, revogadoEm: null, oculto: false, t: 200, por: 'eu',
  });
  const consumido = consumirConvite(comConvite, 'conv-1', { usadoPor: 'ap-ana', usadoEm: 250 }, { t: 202, por: 'ap-ana' });
  assert.equal(consumido.motivo, null);
  assert.equal(consumido.documento.convites['conv-1'].usadoPor, 'ap-ana');
  assert.equal(consumido.documento.convites['conv-1'].usadoEm, 250);
  // Reusar o mesmo convite recusa com 'usado'.
  const reuso = consumirConvite(consumido.documento, 'conv-1', { usadoPor: 'ap-outro', usadoEm: 260 }, { t: 203, por: 'ap-outro' });
  assert.equal(reuso.motivo, 'usado');
  assert.equal(reuso.documento, consumido.documento);
  // Registrar de novo um id já usado não limpa usadoPor.
  assert.equal(registrarConvite(consumido.documento, 'conv-1', { pessoa: 'ana', nome: 'Ana', criadoEm: 270 }, { t: 204, por: 'eu' }), consumido.documento);

  // Consumir convite ainda não registrado no documento cria o registro já consumido.
  const naoRegistrado = consumirConvite(consumido.documento, 'conv-novo', { nome: 'Novo', usadoPor: 'ap-2', usadoEm: 280 }, { t: 204, por: 'ap-2' });
  assert.equal(naoRegistrado.motivo, null);
  assert.equal(naoRegistrado.documento.convites['conv-novo'].usadoPor, 'ap-2');

  const comSegundo = registrarConvite(consumido.documento, 'conv-2', { nome: 'Convite aberto', criadoEm: 120 }, { t: 205, por: 'eu' });
  const revogado = revogarConvite(comSegundo, 'conv-1', 300, { t: 210, por: 'eu' });
  assert.equal(revogado.convites['conv-1'].revogado, true);
  assert.equal(revogado.convites['conv-1'].revogadoEm, 300);
  assert.equal(revogado.convites['conv-1'].usadoPor, 'ap-ana');
  // Consumir e registrar um id revogado são recusados.
  assert.equal(consumirConvite(revogado, 'conv-1', { usadoPor: 'ap-3', usadoEm: 350 }, { t: 215, por: 'ap-3' }).motivo, 'revogado');
  assert.equal(registrarConvite(revogado, 'conv-1', { pessoa: 'ana', nome: 'Ana', criadoEm: 400 }, { t: 220, por: 'eu' }), revogado);
  // Revogar todos os ativos revoga apenas conv-2 e preserva conv-1.
  const todosRevogados = revogarTodosConvitesAtivos(revogado, 500, { t: 230, por: 'eu' });
  assert.equal(todosRevogados.convites['conv-1'].revogadoEm, 300);
  assert.equal(todosRevogados.convites['conv-2'].revogado, true);
  assert.equal(todosRevogados.convites['conv-2'].revogadoEm, 500);
  assert.equal(revogarTodosConvitesAtivos(todosRevogados, 600, { t: 240, por: 'eu' }), todosRevogados);
});

test('edicao: salvarExportacao grava campos e logo JPEG e não recarimba quando idêntico', () => {
  const logo = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const dados = {
    tipo: 'empresa',
    area: '  MANUTENÇÃO ',
    tituloLinha1: 'SISTEMA DE GESTÃO DA QUALIDADE',
    tituloLinha2: 'SOBREAVISO',
    codigo: '0123',
    revisao: '01',
    dataFormulario: '10/01/2026',
    telefone: '(11) 99999-0000',
    logo,
  };
  const doc1 = salvarExportacao(base(), dados, { t: 250, por: 'ap-admin' });
  assert.equal(doc1.exportacao.area, 'MANUTENÇÃO');
  assert.equal(doc1.exportacao.logo, logo);
  assert.equal(doc1.exportacao.t, 250);

  const doc2 = salvarExportacao(doc1, { ...dados, area: 'MANUTENÇÃO' }, { t: 260, por: 'ap-admin' });
  assert.equal(doc2, doc1);

  const doc3 = salvarExportacao(doc1, { ...dados, logo: '' }, { t: 270, por: 'ap-admin' });
  assert.equal(doc3.exportacao.logo, null);
  assert.equal(doc3.exportacao.t, 270);
});

test('edicao: registrarConvite guarda perms/equipesExtras e ocultarConviteRevogado/ocultarConvitesRevogados só ocultam revogados', () => {
  const comAtivo = registrarConvite({ ...base2(), convites: {} }, 'conv-ativo', {
    pessoa: 'ana', nome: 'Ana', perms: ['widget', 'admin'], equipesExtras: ['Predial', 'Predial'], criadoEm: 100,
  }, { t: 201, por: 'eu' });
  assert.deepEqual(comAtivo.convites['conv-ativo'].perms, ['widget', 'admin']);
  assert.deepEqual(comAtivo.convites['conv-ativo'].equipesExtras, ['Predial']);
  assert.equal(comAtivo.convites['conv-ativo'].oculto, false);

  // Não oculta convite que ainda não foi revogado.
  assert.equal(ocultarConviteRevogado(comAtivo, 'conv-ativo', { t: 202, por: 'eu' }), comAtivo);

  const comRev1 = revogarConvite(comAtivo, 'conv-ativo', 300, { t: 205, por: 'eu' });
  const comAtivo2 = registrarConvite(comRev1, 'conv-2', { nome: 'Bruno', perms: ['widget'], criadoEm: 120 }, { t: 206, por: 'eu' });
  const comRev2 = revogarConvite(comAtivo2, 'conv-2', 310, { t: 207, por: 'eu' });
  const comAtivo3 = registrarConvite(comRev2, 'conv-3', { nome: 'Carla', perms: ['widget'], criadoEm: 130 }, { t: 208, por: 'eu' });

  const ocultoUm = ocultarConviteRevogado(comAtivo3, 'conv-ativo', { t: 210, por: 'eu' });
  assert.equal(ocultoUm.convites['conv-ativo'].oculto, true);
  assert.equal(ocultoUm.convites['conv-ativo'].revogado, true);
  // Não recarimba já oculto.
  assert.equal(ocultarConviteRevogado(ocultoUm, 'conv-ativo', { t: 211, por: 'eu' }), ocultoUm);

  const ocultosTodos = ocultarConvitesRevogados(ocultoUm, { t: 220, por: 'eu' });
  assert.equal(ocultosTodos.convites['conv-ativo'].t, 210);
  assert.equal(ocultosTodos.convites['conv-2'].oculto, true);
  assert.equal(ocultosTodos.convites['conv-2'].t, 220);
  assert.equal(ocultosTodos.convites['conv-3'].oculto, false);
  assert.equal(ocultarConvitesRevogados(ocultosTodos, { t: 230, por: 'eu' }), ocultosTodos);
});
