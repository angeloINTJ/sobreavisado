/**
 * Testes de app/js/dominio/ausencias.js: férias e dias indisponíveis. Conferir
 * os dados, gravar, cancelar e perguntar (quem está ausente num dia, que dia da
 * escala aceita cai numa ausência, quem se cruza com quem, a lista em ordem).
 *
 * O "agora" é a quinta 03/12/2026, às 12:00, com a passagem às 08:00: o dia de
 * plantão em curso é o 03/12 e o 02/12 já está encerrado.
 *
 * A escala de referência:
 *   dias aceitos: 01 a 04, 06 e 07/12 da Ana · 05/12 do Bruno · 08/12 da Carla
 *   ausências:    Ana, férias, de 02 a 06/12
 *                 Bruno, indisponível, só em 05/12
 *                 Carla, férias, 07 e 08/12, cancelada (lápide)
 *
 * Cada regra tem um caso que viola só ela: tirar a regra do código faz o caso
 * dela falhar.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { somarDias } from '../app/js/dominio/datas.js';
import { LIMITE_DA_AUSENCIA, normalizarDocumento } from '../app/js/dominio/escala.js';
import * as ausenciasDoModulo from '../app/js/dominio/ausencias.js';
import {
  ausenciasEmOrdem, ausentesNoDia, cancelarAusencia, conflitosComAceita, estaAusente, motivoDaAusencia, salvarAusencia,
  sobreposicoes, validarAusencia,
} from '../app/js/dominio/ausencias.js';

// ausentesEntre sai do módulo inteiro, e não de um import com nome: se faltasse, só o teste dela falharia, e não o
// arquivo inteiro.
const { ausentesEntre } = ausenciasDoModulo;

const C = { t: 500, por: 'eu' };
const AGORA = new Date(2026, 11, 3, 12, 0);
/** O dia de plantão de AGORA. */
const HOJE = '2026-12-03';

const cadastro = (nome, ordem, removida = false) => ({ nome, telefone: '', foto: null, ordem, removida, t: 1, por: 'x' });
const escalado = (p) => ({ p, t: 1, por: 'x' });
const ausencia = (pessoa, inicio, fim, tipo, removida = false) => ({ pessoa, inicio, fim, tipo, removida, t: 1, por: 'x' });

function base() {
  return {
    formato: 10,
    leitura: 1,
    pessoas: { ana: cadastro('Ana', 0), bruno: cadastro('Bruno', 1), carla: cadastro('Carla', 2), velho: cadastro('Velho', 3, true) },
    dias: {
      '2026-12-01': escalado('ana'), '2026-12-02': escalado('ana'), '2026-12-03': escalado('ana'), '2026-12-04': escalado('ana'),
      '2026-12-05': escalado('bruno'), '2026-12-06': escalado('ana'), '2026-12-07': escalado('ana'), '2026-12-08': escalado('carla'),
    },
    ajustes: { horaPassagem: '08:00', primeiroDia: 1, t: 1, por: 'x' },
    pedidos: {},
    propostas: {},
    aceites: {},
    ausencias: {
      'ferias-ana': ausencia('ana', '2026-12-02', '2026-12-06', 'ferias'),
      'indisp-bruno': ausencia('bruno', '2026-12-05', '2026-12-05', 'indisponivel'),
      'ferias-carla': ausencia('carla', '2026-12-07', '2026-12-08', 'ferias', true),
    },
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

/** O documento de referência com outras ausências no lugar das dele. */
function comAusencias(ausencias) {
  return { ...base(), ausencias };
}

/** Roda uma edição e confere que o documento de entrada não mudou. */
function semAlterarEntrada(editar) {
  const doc = base();
  const antes = structuredClone(doc);
  const resultado = editar(doc);
  assert.deepEqual(doc, antes, 'a entrada não pode mudar');
  return resultado;
}

/** O documento sem o mapa de ausências, para conferir que o resto não mudou. */
const semAusencias = (doc) => ({ ...doc, ausencias: null });

test('ausências: o documento de referência é um documento válido', () => {
  // Confere o arnês: se a referência não atravessasse a normalização, a ida e volta mais abaixo não provaria nada.
  assert.deepEqual(normalizarDocumento(base()), base());
});

// --- ausentesNoDia e estaAusente ---

test('ausências: ausentesNoDia inclui o primeiro e o último dia', () => {
  const doc = base();
  const ana = [{ id: 'ferias-ana', pessoa: 'ana', tipo: 'ferias' }];
  assert.deepEqual(ausentesNoDia(doc, '2026-12-01'), [], 'um dia antes do início');
  assert.deepEqual(ausentesNoDia(doc, '2026-12-02'), ana, 'o primeiro dia conta');
  assert.deepEqual(ausentesNoDia(doc, '2026-12-04'), ana, 'um dia no meio');
  assert.deepEqual(ausentesNoDia(doc, '2026-12-06'), ana, 'o último dia conta');
  assert.deepEqual(ausentesNoDia(doc, '2026-12-07'), [], 'um dia depois do fim');
});

test('ausências: ausentesNoDia conta uma ausência de um dia só, que começa e termina nele', () => {
  assert.deepEqual(ausentesNoDia(base(), '2026-12-05').map((a) => a.id), ['ferias-ana', 'indisp-bruno']);
  assert.deepEqual(ausentesNoDia(base(), '2026-12-05')[1], { id: 'indisp-bruno', pessoa: 'bruno', tipo: 'indisponivel' });
});

test('ausências: ausentesNoDia vem em ordem de pessoa e depois de id, qualquer que seja a ordem de gravação', () => {
  const doc = comAusencias({
    z9: ausencia('ana', '2026-12-10', '2026-12-10', 'ferias'),
    a1: ausencia('bruno', '2026-12-10', '2026-12-10', 'ferias'),
    b2: ausencia('ana', '2026-12-10', '2026-12-10', 'indisponivel'),
    // Chave numérica: o JavaScript lista essas antes das outras, na ordem dos números.
    10: ausencia('carla', '2026-12-10', '2026-12-10', 'ferias'),
  });
  assert.deepEqual(ausentesNoDia(doc, '2026-12-10').map((a) => `${a.pessoa}/${a.id}`), ['ana/b2', 'ana/z9', 'bruno/a1', 'carla/10']);
});

test('ausências: ausentesNoDia ignora a pessoa que saiu do revezamento', () => {
  const doc = base();
  doc.ausencias['ferias-velho'] = ausencia('velho', '2026-12-01', '2026-12-31', 'ferias');
  doc.dias['2026-12-10'] = escalado('velho');
  assert.deepEqual(ausentesNoDia(doc, '2026-12-10'), []);
  assert.equal(estaAusente(doc, 'velho', '2026-12-10'), false);
  assert.deepEqual(conflitosComAceita(doc, 'velho', AGORA), [], 'e não há conflito com a escala dela');
});

test('ausências: a ausência removida não conta em ausentesNoDia nem em estaAusente', () => {
  assert.deepEqual(ausentesNoDia(base(), '2026-12-08'), [], 'ferias-carla foi cancelada');
  assert.equal(estaAusente(base(), 'carla', '2026-12-08'), false);
});

test('ausências: estaAusente responde por pessoa e dia, com os dois extremos dentro', () => {
  const doc = base();
  assert.equal(estaAusente(doc, 'ana', '2026-12-01'), false, 'antes do início');
  assert.equal(estaAusente(doc, 'ana', '2026-12-02'), true, 'o primeiro dia');
  assert.equal(estaAusente(doc, 'ana', '2026-12-06'), true, 'o último dia');
  assert.equal(estaAusente(doc, 'ana', '2026-12-07'), false, 'depois do fim');
  assert.equal(estaAusente(doc, 'bruno', '2026-12-04'), false, 'a ausência desse dia é da Ana, não do Bruno');
  assert.equal(estaAusente(doc, 'bruno', '2026-12-05'), true);
  assert.equal(estaAusente(doc, 'ninguem', '2026-12-05'), false);
});

// --- ausentesEntre ---

test('ausências: ausentesEntre dá, dia a dia, quem ausentesNoDia dá, com as duas pontas do intervalo dentro', () => {
  // Controle negativo: contar a ausência cancelada põe o Bruno em 09 e 10/12; contar quem saiu do revezamento põe o
  // Velho; não cortar nas pontas do intervalo põe dias de fora no mapa.
  const doc = comAusencias({
    ...base().ausencias,
    // Começa antes do intervalo e termina depois dele.
    'longa-carla': ausencia('carla', '2026-11-20', '2026-12-20', 'ferias'),
    // Uma termina no primeiro dia do intervalo, e a outra começa no último.
    'toca-inicio': ausencia('bruno', '2026-11-25', '2026-11-28', 'indisponivel'),
    'toca-fim': ausencia('ana', '2026-12-12', '2026-12-14', 'ferias'),
    // Duas da mesma pessoa no mesmo dia contam uma vez.
    'dupla-ana': ausencia('ana', '2026-12-03', '2026-12-03', 'indisponivel'),
    // De quem saiu do revezamento, e uma cancelada: nenhuma das duas conta.
    'ferias-velho': ausencia('velho', '2026-11-28', '2026-12-12', 'ferias'),
    'cancelada-bruno': ausencia('bruno', '2026-12-09', '2026-12-10', 'ferias', true),
  });
  const porDia = ausentesEntre(doc, '2026-11-28', '2026-12-12');
  for (let dia = '2026-11-24'; dia <= '2026-12-16'; dia = somarDias(dia, 1)) {
    const dentro = dia >= '2026-11-28' && dia <= '2026-12-12';
    const esperado = dentro ? [...new Set(ausentesNoDia(doc, dia).map((ausente) => ausente.pessoa))].sort() : [];
    assert.deepEqual([...(porDia.get(dia) ?? [])].sort(), esperado, dia);
  }
  assert.ok([...porDia.keys()].every((dia) => dia >= '2026-11-28' && dia <= '2026-12-12'), 'nenhum dia de fora do intervalo');
  assert.deepEqual([...porDia.get('2026-11-28')].sort(), ['bruno', 'carla'], 'a ponta do início');
  assert.deepEqual([...porDia.get('2026-12-12')].sort(), ['ana', 'carla'], 'a ponta do fim');
  assert.deepEqual([...porDia.get('2026-12-05')].sort(), ['ana', 'bruno', 'carla'], 'três num dia');
});

test('ausências: ausentesEntre de um intervalo ao contrário é vazio', () => {
  assert.equal(ausentesEntre(base(), '2026-12-06', '2026-12-02').size, 0);
});

// --- conflitosComAceita ---

test('ausências: conflitosComAceita lista só os dias da própria pessoa, em ausência e ainda não encerrados', () => {
  const doc = base();
  // 01/12 vem antes da ausência · 02/12 está na ausência, mas já foi encerrado · 05/12 está na ausência, mas é do Bruno ·
  // 07/12 vem depois dela.
  assert.deepEqual(conflitosComAceita(doc, 'ana', AGORA), ['2026-12-03', '2026-12-04', '2026-12-06']);
  assert.deepEqual(conflitosComAceita(doc, 'bruno', AGORA), ['2026-12-05'], 'cada um vê os seus');
  assert.deepEqual(conflitosComAceita(doc, 'carla', AGORA), [], 'sem ausência, sem conflito');
});

test('ausências: conflitosComAceita larga o dia na passagem seguinte, e não à meia-noite', () => {
  const antes = new Date(2026, 11, 4, 7, 59, 59, 999);
  const depois = new Date(2026, 11, 4, 8, 0);
  assert.deepEqual(conflitosComAceita(base(), 'ana', antes), ['2026-12-03', '2026-12-04', '2026-12-06'], 'o dia 03 ainda está em curso');
  assert.deepEqual(conflitosComAceita(base(), 'ana', depois), ['2026-12-04', '2026-12-06'], 'o dia 03 acabou');
});

test('ausências: conflitosComAceita vem em ordem de dia, qualquer que seja a ordem de gravação', () => {
  const doc = { ...base(), dias: { '2026-12-06': escalado('ana'), '2026-12-03': escalado('ana'), '2026-12-04': escalado('ana') } };
  assert.deepEqual(conflitosComAceita(doc, 'ana', AGORA), ['2026-12-03', '2026-12-04', '2026-12-06']);
});

test('ausências: a ausência removida não gera conflito com a escala aceita', () => {
  // A Carla tem o dia 08/12 na escala, e só uma ausência cancelada sobre ele.
  assert.deepEqual(conflitosComAceita(base(), 'carla', AGORA), []);
});

// --- sobreposicoes ---

test('ausências: sobreposicoes devolve só as ausências de outras pessoas que se cruzam', () => {
  const dados = { pessoa: 'carla', inicio: '2026-12-04', fim: '2026-12-05', tipo: 'ferias' };
  assert.deepEqual(sobreposicoes(base(), dados), [
    { id: 'ferias-ana', pessoa: 'ana', inicio: '2026-12-02', fim: '2026-12-06', tipo: 'ferias' },
    { id: 'indisp-bruno', pessoa: 'bruno', inicio: '2026-12-05', fim: '2026-12-05', tipo: 'indisponivel' },
  ]);
  assert.deepEqual(sobreposicoes(base(), { ...dados, pessoa: 'ana' }).map((a) => a.id), ['indisp-bruno'], 'a ausência da própria pessoa não é sobreposição');
  assert.deepEqual(sobreposicoes(base(), { ...dados, inicio: '2026-12-09', fim: '2026-12-10' }), [], 'sem cruzamento');
});

test('ausências: sobreposicoes conta os dois extremos como cruzamento', () => {
  const carla = (inicio, fim) => ({ pessoa: 'carla', inicio, fim, tipo: 'ferias' });
  assert.deepEqual(sobreposicoes(base(), carla('2026-12-06', '2026-12-09')).map((a) => a.id), ['ferias-ana'], 'começa no último dia da outra');
  assert.deepEqual(sobreposicoes(base(), carla('2026-11-28', '2026-12-02')).map((a) => a.id), ['ferias-ana'], 'termina no primeiro dia da outra');
  assert.deepEqual(sobreposicoes(base(), carla('2026-12-07', '2026-12-09')), [], 'começa um dia depois');
  assert.deepEqual(sobreposicoes(base(), carla('2026-11-28', '2026-12-01')), [], 'termina um dia antes');
});

test('ausências: sobreposicoes deixa de fora a ausência de id ignorarId', () => {
  const dados = { pessoa: 'carla', inicio: '2026-12-04', fim: '2026-12-05', tipo: 'ferias' };
  assert.deepEqual(sobreposicoes(base(), dados, 'ferias-ana').map((a) => a.id), ['indisp-bruno']);
  assert.deepEqual(sobreposicoes(base(), dados, 'outra-coisa').map((a) => a.id), ['ferias-ana', 'indisp-bruno'], 'um id que não existe não tira ninguém');
});

test('ausências: sobreposicoes vem em ordem de início e depois de id', () => {
  const doc = comAusencias({
    z: ausencia('ana', '2026-12-10', '2026-12-12', 'ferias'),
    b: ausencia('bruno', '2026-12-08', '2026-12-12', 'ferias'),
    a: ausencia('ana', '2026-12-10', '2026-12-11', 'indisponivel'),
  });
  const dados = { pessoa: 'carla', inicio: '2026-12-09', fim: '2026-12-10', tipo: 'ferias' };
  assert.deepEqual(sobreposicoes(doc, dados).map((a) => a.id), ['b', 'a', 'z']);
});

test('ausências: a ausência removida não conta como sobreposição', () => {
  const dados = { pessoa: 'ana', inicio: '2026-12-07', fim: '2026-12-08', tipo: 'ferias' };
  assert.deepEqual(sobreposicoes(base(), dados), [], 'ferias-carla foi cancelada');
});

// --- ausenciasEmOrdem ---

test('ausências: ausenciasEmOrdem separa as próximas das passadas e ordena cada lista', () => {
  const doc = comAusencias({
    'f-futura': ausencia('bruno', '2026-12-20', '2026-12-21', 'indisponivel'),
    'a-antiga': ausencia('bruno', '2026-11-01', '2026-11-10', 'ferias'),
    'h-cancelada': ausencia('ana', '2026-12-15', '2026-12-16', 'ferias', true),
    'e-hoje': ausencia('ana', '2026-12-03', '2026-12-03', 'ferias'),
    'b-recente': ausencia('ana', '2026-11-20', '2026-11-22', 'indisponivel'),
    'g-mesmo-inicio': ausencia('ana', '2026-12-20', '2026-12-25', 'ferias'),
    'i-cancelada-antiga': ausencia('bruno', '2026-11-25', '2026-11-26', 'ferias', true),
    'd-em-curso': ausencia('carla', '2026-12-01', '2026-12-10', 'ferias'),
    'c-dentro-da-recente': ausencia('bruno', '2026-11-21', '2026-11-21', 'indisponivel'),
  });
  const { proximas, passadas } = ausenciasEmOrdem(doc, HOJE);
  // Próximas: a que está em curso e a que termina hoje entram (fim >= hoje); por início, e no empate por id.
  assert.deepEqual(proximas.map((a) => a.id), ['d-em-curso', 'e-hoje', 'f-futura', 'g-mesmo-inicio']);
  // Passadas: a que terminou mais recentemente primeiro (fim, depois início); a "c" termina antes da "b", mesmo começando depois.
  assert.deepEqual(passadas.map((a) => a.id), ['b-recente', 'c-dentro-da-recente', 'a-antiga']);
  assert.deepEqual(proximas[0], { id: 'd-em-curso', pessoa: 'carla', inicio: '2026-12-01', fim: '2026-12-10', tipo: 'ferias' });
});

test('ausências: ausenciasEmOrdem sem ausências devolve duas listas vazias', () => {
  assert.deepEqual(ausenciasEmOrdem(comAusencias({}), HOJE), { proximas: [], passadas: [] });
});

test('ausências: sobreposicoes ignora quem saiu do revezamento, como a folha do dia', () => {
  const doc = comAusencias({ ...base().ausencias, 'ferias-velho': ausencia('velho', '2026-12-10', '2026-12-12', 'ferias') });
  const dados = { pessoa: 'ana', inicio: '2026-12-10', fim: '2026-12-12', tipo: 'ferias' };
  assert.deepEqual(sobreposicoes(doc, dados), [], 'a ausência do Velho não reduz a cobertura');
  assert.deepEqual(ausentesNoDia(doc, '2026-12-11'), [], 'e a folha do dia também não o mostra');
});

test('ausências: ausenciasEmOrdem deixa de fora quem saiu do revezamento', () => {
  const doc = comAusencias({
    'f-velho': ausencia('velho', '2026-12-10', '2026-12-12', 'ferias'),
    'p-velho': ausencia('velho', '2026-11-10', '2026-11-12', 'ferias'),
    'e-hoje': ausencia('ana', '2026-12-03', '2026-12-03', 'ferias'),
  });
  const { proximas, passadas } = ausenciasEmOrdem(doc, HOJE);
  assert.deepEqual(proximas.map((a) => a.id), ['e-hoje']);
  assert.deepEqual(passadas, []);
});

test('ausências: passadas com o mesmo fim saem pelo início mais recente e depois pelo id', () => {
  const doc = comAusencias({
    'b-longa': ausencia('ana', '2026-11-01', '2026-11-20', 'ferias'),
    'c-curta': ausencia('bruno', '2026-11-15', '2026-11-20', 'ferias'),
    'a-curta': ausencia('carla', '2026-11-15', '2026-11-20', 'indisponivel'),
  });
  assert.deepEqual(ausenciasEmOrdem(doc, HOJE).passadas.map((a) => a.id), ['a-curta', 'c-curta', 'b-longa']);
});

test('ausências: a ausência removida não entra em ausenciasEmOrdem', () => {
  const { proximas, passadas } = ausenciasEmOrdem(base(), '2026-12-09');
  assert.deepEqual(proximas, [], 'nada termina de 09/12 em diante');
  assert.deepEqual(passadas.map((a) => a.id), ['ferias-ana', 'indisp-bruno'], 'a ferias-carla, de 07 e 08/12, foi cancelada');
});

// --- validarAusencia ---

const DADOS = { pessoa: 'ana', inicio: '2026-12-10', fim: '2026-12-12', tipo: 'ferias' };

test('ausências: validarAusencia devolve vazio quando está tudo certo', () => {
  assert.deepEqual(validarAusencia(base(), DADOS, AGORA), {});
  assert.deepEqual(validarAusencia(base(), { ...DADOS, tipo: 'indisponivel' }, AGORA), {});
  assert.deepEqual(validarAusencia(base(), { ...DADOS, fim: DADOS.inicio }, AGORA), {}, 'um dia só');
});

test('ausências: validarAusencia aceita um início no passado quando o fim ainda não encerrou', () => {
  assert.deepEqual(validarAusencia(base(), { ...DADOS, inicio: '2026-11-20', fim: '2026-12-10' }, AGORA), {}, 'uma ausência já em curso');
  assert.deepEqual(validarAusencia(base(), { ...DADOS, inicio: '2026-11-20', fim: HOJE }, AGORA), {}, 'o fim é o dia de plantão em curso');
});

test('ausências: validarAusencia aceita 62 dias e recusa 63, contando os dois extremos', () => {
  assert.equal(LIMITE_DA_AUSENCIA, 62);
  const com = (dias) => ({ ...DADOS, fim: somarDias(DADOS.inicio, dias - 1) });
  assert.deepEqual(validarAusencia(base(), com(62), AGORA), {}, '62 dias');
  assert.deepEqual(validarAusencia(base(), com(63), AGORA), {
    fim: 'Uma ausência vai até 62 dias. Para um período maior, marque duas ausências seguidas.',
  }, '63 dias');
});

test('ausências: validarAusencia recusa um fim antes do início e diz de onde escolher', () => {
  assert.deepEqual(validarAusencia(base(), { ...DADOS, fim: '2026-12-09' }, AGORA), {
    fim: 'O fim vem antes do início. Escolha um fim a partir de qui, 10 de dez.',
  });
});

test('ausências: validarAusencia recusa um fim já encerrado e diz de onde escolher', () => {
  assert.deepEqual(validarAusencia(base(), { ...DADOS, inicio: '2026-11-30', fim: '2026-12-02' }, AGORA), {
    fim: 'O fim já passou. Escolha um fim a partir de qui, 3 de dez.',
  });
});

test('ausências: antes da passagem, a frase do fim encerrado usa o dia de plantão, e não o do calendário', () => {
  // Sexta às 07:00, com a passagem às 08:00: o plantão em curso ainda é o de quinta.
  const madrugada = new Date(2026, 11, 4, 7, 0);
  assert.deepEqual(validarAusencia(base(), { ...DADOS, inicio: '2026-11-30', fim: '2026-12-02' }, madrugada), {
    fim: 'O fim já passou. Escolha um fim a partir de qui, 3 de dez.',
  });
});

test('ausências: o fim encerra na passagem do dia seguinte, com a hora dos ajustes do documento', () => {
  const dados = { ...DADOS, inicio: '2026-12-01', fim: '2026-12-03' };
  const recusa = { fim: 'O fim já passou. Escolha um fim a partir de sex, 4 de dez.' };
  assert.deepEqual(validarAusencia(base(), dados, new Date(2026, 11, 4, 7, 59, 59, 999)), {}, '1 ms antes da passagem das 08:00');
  assert.deepEqual(validarAusencia(base(), dados, new Date(2026, 11, 4, 8, 0)), recusa, 'na passagem das 08:00');
  // O mesmo instante, 03:00 de 04/12: com a passagem às 08:00 o dia 03 ainda corre; com ela às 00:00, já acabou.
  const tresDaManha = new Date(2026, 11, 4, 3, 0);
  assert.deepEqual(validarAusencia(base(), dados, tresDaManha), {});
  const meiaNoite = { ...base(), ajustes: { horaPassagem: '00:00', primeiroDia: 1, t: 1, por: 'x' } };
  assert.deepEqual(validarAusencia(meiaNoite, dados, tresDaManha), recusa);
});

test('ausências: validarAusencia recusa pessoa que saiu do revezamento, que não existe ou que é nome de propriedade', () => {
  const recusa = { pessoa: 'Essa pessoa não está no revezamento. Escolha outra.' };
  for (const pessoa of ['velho', 'ninguem', '', undefined, 'constructor', 'toString', '__proto__']) {
    assert.deepEqual(validarAusencia(base(), { ...DADOS, pessoa }, AGORA), recusa, String(pessoa));
  }
});

test('ausências: validarAusencia recusa início e fim que não são dias', () => {
  assert.deepEqual(validarAusencia(base(), { ...DADOS, inicio: '2026-02-30', fim: '' }, AGORA), {
    inicio: 'Escolha o início da ausência.',
    fim: 'Escolha o fim da ausência.',
  });
  assert.deepEqual(validarAusencia(base(), { ...DADOS, inicio: undefined }, AGORA), { inicio: 'Escolha o início da ausência.' });
});

test('ausências: validarAusencia recusa um tipo desconhecido', () => {
  for (const tipo of ['licenca', '', undefined, 'constructor']) {
    assert.deepEqual(validarAusencia(base(), { ...DADOS, tipo }, AGORA), {
      tipo: 'Escolha o tipo da ausência: Férias ou Indisponível.',
    }, String(tipo));
  }
});

test('ausências: validarAusencia aponta todos os campos errados de uma vez', () => {
  const erros = validarAusencia(base(), { pessoa: 'velho', inicio: 'x', fim: 'y', tipo: 'z' }, AGORA);
  assert.deepEqual(Object.keys(erros).sort(), ['fim', 'inicio', 'pessoa', 'tipo']);
});

// --- salvarAusencia ---

test('ausências: salvarAusencia grava o registro com o carimbo e não mexe nas outras ausências', () => {
  const dados = { pessoa: 'bruno', inicio: '2026-12-20', fim: '2026-12-31', tipo: 'ferias' };
  const novo = semAlterarEntrada((doc) => salvarAusencia(doc, 'ferias-bruno', dados, C));
  assert.deepEqual(novo.ausencias['ferias-bruno'], { ...dados, removida: false, t: 500, por: 'eu' });
  for (const id of Object.keys(base().ausencias)) {
    assert.deepEqual(novo.ausencias[id], base().ausencias[id], `${id} segue com o carimbo que tinha`);
  }
  assert.deepEqual(Object.keys(novo.ausencias).sort(), [...Object.keys(base().ausencias), 'ferias-bruno'].sort());
  assert.deepEqual(semAusencias(novo), semAusencias(base()), 'o resto do documento não muda');
});

test('ausências: salvarAusencia que muda o conteúdo carimba só aquela ausência', () => {
  const dados = { pessoa: 'ana', inicio: '2026-12-02', fim: '2026-12-09', tipo: 'ferias' };
  const novo = semAlterarEntrada((doc) => salvarAusencia(doc, 'ferias-ana', dados, C));
  assert.deepEqual(novo.ausencias['ferias-ana'], { ...dados, removida: false, t: 500, por: 'eu' });
  assert.deepEqual(novo.ausencias['indisp-bruno'], base().ausencias['indisp-bruno']);
  assert.deepEqual(novo.ausencias['ferias-carla'], base().ausencias['ferias-carla']);
  assert.deepEqual(semAusencias(novo), semAusencias(base()), 'o resto do documento não muda');
});

test('ausências: salvarAusencia com o mesmo conteúdo devolve o mesmo documento, sem carimbar', () => {
  const doc = base();
  const igual = { pessoa: 'ana', inicio: '2026-12-02', fim: '2026-12-06', tipo: 'ferias' };
  assert.equal(salvarAusencia(doc, 'ferias-ana', igual, C), doc);
  assert.equal(salvarAusencia(doc, 'ferias-ana', { ...igual, t: 9, removida: true, motivo: 'x' }, C), doc, 'só pessoa, início, fim e tipo contam');
  assert.deepEqual(doc, base(), 'a entrada não muda');
});

test('ausências: salvarAusencia carimba quando qualquer um dos quatro campos muda', () => {
  const igual = { pessoa: 'ana', inicio: '2026-12-02', fim: '2026-12-06', tipo: 'ferias' };
  for (const mudanca of [{ pessoa: 'carla' }, { inicio: '2026-12-03' }, { fim: '2026-12-07' }, { tipo: 'indisponivel' }]) {
    const novo = salvarAusencia(base(), 'ferias-ana', { ...igual, ...mudanca }, C);
    assert.equal(novo.ausencias['ferias-ana'].t, 500, JSON.stringify(mudanca));
  }
});

test('ausências: salvarAusencia sobre uma ausência cancelada a traz de volta, carimbada', () => {
  const dados = { pessoa: 'carla', inicio: '2026-12-07', fim: '2026-12-08', tipo: 'ferias' };
  const volta = salvarAusencia(base(), 'ferias-carla', dados, C);
  assert.deepEqual(volta.ausencias['ferias-carla'], { ...dados, removida: false, t: 500, por: 'eu' });
});

// --- cancelarAusencia ---

test('ausências: cancelarAusencia grava a lápide e guarda os dados', () => {
  const novo = semAlterarEntrada((doc) => cancelarAusencia(doc, 'ferias-ana', C));
  assert.deepEqual(novo.ausencias['ferias-ana'], {
    pessoa: 'ana', inicio: '2026-12-02', fim: '2026-12-06', tipo: 'ferias', removida: true, t: 500, por: 'eu',
  });
  assert.deepEqual(novo.ausencias['indisp-bruno'], base().ausencias['indisp-bruno'], 'as outras seguem como estavam');
  assert.deepEqual(semAusencias(novo), semAusencias(base()), 'o resto do documento não muda');
  assert.deepEqual(ausentesNoDia(novo, '2026-12-04'), [], 'a ausência cancelada deixa de contar');
});

test('ausências: cancelarAusencia guarda o tipo indisponível na lápide', () => {
  const novo = cancelarAusencia(base(), 'indisp-bruno', C);
  assert.deepEqual(novo.ausencias['indisp-bruno'], {
    pessoa: 'bruno', inicio: '2026-12-05', fim: '2026-12-05', tipo: 'indisponivel', removida: true, t: 500, por: 'eu',
  });
});

test('ausências: cancelarAusencia de uma ausência que não existe devolve o mesmo documento', () => {
  const doc = base();
  assert.equal(cancelarAusencia(doc, 'nao-existe', C), doc);
  assert.deepEqual(doc, base(), 'a entrada não muda');
});

test('ausências: cancelarAusencia de uma ausência já cancelada devolve o mesmo documento, sem carimbar de novo', () => {
  const doc = base();
  assert.equal(cancelarAusencia(doc, 'ferias-carla', C), doc);
  assert.deepEqual(doc.ausencias['ferias-carla'], base().ausencias['ferias-carla']);
});

test('ausências: cancelarAusencia com um id que é nome de propriedade não inventa uma ausência', () => {
  // O id vem da barra de endereço (#/ausencias/<id>): "constructor" existe em todo objeto, e "__proto__" também.
  const doc = base();
  for (const id of ['constructor', 'toString', '__proto__']) assert.equal(cancelarAusencia(doc, id, C), doc, id);
});

test('ausências: o documento que sai de salvar e de cancelar continua válido para normalizarDocumento', () => {
  // O "motivo" não existe no formato: se fosse gravado, a normalização o tiraria e a ida e volta não fecharia.
  const dados = { pessoa: 'bruno', inicio: '2026-12-20', fim: '2027-01-05', tipo: 'ferias', motivo: 'viagem' };
  const salvo = salvarAusencia(base(), 'ferias-bruno', dados, C);
  assert.deepEqual(normalizarDocumento(salvo), salvo, 'depois de salvar');
  const cancelado = cancelarAusencia(salvo, 'ferias-bruno', { t: 501, por: 'eu' });
  assert.equal(cancelado.ausencias['ferias-bruno'].removida, true);
  assert.deepEqual(normalizarDocumento(cancelado), cancelado, 'depois de cancelar');
});

// --- motivoDaAusencia ---

test('ausências: motivoDaAusencia diz quem está ausente, de que tipo e em que dia, com os dois extremos dentro', () => {
  const doc = base();
  assert.equal(motivoDaAusencia(doc, 'ana', '2026-12-02'), 'Ana marcou férias em qua, 2 de dez.', 'o primeiro dia');
  assert.equal(motivoDaAusencia(doc, 'ana', '2026-12-06'), 'Ana marcou férias em dom, 6 de dez.', 'o último dia');
  assert.equal(motivoDaAusencia(doc, 'bruno', '2026-12-05'), 'Bruno marcou que está indisponível em sáb, 5 de dez.');
});

test('ausências: motivoDaAusencia é nulo quando a pessoa não está ausente, com a mesma regra de estaAusente', () => {
  const doc = base();
  doc.ausencias['ferias-velho'] = ausencia('velho', '2026-12-01', '2026-12-31', 'ferias');
  const casos = [
    ['ana', '2026-12-01', 'um dia antes do início'],
    ['ana', '2026-12-07', 'um dia depois do fim'],
    ['bruno', '2026-12-04', 'a ausência desse dia é da Ana'],
    ['carla', '2026-12-08', 'a ausência foi cancelada'],
    ['velho', '2026-12-10', 'a pessoa saiu do revezamento'],
    ['constructor', '2026-12-05', 'um id que é nome de propriedade'],
  ];
  for (const [pessoa, dia, rotulo] of casos) {
    assert.equal(motivoDaAusencia(doc, pessoa, dia), null, rotulo);
    assert.equal(estaAusente(doc, pessoa, dia), false, `${rotulo}: estaAusente concorda`);
  }
});

test('ausências: motivoDaAusencia fala com a pessoa quando é ela quem lê a frase', () => {
  // Quem age e está ausente (aceitar um pedido, ficar com um dia) lê "Você marcou...".
  const doc = base();
  assert.equal(motivoDaAusencia(doc, 'ana', '2026-12-02', 'ana'), 'Você marcou férias em qua, 2 de dez.');
  assert.equal(motivoDaAusencia(doc, 'bruno', '2026-12-05', 'bruno'), 'Você marcou que está indisponível em sáb, 5 de dez.');
  assert.equal(motivoDaAusencia(doc, 'ana', '2026-12-02', 'bruno'), 'Ana marcou férias em qua, 2 de dez.', 'quem lê é outra pessoa');
  assert.equal(motivoDaAusencia(doc, 'ana', '2026-12-07', 'ana'), null, 'fora da ausência');
});

test('ausências: com duas ausências da pessoa no mesmo dia, o motivo conta a de menor id', () => {
  const doc = comAusencias({
    z9: ausencia('ana', '2026-12-10', '2026-12-10', 'indisponivel'),
    a1: ausencia('ana', '2026-12-10', '2026-12-10', 'ferias'),
  });
  assert.equal(motivoDaAusencia(doc, 'ana', '2026-12-10'), 'Ana marcou férias em qui, 10 de dez.');
});
