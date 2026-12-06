/**
 * Testes das regras de teto de permissões em convites (app/js/ui/permissoes.js).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PERMISSOES_DO_CONVITE } from '../app/js/dominio/convite.js';
import {
  equipesParaSuperAdmin, listarPermissoesDaEquipe, permissoesQuePodeConceder, podeCriarSuperAdmin,
} from '../app/js/ui/permissoes.js';

function criarCtx({ ativaId = 'e1', lista = [], euTravado = false, ehSuperAdmin = false } = {}) {
  const mapa = new Map(lista.map((e) => [e.id, e]));
  const ativa = mapa.get(ativaId) ?? lista[0];
  return {
    estado: { aparelho: { euTravado } },
    equipes: {
      ativa,
      todas: lista,
      ehSuperAdmin,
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

test('listarPermissoesDaEquipe reflete acesso irrestrito, somente leitura e restrito com trava', () => {
  const irrestrito = criarCtx({
    ativaId: 'eletronica',
    lista: [{ id: 'eletronica', nome: 'Eletrônica', somenteLeitura: false, permissoes: null }],
  });
  assert.equal(listarPermissoesDaEquipe(irrestrito).every((p) => p.habilitada), true);

  const leitura = criarCtx({
    ativaId: 'predial',
    lista: [{ id: 'predial', nome: 'Predial', somenteLeitura: true, permissoes: [] }],
  });
  const habilitadasLeitura = listarPermissoesDaEquipe(leitura).filter((p) => p.habilitada).map((p) => p.id);
  assert.deepEqual(habilitadasLeitura, ['ver_agora', 'ver_escala']);

  const restrito = criarCtx({
    ativaId: 'eletronica',
    euTravado: true,
    lista: [{ id: 'eletronica', nome: 'Eletrônica', somenteLeitura: false, permissoes: ['widget'] }],
  });
  const habilitadasRestrito = listarPermissoesDaEquipe(restrito).filter((p) => p.habilitada).map((p) => p.id);
  assert.deepEqual(habilitadasRestrito, ['ver_agora', 'ver_escala', 'trocas', 'ausencias', 'aceitar_propostas', 'widget']);

  const superCtx = criarCtx({
    ativaId: 'predial',
    euTravado: true,
    ehSuperAdmin: true,
    lista: [
      { id: 'eletronica', nome: 'Eletrônica', somenteLeitura: false, permissoes: ['widget'] },
      { id: 'predial', nome: 'Predial', somenteLeitura: true, permissoes: [] },
    ],
  });
  assert.equal(listarPermissoesDaEquipe(superCtx, 'predial').every((p) => p.habilitada), true);
  assert.equal(podeCriarSuperAdmin(superCtx), true);
  assert.deepEqual(permissoesQuePodeConceder(superCtx, 'predial'), PERMISSOES_DO_CONVITE);
});
