/**
 * Testes de app/js/dominio/rascunho.js: as regras do rascunho do construtor
 * justo, a escala de um mês que a pessoa monta na tela antes de propor.
 *
 * O QUE SE PROVA
 * --------------
 *   - Por onde o rascunho começa: a proposta pendente, a escala aceita ou a
 *     sugestão, nessa ordem, sem nenhum dia fixo; o dia encerrado vem da
 *     escala aceita, e o dia de quem não pode ficar com ele vai para a
 *     sugestão em volta dos outros. O rascunho guarda a escala aceita que viu
 *     (baseVista).
 *   - A escala aceita que muda depois do rascunho (uma troca aceita em outro
 *     aparelho): o Propor recusa o dia, e Sugerir de novo renova a base, traz
 *     o dia solto da escala nova e deixa o fixo com a escolha.
 *   - Escolher fixa o dia (inclusive com "Ninguém"); soltar tira o fixo e
 *     deixa a pessoa; Sugerir de novo refaz o resto em volta dos fixos, igual
 *     a sugerirEscala, e diz se algo mudou.
 *   - As frases: os avisos da sugestão, o mês anterior que espera aceite, a
 *     proposta do mês que já espera aceite (a versão de onde o rascunho
 *     começou está nele; a que chegou depois, não), a recusa do Propor e a
 *     faixa da diferença do saldo, a do construtor e a da tela da proposta.
 *   - O rascunho de outra escala (gente que o cadastro não conhece) não é
 *     deste documento.
 *
 * A RÉGUA NÃO É O MÓDULO
 * ----------------------
 * O que se espera da escala sai de sugerirEscala (justica.js), chamada aqui
 * com os fixos que o teste monta, e as frases estão escritas à mão, como o
 * plano as dá. O controle negativo de cada teste (a mutação que o faz falhar)
 * vem no comentário dele.
 *
 * Calendário de referência: 1/1/2027 é sexta (feriado), 8/1 é sexta, 11/1 é
 * segunda e 20/1 é quarta; 1/8/2027 é domingo, e agosto de 2027 não tem
 * feriado embutido; Corpus Christi de 2027 é quinta, 27/5.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { diasDoMes, somarDias } from '../app/js/dominio/datas.js';
import { sugerirEscala } from '../app/js/dominio/justica.js';
import { aceitarProposta, descartarProposta, salvarProposta, validarDiaDaProposta } from '../app/js/dominio/propostas.js';
import * as modulo from '../app/js/dominio/rascunho.js';
import { listarDias, maiuscula } from '../app/js/dominio/textos.js';

// Os nomes saem do módulo inteiro: uma função que falta falha só no teste que a chama.
const {
  alertaDoSaldo, alertaDoSaldoDaProposta, avisoDaPropostaDoMes, avisoDoMesAnterior, comecarRascunho, conferirRascunho, escolherNoDia,
  fraseDaEscolha, fraseDoSoltar, frasesDosAvisos, publicarEscala, soltarDia, soltarTodos, sugerirDeNovo,
} = modulo;

// ---------------------------------------------------------------- Documentos

const cadastro = (nome, ordem, removida = false) => ({ nome, telefone: '', foto: null, ordem, removida, t: 1, por: 'x' });
const ausencia = (pessoa, inicio, fim, tipo = 'ferias') => ({ pessoa, inicio, fim, tipo, removida: false, t: 1, por: 'x' });
const TRES = Object.freeze({ ana: cadastro('Ana', 0), bruno: cadastro('Bruno', 1), carla: cadastro('Carla', 2) });
const CARIMBO = Object.freeze({ t: 5, por: 'teste' });

function registros(mapa) {
  return Object.fromEntries(Object.entries(mapa).map(([dia, p]) => [dia, { p, t: 1, por: 'x' }]));
}

/** Um documento do formato 3 com as partes dadas. */
function documento({ pessoas = TRES, dias = {}, ausencias = {} } = {}) {
  return {
    formato: 3,
    leitura: 1,
    pessoas,
    dias: registros(dias),
    ajustes: { horaPassagem: '08:00', primeiroDia: 1, t: 1, por: 'x' },
    pedidos: {},
    propostas: {},
    aceites: {},
    ausencias,
    feriados: {},
  };
}

/** O documento com mais ausências. */
const comAusencias = (doc, ausencias) => ({ ...doc, ausencias: { ...doc.ausencias, ...ausencias } });

/** O documento com a pessoa fora do revezamento. */
const semAPessoa = (doc, id) => ({ ...doc, pessoas: { ...doc.pessoas, [id]: { ...doc.pessoas[id], removida: true } } });

/** A escala aceita de um mapa dia -> pessoa, todos os dias do mês, com null onde não há ninguém: a baseVista esperada. */
const baseDe = (mes, mapa = {}) => Object.fromEntries(diasDoMes(mes).map((dia) => [dia, mapa[dia] ?? null]));

/** Um instante dez dias antes do mês, ao meio-dia: nenhum dia do mês está encerrado. */
function antesDoMes(mes) {
  const [ano, numero] = mes.split('-').map(Number);
  return new Date(ano, numero - 1, 1 - 10, 12, 0);
}

/** O rodízio diário: o dia de índice i fica com ids[(i + deslocamento) % n]. */
function rodizio(dias, ids, deslocamento = 0) {
  return Object.fromEntries(dias.map((dia, indice) => [dia, ids[(indice + deslocamento) % ids.length]]));
}

const AGOSTO = '2027-08';
const ANTES_DE_AGOSTO = antesDoMes(AGOSTO);
const RODIZIO_DE_AGOSTO = rodizio(diasDoMes(AGOSTO), ['ana', 'bruno', 'carla']);
/** Agosto com uma proposta pendente pelo rodízio diário, gravada por Ana antes do mês. */
const comProposta = (doc, dias = RODIZIO_DE_AGOSTO, mes = AGOSTO) => salvarProposta(doc, mes, dias, 'ana', antesDoMes(mes), CARIMBO);

// ---------------------------------------------------------------- Por onde começa

// Controle negativo: começar sempre pela escala aceita (ou sempre vazia) dá outros dias.
test('rascunho: sem proposta nem escala aceita, começa pela sugestão, sem fixos', () => {
  const doc = documento();
  const sugestao = sugerirEscala(doc, AGOSTO, ANTES_DE_AGOSTO);
  const { rascunho, avisos, substituicoes } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO);
  assert.deepEqual(rascunho, { mes: AGOSTO, dias: sugestao.dias, fixos: {}, origem: 'sugestao', propostaVista: null, baseVista: baseDe(AGOSTO) });
  assert.deepEqual(avisos, sugestao.avisos);
  assert.deepEqual(substituicoes, []);
});

// Controle negativo: pôr a escala aceita antes da proposta pendente faz o rascunho começar pelos dias aceitos.
test('rascunho: com proposta pendente, começa pelos dias dela, mesmo com outra escala aceita, e nenhum dia fixo', () => {
  const aceitos = rodizio(diasDoMes(AGOSTO), ['bruno', 'carla', 'ana']);
  const doc = comProposta(documento({ dias: aceitos }));
  const { rascunho, substituicoes } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO);
  // O rascunho guarda a versão de onde começou: o carimbo da proposta pendente.
  // A base é a escala aceita, e não a proposta: é contra ela que o Propor confere.
  assert.deepEqual(rascunho, {
    mes: AGOSTO, dias: RODIZIO_DE_AGOSTO, fixos: {}, origem: 'proposta', propostaVista: { t: CARIMBO.t, por: CARIMBO.por }, baseVista: aceitos,
  });
  assert.deepEqual(substituicoes, []);
});

// Controle negativo: ignorar a escala aceita (ir direto à sugestão) dá a sugestão, que não é o rodízio aceito.
test('rascunho: sem proposta pendente, num mês com escala aceita, começa pelos dias dela; a proposta descartada não conta', () => {
  const doc = documento({ dias: RODIZIO_DE_AGOSTO });
  assert.notDeepEqual(sugerirEscala(doc, AGOSTO, ANTES_DE_AGOSTO).dias, RODIZIO_DE_AGOSTO, 'a sugestão não é o rodízio: o teste distingue');
  assert.deepEqual(comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO).rascunho,
    { mes: AGOSTO, dias: RODIZIO_DE_AGOSTO, fixos: {}, origem: 'aceita', propostaVista: null, baseVista: RODIZIO_DE_AGOSTO });

  const outra = rodizio(diasDoMes(AGOSTO), ['carla', 'ana', 'bruno']);
  const descartada = descartarProposta(comProposta(doc, outra), AGOSTO, { t: 9, por: 'x' }).documento;
  assert.equal(descartada.propostas[AGOSTO].estado, 'descartada');
  assert.deepEqual(comecarRascunho(descartada, AGOSTO, ANTES_DE_AGOSTO).rascunho.dias, RODIZIO_DE_AGOSTO);
});

// Controle negativo: copiar a proposta como veio deixa Ana no dia das férias.
test('rascunho: o dia de quem está ausente agora vai para a sugestão, em volta dos outros dias da proposta', () => {
  // O rodízio diário começa em Ana no dia 1: o dia 10 é dela.
  const dia = '2027-08-10';
  assert.equal(RODIZIO_DE_AGOSTO[dia], 'ana', 'o dia escolhido é de Ana na proposta');
  const doc = comAusencias(comProposta(documento()), { f: ausencia('ana', dia, dia) });
  const outros = Object.fromEntries(diasDoMes(AGOSTO).filter((chave) => chave !== dia).map((chave) => [chave, RODIZIO_DE_AGOSTO[chave]]));
  const esperado = sugerirEscala(doc, AGOSTO, ANTES_DE_AGOSTO, outros).dias;

  const { rascunho, substituicoes } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO);
  assert.notEqual(rascunho.dias[dia], 'ana', 'Ana não fica com o dia das férias');
  assert.deepEqual(rascunho.dias, esperado);
  assert.deepEqual(rascunho.dias, { ...RODIZIO_DE_AGOSTO, [dia]: esperado[dia] }, 'os outros dias ficam como na proposta');
  assert.deepEqual(rascunho.fixos, {}, 'e nenhum começa fixo');
  assert.deepEqual(substituicoes, [{ dia, de: 'ana', para: esperado[dia], motivo: 'ausente' }]);
});

// Controle negativo: tratar só a ausência deixa os dias de Carla com quem saiu do revezamento.
test('rascunho: os dias de quem saiu do revezamento também vão para a sugestão', () => {
  const doc = semAPessoa(comProposta(documento()), 'carla');
  const deCarla = diasDoMes(AGOSTO).filter((dia) => RODIZIO_DE_AGOSTO[dia] === 'carla');
  const { rascunho, substituicoes } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO);
  assert.deepEqual(deCarla.filter((dia) => rascunho.dias[dia] === 'carla'), []);
  assert.deepEqual(substituicoes, deCarla.map((dia) => ({ dia, de: 'carla', para: rascunho.dias[dia], motivo: 'fora-do-revezamento' })));
  assert.ok(substituicoes.every(({ para }) => para === 'ana' || para === 'bruno'));
});

// Controle negativo: deixar o dia vazio da escala aceita como está dá um mês quase vazio.
test('rascunho: na escala aceita, o dia vazio vai para a sugestão, em volta dos dias que têm alguém', () => {
  const primeiros = diasDoMes(AGOSTO).slice(0, 10);
  const aceitos = rodizio(primeiros, ['ana', 'bruno', 'carla']);
  const doc = documento({ dias: aceitos });
  const esperado = sugerirEscala(doc, AGOSTO, ANTES_DE_AGOSTO, aceitos).dias;
  const { rascunho, substituicoes } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO);
  assert.equal(rascunho.origem, 'aceita');
  assert.deepEqual(rascunho.dias, esperado);
  for (const dia of primeiros) assert.equal(rascunho.dias[dia], aceitos[dia], `${dia} fica como na escala aceita`);
  assert.deepEqual(Object.values(rascunho.dias).filter((pessoa) => pessoa === null), [], 'nenhum dia fica vazio');
  assert.deepEqual(substituicoes, [], 'o dia vazio não é uma substituição: ninguém saiu dele');
});

// Controle negativo: preencher o "Ninguém" da proposta pela sugestão.
test('rascunho: na proposta, o dia sem ninguém fica sem ninguém: é escolha de quem propôs', () => {
  const vazio = '2027-08-14';
  const doc = comProposta(documento(), { ...RODIZIO_DE_AGOSTO, [vazio]: null });
  assert.equal(comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO).rascunho.dias[vazio], null);
});

// Controle negativo: copiar o dia encerrado da proposta.
test('rascunho: o dia encerrado vem da escala aceita, seja qual for a origem', () => {
  const aceitos = rodizio(diasDoMes(AGOSTO), ['bruno', 'carla', 'ana']);
  const doc = comProposta(documento({ dias: aceitos }));
  const agora = new Date(2027, 7, 10, 12, 0); // terça, 10/8, ao meio-dia: de 1 a 9 já se encerraram
  const { rascunho } = comecarRascunho(doc, AGOSTO, agora);
  for (const dia of diasDoMes(AGOSTO)) {
    const encerrado = dia <= '2027-08-09';
    assert.equal(rascunho.dias[dia], encerrado ? aceitos[dia] : RODIZIO_DE_AGOSTO[dia], `${dia} ${encerrado ? 'encerrado' : 'aberto'}`);
  }
});

test('rascunho: o mês que não existe é erro de quem chama', () => {
  assert.throws(() => comecarRascunho(documento(), '2027-13', ANTES_DE_AGOSTO), TypeError);
});

// ---------------------------------------------------------------- Escolher e soltar

// Controle negativo: escolher sem fixar (só a pessoa) deixa fixos vazio.
test('rascunho: escolher troca a pessoa e fixa o dia, também com "Ninguém", sem mudar o rascunho de antes', () => {
  const doc = documento();
  const { rascunho } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO);
  const dia = '2027-08-11';
  const outra = ['ana', 'bruno', 'carla'].find((id) => id !== rascunho.dias[dia]);
  const copia = structuredClone(rascunho);

  const primeiro = escolherNoDia(doc, rascunho, dia, outra, ANTES_DE_AGOSTO);
  assert.equal(primeiro.motivo, null);
  assert.deepEqual(primeiro.rascunho, { ...rascunho, dias: { ...rascunho.dias, [dia]: outra }, fixos: { [dia]: outra } });
  assert.deepEqual(rascunho, copia, 'o rascunho de antes não muda');

  const segundo = escolherNoDia(doc, primeiro.rascunho, '2027-08-12', null, ANTES_DE_AGOSTO);
  assert.equal(segundo.motivo, null);
  assert.equal(segundo.rascunho.dias['2027-08-12'], null);
  assert.deepEqual(segundo.rascunho.fixos, { [dia]: outra, '2027-08-12': null }, '"Ninguém" também é um fixo');
});

// Controle negativo: sem a conferência, o dia encerrado e a pessoa ausente ficam fixos.
test('rascunho: escolher recusa o dia encerrado e quem não pode ficar com ele, com a frase da tela, e o rascunho fica', () => {
  const doc = comAusencias(semAPessoa(documento(), 'carla'), { f: ausencia('ana', '2027-08-11', '2027-08-11') });
  const { rascunho } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO);
  const agora = new Date(2027, 7, 10, 12, 0);

  const encerrado = escolherNoDia(doc, rascunho, '2027-08-09', 'bruno', agora);
  assert.equal(encerrado.motivo, 'Seg, 9 de ago já passou.');
  assert.equal(encerrado.rascunho, rascunho);

  const ausente = escolherNoDia(doc, rascunho, '2027-08-11', 'ana', agora);
  assert.equal(ausente.motivo, `${validarDiaDaProposta(doc, '2027-08-11', 'ana')} Escolha outra pessoa para este dia.`);
  assert.equal(ausente.motivo, 'Ana está de férias em qua, 11 de ago. Escolha outra pessoa para este dia.');
  assert.equal(ausente.rascunho, rascunho);

  assert.equal(escolherNoDia(doc, rascunho, '2027-08-11', 'carla', agora).motivo, 'Carla não está no revezamento. Escolha outra pessoa para este dia.');
  assert.equal(escolherNoDia(doc, rascunho, '2027-08-11', null, agora).motivo, null, '"Ninguém" sempre pode');
  assert.throws(() => escolherNoDia(doc, rascunho, '2027-09-01', 'bruno', agora), TypeError, 'o dia de outro mês é erro de quem chama');
});

// Controle negativo: soltar que também apaga a pessoa (dias[dia] = null) muda os dias.
test('rascunho: soltar um dia tira o fixo e deixa a pessoa; soltar todos tira todos; sem o que soltar, o mesmo rascunho', () => {
  const doc = documento();
  let { rascunho } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO);
  rascunho = escolherNoDia(doc, rascunho, '2027-08-11', 'ana', ANTES_DE_AGOSTO).rascunho;
  rascunho = escolherNoDia(doc, rascunho, '2027-08-12', 'bruno', ANTES_DE_AGOSTO).rascunho;

  const umSolto = soltarDia(rascunho, '2027-08-11');
  assert.deepEqual(umSolto.fixos, { '2027-08-12': 'bruno' });
  assert.deepEqual(umSolto.dias, rascunho.dias, 'a pessoa fica no dia até Sugerir de novo');
  // O dia solto ficou com a escolha, e não com a sugestão: os dias soltos vêm de mais de um lugar.
  assert.equal(umSolto.origem, 'mista');
  assert.equal(soltarDia(umSolto, '2027-08-11'), umSolto, 'o dia que não é fixo não muda nada');

  const todosSoltos = soltarTodos(rascunho);
  assert.deepEqual(todosSoltos.fixos, {});
  assert.deepEqual(todosSoltos.dias, rascunho.dias);
  assert.equal(todosSoltos.origem, 'mista');
  assert.equal(soltarTodos(todosSoltos), todosSoltos);
  assert.equal(sugerirDeNovo(doc, todosSoltos, ANTES_DE_AGOSTO).rascunho.origem, 'sugestao', 'Sugerir de novo devolve os soltos à sugestão');
  assert.deepEqual(rascunho.fixos, { '2027-08-11': 'ana', '2027-08-12': 'bruno' }, 'o rascunho de antes não muda');
});

// ---------------------------------------------------------------- Sugerir de novo

// Controles negativos: sugerir sem os fixos dá outros dias nos fixos; dizer sempre "refeita" falha na segunda vez.
test('rascunho: Sugerir de novo mantém os fixos, refaz o resto como sugerirEscala e diz se algo mudou', () => {
  const doc = comProposta(documento());
  let { rascunho } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO);
  const escolhas = { '2027-08-06': 'carla', '2027-08-11': 'carla', '2027-08-20': null };
  for (const [dia, pessoa] of Object.entries(escolhas)) rascunho = escolherNoDia(doc, rascunho, dia, pessoa, ANTES_DE_AGOSTO).rascunho;

  const primeira = sugerirDeNovo(doc, rascunho, ANTES_DE_AGOSTO);
  assert.deepEqual(primeira.rascunho.dias, sugerirEscala(doc, AGOSTO, ANTES_DE_AGOSTO, escolhas).dias);
  for (const [dia, pessoa] of Object.entries(escolhas)) assert.equal(primeira.rascunho.dias[dia], pessoa, `${dia} continua fixo com a escolha`);
  assert.deepEqual(primeira.rascunho.fixos, escolhas);
  assert.equal(primeira.rascunho.origem, 'sugestao', 'os dias soltos passam a ser os da sugestão');
  assert.equal(primeira.mudou, true);
  assert.equal(primeira.frase, 'Sugestão refeita em volta de 3 dias fixos.');
  assert.deepEqual(primeira.avisos, []);

  const segunda = sugerirDeNovo(doc, primeira.rascunho, ANTES_DE_AGOSTO);
  assert.equal(segunda.mudou, false);
  assert.equal(segunda.frase, 'A sugestão continua a mesma.');
  assert.deepEqual(segunda.rascunho.dias, primeira.rascunho.dias);
});

// Controle negativo: a frase sem o singular diz "1 dias fixos".
test('rascunho: a frase de Sugerir de novo concorda com o número de fixos', () => {
  const doc = comProposta(documento());
  const { rascunho } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO);
  assert.equal(sugerirDeNovo(doc, rascunho, ANTES_DE_AGOSTO).frase, 'Sugestão refeita, sem dias fixos.');
  const comUm = escolherNoDia(doc, rascunho, '2027-08-11', 'carla', ANTES_DE_AGOSTO).rascunho;
  assert.equal(sugerirDeNovo(doc, comUm, ANTES_DE_AGOSTO).frase, 'Sugestão refeita em volta de 1 dia fixo.');
});

// Controle negativo: manter nos fixos o que a sugestão descartou deixa o alfinete num dia que não é mais da pessoa.
test('rascunho: o fixo que deixou de valer sai dos fixos, com o aviso da sugestão', () => {
  const doc = documento();
  const dia = '2027-08-11';
  const inicial = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO).rascunho;
  const rascunho = escolherNoDia(doc, inicial, dia, 'ana', ANTES_DE_AGOSTO).rascunho;

  const ausente = comAusencias(doc, { f: ausencia('ana', dia, dia) });
  const refeito = sugerirDeNovo(ausente, rascunho, ANTES_DE_AGOSTO);
  assert.deepEqual(refeito.rascunho.fixos, {});
  assert.notEqual(refeito.rascunho.dias[dia], 'ana');
  assert.deepEqual(refeito.avisos, [{ tipo: 'fixo-descartado', dia, pessoa: 'ana', motivo: 'ausente' }]);
  assert.deepEqual(frasesDosAvisos(ausente, refeito.avisos), ['Ana marcou férias em qua, 11 de ago: o dia deixou de ser fixo.']);

  const passou = sugerirDeNovo(doc, rascunho, new Date(2027, 7, 12, 9, 0));
  assert.deepEqual(passou.rascunho.fixos, {});
  assert.deepEqual(frasesDosAvisos(doc, passou.avisos), ['Qua, 11 de ago já passou: o dia deixou de ser fixo.']);

  const saiu = semAPessoa(doc, 'ana');
  assert.deepEqual(frasesDosAvisos(saiu, sugerirDeNovo(saiu, rascunho, ANTES_DE_AGOSTO).avisos),
    ['Ana saiu do revezamento: o dia qua, 11 de ago deixou de ser fixo.']);
});

// ---------------------------------------------------------------- As frases

// Controle negativo: escrever "sex" e "dom" fixos no bloco dividido erra o bloco que emenda num feriado.
test('rascunho: os avisos da sugestão nas frases do plano', () => {
  const doc = comAusencias(documento({ pessoas: { ...TRES, velho: cadastro('Velho', 3, true) } }), {
    f: ausencia('ana', '2027-01-11', '2027-01-11'),
    i: ausencia('bruno', '2027-01-11', '2027-01-11', 'indisponivel'),
  });
  assert.deepEqual(frasesDosAvisos(doc, [
    { tipo: 'bloco-dividido', dias: ['2027-01-08', '2027-01-09', '2027-01-10'] },
    { tipo: 'todos-ausentes', dia: '2027-01-20' },
    { tipo: 'fixo-descartado', dia: '2027-01-11', pessoa: 'ana', motivo: 'ausente' },
    { tipo: 'fixo-descartado', dia: '2027-01-11', pessoa: 'bruno', motivo: 'ausente' },
    { tipo: 'fixo-descartado', dia: '2027-01-11', pessoa: 'velho', motivo: 'fora' },
    { tipo: 'fixo-descartado', dia: '2027-01-11', pessoa: 'carla', motivo: 'encerrado' },
  ]), [
    'Ninguém está disponível no fim de semana inteiro de sex, 8 a dom, 10 de jan: ele ficou dividido.',
    'Todos estão ausentes em qua, 20 de jan: o dia fica sem ninguém.',
    'Ana marcou férias em seg, 11 de jan: o dia deixou de ser fixo.',
    'Bruno marcou que está indisponível em seg, 11 de jan: o dia deixou de ser fixo.',
    'Velho saiu do revezamento: o dia seg, 11 de jan deixou de ser fixo.',
    'Seg, 11 de jan já passou: o dia deixou de ser fixo.',
  ]);
});

// Controle negativo: cair na frase de quem saiu do revezamento (o último `return`) para o motivo 'outra-equipe'.
test('rascunho: o fixo de quem está de plantão em outra equipe diz a equipe', () => {
  const doc = documento();
  assert.deepEqual(frasesDosAvisos(doc, [
    { tipo: 'fixo-descartado', dia: '2027-01-11', pessoa: 'bruno', motivo: 'outra-equipe', equipe: 'Predial' },
  ]), ['Bruno está de sobreaviso na equipe Predial em seg, 11 de jan: o dia deixou de ser fixo.']);
});

// Controle negativo: tirar a primeira e a última data de outro lugar (sexta e domingo do bloco) erra o de Corpus Christi.
test('rascunho: o bloco dividido de verdade, no fim de semana e no que emenda num feriado, com as pontas reais', () => {
  // Ninguém pode ficar com a sexta, o sábado e o domingo de 8 a 10/1/2027, e cada dia tem alguém.
  const janeiro = comAusencias(documento(), {
    a: ausencia('ana', '2027-01-08', '2027-01-09'), b: ausencia('bruno', '2027-01-09', '2027-01-10'),
    c1: ausencia('carla', '2027-01-08', '2027-01-08'), c2: ausencia('carla', '2027-01-10', '2027-01-10'),
  });
  const deJaneiro = sugerirEscala(janeiro, '2027-01', antesDoMes('2027-01')).avisos.filter((aviso) => aviso.tipo === 'bloco-dividido');
  assert.deepEqual(frasesDosAvisos(janeiro, deJaneiro),
    ['Ninguém está disponível no fim de semana inteiro de sex, 8 a dom, 10 de jan: ele ficou dividido.']);

  // Corpus Christi de 2027 é quinta, 27/5: o bloco vai de quinta a domingo.
  const maio = comAusencias(documento(), {
    a: ausencia('ana', '2027-05-27', '2027-05-28'), b: ausencia('bruno', '2027-05-29', '2027-05-30'), c: ausencia('carla', '2027-05-28', '2027-05-29'),
  });
  const deMaio = sugerirEscala(maio, '2027-05', antesDoMes('2027-05')).avisos.filter((aviso) => aviso.tipo === 'bloco-dividido');
  assert.deepEqual(frasesDosAvisos(maio, deMaio),
    ['Ninguém está disponível no fim de semana inteiro de qui, 27 a dom, 30 de mai: ele ficou dividido.']);
});

// Controle negativo: olhar o mês seguinte (ou o próprio mês) em vez do anterior.
test('rascunho: o aviso do mês anterior que espera aceite, também na virada do ano', () => {
  const dezembro = rodizio(diasDoMes('2026-12'), ['ana', 'bruno', 'carla']);
  const pendente = comProposta(documento(), dezembro, '2026-12');
  const agora = new Date(2026, 11, 3, 12, 0);
  assert.equal(avisoDoMesAnterior(pendente, '2027-01', agora),
    'A proposta de dezembro ainda espera aceite, e a sugestão de janeiro não a conta. Para um janeiro mais justo, monte-o depois que dezembro valer.');
  assert.equal(avisoDoMesAnterior(pendente, '2027-02', agora), null, 'só o mês logo antes');
  assert.equal(avisoDoMesAnterior(pendente, '2026-12', agora), null, 'a proposta do próprio mês não é a do anterior');
  assert.equal(avisoDoMesAnterior(documento(), '2027-01', agora), null);
  const descartada = descartarProposta(pendente, '2026-12', { t: 9, por: 'x' }).documento;
  assert.equal(avisoDoMesAnterior(descartada, '2027-01', agora), null);
});

// Controles negativos: dizer "ela está aqui" sem olhar a origem do rascunho; olhar só a origem, sem a versão, e dizer
// que a versão nova de outro aparelho está no rascunho que começou pela de antes.
test('rascunho: a proposta do mês que já espera aceite, dita pelo que o rascunho mostra', () => {
  const ESTA_AQUI = 'Agosto já tem uma proposta esperando aceite: ela está aqui para você mudar. Propor de novo põe a nova no lugar dela.';
  const ESPERA = 'Agosto já tem uma proposta esperando aceite. Propor de novo põe a nova no lugar dela.';
  const doc = comProposta(documento());
  const { rascunho } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO);
  assert.equal(avisoDaPropostaDoMes(doc, rascunho, ANTES_DE_AGOSTO), ESTA_AQUI);
  const refeito = sugerirDeNovo(doc, rascunho, ANTES_DE_AGOSTO).rascunho;
  assert.equal(avisoDaPropostaDoMes(doc, refeito, ANTES_DE_AGOSTO), ESPERA);
  assert.equal(avisoDaPropostaDoMes(documento(), comecarRascunho(documento(), AGOSTO, ANTES_DE_AGOSTO).rascunho, ANTES_DE_AGOSTO), null);

  // O aceite de alguém é outro registro: a versão é a mesma, e ela continua no rascunho.
  const aceita = aceitarProposta(doc, AGOSTO, 'bruno', ANTES_DE_AGOSTO, { t: 6, por: 'outro' }).documento;
  assert.notEqual(aceita, doc, 'o aceite foi gravado');
  assert.equal(avisoDaPropostaDoMes(aceita, rascunho, ANTES_DE_AGOSTO), ESTA_AQUI);
  // Outro aparelho grava outra versão (outros dias, outro carimbo) depois que o rascunho começou: ela não está nele.
  const outros = rodizio(diasDoMes(AGOSTO), ['bruno', 'carla', 'ana']);
  const nova = salvarProposta(doc, AGOSTO, outros, 'bruno', ANTES_DE_AGOSTO, { t: 7, por: 'outro' });
  assert.equal(avisoDaPropostaDoMes(nova, rascunho, ANTES_DE_AGOSTO), ESPERA);
  // A mesma versão vista de novo, de um rascunho que começa agora, está nele.
  assert.equal(avisoDaPropostaDoMes(nova, comecarRascunho(nova, AGOSTO, ANTES_DE_AGOSTO).rascunho, ANTES_DE_AGOSTO), ESTA_AQUI);
  // Os mesmos dias com outro carimbo também são outra versão: o carimbo é o que a distingue, e o "por" conta.
  const mesmoT = salvarProposta(doc, AGOSTO, outros, 'bruno', ANTES_DE_AGOSTO, { t: CARIMBO.t, por: 'outro' });
  assert.equal(avisoDaPropostaDoMes(mesmoT, rascunho, ANTES_DE_AGOSTO), ESPERA);
  // A proposta que chega a um rascunho montado antes dela (pela sugestão) também não está nele.
  const semProposta = comecarRascunho(documento(), AGOSTO, ANTES_DE_AGOSTO).rascunho;
  assert.equal(avisoDaPropostaDoMes(doc, semProposta, ANTES_DE_AGOSTO), ESPERA);
});

// Controle negativo: aceitar qualquer rascunho (ou recusar o que tem alguém que saiu do revezamento, que continua no
// cadastro como removida) faz a tela mostrar o rascunho de outra escala, ou perder o desta.
test('rascunho: o rascunho é da escala quando todas as pessoas dele estão no cadastro, mesmo as que saíram', () => {
  const doc = documento();
  const { rascunho } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO);
  assert.equal(modulo.rascunhoDaEscala(doc, rascunho), true);
  assert.equal(modulo.rascunhoDaEscala(semAPessoa(doc, 'carla'), rascunho), true, 'quem saiu do revezamento continua no cadastro');
  const vazio = { ...rascunho, dias: Object.fromEntries(Object.keys(rascunho.dias).map((dia) => [dia, null])) };
  assert.equal(modulo.rascunhoDaEscala(doc, vazio), true, '"Ninguém" é de qualquer escala');
  // Outra escala: as mesmas pessoas, com outros ids (o cadastro de cada escala gera os seus).
  const outra = documento({ pessoas: { ana2: cadastro('Ana', 0), bruno2: cadastro('Bruno', 1), carla2: cadastro('Carla', 2) } });
  assert.equal(modulo.rascunhoDaEscala(outra, rascunho), false);
  // Basta uma pessoa desconhecida, mesmo num dia só.
  const umDia = { ...vazio, dias: { ...vazio.dias, [`${AGOSTO}-10`]: 'ana' } };
  assert.equal(modulo.rascunhoDaEscala(outra, umDia), false);
  // "constructor" não é uma pessoa do cadastro, embora todo objeto herde a função.
  assert.equal(modulo.rascunhoDaEscala(doc, { ...vazio, dias: { ...vazio.dias, [`${AGOSTO}-10`]: 'constructor' } }), false);
});

// Controles negativos: sem a conferência, o Propor gravaria o dia de quem está ausente; conferir o dia encerrado recusaria
// um dia que salvarProposta nem grava.
test('rascunho: conferir contra o documento de agora recusa o dia de quem ficou ausente ou saiu, com a frase do plano', () => {
  const doc = documento();
  const { rascunho } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO);
  assert.equal(conferirRascunho(doc, rascunho, ANTES_DE_AGOSTO), null);

  const [primeiro, segundo] = diasDoMes(AGOSTO).filter((dia) => rascunho.dias[dia] === 'ana');
  const ferias = comAusencias(doc, { f: ausencia('ana', primeiro, primeiro) });
  assert.equal(conferirRascunho(ferias, rascunho, ANTES_DE_AGOSTO),
    `Ana marcou férias em ${diaCurtoDe(primeiro)} depois que você montou o mês. Toque em Sugerir de novo para refazer esse dia.`);

  const indisponivel = comAusencias(doc, { i: ausencia('ana', primeiro, primeiro, 'indisponivel') });
  assert.equal(conferirRascunho(indisponivel, rascunho, ANTES_DE_AGOSTO),
    `Ana marcou que está indisponível em ${diaCurtoDe(primeiro)} depois que você montou o mês. Toque em Sugerir de novo para refazer esse dia.`);

  const dois = comAusencias(doc, { f: ausencia('ana', primeiro, segundo) });
  // Os dias se juntam como nas outras frases de dias (listarDias): dois seguidos viram um intervalo.
  assert.equal(conferirRascunho(dois, rascunho, ANTES_DE_AGOSTO),
    `Ana marcou férias em ${listarDias([primeiro, segundo])} depois que você montou o mês. Toque em Sugerir de novo para refazer esses dias.`);

  const deCarla = diasDoMes(AGOSTO).filter((dia) => rascunho.dias[dia] === 'carla');
  const saiu = semAPessoa(doc, 'carla');
  const recusa = conferirRascunho(saiu, rascunho, ANTES_DE_AGOSTO);
  assert.ok(recusa.endsWith(', que saiu do revezamento depois que você montou o mês. Toque em Sugerir de novo para refazer esses dias.'), recusa);
  assert.ok(recusa.includes(' estão com Carla, que saiu'), recusa);
  assert.equal(deCarla.length > 1, true);

  // O dia encerrado não conta: salvarProposta grava nele o da escala aceita.
  const passado = comAusencias(doc, { f: ausencia('ana', primeiro, primeiro) });
  assert.equal(conferirRascunho(passado, rascunho, new Date(2027, 7, 31, 12, 0)), null);
  // "Ninguém" sempre pode.
  const vazio = escolherNoDia(doc, rascunho, primeiro, null, ANTES_DE_AGOSTO).rascunho;
  assert.equal(conferirRascunho(ferias, vazio, ANTES_DE_AGOSTO), null);
});

// Controle negativo: agrupar os dias só pela pessoa junta as férias e o dia indisponível de Ana numa frase, com o verbo
// do primeiro dia para os dois.
test('rascunho: a recusa separa, da mesma pessoa, as férias e o dia indisponível, numa frase cada', () => {
  const doc = documento();
  const { rascunho } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO);
  const [primeiro, , terceiro] = diasDoMes(AGOSTO).filter((dia) => rascunho.dias[dia] === 'ana');
  const duas = comAusencias(doc, { f: ausencia('ana', primeiro, primeiro), i: ausencia('ana', terceiro, terceiro, 'indisponivel') });
  assert.equal(conferirRascunho(duas, rascunho, ANTES_DE_AGOSTO),
    `Ana marcou férias em ${diaCurtoDe(primeiro)} depois que você montou o mês. `
    + `Ana marcou que está indisponível em ${diaCurtoDe(terceiro)} depois que você montou o mês. `
    + 'Toque em Sugerir de novo para refazer esses dias.');
});

test('rascunho: a recusa de um dia só de quem saiu, no singular', () => {
  const doc = documento();
  const dia = '2027-08-11';
  const rascunho = escolherNoDia(doc, comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO).rascunho, dia, 'carla', ANTES_DE_AGOSTO).rascunho;
  const soUm = { ...rascunho, dias: Object.fromEntries(Object.entries(rascunho.dias).map(([chave, p]) => [chave, chave === dia || p !== 'carla' ? p : 'ana'])) };
  assert.equal(conferirRascunho(semAPessoa(doc, 'carla'), soUm, ANTES_DE_AGOSTO),
    'Qua, 11 de ago está com Carla, que saiu do revezamento depois que você montou o mês. Toque em Sugerir de novo para refazer esse dia.');
});

// ---------------------------------------------------------------- A escala aceita que o rascunho viu

/** O documento com dias da escala aceita mudados, como uma troca ou uma passagem aceita em outro aparelho os grava. */
const comEscala = (doc, mudancas) => ({
  ...doc, dias: { ...doc.dias, ...Object.fromEntries(Object.entries(mudancas).map(([dia, p]) => [dia, { p, t: 9, por: 'cel-b' }])) },
});

// Controles negativos: sem a conferência da base, o Propor grava os dias de antes da troca; contar os dias por frase, e
// não por dia, diz "esses dias" com um dia só.
test('rascunho: o Propor recusa o dia cuja escala aceita mudou depois do rascunho, com a frase do plano', () => {
  const doc = documento({ dias: RODIZIO_DE_AGOSTO });
  const { rascunho } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO);
  assert.equal(conferirRascunho(doc, rascunho, ANTES_DE_AGOSTO), null, 'sem mudança, nada a recusar');
  // Ana (10/8) e Bruno (11/8) trocam os dias, e a escala aceita muda depois que o mês foi montado.
  const trocado = comEscala(doc, { '2027-08-10': 'bruno', '2027-08-11': 'ana' });
  assert.equal(conferirRascunho(trocado, rascunho, ANTES_DE_AGOSTO),
    'A escala de ter, 10 de ago mudou depois que você montou o mês: agora é de Bruno. '
    + 'A escala de qua, 11 de ago mudou depois que você montou o mês: agora é de Ana. '
    + 'Toque em Sugerir de novo para refazer esses dias.');
  // Um dia só, no singular; os dias que foram para a mesma pessoa se juntam, como na recusa da ausência.
  assert.equal(conferirRascunho(comEscala(doc, { '2027-08-10': 'carla' }), rascunho, ANTES_DE_AGOSTO),
    'A escala de ter, 10 de ago mudou depois que você montou o mês: agora é de Carla. Toque em Sugerir de novo para refazer esse dia.');
  assert.equal(conferirRascunho(comEscala(doc, { '2027-08-10': 'bruno', '2027-08-13': 'bruno' }), rascunho, ANTES_DE_AGOSTO),
    `A escala de ${listarDias(['2027-08-10', '2027-08-13'])} mudou depois que você montou o mês: agora é de Bruno. `
    + 'Toque em Sugerir de novo para refazer esses dias.');
  // O dia que ficou sem ninguém na escala aceita, com a pessoa ainda no revezamento.
  assert.equal(conferirRascunho(comEscala(doc, { '2027-08-10': null }), rascunho, ANTES_DE_AGOSTO),
    'A escala de ter, 10 de ago mudou depois que você montou o mês: agora está sem ninguém. Toque em Sugerir de novo para refazer esse dia.');
  // O dia encerrado não conta: salvarProposta grava nele o da escala aceita.
  assert.equal(conferirRascunho(trocado, rascunho, new Date(2027, 7, 12, 9, 0)), null);
});

// Controles negativos: recusar também o dia em que o rascunho já tem a pessoa nova; contar como mudança o dia que a saída
// do revezamento esvaziou, que a recusa de quem saiu já explica; contar duas vezes o dia que tem as duas recusas.
test('rascunho: a recusa da escala mudada deixa de fora o que não desfaria nada, e conta cada dia uma vez', () => {
  const doc = documento({ dias: RODIZIO_DE_AGOSTO });
  const inicial = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO).rascunho;
  // O dia que o rascunho já dá a quem a escala nova dá: o Propor não desfaz nada nele.
  const comBruno = escolherNoDia(doc, inicial, '2027-08-10', 'bruno', ANTES_DE_AGOSTO).rascunho;
  assert.equal(conferirRascunho(comEscala(doc, { '2027-08-10': 'bruno', '2027-08-11': 'ana' }), comBruno, ANTES_DE_AGOSTO),
    'A escala de qua, 11 de ago mudou depois que você montou o mês: agora é de Ana. Toque em Sugerir de novo para refazer esse dia.');
  // Carla sai do revezamento, e os dias dela que ainda vêm ficam sem ninguém (tirarDoRevezamento): a recusa é a de quem
  // saiu, uma vez por dia, como no Refazer (propostas.rebasearProposta).
  const deCarla = diasDoMes(AGOSTO).filter((dia) => RODIZIO_DE_AGOSTO[dia] === 'carla');
  const semCarla = semAPessoa(comEscala(doc, Object.fromEntries(deCarla.map((dia) => [dia, null]))), 'carla');
  assert.equal(conferirRascunho(semCarla, inicial, ANTES_DE_AGOSTO),
    `${maiuscula(listarDias(deCarla))} estão com Carla, que saiu do revezamento depois que você montou o mês. `
    + 'Toque em Sugerir de novo para refazer esses dias.');
  // O dia esvaziado que o rascunho já dá a outra pessoa fica com ela: ninguém mais o queria.
  const comAna = escolherNoDia(semCarla, inicial, deCarla[0], 'ana', ANTES_DE_AGOSTO).rascunho;
  const soUm = { ...comAna, dias: { ...comAna.dias, ...Object.fromEntries(deCarla.slice(1).map((dia) => [dia, 'bruno'])) } };
  assert.equal(conferirRascunho(semCarla, soUm, ANTES_DE_AGOSTO), null);
  // As duas recusas num dia só: as duas frases, e "esse dia".
  const ferias = comAusencias(comEscala(doc, { '2027-08-11': 'carla' }), { f: ausencia('bruno', '2027-08-11', '2027-08-11') });
  assert.equal(conferirRascunho(ferias, inicial, ANTES_DE_AGOSTO),
    'Bruno marcou férias em qua, 11 de ago depois que você montou o mês. '
    + 'A escala de qua, 11 de ago mudou depois que você montou o mês: agora é de Carla. '
    + 'Toque em Sugerir de novo para refazer esse dia.');
});

// Controles negativos: Sugerir de novo sem renovar a base faz o Propor recusar de novo; sugerir o dia solto sem a escala
// nova o devolve à sugestão, e a troca pode sair da proposta; trazer da escala nova também o fixo apaga a escolha.
test('rascunho: Sugerir de novo renova a base, traz da escala nova o dia solto que mudou e deixa o fixo com a escolha', () => {
  const doc = documento({ dias: RODIZIO_DE_AGOSTO });
  const inicial = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO).rascunho;
  // Ana troca um dia dela (o solto) por um de Bruno, que quem monta fixou com Bruno, como estava.
  const deAna = diasDoMes(AGOSTO).filter((dia) => RODIZIO_DE_AGOSTO[dia] === 'ana');
  const deBruno = diasDoMes(AGOSTO).filter((dia) => RODIZIO_DE_AGOSTO[dia] === 'bruno');
  const fixo = deBruno[3];
  const rascunho = escolherNoDia(doc, inicial, fixo, 'bruno', ANTES_DE_AGOSTO).rascunho;
  // O dia de Ana em que a sugestão sozinha não poria Bruno: é a escala nova, e não a sugestão, que o traz.
  const solto = deAna.find((dia) => sugerirEscala(comEscala(doc, { [dia]: 'bruno', [fixo]: 'ana' }), AGOSTO, ANTES_DE_AGOSTO,
    { [fixo]: 'bruno' }).dias[dia] !== 'bruno');
  assert.ok(solto, 'há um dia de Ana que a sugestão sozinha não daria a Bruno: o teste distingue');
  const trocado = comEscala(doc, { [solto]: 'bruno', [fixo]: 'ana' });
  assert.notEqual(conferirRascunho(trocado, rascunho, ANTES_DE_AGOSTO), null, 'antes de sugerir, o Propor recusa');

  const refeito = sugerirDeNovo(trocado, rascunho, ANTES_DE_AGOSTO);
  assert.deepEqual(refeito.rascunho.baseVista, baseDe(AGOSTO, { ...RODIZIO_DE_AGOSTO, [solto]: 'bruno', [fixo]: 'ana' }), 'a base se renova');
  assert.equal(refeito.rascunho.dias[solto], 'bruno', 'o dia solto vem da escala nova');
  assert.equal(refeito.rascunho.dias[fixo], 'bruno', 'o dia fixo fica com a escolha de quem o fixou');
  assert.deepEqual(refeito.rascunho.fixos, { [fixo]: 'bruno' });
  assert.deepEqual(refeito.rascunho.dias, sugerirEscala(trocado, AGOSTO, ANTES_DE_AGOSTO, { [solto]: 'bruno', [fixo]: 'bruno' }).dias,
    'o resto é a sugestão em volta dos dois');
  assert.equal(conferirRascunho(trocado, refeito.rascunho, ANTES_DE_AGOSTO), null, 'com a base nova, o Propor grava');
  // O que se grava leva a troca no dia solto.
  assert.equal(salvarProposta(trocado, AGOSTO, refeito.rascunho.dias, 'ana', ANTES_DE_AGOSTO, CARIMBO).propostas[AGOSTO].dias[solto], 'bruno');
});

// Controle negativo: a frase com o nome inteiro ("Carla Dias") em vez do primeiro, como as frases da proposta.
test('rascunho: as frases de escolher e de soltar', () => {
  const doc = documento({ pessoas: { ...TRES, carla: cadastro('Carla Dias', 2) } });
  assert.equal(fraseDaEscolha(doc, '2027-01-08', 'carla'), 'Sex, 8 de jan fica com Carla. O dia ficou fixo.');
  assert.equal(fraseDaEscolha(doc, '2027-01-08', null), 'Sex, 8 de jan fica sem ninguém. O dia ficou fixo.');
  assert.equal(fraseDoSoltar(['2027-01-08']), 'Sex, 8 de jan deixou de ser fixo.');
  assert.equal(fraseDoSoltar(['2027-01-08', '2027-01-09', '2027-01-12']), '3 dias deixaram de ser fixos.');
});

// ---------------------------------------------------------------- A faixa do saldo

/** Um balanço só com o que a faixa lê: o "depois" de cada um, em sextos de dia. */
const balanco = (totais) => ({
  unidade: 6,
  pessoas: Object.entries(totais).map(([pessoa, total]) => ({ pessoa, depois: { total, feriados: 0 } })),
});

// Controles negativos: o "antes" no lugar do "depois", ou "> 3" virando ">= 3".
test('rascunho: a faixa do saldo só passa de 3 dias de diferença, e diz quem está à frente de quem', () => {
  const doc = documento();
  const sugerido = { mes: AGOSTO, dias: {}, fixos: {}, origem: 'sugestao' };
  assert.equal(alertaDoSaldo(doc, balanco({ ana: 9, bruno: 0, carla: -9 }), sugerido), null, 'exatamente 3 dias não passa');
  assert.equal(alertaDoSaldo(doc, balanco({ ana: 10, bruno: 0, carla: -9 }), sugerido),
    'Mesmo com a sugestão, Ana fica 3,2 dias à frente de Carla neste mês. A diferença passa para o saldo dos próximos.');
  assert.equal(alertaDoSaldo(doc, balanco({ ana: -12, bruno: 12, carla: 0 }), { ...sugerido, fixos: { '2027-08-11': 'bruno' } }),
    'Com os dias fixos, Bruno fica 4 dias à frente de Ana. Solte alguns dias de Bruno e toque em Sugerir de novo.');
  assert.equal(alertaDoSaldo(doc, balanco({ ana: -12, bruno: 12, carla: 0 }), { ...sugerido, origem: 'proposta' }),
    'Bruno fica 4 dias à frente de Ana neste mês. Toque em Sugerir de novo para dividir os dias pelo saldo.');
  // Depois de soltar, os dias soltos têm escolhas de antes: "mesmo com a sugestão" seria falso.
  assert.equal(alertaDoSaldo(doc, balanco({ ana: -12, bruno: 12, carla: 0 }), { ...sugerido, origem: 'mista' }),
    'Bruno fica 4 dias à frente de Ana neste mês. Toque em Sugerir de novo para dividir os dias pelo saldo.');
  // Os fixos de outra pessoa não são o que pôs Bruno à frente: "solte alguns dias de Bruno" mandaria soltar o que não está preso.
  assert.equal(alertaDoSaldo(doc, balanco({ ana: -12, bruno: 12, carla: 0 }), { ...sugerido, fixos: { '2027-08-11': 'carla' } }),
    'Mesmo com a sugestão, Bruno fica 4 dias à frente de Ana neste mês. A diferença passa para o saldo dos próximos.');
  // Empate: vale a primeira na ordem, dos dois lados.
  assert.equal(alertaDoSaldo(doc, balanco({ ana: 12, bruno: 12, carla: -12 }), sugerido),
    'Mesmo com a sugestão, Ana fica 4 dias à frente de Carla neste mês. A diferença passa para o saldo dos próximos.');
  assert.equal(alertaDoSaldo(doc, balanco({ ana: 12 }), sugerido), null, 'uma pessoa só não tem diferença');
});

// Controles negativos: a frase do construtor no lugar da da proposta ("Mesmo com a sugestão", "Solte", "Sugerir de
// novo"), ou "> 3" virando ">= 3".
test('rascunho: a faixa do saldo da proposta passa de 3 dias como a do construtor, sem falar de fixos nem de sugerir', () => {
  const doc = documento({ pessoas: { ...TRES, carla: cadastro('Carla Dias', 2) } });
  assert.equal(alertaDoSaldoDaProposta(doc, balanco({ ana: 9, bruno: 0, carla: -9 })), null, 'exatamente 3 dias não passa');
  assert.equal(alertaDoSaldoDaProposta(doc, balanco({ ana: 10, bruno: 0, carla: -9 })),
    'Com esta proposta, Ana fica 3,2 dias à frente de Carla neste mês. A diferença passa para o saldo dos próximos.');
  // O primeiro nome, como nas outras frases da proposta; no empate, a primeira na ordem, dos dois lados.
  assert.equal(alertaDoSaldoDaProposta(doc, balanco({ ana: -12, bruno: 12, carla: 12 })),
    'Com esta proposta, Bruno fica 4 dias à frente de Ana neste mês. A diferença passa para o saldo dos próximos.');
  assert.equal(alertaDoSaldoDaProposta(doc, balanco({ ana: 12, bruno: -12, carla: -12 })),
    'Com esta proposta, Ana fica 4 dias à frente de Bruno neste mês. A diferença passa para o saldo dos próximos.');
  assert.equal(alertaDoSaldoDaProposta(doc, balanco({ ana: 12 })), null, 'uma pessoa só não tem diferença');
});

/** "sex, 8 de jan": a régua da data, escrita à mão para os dias de agosto de 2027 (1/8 é domingo). */
function diaCurtoDe(dia) {
  const semana = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const numero = Number(dia.slice(8));
  return `${semana[(numero - 1) % 7]}, ${numero} de ago`;
}

test('rascunho: a régua da data deste arquivo confere com o calendário', () => {
  assert.equal(diaCurtoDe('2027-08-01'), 'dom, 1 de ago');
  assert.equal(diaCurtoDe('2027-08-11'), 'qua, 11 de ago');
  assert.equal(somarDias('2027-08-01', 10), '2027-08-11');
});

// ---------------------------------------------------------------- Outras equipes e a escala livre (formato 8)

const PREDIAL = 'angelo/sobreavisado-dados/predial.json';
const FROTA = 'angelo/sobreavisado-dados/frota.json';

/** A escala de outra equipe como as telas a passam: o arquivo, o nome e o documento, com os dias e a hora dados. */
function outraEquipe(equipe, nome, dias = {}, horaPassagem = '08:00') {
  return { equipe, nome, documento: { ...documento({ dias }), ajustes: { horaPassagem, primeiroDia: 1, t: 1, por: 'x' }, vinculos: {} } };
}

/** O documento com a marca de que `pessoa` também está na equipe do arquivo `equipe`. */
const comVinculo = (doc, pessoa, equipe, nome) => ({
  ...doc, vinculos: { ...(doc.vinculos ?? {}), [`${pessoa}/${equipe}`]: { nome, pessoa, ativo: true, t: 1, por: 'x' } },
});

// Controle negativo: não conferir as outras equipes no Propor (o rascunho velho passa).
test('rascunho: o Propor recusa o dia que passa a ser de quem está de plantão em outra equipe', () => {
  const doc = comVinculo(documento(), 'bruno', PREDIAL, 'Predial');
  const predial = outraEquipe(PREDIAL, 'Predial', { '2027-08-10': 'bruno', '2027-08-11': 'bruno' });
  const { rascunho } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO, [predial]);
  assert.equal(conferirRascunho(doc, rascunho, ANTES_DE_AGOSTO, [predial]), null, 'a sugestão já não dá esses dias ao Bruno');
  assert.notEqual(rascunho.dias['2027-08-10'], 'bruno');
  const velho = { ...rascunho, dias: { ...rascunho.dias, '2027-08-10': 'bruno', '2027-08-11': 'bruno' } };
  assert.equal(conferirRascunho(doc, velho, ANTES_DE_AGOSTO, [predial]),
    `Bruno está de sobreaviso na equipe Predial em ${listarDias(['2027-08-10', '2027-08-11'])}. Toque em Sugerir de novo para refazer esses dias.`);
});

// Controle negativo: deixar o Propor passar com alguém do revezamento numa equipe que o aparelho não lê (a justiça
// dela sairia errada).
test('rascunho: o Propor recusa o mês quando alguém do revezamento está numa equipe que o aparelho não lê', () => {
  const doc = comVinculo(documento(), 'carla', FROTA, 'Frota');
  const { rascunho } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO, []);
  assert.equal(conferirRascunho(doc, rascunho, ANTES_DE_AGOSTO, []),
    'Carla também está na escala da equipe Frota, que este aparelho não lê. Para montar o mês, peça a quem administra as equipes um convite de consulta à equipe Frota.');
  assert.equal(conferirRascunho(doc, rascunho, ANTES_DE_AGOSTO, [{ equipe: FROTA, nome: 'Frota', documento: null }]),
    'Carla também está na escala da equipe Frota, e este aparelho ainda não conseguiu ler essa escala. Sincronize e tente de novo.');
  assert.equal(conferirRascunho(doc, rascunho, ANTES_DE_AGOSTO, [outraEquipe(FROTA, 'Frota')]), null, 'com a escala de lá, o mês passa');
});

// Controle negativo: conferir também o dia que o rascunho deixa como está na escala aceita (um conflito antigo
// travaria o mês inteiro).
test('rascunho: o Propor não recusa o dia que fica como já está na escala aceita, mesmo cruzando', () => {
  const doc = comVinculo(documento({ dias: { '2027-08-10': 'bruno' } }), 'bruno', PREDIAL, 'Predial');
  const predial = outraEquipe(PREDIAL, 'Predial', { '2027-08-10': 'bruno' });
  const { rascunho } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO, [predial]);
  const igual = { ...rascunho, dias: { ...rascunho.dias, '2027-08-10': 'bruno' } };
  assert.equal(conferirRascunho(doc, igual, ANTES_DE_AGOSTO, [predial]), null);
});

// Controle negativo: escolherNoDia sem passar `escalas` a validarDiaDaProposta.
test('rascunho: escolher recusa quem está de plantão em outra equipe no horário do dia, com o mesmo rascunho', () => {
  const doc = comVinculo(documento(), 'bruno', PREDIAL, 'Predial');
  const predial = outraEquipe(PREDIAL, 'Predial', { '2027-08-10': 'bruno' }, '18:00');
  const { rascunho } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO, [predial]);
  const { rascunho: mesmo, motivo } = escolherNoDia(doc, rascunho, '2027-08-11', 'bruno', ANTES_DE_AGOSTO, [predial]);
  assert.equal(mesmo, rascunho);
  assert.equal(motivo, 'Bruno já está de sobreaviso na equipe Predial de ter, 10 de ago, às 18:00 até qua, 11 de ago, às 18:00, '
    + 'horário que cruza com o plantão de qua, 11 de ago. Escolha outra pessoa para este dia.');
  assert.equal(escolherNoDia(doc, rascunho, '2027-08-12', 'bruno', ANTES_DE_AGOSTO, [predial]).motivo, null, 'o dia 12 não cruza');
});

// Controle negativo: deixar presa, da escala aceita, a pessoa que está de plantão em outra equipe.
test('rascunho: começar pela escala aceita substitui o dia de quem está de plantão em outra equipe', () => {
  const aceitos = rodizio(diasDoMes(AGOSTO), ['ana', 'bruno', 'carla']);
  const doc = comVinculo(documento({ dias: aceitos }), 'bruno', PREDIAL, 'Predial');
  const predial = outraEquipe(PREDIAL, 'Predial', { '2027-08-02': 'bruno' });
  const { rascunho, substituicoes } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO, [predial]);
  assert.notEqual(rascunho.dias['2027-08-02'], 'bruno');
  assert.deepEqual(substituicoes, [{ dia: '2027-08-02', de: 'bruno', para: rascunho.dias['2027-08-02'], motivo: 'outra-equipe', equipe: 'Predial' }]);
  const { rascunho: refeito } = sugerirDeNovo(doc, { ...rascunho, dias: { ...rascunho.dias, '2027-08-02': 'bruno' } }, ANTES_DE_AGOSTO, [predial]);
  assert.notEqual(refeito.dias['2027-08-02'], 'bruno', 'Sugerir de novo também não o dá ao Bruno');
});

// Controles negativos: não descartar a proposta pendente; gravar o dia encerrado que o rascunho mudou; carimbar o dia
// que o rascunho deixa como está.
test('rascunho: publicar grava só os dias não encerrados que mudam e descarta a proposta pendente do mês', () => {
  const aceitos = rodizio(diasDoMes(AGOSTO), ['ana', 'bruno', 'carla'], 1);
  const doc = comProposta(documento({ dias: aceitos }));
  const agora = new Date(2027, 7, 10, 12, 0);
  const { rascunho } = comecarRascunho(doc, AGOSTO, agora);
  // O dia 5 já acabou: o rascunho o muda para outra pessoa, e publicar não pode gravá-lo.
  const outra = ['ana', 'bruno', 'carla'].find((pessoa) => pessoa !== aceitos['2027-08-05']);
  const mudado = { ...rascunho, dias: { ...rascunho.dias, '2027-08-05': outra, '2027-08-20': aceitos['2027-08-20'] } };
  assert.notEqual(mudado.dias['2027-08-05'], doc.dias['2027-08-05'].p, 'o arnês: o rascunho muda mesmo o dia encerrado');
  const { documento: publicado, motivo } = publicarEscala(doc, mudado, agora, CARIMBO);
  assert.equal(motivo, null);
  assert.deepEqual(publicado.dias['2027-08-05'], doc.dias['2027-08-05'], 'o dia encerrado fica como estava');
  assert.deepEqual(publicado.dias['2027-08-20'], doc.dias['2027-08-20'], 'o dia que não muda não é carimbado');
  for (const dia of diasDoMes(AGOSTO).filter((d) => d >= '2027-08-10' && d !== '2027-08-20')) {
    assert.deepEqual(publicado.dias[dia], { p: mudado.dias[dia], t: CARIMBO.t, por: CARIMBO.por }, dia);
  }
  assert.equal(publicado.propostas[AGOSTO].estado, 'descartada');
  assert.equal(publicado.propostas[AGOSTO].t, CARIMBO.t);
  const deNovo = publicarEscala(publicado, mudado, agora, { t: 9, por: 'outro' });
  assert.deepEqual(deNovo, { documento: publicado, motivo: null }, 'publicar de novo o mesmo mês não muda nada');
});

// Controle negativo: publicar sem conferir o rascunho (a ausência marcada depois passaria).
test('rascunho: publicar recusa como o Propor e devolve o mesmo documento', () => {
  const doc = documento();
  const { rascunho } = comecarRascunho(doc, AGOSTO, ANTES_DE_AGOSTO);
  const comAna = { ...rascunho, dias: { ...rascunho.dias, '2027-08-11': 'ana' } };
  const depois = comAusencias(doc, { f: ausencia('ana', '2027-08-11', '2027-08-11') });
  const resultado = publicarEscala(depois, comAna, ANTES_DE_AGOSTO, CARIMBO);
  assert.equal(resultado.documento, depois);
  assert.equal(resultado.motivo, conferirRascunho(depois, comAna, ANTES_DE_AGOSTO));
  assert.match(resultado.motivo, /^Ana marcou férias em qua, 11 de ago depois que você montou o mês\./);
  const predial = outraEquipe(PREDIAL, 'Predial', { '2027-08-12': 'bruno' });
  const comBruno = { ...rascunho, dias: { ...rascunho.dias, '2027-08-12': 'bruno' } };
  const cruzado = publicarEscala(comVinculo(doc, 'bruno', PREDIAL, 'Predial'), comBruno, ANTES_DE_AGOSTO, CARIMBO, [predial]);
  assert.match(cruzado.motivo ?? '', /^Bruno está de sobreaviso na equipe Predial em qui, 12 de ago\./);
});
