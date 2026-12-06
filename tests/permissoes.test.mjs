/**
 * Testes das regras de teto de permissões em convites (app/js/ui/permissoes.js).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PERMISSOES_DO_CONVITE } from '../app/js/dominio/convite.js';
import {
  equipesParaSuperAdmin, permissoesQuePodeConceder, podeCriarSuperAdmin,
} from '../app/js/ui/permissoes.js';

function criarCtx({ ativaId = 'e1', lista = [] } = {}) {
  const mapa = new Map(lista.map((e) => [e.id, e]));
  const ativa = mapa.get(ativaId) ?? lista[0];
  return {
    equipes: {
      ativa,
      todas: lista,
      permissoes(id = ativa?.id) {
        return mapa.get(id)?.permissoes ?? null;
      },
      ehSomenteLeitura(id = ativa?.id) {
        return mapa.get(id)?.somenteLeitura === true;
      },
    },
  };
}

test('permissoes: acesso irrestrito concede todas e só inclui equipes editáveis no Super admin', () => {
  const ctx = criarCtx({
    ativaId: 'eletronica',
    lista: [
      { id: 'eletronica', nome: 'Eletrônica', somenteLeitura: false, permissoes: null, estado: { ligada: true } },
      { id: 'predial', nome: 'Predial', somenteLeitura: false, permissoes: null, estado: { ligada: true } },
      { id: 'frota', nome: 'Frota', somenteLeitura: true, permissoes: null, estado: { ligada: true } },
      { id: 'offline', nome: 'Offline', somenteLeitura: false, permissoes: null, estado: { ligada: false } },
    ],
  });

  assert.deepEqual(permissoesQuePodeConceder(ctx), PERMISSOES_DO_CONVITE);
  assert.equal(podeCriarSuperAdmin(ctx), true);
  assert.deepEqual(equipesParaSuperAdmin(ctx).map((e) => e.id), ['predial']);
});

test('permissoes: quem convida com perfil restrito só pode conceder as próprias permissões e não cria Super admin', () => {
  const ctx = criarCtx({
    ativaId: 'eletronica',
    lista: [
      { id: 'eletronica', nome: 'Eletrônica', somenteLeitura: false, permissoes: ['escala', 'convidar', 'widget'], estado: { ligada: true } },
      { id: 'predial', nome: 'Predial', somenteLeitura: false, permissoes: null, estado: { ligada: true } },
    ],
  });

  assert.deepEqual(permissoesQuePodeConceder(ctx), ['escala', 'convidar', 'widget']);
  assert.equal(podeCriarSuperAdmin(ctx), false);
});

test('permissoes: sem permissão de convidar não concede nenhuma permissão e não cria Super admin', () => {
  const ctx = criarCtx({
    ativaId: 'eletronica',
    lista: [
      { id: 'eletronica', nome: 'Eletrônica', somenteLeitura: false, permissoes: ['widget', 'escala'], estado: { ligada: true } },
    ],
  });

  assert.deepEqual(permissoesQuePodeConceder(ctx), []);
  assert.equal(podeCriarSuperAdmin(ctx), false);
});
