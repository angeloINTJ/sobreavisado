/**
 * Testes de app/js/dominio/contatos.js: o número do WhatsApp de cada pessoa.
 *
 * A tela aceita o número como a pessoa digita ou como vem da agenda do
 * celular; o documento guarda só dígitos com o código do país, que é o que o
 * link https://wa.me/ pede. Sem código de país, vale o do Brasil (55).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatarTelefone, linkDoWhatsApp, numeroParaWhatsApp } from '../app/js/dominio/contatos.js';

test('contatos: normaliza os jeitos comuns de escrever um número', () => {
  const casos = [
    ['+55 (11) 99999-8888', '5511999998888'],
    ['(11) 99999-8888', '5511999998888'],
    ['11 3333-4444', '551133334444'],
    ['011 99999-8888', '5511999998888'],
    ['0055 11 99999-8888', '5511999998888'],
    ['5511999998888', '5511999998888'],
    ['551133334444', '551133334444'],
    ['+1 415 555 2671', '14155552671'],
  ];
  for (const [entrada, esperado] of casos) assert.equal(numeroParaWhatsApp(entrada), esperado, entrada);
});

test('contatos: recusa o que não é um número completo', () => {
  for (const ruim of ['99999-8888', '+55 11 9999', '', '   ', 'abc', null, undefined, '+1234567890123456']) {
    assert.equal(numeroParaWhatsApp(ruim), null, String(ruim));
  }
});

test('contatos: o código de país padrão pode ser outro', () => {
  assert.equal(numeroParaWhatsApp('(21) 98888-7777', '351'), '35121988887777');
  assert.equal(numeroParaWhatsApp('35121988887777', '351'), '35121988887777', 'já completo com o código de 3 dígitos');
});

test('contatos: o link do WhatsApp leva o número e, se houver, o texto', () => {
  assert.equal(linkDoWhatsApp('5511999998888'), 'https://wa.me/5511999998888');
  assert.equal(linkDoWhatsApp('5511999998888', 'Oi, Ana! Tudo bem?'), 'https://wa.me/5511999998888?text=Oi%2C%20Ana!%20Tudo%20bem%3F');
  assert.equal(linkDoWhatsApp(''), null);
  assert.equal(linkDoWhatsApp(null), null);
});

test('contatos: formata para leitura, com o DDD separado no Brasil', () => {
  assert.equal(formatarTelefone('5511999998888'), '+55 11 99999-8888');
  assert.equal(formatarTelefone('551133334444'), '+55 11 3333-4444');
  assert.equal(formatarTelefone('14155552671'), '+14155552671');
  assert.equal(formatarTelefone(''), '');
  assert.equal(formatarTelefone(null), '');
});

// Casos sugeridos na revisão da entrega do modelo local (2026-12-03): cada um
// mata um mutante que os casos acima deixavam vivo.
test('contatos: limites do formato internacional e do "00"', () => {
  assert.equal(numeroParaWhatsApp('00123456789'), null, '00 + 9 dígitos');
  assert.equal(numeroParaWhatsApp('001234567890123456'), null, '00 + 16 dígitos');
  assert.equal(numeroParaWhatsApp('  +1 415 555 2671 '), '14155552671');
  assert.equal(numeroParaWhatsApp('+123456789'), null, '+ e 9 dígitos');
  assert.equal(numeroParaWhatsApp('00 1 415 555 2671'), '14155552671');
  assert.equal(numeroParaWhatsApp('351 21 3333 4444', '351'), '3512133334444');
  assert.equal(linkDoWhatsApp('1234567890123456'), null, '16 dígitos');
});

test('contatos: marcas invisíveis da agenda do Android não escondem o "+"', () => {
  assert.equal(numeroParaWhatsApp('\u202A+1 415 555 2671\u202C'), '14155552671');
  assert.equal(numeroParaWhatsApp('\u202A+55 11 99999-8888\u202C'), '5511999998888');
});

test('contatos: tipos inesperados não quebram nada', () => {
  assert.equal(formatarTelefone(5511999998888), '');
  assert.equal(formatarTelefone({}), '');
  assert.equal(linkDoWhatsApp(5511999998888), null, 'número não é texto');
  assert.equal(numeroParaWhatsApp('11999998888', null), '5511999998888', 'código de país inválido vale o padrão');
  assert.match(linkDoWhatsApp('5511999998888', 'oi \uD800'), /^https:\/\/wa\.me\/5511999998888\?text=oi%20/, 'caractere partido não lança');
});
