/**
 * Testes de app/js/ui/acesso.js: o acesso de uma licença (um convite emitido)
 * em cada equipe deste aparelho, para o painel de convites emitidos e o
 * formulário do convite (telas/conexao.js).
 *
 * Cada teste traz, no comentário, o controle negativo: a mutação do código que
 * o faz falhar.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  acessoDaEquipeExtra, acessoEscolhido, emissaoNaExtra, equipesDaLicenca, mesmoAcesso, mudancasDaLicenca, opcoesDaExtra,
  resumoDaLicenca, semMarcaDaExtra,
} from '../app/js/ui/acesso.js';

const convite = (extra = {}) => ({
  pessoa: null, nome: 'Ana', superAdmin: false, perms: ['montar', 'widget'], equipesExtras: [], criadoEm: 1,
  usadoPor: 'ap-ana', usadoEm: 2, revogado: false, revogadoEm: null, oculto: false, t: 2, por: 'x', ...extra,
});
const documento = (convites = {}, acessos = {}) => ({ convites, acessos });

/** Um contexto com as equipes dadas: {id, nome, permissoes, convites, acessos, conviteDoAparelho}. */
function ctxCom(equipes) {
  const todas = equipes.map(({ id, nome, permissoes = null, convites = {}, acessos = {}, conviteDoAparelho = 'meu' }) => ({
    id, nome, permissoes, somenteLeitura: false, conviteId: conviteDoAparelho,
    estado: { ligada: true, documento: documento(convites, acessos), conexao: { conviteId: conviteDoAparelho } },
  }));
  const porId = new Map(todas.map((entrada) => [entrada.id, entrada]));
  return {
    estado: { aparelho: { euTravado: false } },
    equipes: {
      ativa: todas[0],
      todas,
      ehSuperAdmin: false,
      porId: (id) => porId.get(id) ?? null,
      permissoes: (id) => porId.get(id)?.permissoes ?? null,
      ehSomenteLeitura: () => false,
    },
  };
}

// Controle negativo: listar também a equipe em que o convite não está (o editor ofereceria mudar o que não existe).
test('acesso: as equipes da licença são as deste aparelho em que o convite está, cada uma com o motivo de não poder mudar', () => {
  const ctx = ctxCom([
    { id: 'e1', nome: 'Eletrônica', convites: { c1: convite(), meu: convite() } },
    { id: 'e2', nome: 'Predial', permissoes: ['widget'], convites: { c1: convite({ nome: 'Ana (consulta)', perms: [] }) } },
    { id: 'e3', nome: 'Frota', convites: {} },
    { id: 'e4', nome: 'Manutenção', convites: { c1: convite() } },
  ]);
  // A Manutenção tem o convite numa cópia, mas não está ligada ao GitHub: não muda nada lá, e fica de fora.
  ctx.equipes.todas[3].estado.ligada = false;
  const equipes = equipesDaLicenca(ctx, 'c1');
  assert.deepEqual(equipes.map(({ id, nome, motivo }) => ({ id, nome, motivo })), [
    { id: 'e1', nome: 'Eletrônica', motivo: null },
    { id: 'e2', nome: 'Predial', motivo: 'Este aparelho não pode convidar nesta equipe, e por isso não muda o acesso dos convites dela.' },
  ]);
  assert.deepEqual(equipes[1].acesso, { somenteLeitura: true, perms: [], registrado: false });
  assert.ok(equipes[0].concediveis.includes('livre'));
  assert.deepEqual(equipesDaLicenca(ctx, 'meu')[0].motivo, 'Este é o convite deste aparelho. Para mudar o seu acesso, peça a quem convidou você.');
});

// Controle negativo: comparar as permissões pela ordem (a mesma lista em outra ordem viraria uma mudança e um
// carimbo à toa).
test('acesso: só as equipes cujo acesso muda entram na gravação', () => {
  const equipes = [
    { id: 'e1', acesso: { somenteLeitura: false, perms: ['montar', 'livre'], registrado: true } },
    { id: 'e2', acesso: { somenteLeitura: true, perms: [], registrado: false } },
    { id: 'e3', acesso: { somenteLeitura: false, perms: ['widget'], registrado: false } },
  ];
  const escolhas = {
    e1: { somenteLeitura: false, perms: ['livre', 'montar'] },
    e2: { somenteLeitura: false, perms: ['livre'] },
    e3: { somenteLeitura: false, perms: ['widget'] },
  };
  assert.deepEqual(mudancasDaLicenca(equipes, escolhas), [{ equipeId: 'e2', acesso: { somenteLeitura: false, perms: ['livre'] } }]);
  assert.deepEqual(mudancasDaLicenca(equipes, {}), [], 'sem escolha, nada muda');
  // Controle negativo: comparar as permissões não registradas como lista vazia (a licença de antes da 0.5.4 não
  // ficaria explícita com a escolha de nenhuma permissão).
  assert.deepEqual(mudancasDaLicenca([{ id: 'e4', acesso: { somenteLeitura: false, perms: null } }], { e4: { somenteLeitura: false, perms: [] } }),
    [{ equipeId: 'e4', acesso: { somenteLeitura: false, perms: [] } }], 'a licença sem permissões registradas passa a ser explícita');
});

// Controles negativos: dar à equipe extra o administrador que não se pode conceder lá, ou esquecer o do convite
// principal (a equipe extra perderia o que a entrada como consulta já dava).
test('acesso: o acesso de uma equipe extra no formulário do convite', () => {
  const todas = ['equipes', 'escala', 'feriados', 'pessoas', 'montar', 'livre', 'sincronia', 'convidar', 'widget', 'admin'];
  assert.deepEqual(acessoDaEquipeExtra('consulta', ['widget'], todas), { somenteLeitura: true, perms: [] });
  assert.deepEqual(acessoDaEquipeExtra('consulta', ['widget', 'admin'], todas), { somenteLeitura: true, perms: ['admin'] });
  assert.deepEqual(acessoDaEquipeExtra('consulta', ['admin'], ['widget']), { somenteLeitura: true, perms: [] }, 'o teto de lá manda');
  assert.deepEqual(acessoDaEquipeExtra('participa', ['montar'], todas), { somenteLeitura: false, perms: [] });
  assert.deepEqual(acessoDaEquipeExtra('livre', ['admin'], todas), { somenteLeitura: false, perms: ['livre', 'admin'] });
  assert.equal(acessoDaEquipeExtra('nenhum', [], todas), null);
});

// Controle negativo: resumir só a primeira equipe (as outras somem da linha do convite).
test('acesso: a linha do convite resume o acesso em cada equipe', () => {
  const ctx = ctxCom([
    { id: 'e1', nome: 'Eletrônica', convites: { c1: convite() }, acessos: { c1: { somenteLeitura: false, perms: ['montar', 'livre'], t: 3, por: 'x' } } },
    { id: 'e2', nome: 'Predial', convites: { c1: convite({ nome: 'Ana (consulta)', perms: [] }) } },
  ]);
  assert.equal(resumoDaLicenca(ctx, 'c1'), 'Eletrônica: participa, com Montar escalas e Escala livre · Predial: só consulta');
  const uma = ctxCom([{ id: 'e1', nome: 'Eletrônica', convites: { c1: convite({ perms: [] }) } }]);
  assert.equal(resumoDaLicenca(uma, 'c1'), 'Participa, sem permissões a mais');
  const antiga = ctxCom([{ id: 'e1', nome: 'Eletrônica', convites: { c1: convite({ perms: null }) } }]);
  assert.equal(resumoDaLicenca(antiga, 'c1'), 'Permissões não registradas (convite anterior)');
  assert.equal(resumoDaLicenca(ctxCom([{ id: 'e1', nome: 'Eletrônica' }]), 'c1'), null, 'convite que não está em nenhuma equipe deste aparelho');
});

// Controle negativo: calcular o acesso da extra sem as permissões do principal (o resumo e o editor diriam "só
// consulta" a quem tem, lá, o Modo administrador que a entrada levou).
test('acesso: na equipe extra registrada antes da 0.6.0, o acesso de agora traz o administrador do principal', () => {
  const ctx = ctxCom([
    { id: 'e1', nome: 'Eletrônica', convites: { c1: convite({ perms: ['widget', 'admin'] }) } },
    { id: 'e2', nome: 'Predial', convites: { c1: convite({ nome: 'Ana (consulta)', perms: [] }) } },
  ]);
  assert.deepEqual(equipesDaLicenca(ctx, 'c1')[1].acesso, { somenteLeitura: true, perms: ['admin'], registrado: false });
  assert.equal(resumoDaLicenca(ctx, 'c1'),
    'Eletrônica: participa, com Widget na tela inicial e Modo administrador · Predial: só consulta, com Modo administrador');
});

// Controle negativo: deixar de fora as equipes extras em que este aparelho não registrou o convite (quem convidou sem
// editar a Predial não veria que o convidado a consulta); ou incluir a que este aparelho não tem mais (o nome antigo de
// uma equipe renomeada apareceria junto do novo).
test('acesso: a linha do convite traz as equipes extras que este aparelho não registrou', () => {
  const principal = convite({ perms: ['widget', 'admin'], equipesExtras: ['Predial', 'Frota'] });
  const ctx = ctxCom([
    { id: 'e1', nome: 'Eletrônica', convites: { c1: principal } },
    { id: 'e2', nome: 'Predial', permissoes: [] },
  ]);
  assert.equal(resumoDaLicenca(ctx, 'c1', principal),
    'Eletrônica: participa, com Widget na tela inicial e Modo administrador · Predial: só consulta, com Modo administrador');
  assert.equal(resumoDaLicenca(ctx, 'c1'), 'Participa, com Widget na tela inicial e Modo administrador', 'sem o registro, só as equipes daqui');
});

// Controles negativos: gravar o registro de acesso igual ao que o link dá (um carimbo à toa), deixar de gravá-lo quando
// a escolha difere, ou gravá-lo onde este aparelho não convida.
test('acesso: o que a emissão do convite grava numa equipe extra', () => {
  const ctx = ctxCom([
    { id: 'e1', nome: 'Eletrônica' },
    { id: 'e2', nome: 'Predial', permissoes: ['convidar', 'widget'] },
    { id: 'e3', nome: 'Frota', permissoes: ['widget'] },
  ]);
  assert.deepEqual(emissaoNaExtra(ctx, 'e1', 'consulta', ['widget', 'admin']), { perms: ['admin'], acesso: null },
    'a consulta com o administrador é o que o link já dá');
  assert.deepEqual(emissaoNaExtra(ctx, 'e1', 'livre', ['widget']), { perms: [], acesso: { somenteLeitura: false, perms: ['livre'] } });
  assert.deepEqual(emissaoNaExtra(ctx, 'e1', 'participa', ['admin']), { perms: ['admin'], acesso: { somenteLeitura: false, perms: ['admin'] } });
  assert.deepEqual(emissaoNaExtra(ctx, 'e2', 'consulta', ['admin']), { perms: ['admin'], acesso: { somenteLeitura: true, perms: [] } },
    'onde este aparelho não tem o administrador, o registro o tira');
  assert.deepEqual(emissaoNaExtra(ctx, 'e3', 'participa', ['widget']), { perms: [], acesso: null }, 'onde não convida, vale o link');
  assert.deepEqual(emissaoNaExtra(ctx, 'e2', 'livre', ['widget']), { perms: [], acesso: { somenteLeitura: false, perms: [] } },
    'a Escala livre que este aparelho não concede lá não entra (o formulário nem a oferece)');
});

// Controles negativos: oferecer Participa onde este aparelho não convida, ou a Escala livre onde ele não a tem; ou deixar
// entrar, com o Modo administrador marcado, a equipe em que ele não o concede, mesmo podendo registrar o acesso lá (o
// link leva o administrador, e o registro que o tiraria só chega depois, se a sincronia de quem convidou der certo).
test('acesso: o que o formulário do convite oferece em cada equipe extra, e por que não', () => {
  const ctx = ctxCom([
    { id: 'e1', nome: 'Eletrônica' },
    { id: 'e2', nome: 'Predial', permissoes: ['convidar', 'widget'] },
    { id: 'e3', nome: 'Frota', permissoes: ['widget'] },
  ]);
  const soConsulta = 'Este aparelho não convida nesta equipe: nela, o convite dá só consulta.';
  assert.deepEqual(opcoesDaExtra(ctx, 'e1', ['widget', 'admin']), { fora: null, participa: null, livre: null });
  const fora = 'Com o Modo administrador marcado, esta equipe fica de fora: o convite o levaria a ela, e este aparelho não pode concedê-lo lá. Para incluí-la, desmarque o Modo administrador.';
  assert.deepEqual(opcoesDaExtra(ctx, 'e2', ['widget']),
    { fora: null, participa: null, livre: 'Este aparelho não tem a Escala livre nesta equipe para conceder.' });
  assert.equal(opcoesDaExtra(ctx, 'e2', ['widget', 'admin']).fora, fora, 'convida lá, mas não concede o administrador');
  assert.deepEqual(opcoesDaExtra(ctx, 'e3', ['widget']), { fora: null, participa: soConsulta, livre: soConsulta });
  assert.equal(opcoesDaExtra(ctx, 'e3', ['widget', 'admin']).fora, fora);
});

// Controles negativos: deixar na consulta as permissões de editar (o resumo diria "só consulta, com Montar escalas",
// que lá não vale), ou gravar o que este aparelho não concede.
test('acesso: o acesso escolhido em Mudar acesso', () => {
  const todas = ['equipes', 'escala', 'feriados', 'pessoas', 'montar', 'livre', 'sincronia', 'convidar', 'widget', 'admin'];
  assert.deepEqual(acessoEscolhido('participa', ['admin', 'livre', 'widget'], todas), { somenteLeitura: false, perms: ['livre', 'widget', 'admin'] });
  assert.deepEqual(acessoEscolhido('consulta', ['montar', 'livre', 'widget', 'admin', 'convidar', 'sincronia'], todas),
    { somenteLeitura: true, perms: ['sincronia', 'widget', 'admin'] });
  assert.deepEqual(acessoEscolhido('participa', ['admin', 'widget'], ['widget']), { somenteLeitura: false, perms: ['widget'] });
});

// Controle negativo: tirar a marca de qualquer parêntese (o nome "Ana (Predial)" perderia o fim).
test('acesso: o nome da licença sem a marca da equipe extra', () => {
  assert.equal(semMarcaDaExtra('Ana Lima (consulta)'), 'Ana Lima');
  assert.equal(semMarcaDaExtra('Ana Lima'), 'Ana Lima');
  assert.equal(semMarcaDaExtra('Ana (Predial)'), 'Ana (Predial)');
});

// Controles negativos: comparar as permissões pela ordem (a folha acusaria uma mudança que não houve), ou tomar as não
// registradas por uma lista vazia (a licença de antes da 0.5.4 que alguém tornou explícita noutro aparelho, sem
// nenhuma permissão, passaria por igual, e a folha a regravaria por cima).
test('acesso: o mesmo acesso, para a folha saber se ele mudou noutro aparelho', () => {
  assert.equal(mesmoAcesso({ somenteLeitura: false, perms: ['livre', 'admin'] }, { somenteLeitura: false, perms: ['admin', 'livre'] }), true);
  assert.equal(mesmoAcesso({ somenteLeitura: false, perms: ['livre'] }, { somenteLeitura: true, perms: ['livre'] }), false);
  assert.equal(mesmoAcesso({ somenteLeitura: false, perms: ['livre'] }, { somenteLeitura: false, perms: [] }), false);
  assert.equal(mesmoAcesso({ somenteLeitura: false, perms: null }, { somenteLeitura: false, perms: null }), true);
  assert.equal(mesmoAcesso({ somenteLeitura: false, perms: null }, { somenteLeitura: false, perms: [] }), false);
});
