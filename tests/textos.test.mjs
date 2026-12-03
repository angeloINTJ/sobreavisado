/**
 * Testes de app/js/dominio/textos.js: como datas, prazos e nomes aparecem na
 * tela, em português e em caixa de sentença (ANGULO.md §7).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  diaCurto, diaLongo, emQuantoTempo, iniciais, intervaloDeDias, maiuscula, primeiroNome, quandoMuda, quandoSincronizou,
  tituloDoMes,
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
