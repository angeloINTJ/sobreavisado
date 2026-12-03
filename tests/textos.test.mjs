/**
 * Testes de app/js/dominio/textos.js: como datas, prazos e nomes aparecem na
 * tela, em português e em caixa de sentença (ANGULO.md §7).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  agruparDias, diaCurto, diaLongo, emQuantoTempo, fraseDeQuemFalta, fraseDoConflito, iniciais, intervaloDeDias, listarDias, listarNomes,
  maiuscula, primeiroNome, quandoMuda, quandoSincronizou, tipoDeAusencia, tituloDoMes,
} from '../app/js/dominio/textos.js';

const AGORA = new Date(2026, 11, 3, 14, 30); // quinta, 3 de dezembro de 2026, 14:30

test('textos: o mês no título', () => {
  assert.equal(tituloDoMes(2026, 12), 'Dezembro de 2026');
  assert.equal(tituloDoMes(2027, 3), 'Março de 2027');
});

test('textos: o dia, curto e longo', () => {
  assert.equal(diaCurto('2026-12-04'), 'sex, 4 de dez');
  assert.equal(diaLongo('2026-12-04'), 'sexta, 4 de dezembro');
  assert.equal(diaLongo('2026-12-05'), 'sábado, 5 de dezembro');
});

test('textos: quando o celular muda de mão, perto ou longe', () => {
  assert.equal(quandoMuda(new Date(2026, 11, 3, 18, 0), AGORA), 'hoje às 18:00');
  assert.equal(quandoMuda(new Date(2026, 11, 4, 8, 0), AGORA), 'amanhã às 08:00');
  assert.equal(quandoMuda(new Date(2026, 11, 7, 8, 0), AGORA), 'segunda às 08:00');
  assert.equal(quandoMuda(new Date(2026, 11, 14, 8, 0), AGORA), 'seg, 14 de dez, às 08:00');
});

test('textos: em quanto tempo, sem unidade zerada', () => {
  const daqui = (minutos) => new Date(AGORA.getTime() + minutos * 60_000);
  assert.equal(emQuantoTempo(daqui(2 * 1440 + 4 * 60 + 10), AGORA), 'em 2 dias e 4 horas');
  assert.equal(emQuantoTempo(daqui(1440), AGORA), 'em 1 dia');
  assert.equal(emQuantoTempo(daqui(1440 + 60), AGORA), 'em 1 dia e 1 hora');
  assert.equal(emQuantoTempo(daqui(3 * 60 + 20), AGORA), 'em 3 horas e 20 minutos');
  assert.equal(emQuantoTempo(daqui(15), AGORA), 'em 15 minutos');
  assert.equal(emQuantoTempo(daqui(1), AGORA), 'em 1 minuto');
  assert.equal(emQuantoTempo(daqui(0.5), AGORA), 'em menos de 1 minuto');
});

test('textos: intervalo de dias no mesmo mês, entre meses e de um dia só', () => {
  assert.equal(intervaloDeDias('2026-12-05', '2026-12-05'), 'sáb, 5 de dez');
  assert.equal(intervaloDeDias('2026-12-05', '2026-12-07'), 'sáb, 5 a seg, 7 de dez');
  assert.equal(intervaloDeDias('2026-12-30', '2027-01-01'), 'qua, 30 de dez a sex, 1 de jan');
});

test('textos: quando sincronizou', () => {
  assert.equal(quandoSincronizou(new Date(2026, 11, 3, 14, 29, 40), AGORA), 'agora há pouco');
  assert.equal(quandoSincronizou(new Date(2026, 11, 3, 9, 5), AGORA), 'hoje às 09:05');
  assert.equal(quandoSincronizou(new Date(2026, 11, 2, 22, 0), AGORA), 'ontem às 22:00');
  assert.equal(quandoSincronizou(new Date(2026, 10, 28, 7, 0), AGORA), '28/11 às 07:00');
});

test('textos: nomes, iniciais e maiúscula inicial', () => {
  assert.equal(primeiroNome('  Ana Paula Souza '), 'Ana');
  assert.equal(iniciais('Ana Paula Souza'), 'AS');
  assert.equal(iniciais('ana'), 'A');
  assert.equal(iniciais('  '), '?');
  assert.equal(iniciais('Élio da Costa'), 'ÉC', 'o acento fica');
  assert.equal(maiuscula('amanhã às 08:00'), 'Amanhã às 08:00');
  assert.equal(maiuscula(''), '');
});

test('textos: o tipo da ausência no meio da frase; um tipo desconhecido volta como veio', () => {
  assert.equal(tipoDeAusencia('ferias'), 'férias');
  assert.equal(tipoDeAusencia('indisponivel'), 'indisponível');
  assert.equal(maiuscula(tipoDeAusencia('ferias')), 'Férias');
  assert.equal(tipoDeAusencia('viagem'), 'viagem');
  // O que o objeto herda não é um tipo.
  assert.equal(tipoDeAusencia('constructor'), 'constructor');
});

test('textos: dias seguidos viram blocos, mesmo fora de ordem, repetidos e na virada do mês e do ano', () => {
  assert.deepEqual(agruparDias([]), []);
  assert.deepEqual(agruparDias(['2026-12-05']), [{ inicio: '2026-12-05', fim: '2026-12-05', dias: 1 }]);
  assert.deepEqual(agruparDias(['2026-12-03', '2026-12-02', '2026-12-04', '2026-12-08', '2026-12-02']), [
    { inicio: '2026-12-02', fim: '2026-12-04', dias: 3 },
    { inicio: '2026-12-08', fim: '2026-12-08', dias: 1 },
  ]);
  assert.deepEqual(agruparDias(['2027-01-03', '2026-12-31', '2027-01-01']), [
    { inicio: '2026-12-31', fim: '2027-01-01', dias: 2 },
    { inicio: '2027-01-03', fim: '2027-01-03', dias: 1 },
  ]);
  // Um dia de intervalo já separa os blocos.
  assert.equal(agruparDias(['2026-12-02', '2026-12-04']).length, 2);
});

test('textos: a frase do conflito concorda em número, no dia e na ausência', () => {
  assert.equal(fraseDoConflito(1), 'Você tem 1 dia de sobreaviso durante a sua ausência.');
  assert.equal(fraseDoConflito(2), 'Você tem 2 dias de sobreaviso durante as suas ausências.');
  assert.equal(fraseDoConflito(31), 'Você tem 31 dias de sobreaviso durante as suas ausências.');
});

test('textos: dias numa frase: os seguidos viram intervalo, e de três partes em diante o ponto e vírgula separa', () => {
  assert.equal(listarDias(['2026-12-04']), 'sex, 4 de dez');
  assert.equal(listarDias(['2026-12-04', '2026-12-05', '2026-12-06']), 'sex, 4 a dom, 6 de dez');
  assert.equal(listarDias(['2026-12-04', '2026-12-06']), 'sex, 4 de dez e dom, 6 de dez');
  assert.equal(listarDias(['2026-12-04', '2026-12-06', '2026-12-08']), 'sex, 4 de dez; dom, 6 de dez e ter, 8 de dez');
  assert.equal(listarDias(['2026-12-31', '2027-01-01', '2027-01-03']), 'qui, 31 de dez a sex, 1 de jan e dom, 3 de jan');
  // Como agruparDias: a ordem e os repetidos não mudam a frase.
  assert.equal(listarDias(['2026-12-06', '2026-12-04', '2026-12-06']), 'sex, 4 de dez e dom, 6 de dez');
  assert.equal(listarDias([]), '', 'sem dia, sem frase (e sem "undefined")');
});

test('textos: nomes numa frase, com vírgula e "e"', () => {
  assert.equal(listarNomes(['Carla']), 'Carla');
  assert.equal(listarNomes(['Bruno', 'Carla']), 'Bruno e Carla');
  assert.equal(listarNomes(['Ana', 'Bruno', 'Carla']), 'Ana, Bruno e Carla');
  assert.equal(listarNomes([]), '');
});

test('textos: quem falta aceitar a escala do mês concorda em número', () => {
  assert.equal(fraseDeQuemFalta(['Carla'], 'janeiro'), 'Falta Carla aceitar a escala de janeiro.');
  assert.equal(fraseDeQuemFalta(['Bruno', 'Carla'], 'janeiro'), 'Falta Bruno e Carla aceitarem a escala de janeiro.');
  assert.equal(fraseDeQuemFalta(['Ana', 'Bruno', 'Carla'], 'março'), 'Falta Ana, Bruno e Carla aceitarem a escala de março.');
});
