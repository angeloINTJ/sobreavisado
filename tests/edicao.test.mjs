/**
 * Testes de app/js/dominio/edicao.js: as edições da escala. Cada uma devolve
 * um documento novo, carimba só o que mudou e nunca altera o que recebeu.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  atribuirDias, consumirConvite, definirDescricao, definirDias, ficarComDia, mudarDiasLivre, ocultarConviteRevogado,
  ocultarConvitesRevogados, proximoCarimbo, registrarConvite, removerPessoa, reordenarPessoas, revogarConvite,
  revogarTodosConvitesAtivos, salvarAjustes, salvarExportacao, salvarPessoa, tirarDoRevezamento,
} from '../app/js/dominio/edicao.js';
import { LIMITE_DA_DESCRICAO, normalizarDocumento } from '../app/js/dominio/escala.js';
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

// --- as outras equipes: ninguém fica de sobreaviso em duas ao mesmo tempo ---
//
// A pessoa daqui está também na equipe Predial quando o mesmo id aparece na escala lida de lá (vinculos.js). Aqui e lá
// a passagem é às 08:00, e por isso só o mesmo dia cruza. O "agora" é o de antes: o 02 já acabou, e o 03 está em curso.
// Cada teste traz, no comentário logo acima, o controle negativo: a mutação do código que o faz falhar.

const PREDIAL = 'angelo/sobreavisado-dados/predial.json';

/** A escala lida da equipe Predial: os mesmos ids de pessoa, a passagem na hora dada e o plantão de lá ({dia: id}). */
function daPredial(dias, hora = '08:00') {
  return {
    equipe: PREDIAL,
    nome: 'Predial',
    documento: {
      ...base2(),
      ajustes: { horaPassagem: hora, primeiroDia: 1, t: 1, por: 'x' },
      dias: Object.fromEntries(Object.entries(dias).map(([dia, p]) => [dia, { p, t: 1, por: 'x' }])),
    },
  };
}

// Controle negativo: tirar de ficarComDia a conferência de motivoDeFora, ou chamá-la sem `pessoa` como quem lê (a frase
// sairia com o nome dele, e não com "Você").
test('edição: ficarComDia recusa o dia que cruza com o plantão da pessoa em outra equipe, falando com ela', () => {
  const doc = congelar(base2());
  // O 06 está vazio. O Bruno quer ficar com ele, e na Predial ele já está de plantão no 06.
  assertRecusa(ficarComDia(doc, 'bruno', '2026-12-06', AGORA, C, [daPredial({ '2026-12-06': 'bruno' })]), doc,
    'Você já está de sobreaviso na equipe Predial em dom, 6 de dez.');
  // O plantão de lá de outra pessoa, o de outro dia e a falta das escalas deixam o dia livre para ele.
  for (const escalas of [[daPredial({ '2026-12-06': 'carla' })], [daPredial({ '2026-12-07': 'bruno' })], []]) {
    assert.equal(ficarComDia(doc, 'bruno', '2026-12-06', AGORA, C, escalas).motivo, null);
  }
  assert.equal(ficarComDia(doc, 'bruno', '2026-12-06', AGORA, C).motivo, null, 'sem o argumento das escalas, como antes');
  // A ausência vem antes: a frase de quem marcou férias é a dela.
  const ausente = base2Com((d) => { d.ausencias.a1 = ausenciaDe('bruno', '2026-12-06', '2026-12-06'); });
  assertRecusa(ficarComDia(ausente, 'bruno', '2026-12-06', AGORA, C, [daPredial({ '2026-12-06': 'bruno' })]), ausente,
    'Você marcou férias em dom, 6 de dez. Cancele a ausência para ficar com o dia.');
});

// Controle negativo: conferir também os dias encerrados quando vem `agora` (o administrador não corrigiria a história),
// ou ignorar o `agora` (o dia que ainda não acabou passaria).
test('edição: definirDias com `agora` confere só os dias que ainda não acabaram, e sem `agora` confere todos', () => {
  const doc = congelar(base2());
  // Na Predial o Bruno está de plantão no 02 (já acabou) e no 06 (ainda não acabou).
  const escalas = [daPredial({ '2026-12-02': 'bruno', '2026-12-06': 'bruno' })];
  const noDois = 'Bruno já está de sobreaviso na equipe Predial em qua, 2 de dez.';
  const noSeis = 'Bruno já está de sobreaviso na equipe Predial em dom, 6 de dez.';
  // Com `agora`, o administrador corrige a história: o 02 passa, mesmo cruzando.
  const historia = definirDias(doc, { '2026-12-02': 'bruno' }, C, { agora: AGORA, escalas });
  assert.equal(historia.motivo, null);
  assert.deepEqual(historia.documento.dias['2026-12-02'], { p: 'bruno', t: 200, por: 'eu' });
  // O 06 ainda não acabou e cruza: recusa, e o 02 que viria junto também fica sem gravar.
  assertRecusa(definirDias(doc, { '2026-12-06': 'bruno' }, C, { agora: AGORA, escalas }), doc, noSeis);
  assertRecusa(definirDias(doc, { '2026-12-02': 'bruno', '2026-12-06': 'bruno' }, C, { agora: AGORA, escalas }), doc, noSeis);
  // Sem `agora`, todos contam: o encerrado também recusa.
  assertRecusa(definirDias(doc, { '2026-12-02': 'bruno' }, C, { escalas }), doc, noDois);
  assertRecusa(definirDias(doc, { '2026-12-06': 'bruno' }, C, { escalas }), doc, noSeis);
});

// Controle negativo: conferir também o dia que já era da pessoa, ou o que passa a ser de ninguém (resolver o conflito
// que passou pela corrida entre dois arquivos ficaria recusado).
test('edição: definirDias confere só os dias que mudam para uma pessoa: o que já era dela e o de ninguém passam', () => {
  const doc = congelar(base2());
  // O 04 já é do Bruno e, na Predial, ele está de plantão no 04.
  const escalas = [daPredial({ '2026-12-04': 'bruno' })];
  assert.deepEqual(definirDias(doc, { '2026-12-04': 'bruno' }, C, { escalas }), { documento: doc, motivo: null }, 'já era dele');
  const limpo = definirDias(doc, { '2026-12-04': null }, C, { agora: AGORA, escalas });
  assert.equal(limpo.motivo, null, 'tirar o dia dele é o jeito de resolver');
  assert.deepEqual(limpo.documento.dias['2026-12-04'], { p: null, t: 200, por: 'eu' });
  // Sem as opções, a chamada de antes continua valendo.
  assert.equal(definirDias(doc, { '2026-12-06': 'bruno' }, C).motivo, null);
});

// Controle negativo: tirar de mudarDiasLivre a conferência do dia encerrado (o dia que já passou mudaria sem o administrador).
test('edição: mudarDiasLivre recusa o dia encerrado, que acaba na passagem seguinte, e manda para o modo administrador', () => {
  const doc = congelar(base2());
  const passou = 'Qua, 2 de dez já passou. Só o modo administrador muda dias que já passaram.';
  // O 02 é da Ana e já passou: nem outra pessoa nem ninguém entra nele.
  assertRecusa(mudarDiasLivre(doc, { '2026-12-02': 'bruno' }, AGORA, C), doc, passou);
  assertRecusa(mudarDiasLivre(doc, { '2026-12-02': null }, AGORA, C), doc, passou);
  // O dia acaba na passagem seguinte, e não à meia-noite: o 06 está vazio e vale até 1 ms antes das 08:00 do 07.
  const fim = fimDoDia('2026-12-06', '08:00');
  assert.equal(mudarDiasLivre(doc, { '2026-12-06': 'bruno' }, new Date(fim.getTime() - 1), C).motivo, null, '1 ms antes do fim');
  assertRecusa(mudarDiasLivre(doc, { '2026-12-06': 'bruno' }, fim, C), doc,
    'Dom, 6 de dez já passou. Só o modo administrador muda dias que já passaram.');
  assert.equal(mudarDiasLivre(doc, { '2026-12-03': 'bruno' }, AGORA, C).motivo, null, 'o dia em curso ainda vale');
});

// Controle negativo: tirar a conferência do revezamento (quem saiu, ou um id que ninguém cadastrou, receberia o dia),
// ou deixar o objeto vazio de mudanças lançar TypeError.
test('edição: mudarDiasLivre recusa pessoa fora do revezamento, dia que não existe e o que não é um mapa de dias', () => {
  const doc = congelar(base2());
  const fora = 'Escolha uma pessoa do revezamento para dom, 6 de dez.';
  for (const pessoa of ['velho', 'fantasma', 'constructor', '__proto__', 42, undefined]) {
    assertRecusa(mudarDiasLivre(doc, { '2026-12-06': pessoa }, AGORA, C), doc, fora);
  }
  assertRecusa(mudarDiasLivre(doc, { '2026-02-30': 'bruno' }, AGORA, C), doc, 'Escolha dias que existam no calendário.');
  for (const ruim of [null, undefined, 'texto', 7]) {
    assertRecusa(mudarDiasLivre(doc, ruim, AGORA, C), doc, 'Nenhuma alteração para gravar.');
  }
});

// Controle negativo: tirar a conferência da ausência (quem marcou férias receberia o dia).
test('edição: mudarDiasLivre recusa quem está ausente nesse dia, na 3ª pessoa', () => {
  const comAusencia = (registro) => base2Com((d) => { d.ausencias.a1 = registro; });
  const ferias = comAusencia(ausenciaDe('bruno', '2026-12-06', '2026-12-06'));
  assertRecusa(mudarDiasLivre(ferias, { '2026-12-06': 'bruno' }, AGORA, C), ferias, 'Bruno marcou férias em dom, 6 de dez.');
  const indisponivel = comAusencia(ausenciaDe('bruno', '2026-12-05', '2026-12-06', 'indisponivel'));
  assertRecusa(mudarDiasLivre(indisponivel, { '2026-12-06': 'bruno' }, AGORA, C), indisponivel,
    'Bruno marcou que está indisponível em dom, 6 de dez.');
  // A ausência cancelada, a de outra pessoa e a de outros dias não impedem.
  for (const registro of [
    ausenciaDe('bruno', '2026-12-06', '2026-12-06', 'ferias', true),
    ausenciaDe('carla', '2026-12-06', '2026-12-06'),
    ausenciaDe('bruno', '2026-12-07', '2026-12-09'),
  ]) {
    assert.equal(mudarDiasLivre(comAusencia(registro), { '2026-12-06': 'bruno' }, AGORA, C).motivo, null);
  }
});

// Controle negativo: tirar de mudarDiasLivre a conferência de motivoDeFora, ou fazê-la dentro do laço dos dias (o 06, que
// cruza, recusaria antes de o 09, com quem saiu do revezamento, ser olhado).
test('edição: mudarDiasLivre recusa o dia que cruza com o plantão da pessoa em outra equipe, depois das regras de cada dia', () => {
  const doc = congelar(base2());
  const escalas = [daPredial({ '2026-12-06': 'bruno' })];
  const cruza = 'Bruno já está de sobreaviso na equipe Predial em dom, 6 de dez.';
  assertRecusa(mudarDiasLivre(doc, { '2026-12-06': 'bruno' }, AGORA, C, escalas), doc, cruza);
  // Um dia que cruza recusa o conjunto: o 09, que passaria, também fica sem gravar.
  assertRecusa(mudarDiasLivre(doc, { '2026-12-06': 'bruno', '2026-12-09': 'carla' }, AGORA, C, escalas), doc, cruza);
  // As regras de cada dia vêm antes do cruzamento do conjunto.
  assertRecusa(mudarDiasLivre(doc, { '2026-12-06': 'bruno', '2026-12-09': 'velho' }, AGORA, C, escalas), doc,
    'Escolha uma pessoa do revezamento para qua, 9 de dez.');
  // O plantão de lá de outra pessoa, o de outro dia e a falta das escalas deixam passar.
  for (const livres of [[daPredial({ '2026-12-06': 'carla' })], [daPredial({ '2026-12-07': 'bruno' })], []]) {
    assert.equal(mudarDiasLivre(doc, { '2026-12-06': 'bruno' }, AGORA, C, livres).motivo, null);
  }
  assert.equal(mudarDiasLivre(doc, { '2026-12-06': 'bruno' }, AGORA, C).motivo, null, 'sem o argumento das escalas');
  // Ninguém não cruza com nada: tirar o dia do Bruno é o jeito de desfazer o conflito que passou pela corrida.
  const desfaz = mudarDiasLivre(doc, { '2026-12-04': null }, AGORA, C, [daPredial({ '2026-12-04': 'bruno' })]);
  assert.equal(desfaz.motivo, null);
  assert.deepEqual(desfaz.documento.dias['2026-12-04'], { p: null, t: 200, por: 'eu' });
});

// Controle negativo: percorrer os dias na ordem em que vieram (o 09, que vem primeiro, recusaria antes do 02), ou
// conferir a ausência antes do revezamento.
test('edição: mudarDiasLivre confere dia a dia, em ordem de dia, e em cada dia pela ordem das regras', () => {
  const doc = congelar(base2());
  const passou = 'Qua, 2 de dez já passou. Só o modo administrador muda dias que já passaram.';
  // O 09 vem primeiro no objeto, mas o 02 vem primeiro no calendário.
  assertRecusa(mudarDiasLivre(doc, { '2026-12-09': 'velho', '2026-12-02': 'bruno' }, AGORA, C), doc, passou);
  // No mesmo dia, o encerrado vem antes da pessoa fora do revezamento, e esta antes da ausência.
  assertRecusa(mudarDiasLivre(doc, { '2026-12-02': 'velho' }, AGORA, C), doc, passou);
  const saiuEAusente = base2Com((d) => { d.ausencias.a1 = ausenciaDe('velho', '2026-12-06', '2026-12-06'); });
  assertRecusa(mudarDiasLivre(saiuEAusente, { '2026-12-06': 'velho' }, AGORA, C), saiuEAusente,
    'Escolha uma pessoa do revezamento para dom, 6 de dez.');
});

// Controle negativo: gravar todos os dias de `mudancas` (o que já era da pessoa seria recarimbado e venceria, na
// mesclagem, a edição de verdade de outro aparelho), ou mexer em outra coleção do documento (propostas, pedidos).
test('edição: mudarDiasLivre grava só os dias que mudam, carimba só eles e deixa o resto do documento como está', () => {
  const doc = congelar(base2());
  const { documento, motivo } = mudarDiasLivre(doc, {
    '2026-12-04': 'bruno', // já era do Bruno
    '2026-12-05': null, // já era de ninguém
    '2026-12-06': 'carla', // dia sem registro
    '2026-12-07': 'bruno', // era da Ana
    '2026-12-08': null, // era da Carla
    '2026-12-09': null, // sem registro: ninguém já é o que ele vale
  }, AGORA, C);
  assert.equal(motivo, null);
  assert.deepEqual(documento.dias['2026-12-06'], { p: 'carla', t: 200, por: 'eu' });
  assert.deepEqual(documento.dias['2026-12-07'], { p: 'bruno', t: 200, por: 'eu' });
  assert.deepEqual(documento.dias['2026-12-08'], { p: null, t: 200, por: 'eu' });
  assert.deepEqual(documento.dias['2026-12-04'], doc.dias['2026-12-04'], 'o que já era do Bruno não é recarimbado');
  assert.deepEqual(documento.dias['2026-12-05'], doc.dias['2026-12-05'], 'o que já era de ninguém também não');
  assert.equal(Object.hasOwn(documento.dias, '2026-12-09'), false, 'ninguém num dia sem registro não grava nada');
  assert.deepEqual(carimbados(documento), ['dias/2026-12-06', 'dias/2026-12-07', 'dias/2026-12-08']);
  // Só `dias` muda: pessoas, ajustes, pedidos, propostas e o resto são os mesmos objetos.
  for (const chave of Object.keys(doc)) if (chave !== 'dias') assert.equal(documento[chave], doc[chave], chave);
});

// Controle negativo: devolver um documento novo quando nada muda (a tela guardaria e sincronizaria à toa), ou recusar
// o null (Ninguém) num dia que não acabou.
test('edição: mudarDiasLivre sem mudança devolve o mesmo documento, e Ninguém vale num dia que não acabou', () => {
  const doc = congelar(base2());
  assert.deepEqual(mudarDiasLivre(doc, {}, AGORA, C), { documento: doc, motivo: null }, 'nenhum dia');
  const igual = mudarDiasLivre(doc, { '2026-12-04': 'bruno', '2026-12-05': null, '2026-12-06': null }, AGORA, C);
  assert.equal(igual.documento, doc, 'o mesmo documento, e não uma cópia');
  assert.equal(igual.motivo, null);
  // Ninguém no dia em curso e no dia de quem marcou férias: liberar o dia é o jeito de resolver a ausência.
  const ferias = base2Com((d) => { d.ausencias.a1 = ausenciaDe('ana', '2026-12-07', '2026-12-07'); });
  const { documento, motivo } = mudarDiasLivre(ferias, { '2026-12-03': null, '2026-12-07': null }, AGORA, C);
  assert.equal(motivo, null);
  assert.deepEqual(documento.dias['2026-12-03'], { p: null, t: 200, por: 'eu' }, 'o dia em curso');
  assert.deepEqual(documento.dias['2026-12-07'], { p: null, t: 200, por: 'eu' }, 'o dia de quem marcou férias');
  assert.deepEqual(carimbados(documento), ['dias/2026-12-03', 'dias/2026-12-07']);
});

// Controle negativo: tirar de mudarDiasLivre o `continue` do dia que não muda (o dia encerrado de Ana, a ausência dela
// e o plantão dela na Predial, que já estavam na escala aceita, passariam a recusar a mudança do 09).
test('edição: mudarDiasLivre não confere o dia que fica como já está, e grava só o que muda', () => {
  const doc = base2Com((d) => { d.ausencias = { f: ausenciaDe('ana', '2026-12-07', '2026-12-07') }; });
  const escalas = [daPredial({ '2026-12-07': 'ana' })];
  const mudancas = { '2026-12-02': 'ana', '2026-12-07': 'ana', '2026-12-09': 'carla' };
  const { documento, motivo } = mudarDiasLivre(doc, mudancas, AGORA, C, escalas);
  assert.equal(motivo, null, 'o 02 já passou, e a Ana do 07 está de férias e na Predial: nada disso muda');
  assert.deepEqual(carimbados(documento), ['dias/2026-12-09']);
});

// Controles negativos: gravar sem comparar (o mesmo texto carimbaria de novo e venceria, na mesclagem, a edição de
// outro aparelho), criar uma lápide onde não havia descrição, não limpar o texto como a normalização limpa, ou mexer
// no registro do convite.
test('edição: definirDescricao grava a descrição limpa, carimba só quando muda e apaga com a lápide', () => {
  const doc = congelar({ ...base2(), convites: {}, descricoes: {} });
  const comConvite = congelar(registrarConvite(doc, 'conv-1', { nome: 'Convite aberto', criadoEm: 100 }, { t: 150, por: 'eu' }));
  const descrito = congelar(definirDescricao(comConvite, 'conv-1', '  Celular novo do Bruno  ', C));
  assert.deepEqual(descrito.descricoes, { 'conv-1': { texto: 'Celular novo do Bruno', t: 200, por: 'eu' } });
  assert.equal(descrito.convites, comConvite.convites, 'o registro do convite fica intacto');
  assert.deepEqual(normalizarDocumento(descrito).descricoes, descrito.descricoes, 'o registro atravessa a normalização igual');
  assert.equal(definirDescricao(descrito, 'conv-1', ' Celular novo do Bruno', { t: 300, por: 'eu' }), descrito,
    'o mesmo texto, depois de limpo, devolve o mesmo documento');
  assert.equal(definirDescricao(comConvite, 'conv-1', '   ', { t: 300, por: 'eu' }), comConvite,
    'apagar a descrição que não existe não grava nada');
  const apagado = definirDescricao(descrito, 'conv-1', '', { t: 300, por: 'eu' });
  assert.deepEqual(apagado.descricoes, { 'conv-1': { texto: '', t: 300, por: 'eu' } }, 'apagar grava a lápide');
  assert.equal(definirDescricao(congelar(apagado), 'conv-1', '  ', { t: 400, por: 'eu' }), apagado, 'a lápide já é o vazio');
  const longo = `${'Celular da manutenção, turno B. '.repeat(3)}`;
  const cortado = definirDescricao(comConvite, 'conv-1', longo, C).descricoes['conv-1'].texto;
  assert.equal(cortado, longo.trim().slice(0, LIMITE_DA_DESCRICAO).trim(), 'com até 60 letras, como a normalização corta');
  const outro = definirDescricao(descrito, 'conv-2', 'Tablet da sala', C);
  assert.deepEqual(Object.keys(outro.descricoes).sort(), ['conv-1', 'conv-2'], 'a descrição de um convite não mexe na de outro');
  assert.equal(outro.descricoes['conv-1'], descrito.descricoes['conv-1']);
});

// Controle negativo: aceitar um nome herdado de Object.prototype como id (o registro sumiria na leitura seguinte) ou
// converter em texto o que não é texto.
test('edição: definirDescricao recusa id que não é id e texto que não é texto', () => {
  const doc = congelar({ ...base2(), convites: {}, descricoes: {} });
  for (const id of ['constructor', '__proto__', 'id ruim', 5, null]) {
    assert.throws(() => definirDescricao(doc, id, 'Celular do Bruno', C), TypeError, JSON.stringify(id));
  }
  for (const texto of [5, null, undefined, {}]) {
    assert.throws(() => definirDescricao(doc, 'conv-1', texto, C), TypeError, JSON.stringify(texto));
  }
});

// Controles negativos: registrar ou consumir sem levar o `ninguem` (o convite sem pessoa viraria um convite aberto),
// o uso que apaga o `ninguem` que a emissão gravou, ou aceitar o `ninguem` junto de uma pessoa ou do Super administrador.
test('edição: registrarConvite e consumirConvite levam o "ninguém em especial", e o uso mantém o da emissão', () => {
  const doc = congelar({ ...base2(), convites: {} });
  const emitido = registrarConvite(doc, 'conv-n', { nome: 'Ninguém em especial', ninguem: true, criadoEm: 100 }, C);
  assert.equal(emitido.convites['conv-n'].ninguem, true);
  assert.equal(emitido.convites['conv-n'].pessoa, null);
  const aberto = registrarConvite(doc, 'conv-a', { nome: 'Convite aberto', criadoEm: 100 }, C);
  assert.equal(Object.hasOwn(aberto.convites['conv-a'], 'ninguem'), false, 'o falso não é gravado: o registro de antes fica igual');
  const { documento: semEmissao } = consumirConvite(doc, 'conv-u', {
    nome: 'Ninguém em especial', ninguem: true, usadoPor: 'ap-1', usadoEm: 200,
  }, { t: 201, por: 'ap-1' });
  assert.equal(semEmissao.convites['conv-u'].ninguem, true, 'o uso sem a emissão grava o que o link diz');
  const { documento: usado } = consumirConvite(congelar(emitido), 'conv-n', {
    nome: 'Convite aberto', usadoPor: 'ap-1', usadoEm: 200,
  }, { t: 202, por: 'ap-1' });
  assert.equal(usado.convites['conv-n'].ninguem, true, 'o uso mantém o da emissão');
  assert.throws(() => registrarConvite(doc, 'conv-x', { pessoa: 'ana', ninguem: true, criadoEm: 1 }, C), TypeError);
  assert.throws(() => registrarConvite(doc, 'conv-y', { superAdmin: true, ninguem: true, criadoEm: 1 }, C), TypeError);
  assert.throws(() => consumirConvite(doc, 'conv-z', { pessoa: 'ana', ninguem: true, usadoPor: 'ap-1' }, C), TypeError);
});
