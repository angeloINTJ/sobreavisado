/**
 * Testes de app/js/ui/gesto.js: reconhecimento de deslize horizontal.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { decidirDeslize } from '../app/js/ui/gesto.js';

test('gesto: deslize horizontal claro devolve próximo ou anterior', () => {
  assert.equal(decidirDeslize({ dx: -64, dy: 4, dt: 300 }), 'proximo');
  assert.equal(decidirDeslize({ dx: 64, dy: -6, dt: 300 }), 'anterior');
});

test('gesto: flick rápido aceita distância menor a partir de 32 px', () => {
  assert.equal(decidirDeslize({ dx: -36, dy: 2, dt: 180 }), 'proximo');
  assert.equal(decidirDeslize({ dx: 32, dy: 0, dt: 250 }), 'anterior');
  assert.equal(decidirDeslize({ dx: -36, dy: 2, dt: 320 }), null, 'lento abaixo de 48 px não dispara');
});

test('gesto: movimento vertical, diagonal ambígua ou toque parado não dispara', () => {
  assert.equal(decidirDeslize({ dx: 0, dy: 0, dt: 100 }), null);
  assert.equal(decidirDeslize({ dx: 12, dy: -90, dt: 200 }), null);
  assert.equal(decidirDeslize({ dx: -50, dy: 45, dt: 200 }), null, 'diagonal sem predominância horizontal');
});
