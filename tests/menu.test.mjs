/**
 * Testes de app/js/ui/menu.js: visibilidade do seletor de equipes no topo.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { rotaUsaSeletorDeEquipe } from '../app/js/ui/menu.js';

const DUAS = { todas: [{ id: 'a' }, { id: 'b' }], ehSuperAdmin: false };
const DUAS_SUPER = { todas: [{ id: 'a' }, { id: 'b' }], ehSuperAdmin: true };
const UMA = { todas: [{ id: 'a' }], ehSuperAdmin: false };
const ZERO = { todas: [], ehSuperAdmin: false };

test('menu: seletor de equipes só aparece quando há mais de uma equipe', () => {
  assert.equal(rotaUsaSeletorDeEquipe(['mes'], null), false);
  assert.equal(rotaUsaSeletorDeEquipe(['mes'], ZERO), false);
  assert.equal(rotaUsaSeletorDeEquipe(['mes'], UMA), false);
});

test('menu: oculta seletor de equipes em telas globais ou presas a um registro', () => {
  for (const seg of [
    [],
    ['pedido', 'p1'],
    ['pessoas', 'ana'],
    ['ausencias', 'a1'],
    ['entrar'],
    ['ajustes', 'equipes'],
    ['ajustes', 'app'],
    ['ajustes', 'licenca'],
    ['ajustes', 'inexistente'],
  ]) {
    assert.equal(rotaUsaSeletorDeEquipe(seg, DUAS), false, seg.join('/'));
  }
  assert.equal(rotaUsaSeletorDeEquipe(['ajustes', 'permissoes'], DUAS_SUPER), false);
});

test('menu: mostra seletor de equipes em telas que atuam sobre a equipe ativa', () => {
  for (const seg of [
    ['mes'],
    ['mes', '2026-12'],
    ['montar'],
    ['modelo'],
    ['proposta', '2026-12'],
    ['passar'],
    ['pedidos'],
    ['pessoas'],
    ['pessoas', 'nova'],
    ['ausencias'],
    ['ausencias', 'nova'],
    ['conectar'],
    ['convite'],
    ['ajustes'],
    ['ajustes', 'aparelho'],
    ['ajustes', 'escala'],
    ['ajustes', 'feriados'],
    ['ajustes', 'exportar'],
    ['ajustes', 'sincronia'],
    ['ajustes', 'permissoes'],
  ]) {
    assert.equal(rotaUsaSeletorDeEquipe(seg, DUAS), true, seg.join('/'));
  }
});
