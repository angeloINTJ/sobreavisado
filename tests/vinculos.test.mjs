/**
 * Testes de app/js/dominio/vinculos.js: a pessoa que está na escala de mais
 * de uma equipe, e o plantão que cruza com o de outra equipe.
 *
 * O dia de sobreaviso vai da hora da passagem até a mesma hora do dia seguinte
 * (docs/PLANO.md §3), e cada equipe tem a sua hora. Dois plantões cruzam quando
 * os dois intervalos se sobrepõem no relógio; encostar não é cruzar. Com a
 * mesma hora nas duas equipes, só o mesmo dia cruza; com horas diferentes, um
 * dia de uma equipe cruza dois da outra.
 *
 * Cada teste traz, no comentário, o controle negativo: a mutação do código que
 * o faz falhar.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { somarDias } from '../app/js/dominio/datas.js';
import { documentoVazio, normalizarDocumento } from '../app/js/dominio/escala.js';
import { adicionarDeOutraEquipe } from '../app/js/dominio/edicao.js';
import {
  conflitosEntreEquipes, cruzam, diasQueCruzam, intervaloDoDia, marcarVinculo, motivoDeFora, ocupacaoDeFora,
  pessoaCorrespondente, vinculosQueFaltam,
} from '../app/js/dominio/vinculos.js';
import { sorteador } from './apoio/sorteio.mjs';

const ELETRONICA = 'angelo/sobreavisado-dados/eletronica.json';
const PREDIAL = 'angelo/sobreavisado-dados/predial.json';
const FROTA = 'angelo/sobreavisado-dados/frota.json';
const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

/** Uma quarta-feira de março de 2027, longe de qualquer virada de mês. */
const D = '2027-03-10';

const pessoa = (nome, ordem = 0, extra = {}) => ({ nome, telefone: '', foto: null, ordem, removida: false, t: 1, por: 'x', ...extra });
const marca = (pessoaLa, ativo = true, nome = 'Predial') => ({ nome, pessoa: pessoaLa, ativo, t: 1, por: 'x' });

/** Uma escala com a hora da passagem, as pessoas, os dias ({dia: id}) e as marcas dadas. */
function escala({ hora = '08:00', pessoas = {}, dias = {}, vinculos = {} } = {}) {
  return normalizarDocumento({
    ...documentoVazio(),
    ajustes: { horaPassagem: hora, primeiroDia: 1, t: 1, por: 'x' },
    pessoas,
    dias: Object.fromEntries(Object.entries(dias).map(([dia, p]) => [dia, { p, t: 1, por: 'x' }])),
    vinculos,
  });
}

/** A escala da Predial como as telas a passam ao domínio. */
const daPredial = (documento) => ({ equipe: PREDIAL, nome: 'Predial', documento });

test('vínculos: o dia vai da hora da passagem até a mesma hora do dia seguinte, em minutos', () => {
  assert.deepEqual(intervaloDoDia('1970-01-01', '08:00'), [480, 480 + 1440]);
  assert.deepEqual(intervaloDoDia('1970-01-02', '00:00'), [1440, 2880]);
  assert.deepEqual(intervaloDoDia('1969-12-31', '23:59'), [-1, 1439]);
});

// Controle negativo: comparar só as chaves dos dias (a mesma data), sem as horas: 08:00 e 18:00 dariam um dia só.
test('vínculos: com a mesma hora cruza só o mesmo dia; com horas diferentes, dois', () => {
  assert.deepEqual(diasQueCruzam(D, '08:00', '08:00'), [D]);
  assert.deepEqual(diasQueCruzam(D, '08:00', '18:00'), [somarDias(D, -1), D],
    'o plantão de lá que começa às 18:00 da véspera ainda corre às 08:00 daqui');
  assert.deepEqual(diasQueCruzam(D, '18:00', '08:00'), [D, somarDias(D, 1)]);
  assert.deepEqual(diasQueCruzam(D, '00:00', '23:59'), [somarDias(D, -1), D]);
  assert.deepEqual(diasQueCruzam('2028-02-28', '08:00', '20:00'), ['2028-02-27', '2028-02-28']);
  assert.deepEqual(diasQueCruzam('2028-02-29', '20:00', '08:00'), ['2028-02-29', '2028-03-01'], 'o dia 29 do bissexto');
});

// Controle negativo: `<=` em `cruzam` (encostar passa a cruzar, e a mesma hora dá três dias).
test('vínculos: encostar não é cruzar (intervalos semiabertos)', () => {
  assert.equal(cruzam(D, '08:00', somarDias(D, 1), '08:00'), false, 'um termina às 08:00 em que o outro começa');
  assert.equal(cruzam(somarDias(D, 1), '08:00', D, '08:00'), false);
  assert.equal(cruzam(D, '08:00', somarDias(D, 1), '07:59'), true, 'um minuto antes já cruza');
  assert.equal(cruzam(D, '08:00', D, '08:00'), true);
});

// Controle negativo: diasQueCruzam olhando só o dia e o seguinte (perde a véspera quando a hora de lá é maior).
test('vínculos: o cruzamento é simétrico, e nenhum dia além da véspera e do seguinte cruza (200 casos sorteados)', () => {
  const sorte = sorteador(20261211);
  const hora = () => `${String(sorte.inteiro(24)).padStart(2, '0')}:${String(sorte.inteiro(60)).padStart(2, '0')}`;
  for (let caso = 0; caso < 200; caso += 1) {
    const d = somarDias('2027-01-01', sorte.inteiro(730));
    const [horaA, horaB] = [hora(), caso % 10 === 0 ? null : hora()];
    const horaDeLa = horaB ?? horaA;
    const cruzados = diasQueCruzam(d, horaA, horaDeLa);
    for (let passo = -3; passo <= 3; passo += 1) {
      const e = somarDias(d, passo);
      assert.equal(cruzam(d, horaA, e, horaDeLa), cruzam(e, horaDeLa, d, horaA), `simétrico, caso ${caso}`);
      assert.equal(cruzados.includes(e), cruzam(d, horaA, e, horaDeLa), `diasQueCruzam é a lista completa, caso ${caso}`);
    }
    assert.equal(cruzados.length, horaA === horaDeLa ? 1 : 2, `um dia com a mesma hora, dois com horas diferentes, caso ${caso}`);
  }
});

// Controles negativos: ignorar `ativo` (a marca desligada bloqueia), ou tratar a escala ilegível como lida e vazia.
test('vínculos: sem a escala da outra equipe, a marca ativa bloqueia e pede consulta; a desligada não', () => {
  const aqui = escala({ pessoas: { ana: pessoa('Ana Souza') }, vinculos: { [`ana/${PREDIAL}`]: marca('ana') } });
  assert.equal(motivoDeFora(aqui, { [D]: 'ana' }, []),
    'Ana Souza também está na escala da equipe Predial, que este aparelho não lê. Para escalar Ana Souza, peça a quem administra as equipes um convite de consulta à equipe Predial.');
  assert.equal(motivoDeFora(aqui, { [D]: 'ana' }, [], 'ana'),
    'Você também está na escala da equipe Predial, que este aparelho não lê. Para ficar com dias aqui, peça a quem administra as equipes um convite de consulta à equipe Predial.');
  assert.equal(motivoDeFora(aqui, { [D]: 'ana' }, [daPredial(null)]),
    'Ana Souza também está na escala da equipe Predial, e este aparelho ainda não conseguiu ler essa escala. Sincronize e tente de novo.');
  const desligada = escala({ pessoas: { ana: pessoa('Ana Souza') }, vinculos: { [`ana/${PREDIAL}`]: marca('ana', false) } });
  assert.equal(motivoDeFora(desligada, { [D]: 'ana' }, []), null, 'a marca desligada é lápide');
  assert.equal(motivoDeFora(aqui, { [D]: null }, []), null, 'o dia sem ninguém não pede nada');
  assert.equal(motivoDeFora(aqui, { [D]: 'bruno' }, []), null, 'quem não tem marca não pede nada');
});

// Controle negativo: conferir só o mesmo dia de lá (sem diasQueCruzam): o dia seguinte daqui passaria.
test('vínculos: um dia de plantão lá às 18:00 bloqueia dois dias aqui às 08:00', () => {
  const predial = escala({ hora: '18:00', pessoas: { ana: pessoa('Ana') }, dias: { [D]: 'ana' } });
  const aqui = escala({ pessoas: { ana: pessoa('Ana') }, vinculos: { [`ana/${PREDIAL}`]: marca('ana') } });
  const escalas = [daPredial(predial)];
  assert.equal(motivoDeFora(aqui, { [somarDias(D, -1)]: 'ana' }, escalas), null, 'a véspera daqui acaba às 08:00 de D, antes das 18:00');
  assert.equal(motivoDeFora(aqui, { [D]: 'ana' }, escalas),
    'Ana já está de sobreaviso na equipe Predial de qua, 10 de mar, às 18:00 até qui, 11 de mar, às 18:00, horário que cruza com o plantão de qua, 10 de mar.');
  assert.match(motivoDeFora(aqui, { [somarDias(D, 1)]: 'ana' }, escalas), /cruza com o plantão de qui, 11 de mar\.$/);
  assert.equal(motivoDeFora(aqui, { [somarDias(D, 2)]: 'ana' }, escalas), null);
});

test('vínculos: com a mesma hora, a frase diz só o dia, e quem lê é "Você"', () => {
  const predial = escala({ pessoas: { ana: pessoa('Ana') }, dias: { [D]: 'ana' } });
  const aqui = escala({ pessoas: { ana: pessoa('Ana') }, vinculos: { [`ana/${PREDIAL}`]: marca('ana') } });
  assert.equal(motivoDeFora(aqui, { [D]: 'ana' }, [daPredial(predial)]), 'Ana já está de sobreaviso na equipe Predial em qua, 10 de mar.');
  assert.equal(motivoDeFora(aqui, { [D]: 'ana' }, [daPredial(predial)], 'ana'), 'Você já está de sobreaviso na equipe Predial em qua, 10 de mar.');
});

// Controles negativos: procurar o id daqui na escala de lá mesmo com a marca (o cadastro vinculado passa), ou só pela
// marca (o mesmo id sem marca passa).
test('vínculos: a marca leva ao id da pessoa lá, e sem marca o mesmo id na escala lida também conta', () => {
  const predial = escala({ pessoas: { 'ana-p': pessoa('Ana P.'), bruno: pessoa('Bruno') }, dias: { [D]: 'ana-p', [somarDias(D, 1)]: 'bruno' } });
  const aqui = escala({ pessoas: { ana: pessoa('Ana'), bruno: pessoa('Bruno') }, vinculos: { [`ana/${PREDIAL}`]: marca('ana-p') } });
  const escalas = [daPredial(predial)];
  assert.match(motivoDeFora(aqui, { [D]: 'ana' }, escalas), /^Ana já está de sobreaviso na equipe Predial/, 'o cadastro vinculado, com outro id');
  assert.match(motivoDeFora(aqui, { [somarDias(D, 1)]: 'bruno' }, escalas), /^Bruno já está de sobreaviso/, 'o mesmo id, antes de a marca chegar');
  assert.equal(motivoDeFora(aqui, { [somarDias(D, 1)]: 'ana' }, escalas), null, 'o dia de lá é de outra pessoa');
});

// Controle negativo: percorrer as escalas na ordem em que chegam (a primeira equipe que cruza muda com a ordem).
test('vínculos: a ordem das escalas de fora não muda a resposta', () => {
  const predial = escala({ pessoas: { ana: pessoa('Ana') }, dias: { [D]: 'ana' } });
  const frota = escala({ pessoas: { ana: pessoa('Ana') }, dias: { [D]: 'ana' } });
  const aqui = escala({ pessoas: { ana: pessoa('Ana') } });
  const p = daPredial(predial);
  const f = { equipe: FROTA, nome: 'Frota', documento: frota };
  assert.equal(motivoDeFora(aqui, { [D]: 'ana' }, [p, f]), 'Ana já está de sobreaviso na equipe Frota em qua, 10 de mar.');
  assert.equal(motivoDeFora(aqui, { [D]: 'ana' }, [f, p]), motivoDeFora(aqui, { [D]: 'ana' }, [p, f]));
  assert.deepEqual(ocupacaoDeFora(aqui, [p, f], D, D), ocupacaoDeFora(aqui, [f, p], D, D));
  assert.deepEqual(conflitosEntreEquipes(aqui, [p, f], new Date(2027, 0, 1)), conflitosEntreEquipes(aqui, [f, p], new Date(2027, 0, 1)));
});

// Controle negativo: pôr no intervalo um dia de fora dele, ou pôr em semAcesso a marca desligada.
test('vínculos: a ocupação de fora diz, dia a dia, quem está de plantão em outra equipe e quem o aparelho não confere', () => {
  const predial = escala({ hora: '18:00', pessoas: { ana: pessoa('Ana') }, dias: { [D]: 'ana', '2027-04-01': 'ana' } });
  const aqui = escala({
    pessoas: { ana: pessoa('Ana'), bruno: pessoa('Bruno'), carla: pessoa('Carla'), davi: pessoa('Davi') },
    vinculos: {
      [`ana/${PREDIAL}`]: marca('ana'),
      [`bruno/${FROTA}`]: marca('bruno', true, 'Frota'),
      [`carla/${FROTA}`]: marca('carla', false, 'Frota'),
    },
  });
  const ilegivel = { equipe: ELETRONICA, nome: 'Eletrônica', documento: null };
  const comDavi = { ...aqui, vinculos: { ...aqui.vinculos, [`davi/${ELETRONICA}`]: marca('davi', true, 'Eletrônica') } };
  const { ocupados, semAcesso, ilegiveis } = ocupacaoDeFora(comDavi, [daPredial(predial), ilegivel], '2027-03-01', '2027-03-31');
  assert.deepEqual([...ocupados.keys()].sort(), [D, somarDias(D, 1)], 'um dia lá às 18:00 ocupa dois aqui às 08:00');
  assert.deepEqual([...ocupados.get(D)], ['ana']);
  assert.equal(ocupados.has('2027-04-01'), false, 'fora do intervalo não entra');
  assert.deepEqual([...semAcesso.keys()], ['bruno'], 'a marca desligada da Carla não pede nada');
  assert.deepEqual(semAcesso.get('bruno'), [{ equipe: FROTA, nome: 'Frota' }]);
  assert.deepEqual([...ilegiveis.keys()], ['davi']);
  assert.deepEqual(ilegiveis.get('davi'), [{ equipe: ELETRONICA, nome: 'Eletrônica' }]);
});

// Controle negativo: listar também o dia que já acabou.
test('vínculos: o conflito que passou aparece para quem lê as duas escalas, só nos dias que não acabaram', () => {
  const predial = escala({ pessoas: { ana: pessoa('Ana') }, dias: { [D]: 'ana', '2027-03-12': 'ana' } });
  const aqui = escala({ pessoas: { ana: pessoa('Ana') }, dias: { [D]: 'ana', '2027-03-12': 'ana', '2027-03-13': 'ana' } });
  const agora = new Date(2027, 2, 11, 12, 0);
  assert.deepEqual(conflitosEntreEquipes(aqui, [daPredial(predial)], agora),
    [{ dia: '2027-03-12', pessoa: 'ana', equipe: PREDIAL, nome: 'Predial', diaLa: '2027-03-12' }]);
});

// Controle negativo: carimbar de novo a marca que não mudou (ela venceria, na mesclagem, a mudança de outro aparelho),
// ou trocar o nome que já estava (dois aparelhos que dão nomes diferentes à equipe se alternariam sem fim).
test('vínculos: marcar grava a marca uma vez; repetir não carimba, e o nome que já estava fica', () => {
  const inicio = escala({ pessoas: { ana: pessoa('Ana') } });
  const marcado = marcarVinculo(inicio, 'ana', { equipe: PREDIAL, nome: 'Predial', pessoaLa: 'ana-p' }, { t: 5, por: 'a' });
  assert.deepEqual(marcado.vinculos, { [`ana/${PREDIAL}`]: { nome: 'Predial', pessoa: 'ana-p', ativo: true, t: 5, por: 'a' } });
  assert.equal(marcarVinculo(marcado, 'ana', { equipe: PREDIAL, nome: 'Manutenção', pessoaLa: 'ana-p' }, { t: 9, por: 'b' }), marcado,
    'só o nome diferente não muda nada');
  const desligado = marcarVinculo(marcado, 'ana', { equipe: PREDIAL, nome: 'Manutenção', pessoaLa: 'ana-p', ativo: false }, { t: 9, por: 'b' });
  assert.deepEqual(desligado.vinculos[`ana/${PREDIAL}`], { nome: 'Predial', pessoa: 'ana-p', ativo: false, t: 9, por: 'b' });
  assert.equal(marcado.vinculos[`ana/${PREDIAL}`].ativo, true, 'não altera o documento recebido');
  assert.throws(() => marcarVinculo(inicio, 'ana', { equipe: 'angelo/../x.json', nome: 'X' }, { t: 1, por: 'a' }), TypeError);
  assert.throws(() => marcarVinculo(inicio, 'constructor', { equipe: PREDIAL, nome: 'X' }, { t: 1, por: 'a' }), TypeError);
  assert.throws(() => marcarVinculo(inicio, 'ana', { equipe: PREDIAL, nome: 'X', pessoaLa: 'a b' }, { t: 1, por: 'a' }), TypeError);
});

// Controle negativo: adicionar com um id novo (a pessoa perde a identidade entre as equipes), ou regravar a pessoa
// que já estava (carimbo sem mudança).
test('vínculos: adicionar de outra equipe traz a pessoa com o mesmo id, no fim da ordem, e marca o vínculo; repetir não muda nada', () => {
  const predial = escala({ pessoas: { 'id-ana': pessoa('Ana Souza', 0, { telefone: '5551999990001', foto: FOTO }) } });
  const aqui = escala({ pessoas: { bruno: pessoa('Bruno', 0), carla: pessoa('Carla', 1) } });
  const origem = daPredial(predial);
  const depois = adicionarDeOutraEquipe(aqui, 'id-ana', origem, { t: 7, por: 'a' });
  assert.deepEqual(depois.pessoas['id-ana'],
    { nome: 'Ana Souza', telefone: '5551999990001', foto: FOTO, ordem: 2, removida: false, t: 7, por: 'a' });
  assert.deepEqual(depois.vinculos[`id-ana/${PREDIAL}`], { nome: 'Predial', pessoa: 'id-ana', ativo: true, t: 7, por: 'a' });
  assert.equal(adicionarDeOutraEquipe(depois, 'id-ana', origem, { t: 8, por: 'b' }), depois, 'a segunda vez devolve o mesmo documento');
});

test('vínculos: adicionar religa quem tinha saído daqui e não reescreve quem já está', () => {
  const origem = daPredial(escala({ pessoas: { ana: pessoa('Ana Souza'), velha: pessoa('Velha', 0, { removida: true }) } }));
  const saiu = escala({ pessoas: { ana: pessoa('Ana', 3, { removida: true }) } });
  assert.equal(adicionarDeOutraEquipe(saiu, 'ana', origem, { t: 7, por: 'a' }).pessoas.ana.removida, false);
  const ficou = escala({ pessoas: { ana: pessoa('Ana Apelido') } });
  const depois = adicionarDeOutraEquipe(ficou, 'ana', origem, { t: 7, por: 'a' });
  assert.equal(depois.pessoas.ana.nome, 'Ana Apelido', 'o cadastro daqui segue o daqui');
  assert.equal(depois.pessoas.ana.t, 1, 'e não é carimbado');
  assert.equal(depois.vinculos[`ana/${PREDIAL}`].ativo, true);
  assert.throws(() => adicionarDeOutraEquipe(ficou, 'ninguem', origem, { t: 7, por: 'a' }), TypeError, 'quem não está lá');
  assert.throws(() => adicionarDeOutraEquipe(ficou, 'velha', origem, { t: 7, por: 'a' }), TypeError, 'quem saiu de lá');
});

/** Aplica as mudanças da reconciliação, uma a uma, pela mesma função que as telas usam. */
function aplicar(lado, mudancas) {
  let documento = lado.documento;
  for (const { pessoa: id, equipe, nome, pessoaLa, ativo } of mudancas) {
    documento = marcarVinculo(documento, id, { equipe, nome, pessoaLa, ativo }, { t: 50, por: 'rec' });
  }
  return { ...lado, documento };
}

// Controles negativos: não marcar o mesmo id, não seguir a marca que só existe lá, ou marcar quem saiu daqui.
test('vínculos: a reconciliação marca o mesmo id e a marca que só existe lá, e desliga a de quem saiu lá', () => {
  const aqui = {
    equipe: ELETRONICA,
    nome: 'Eletrônica',
    documento: escala({
      pessoas: { ana: pessoa('Ana'), bruno: pessoa('Bruno'), carla: pessoa('Carla'), davi: pessoa('Davi', 0, { removida: true }) },
      vinculos: { [`carla/${PREDIAL}`]: marca('carla-p') },
    }),
  };
  const la = {
    equipe: PREDIAL,
    nome: 'Predial',
    documento: escala({
      pessoas: { ana: pessoa('Ana'), 'bruno-p': pessoa('Bruno'), 'carla-p': pessoa('Carla', 0, { removida: true }), davi: pessoa('Davi') },
      vinculos: { [`bruno-p/${ELETRONICA}`]: marca('bruno', true, 'Eletrônica') },
    }),
  };
  assert.deepEqual(vinculosQueFaltam(aqui, la), [
    { pessoa: 'ana', equipe: PREDIAL, nome: 'Predial', pessoaLa: 'ana', ativo: true },
    { pessoa: 'bruno', equipe: PREDIAL, nome: 'Predial', pessoaLa: 'bruno-p', ativo: true },
    { pessoa: 'carla', equipe: PREDIAL, nome: 'Predial', pessoaLa: 'carla-p', ativo: false },
  ]);
  assert.deepEqual(vinculosQueFaltam(la, aqui), [
    { pessoa: 'ana', equipe: ELETRONICA, nome: 'Eletrônica', pessoaLa: 'ana', ativo: true },
  ], 'do outro lado: a Carla saiu de lá e o Davi saiu daqui, e nenhum dos dois ganha marca');
  const aquiDepois = aplicar(aqui, vinculosQueFaltam(aqui, la));
  const laDepois = aplicar(la, vinculosQueFaltam(la, aquiDepois));
  assert.deepEqual(vinculosQueFaltam(aquiDepois, laDepois), [], 'aplicada uma vez, não pede mais nada');
  assert.deepEqual(vinculosQueFaltam(laDepois, aquiDepois), []);
});

// Controle negativo: desligar a marca quando a pessoa some da cópia de lá (uma cópia velha não é saída).
test('vínculos: a reconciliação nunca desliga a marca por falta do registro lá', () => {
  const aqui = { equipe: ELETRONICA, nome: 'Eletrônica', documento: escala({ pessoas: { ana: pessoa('Ana') }, vinculos: { [`ana/${PREDIAL}`]: marca('ana-p') } }) };
  const la = { equipe: PREDIAL, nome: 'Predial', documento: escala({ pessoas: {} }) };
  assert.deepEqual(vinculosQueFaltam(aqui, la), []);
});

// Controles negativos: seguir a marca desligada, ou achar pelo mesmo id quem saiu daqui.
test('vínculos: a pessoa daqui que corresponde a quem usa o aparelho na outra equipe', () => {
  const aqui = {
    equipe: ELETRONICA,
    documento: escala({
      pessoas: { ana: pessoa('Ana'), bruno: pessoa('Bruno'), carla: pessoa('Carla', 0, { removida: true }), davi: pessoa('Davi') },
      vinculos: { [`davi/${PREDIAL}`]: marca('davi-p', false) },
    }),
  };
  const la = {
    equipe: PREDIAL,
    documento: escala({
      pessoas: { 'ana-p': pessoa('Ana'), bruno: pessoa('Bruno'), carla: pessoa('Carla'), 'davi-p': pessoa('Davi') },
      vinculos: { [`ana-p/${ELETRONICA}`]: marca('ana', true, 'Eletrônica') },
    }),
  };
  assert.equal(pessoaCorrespondente(aqui, la, 'ana-p'), 'ana', 'pela marca de lá');
  assert.equal(pessoaCorrespondente(aqui, la, 'bruno'), 'bruno', 'pelo mesmo id');
  assert.equal(pessoaCorrespondente(aqui, la, 'carla'), null, 'quem saiu daqui não é');
  assert.equal(pessoaCorrespondente(aqui, la, 'davi-p'), null, 'a marca desligada não leva');
  const comMarcaAqui = { ...aqui, documento: { ...aqui.documento, vinculos: { [`davi/${PREDIAL}`]: marca('davi-p') } } };
  assert.equal(pessoaCorrespondente(comMarcaAqui, la, 'davi-p'), 'davi', 'pela marca daqui');
  assert.equal(pessoaCorrespondente(aqui, la, 'ninguem'), null);
});

// Controle negativo: escolher, entre duas cópias do mesmo arquivo, a primeira da lista (a resposta muda com a ordem, e
// uma das ordens deixa passar o plantão que a outra cópia mostra).
test('vínculos: duas cópias da mesma equipe em escalas são mescladas, e uma ilegível torna a equipe ilegível', () => {
  const comPlantao = escala({ pessoas: { ana: pessoa('Ana') }, dias: { [D]: 'ana' } });
  const semPlantao = escala({ pessoas: { ana: pessoa('Ana') } });
  const aqui = escala({ pessoas: { ana: pessoa('Ana') }, vinculos: { [`ana/${PREDIAL}`]: marca('ana') } });
  const [com, sem, nula] = [daPredial(comPlantao), daPredial(semPlantao), daPredial(null)];
  const cruza = 'Ana já está de sobreaviso na equipe Predial em qua, 10 de mar.';
  assert.equal(motivoDeFora(aqui, { [D]: 'ana' }, [com, sem]), cruza);
  assert.equal(motivoDeFora(aqui, { [D]: 'ana' }, [sem, com]), cruza);
  const liberado = daPredial(escala({ pessoas: { ana: pessoa('Ana') }, dias: {} }));
  liberado.documento.dias[D] = { p: null, t: 9, por: 'y' };
  assert.equal(motivoDeFora(aqui, { [D]: 'ana' }, [com, liberado]), null, 'vale o registro de carimbo maior, como na mesclagem');
  assert.equal(motivoDeFora(aqui, { [D]: 'ana' }, [liberado, com]), null);
  assert.match(motivoDeFora(aqui, { [D]: 'ana' }, [nula, com]), /ainda não conseguiu ler/);
  assert.match(motivoDeFora(aqui, { [D]: 'ana' }, [com, nula]), /ainda não conseguiu ler/);
});
