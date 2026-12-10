/**
 * Testes das regras de teto de permissões em convites (app/js/ui/permissoes.js).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PERMISSOES_DO_CONVITE } from '../app/js/dominio/convite.js';
import {
  DESCRICAO_DAS_PERMISSOES, adminPermitidoEmAlguma, equipesParaSuperAdmin, listarPermissoesDaEquipe, permissoesQuePodeConceder,
  exigeEdicao, podeCriarSuperAdmin, podeDarAcesso, podeEditarAcesso, podeGravarAcesso, podeVer, temPermissao,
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
      porId(id) {
        return mapa.get(id) ?? null;
      },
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

// ---------------------------------------------------------------- Escala livre e acessos editáveis (formato 8)

// Controle negativo: tirar `livre` de DESCRICAO_DAS_PERMISSOES (o formulário do convite não a oferece).
test('permissoes: a Escala livre é oferecida no convite, logo depois de Montar escalas, e dá Montar', () => {
  assert.deepEqual(DESCRICAO_DAS_PERMISSOES.map((perm) => perm.id), PERMISSOES_DO_CONVITE);
  assert.equal(DESCRICAO_DAS_PERMISSOES.find((perm) => perm.id === 'livre').rotulo, 'Escala livre');
  const ctx = criarCtx({ lista: [{ id: 'e1', nome: 'Eletrônica', somenteLeitura: false, permissoes: ['livre'] }] });
  assert.equal(temPermissao(ctx, 'livre'), true);
  assert.equal(temPermissao(ctx, 'montar'), true, 'quem publica sem aceite também monta');
  assert.equal(podeVer(ctx, 'montar'), true);
  const consulta = criarCtx({ lista: [{ id: 'e1', nome: 'Eletrônica', somenteLeitura: true, permissoes: ['livre'] }] });
  assert.equal(podeVer(consulta, 'livre'), false, 'consulta não publica');
  const semLivre = criarCtx({ lista: [{ id: 'e1', nome: 'Eletrônica', somenteLeitura: false, permissoes: ['montar'] }] });
  assert.equal(temPermissao(semLivre, 'livre'), false, 'montar não dá a Escala livre');
});

/** Um contexto com a equipe e1, o documento dela e o convite deste aparelho nela. */
function ctxComConvites({ permissoes = null, convites = {}, acessos = {}, conviteDoAparelho = 'meu', ehSuperAdmin = false } = {}) {
  const documento = { convites, acessos };
  return criarCtx({
    ehSuperAdmin,
    lista: [{ id: 'e1', nome: 'Eletrônica', somenteLeitura: false, permissoes, conviteId: conviteDoAparelho, estado: { documento, conexao: { conviteId: conviteDoAparelho } } }],
  });
}

const convite = (extra = {}) => ({ superAdmin: false, revogado: false, perms: ['widget'], ...extra });

// Controles negativos: tirar cada uma das recusas de podeEditarAcesso (o próprio convite, o Super administrador, o
// revogado, o atual fora do teto, o novo fora do teto, sem convidar): o caso dela passa a voltar null.
test('permissoes: quem pode mudar o acesso de um convite emitido, e por que não', () => {
  const pleno = ctxComConvites({ convites: { c1: convite(), meu: convite(), sup: convite({ superAdmin: true, perms: null }), rev: convite({ revogado: true }) } });
  assert.equal(podeEditarAcesso(pleno, 'e1', 'c1', { somenteLeitura: false, perms: ['montar', 'livre', 'admin'] }), null);
  assert.equal(podeEditarAcesso(pleno, 'e1', 'meu'), 'Este é o convite deste aparelho. Para mudar o seu acesso, peça a quem convidou você.');
  assert.equal(podeEditarAcesso(pleno, 'e1', 'sup'), 'O acesso de Super administrador não muda. Para mudar, revogue este convite e mande outro.');
  assert.equal(podeEditarAcesso(pleno, 'e1', 'rev'), 'Este convite foi revogado. Para dar acesso de novo, mande outro convite.');
  assert.equal(podeEditarAcesso(pleno, 'e1', 'nenhum'), 'Este convite não está nesta equipe.');

  const restrito = ctxComConvites({
    permissoes: ['montar', 'convidar', 'widget'],
    convites: { c1: convite(), c2: convite({ perms: ['widget', 'admin'] }), velho: convite({ perms: null }) },
    acessos: { c3: { somenteLeitura: false, perms: ['livre'], t: 1, por: 'x' } },
  });
  assert.equal(podeEditarAcesso(restrito, 'e1', 'c1', { somenteLeitura: false, perms: ['montar', 'widget'] }), null);
  assert.equal(podeEditarAcesso(restrito, 'e1', 'c1', { somenteLeitura: false, perms: ['livre', 'admin'] }),
    'Você não pode conceder Escala livre e Modo administrador.');
  assert.equal(podeEditarAcesso(restrito, 'e1', 'c2'), 'Este convite tem Modo administrador, que você não pode conceder.');
  assert.equal(podeEditarAcesso({ ...restrito, equipes: { ...restrito.equipes } }, 'e1', 'velho'),
    'Este convite tem permissões que não foram registradas. Só quem tem acesso total na equipe muda o acesso dele.');

  const semConvidar = ctxComConvites({ permissoes: ['montar', 'widget'], convites: { c1: convite() } });
  assert.equal(podeEditarAcesso(semConvidar, 'e1', 'c1'), 'Este aparelho não pode convidar nesta equipe, e por isso não muda o acesso dos convites dela.');
});

// Controle negativo: adminPermitidoEmAlguma devolvendo verdadeiro sem olhar as equipes (o modo nunca se desliga).
test('permissoes: o modo administrador só fica ligado se alguma equipe o permite', () => {
  const com = criarCtx({ lista: [{ id: 'e1', permissoes: ['widget'] }, { id: 'e2', permissoes: ['admin'] }] });
  const sem = criarCtx({ lista: [{ id: 'e1', permissoes: ['widget'] }, { id: 'e2', permissoes: [] }] });
  const local = criarCtx({ lista: [{ id: 'e1', permissoes: null }] });
  assert.equal(adminPermitidoEmAlguma(com), true);
  assert.equal(adminPermitidoEmAlguma(sem), false);
  assert.equal(adminPermitidoEmAlguma(local), true, 'a equipe sem convite é do próprio aparelho');
  assert.equal(adminPermitidoEmAlguma(criarCtx({ ehSuperAdmin: true, lista: [{ id: 'e1', permissoes: [] }] })), true);
});

// Controle negativo: o teto de quem convida sem a Escala livre dar Montar escalas (quem publica sem aceite não poderia
// conceder o que ele mesmo faz, e seria recusado ao mexer num acesso que tem as duas).
test('permissoes: quem tem a Escala livre concede também Montar escalas', () => {
  const ctx = ctxComConvites({
    permissoes: ['livre', 'convidar'],
    convites: { c1: convite({ perms: ['montar', 'livre'] }) },
  });
  assert.deepEqual(permissoesQuePodeConceder(ctx, 'e1'), ['montar', 'livre', 'convidar']);
  assert.equal(podeEditarAcesso(ctx, 'e1', 'c1', { somenteLeitura: false, perms: ['montar'] }), null);
});

// Controle negativo: podeGravarAcesso aceitando a falta do acesso novo (uma tela que esquecesse de passá-lo gravaria
// sem a conferência do teto).
test('permissoes: gravar um acesso exige o acesso novo, e confere o teto dele', () => {
  const ctx = ctxComConvites({ permissoes: ['montar', 'convidar', 'widget'], convites: { c1: convite() } });
  assert.throws(() => podeGravarAcesso(ctx, 'e1', 'c1'), TypeError);
  assert.equal(podeGravarAcesso(ctx, 'e1', 'c1', { somenteLeitura: false, perms: ['admin'] }), 'Você não pode conceder Modo administrador.');
  assert.equal(podeGravarAcesso(ctx, 'e1', 'c1', { somenteLeitura: true, perms: [] }), null);
});

// Controles negativos: tirar de podeDarAcesso a exigência de Convidar colegas na equipe, ou o teto (o convite emitido
// agora daria, numa equipe extra, o que quem convida não tem lá).
test('permissoes: dar um acesso ao emitir o convite pede Convidar colegas na equipe, e cabe no teto de lá', () => {
  const ctx = criarCtx({
    lista: [
      { id: 'e1', nome: 'Eletrônica', somenteLeitura: false, permissoes: null },
      { id: 'e2', nome: 'Predial', somenteLeitura: false, permissoes: ['montar', 'convidar'] },
      { id: 'e3', nome: 'Frota', somenteLeitura: false, permissoes: ['montar', 'widget'] },
    ],
  });
  assert.equal(podeDarAcesso(ctx, 'e1', { somenteLeitura: false, perms: ['livre', 'admin'] }), null);
  assert.equal(podeDarAcesso(ctx, 'e2', { somenteLeitura: false, perms: ['montar'] }), null);
  assert.equal(podeDarAcesso(ctx, 'e2', { somenteLeitura: false, perms: ['livre', 'admin'] }), 'Você não pode conceder Escala livre e Modo administrador.');
  assert.equal(podeDarAcesso(ctx, 'e3', { somenteLeitura: true, perms: [] }),
    'Este aparelho não pode convidar nesta equipe, e por isso não muda o acesso dos convites dela.');
});

// Controle negativo: conferir o teto contra o registro da equipe extra sem o Modo administrador que a entrada levou do
// principal (quem não tem o administrador lá mudaria o acesso de quem tem, e o tiraria).
test('permissoes: o acesso de agora de uma equipe extra tem o Modo administrador que o convite principal levou', () => {
  const equipe = (id, nome, permissoes, convites) => ({
    id, nome, somenteLeitura: false, permissoes, conviteId: 'meu', estado: { documento: { convites, acessos: {} }, conexao: { conviteId: 'meu' } },
  });
  const principal = { superAdmin: false, revogado: false, nome: 'Ana', perms: ['widget', 'admin'] };
  const extra = { superAdmin: false, revogado: false, nome: 'Ana (consulta)', perms: [] };
  const ctx = criarCtx({ lista: [equipe('e1', 'Eletrônica', null, { c1: principal }), equipe('e2', 'Predial', ['convidar', 'widget'], { c1: extra })] });
  assert.equal(podeEditarAcesso(ctx, 'e2', 'c1'), 'Este convite tem Modo administrador, que você não pode conceder.');
  const semAdmin = criarCtx({ lista: [equipe('e1', 'Eletrônica', null, { c1: { ...principal, perms: ['widget'] } }), equipe('e2', 'Predial', ['convidar', 'widget'], { c1: extra })] });
  assert.equal(podeEditarAcesso(semAdmin, 'e2', 'c1'), null);
});

// Controle negativo: tirar Escala livre de exigeEdicao (o editor deixaria a consulta com a Escala livre, que lá não vale).
test('permissoes: as permissões que só valem onde o aparelho edita', () => {
  assert.deepEqual(PERMISSOES_DO_CONVITE.filter(exigeEdicao), ['escala', 'feriados', 'pessoas', 'montar', 'livre', 'convidar']);
});
