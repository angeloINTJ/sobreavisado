/**
 * Testes das regras de teto de permissões em convites (app/js/ui/permissoes.js).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PERMISSOES_DO_CONVITE } from '../app/js/dominio/convite.js';
import {
  DESCRICAO_DAS_PERMISSOES, adminAtivo, adminPermitidoEmAlguma, equipesParaSuperAdmin, listarPermissoesDaEquipe,
  permissoesQuePodeConceder, exigeEdicao, podeCriarSuperAdmin, podeDarAcesso, podeEditarAcesso, podeEditarPessoa, podeEscolherUsuario,
  podeGravarAcesso, podeGravarPessoa, podeVer, temPermissao, travaDeQuemUsa,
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

/** Liga o modo administrador deste aparelho durante `fazer` (preferencias.js lê o localStorage, que o Node não tem). */
function comModoAdmin(fazer) {
  globalThis.localStorage = {
    getItem: (chave) => (chave === 'sobreavisado:admin' ? '1' : null), setItem() {}, removeItem() {},
  };
  try {
    fazer();
  } finally {
    delete globalThis.localStorage;
  }
}

// Controles negativos: o modo administrador de volta em podeEscolherUsuario (ele soltaria a trava do convite), ou ler a
// trava da equipe ativa quando a pergunta é sobre outra.
test('permissoes: o modo administrador não solta quem usa o aparelho travado pelo convite', () => {
  const equipe = (id, euTravado) => ({
    id, nome: id, somenteLeitura: false, permissoes: null, estado: { ligada: true, aparelho: { eu: null, euTravado } },
  });
  const travado = criarCtx({ ativaId: 'e1', lista: [equipe('e1', true), equipe('e2', false)], euTravado: true });
  comModoAdmin(() => {
    assert.equal(adminAtivo(travado), true, 'o modo administrador está ligado');
    assert.equal(podeEscolherUsuario(travado), false, 'travado, só o convite muda quem usa o aparelho');
    assert.equal(podeEscolherUsuario(travado, 'e2'), true, 'a trava é da equipe: a outra, destravada, escolhe');
    assert.equal(podeEscolherUsuario({ ...travado, equipes: { ...travado.equipes, ehSuperAdmin: true } }), true,
      'o Super administrador não fica preso');
  });
  assert.equal(podeEscolherUsuario(travado), false, 'sem o modo administrador, também não');
  assert.equal(podeEscolherUsuario(criarCtx({ lista: [equipe('e1', false)] })), true, 'destravado, escolhe');
  assert.equal(podeEscolherUsuario(criarCtx({ lista: [{ ...equipe('e1', false), estado: { ligada: true } }], euTravado: true })), false,
    'sem a trava na equipe, vale a do estado do contexto');
});

// Controles negativos: mudar a pessoa numa equipe extra (o id de lá é outro), deixar de fora as recusas do acesso (o
// próprio convite, o Super administrador, o revogado, o teto, sem convidar), ou gravar uma pessoa que saiu da escala.
test('permissoes: quem pode mudar a pessoa de um convite emitido, e por que não', () => {
  const pessoas = {
    ana: { nome: 'Ana', removida: false }, velho: { nome: 'Velho', removida: true },
  };
  const ctx = (permissoes, convites) => criarCtx({
    lista: [{
      id: 'e1', nome: 'Eletrônica', somenteLeitura: false, permissoes, conviteId: 'meu',
      estado: { documento: { convites, acessos: {}, pessoas }, conexao: { conviteId: 'meu' } },
    }],
  });
  const pleno = ctx(null, {
    c1: convite({ nome: 'Ana', pessoa: 'ana' }), meu: convite({ nome: 'Eu' }), extra: convite({ nome: 'Ana (consulta)', perms: [] }),
    sup: convite({ nome: 'Super administrador', superAdmin: true, perms: null }), rev: convite({ nome: 'Ana', revogado: true }),
  });
  assert.equal(podeEditarPessoa(pleno, 'e1', 'c1'), null);
  assert.equal(podeEditarPessoa(pleno, 'e1', 'extra'), 'A pessoa deste convite muda na equipe em que ele foi emitido.');
  assert.equal(podeEditarPessoa(pleno, 'e1', 'meu'), 'Este é o convite deste aparelho. Para mudar o seu acesso, peça a quem convidou você.');
  assert.equal(podeEditarPessoa(pleno, 'e1', 'sup'), 'O acesso de Super administrador não muda. Para mudar, revogue este convite e mande outro.');
  assert.equal(podeEditarPessoa(pleno, 'e1', 'rev'), 'Este convite foi revogado. Para dar acesso de novo, mande outro convite.');
  const restrito = ctx(['convidar', 'widget'], { c2: convite({ nome: 'Ana', perms: ['widget', 'admin'] }) });
  assert.equal(podeEditarPessoa(restrito, 'e1', 'c2'), 'Este convite tem Modo administrador, que você não pode conceder.',
    'quem não concede o que o convite tem não troca a pessoa dele');
  assert.equal(podeEditarPessoa(ctx(['widget'], { c1: convite({ nome: 'Ana' }) }), 'e1', 'c1'),
    'Este aparelho não pode convidar nesta equipe, e por isso não muda o acesso dos convites dela.');

  assert.equal(podeGravarPessoa(pleno, 'e1', 'c1', { pessoa: 'ana', ninguem: false }), null);
  assert.equal(podeGravarPessoa(pleno, 'e1', 'c1', { pessoa: null, ninguem: true }), null);
  assert.equal(podeGravarPessoa(pleno, 'e1', 'c1', { pessoa: null, ninguem: false }), null);
  assert.equal(podeGravarPessoa(pleno, 'e1', 'c1', { pessoa: 'velho', ninguem: false }), 'Esta pessoa saiu da escala. Escolha outra.');
  assert.equal(podeGravarPessoa(pleno, 'e1', 'c1', { pessoa: 'fantasma', ninguem: false }), 'Esta pessoa saiu da escala. Escolha outra.');
  assert.equal(podeGravarPessoa(pleno, 'e1', 'extra', { pessoa: 'ana', ninguem: false }), 'A pessoa deste convite muda na equipe em que ele foi emitido.');
  assert.throws(() => podeGravarPessoa(pleno, 'e1', 'c1'), TypeError);
});

/**
 * Um aparelho que entrou pela licença `lic`: a Eletrônica (e1) é a principal, com o registro sem a marca de extra, e a
 * Predial (e2) a extra. `quem` diz, por equipe, quem usa o aparelho ([eu, travado]); `principal` e `extra`, o que muda
 * no registro do convite de cada uma; `identidade`, o registro de quem usa o aparelho na principal (formato 10).
 */
function aparelhoDaLicenca({ quem = {}, principal = {}, extra = {}, identidade = null, consulta = false, semPrincipal = false } = {}) {
  const pessoas = { ana: { nome: 'Ana', removida: false }, velho: { nome: 'Velho', removida: true } };
  const equipe = (id, registro, somenteLeitura) => {
    const [eu, euTravado] = quem[id] ?? [null, false];
    return {
      id, nome: id, somenteLeitura, permissoes: null, conviteId: 'lic',
      estado: {
        ligada: true, conexao: { conviteId: 'lic' }, aparelho: { eu, euTravado },
        documento: {
          convites: { lic: registro }, acessos: {}, pessoas,
          identidades: identidade && id === 'e1' ? { lic: { ...identidade, t: 5, por: 'x' } } : {},
        },
      },
    };
  };
  const lista = [
    !semPrincipal && equipe('e1', convite({ nome: 'Ana', pessoa: null, ...principal }), false),
    equipe('e2', convite({ nome: 'Ana (consulta)', pessoa: null, perms: [], ...extra }), consulta),
  ].filter(Boolean);
  return criarCtx({ ativaId: lista[0].id, lista });
}

// Controles negativos: ler a trava de outra equipe, deixar o Super administrador preso, ler o "ninguém" só do registro
// da própria equipe (ele fica velho quando quem convidou muda a pessoa) ou só da principal (sem ela neste aparelho, o
// registro do uso é o que há), ou chamar de consulta a pessoa que não está na escala.
test('permissoes: por que quem usa o aparelho está travado, em cada equipe da licença', () => {
  assert.equal(travaDeQuemUsa(aparelhoDaLicenca()), null, 'sem trava');
  assert.equal(travaDeQuemUsa(aparelhoDaLicenca({ quem: { e1: ['ana', true] } })), 'pessoa');
  assert.equal(travaDeQuemUsa(aparelhoDaLicenca({ quem: { e2: ['ana', true] } }), 'e1'), null, 'a trava é a da equipe perguntada');
  const travadoSemPessoa = aparelhoDaLicenca({ quem: { e1: [null, true] }, principal: { ninguem: true } });
  assert.equal(travaDeQuemUsa(travadoSemPessoa), 'ninguem');
  assert.equal(travaDeQuemUsa({ ...travadoSemPessoa, equipes: { ...travadoSemPessoa.equipes, ehSuperAdmin: true } }), null,
    'o Super administrador não fica preso');

  const ninguemDepois = { quem: { e1: [null, true], e2: [null, true] }, identidade: { pessoa: null, ninguem: true } };
  assert.equal(travaDeQuemUsa(aparelhoDaLicenca(ninguemDepois), 'e1'), 'ninguem', 'o registro da principal diz ninguém');
  assert.equal(travaDeQuemUsa(aparelhoDaLicenca(ninguemDepois), 'e2'), 'ninguem', 'e vale na extra');

  const pessoaDepois = { quem: { e1: [null, true], e2: [null, true] }, extra: { ninguem: true }, identidade: { pessoa: 'velho', ninguem: false } };
  assert.equal(travaDeQuemUsa(aparelhoDaLicenca(pessoaDepois), 'e1'), 'fora', 'a pessoa do convite saiu da escala');
  assert.equal(travaDeQuemUsa(aparelhoDaLicenca(pessoaDepois), 'e2'), 'fora', 'o ninguém do uso, na extra, ficou velho');
  assert.equal(travaDeQuemUsa(aparelhoDaLicenca({ ...pessoaDepois, consulta: true }), 'e2'), 'fora', 'com pessoa, não é a consulta');

  const qualquer = { quem: { e2: [null, true] }, consulta: true };
  assert.equal(travaDeQuemUsa(aparelhoDaLicenca(qualquer), 'e2'), 'consulta', 'qualquer pessoa, na extra só de consulta');

  const soExtra = { quem: { e2: [null, true] }, semPrincipal: true };
  assert.equal(travaDeQuemUsa(aparelhoDaLicenca({ ...soExtra, extra: { ninguem: true } })), 'ninguem', 'sem a principal, o registro do uso');
  assert.equal(travaDeQuemUsa(aparelhoDaLicenca({ ...soExtra, consulta: true })), 'consulta');
  assert.equal(travaDeQuemUsa(aparelhoDaLicenca(soExtra)), 'fora');
});
