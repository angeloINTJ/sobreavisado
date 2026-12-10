/**
 * Testes de app/js/dominio/acessos.js: o acesso de cada convite numa equipe,
 * que quem convida muda depois de emitido (escala.js, `acessos`, formato 8).
 *
 * O registro do documento manda quando existe; sem ele, vale o que o aparelho
 * guardou ao entrar pelo convite. Cada teste traz, no comentário, o controle
 * negativo: a mutação do código que o faz falhar.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  acessoDaLicenca, acessoEfetivo, acessoRegistrado, definirAcesso, permissoesDaExtra, permissoesDoPrincipal,
} from '../app/js/dominio/acessos.js';
import { documentoVazio, normalizarDocumento } from '../app/js/dominio/escala.js';

const CARIMBO = Object.freeze({ t: 7, por: 'cel-admin' });

/** Um documento com o acesso do convite c1 registrado. */
const comAcesso = (registro) => ({ ...documentoVazio(), acessos: { c1: { ...registro, t: 3, por: 'x' } } });

// Controle negativo: preferir o guardado ao registro (a mudança feita depois da emissão nunca chega).
test('acessos: o registro do documento manda; sem ele, ou sem convite, vale o guardado na entrada', () => {
  const guardado = { somenteLeitura: true, permissoes: ['widget'] };
  const documento = comAcesso({ somenteLeitura: false, perms: ['montar', 'livre'] });
  assert.deepEqual(acessoEfetivo(documento, 'c1', guardado), { somenteLeitura: false, permissoes: ['montar', 'livre'] });
  assert.deepEqual(acessoEfetivo(documento, 'c2', guardado), guardado, 'outro convite');
  assert.deepEqual(acessoEfetivo(documento, null, guardado), guardado, 'aparelho que não entrou por convite');
  assert.deepEqual(acessoEfetivo(documentoVazio(), 'c1', { somenteLeitura: false, permissoes: null }), { somenteLeitura: false, permissoes: null },
    'irrestrito continua irrestrito');
  assert.deepEqual(acessoRegistrado(documento, 'c1'), { somenteLeitura: false, perms: ['montar', 'livre'] });
  assert.equal(acessoRegistrado(documento, 'constructor'), null, 'um nome herdado não é convite');
});

// Controles negativos: carimbar o acesso que não mudou (venceria, na mesclagem, a mudança de outro aparelho), ou
// gravar as permissões fora da ordem de PERMISSOES_DO_CONVITE (a normalização da volta mudaria o registro).
test('acessos: definir grava em ordem, só quando muda, e o registro atravessa a normalização igual', () => {
  const definido = definirAcesso(documentoVazio(), 'c1', { somenteLeitura: false, perms: ['widget', 'livre', 'montar'] }, CARIMBO);
  assert.deepEqual(definido.acessos.c1, { somenteLeitura: false, perms: ['montar', 'livre', 'widget'], t: 7, por: 'cel-admin' });
  assert.deepEqual(normalizarDocumento(definido).acessos, definido.acessos);
  assert.equal(definirAcesso(definido, 'c1', { somenteLeitura: false, perms: ['livre', 'montar', 'widget'] }, { t: 9, por: 'y' }), definido);
  const consulta = definirAcesso(definido, 'c1', { somenteLeitura: true, perms: [] }, { t: 9, por: 'y' });
  assert.deepEqual(consulta.acessos.c1, { somenteLeitura: true, perms: [], t: 9, por: 'y' });
  assert.equal(definido.acessos.c1.somenteLeitura, false, 'não altera o documento recebido');
});

// Controle negativo: aceitar uma permissão desconhecida (a normalização tiraria o registro inteiro na leitura seguinte).
test('acessos: definir recusa id ruim, permissão desconhecida e somenteLeitura que não é booleano', () => {
  assert.throws(() => definirAcesso(documentoVazio(), 'constructor', { somenteLeitura: false, perms: [] }, CARIMBO), TypeError);
  assert.throws(() => definirAcesso(documentoVazio(), 'c1', { somenteLeitura: false, perms: ['pilotar'] }, CARIMBO), TypeError);
  assert.throws(() => definirAcesso(documentoVazio(), 'c1', { somenteLeitura: 'não', perms: [] }, CARIMBO), TypeError);
  assert.throws(() => definirAcesso(documentoVazio(), 'c1', { somenteLeitura: false }, CARIMBO), TypeError);
});

// ---------------------------------------------------------------- o acesso de agora de uma licença

/** O registro de um convite emitido, como registrarConvite o deixa. */
const registro = (extra = {}) => ({
  pessoa: null, nome: 'Ana', superAdmin: false, perms: ['montar', 'widget'], equipesExtras: [], criadoEm: 1,
  usadoPor: 'ap-ana', usadoEm: 2, revogado: false, revogadoEm: null, oculto: false, t: 2, por: 'x', ...extra,
});
const comConvites = (convites, acessos = {}) => ({ convites, acessos });

// Controles negativos: levar à equipe extra todas as permissões do principal (a consulta ganharia Montar escalas), ou
// nenhuma (o Modo administrador que a entrada sempre levou sumiria).
test('acessos: a equipe extra do convite leva, do principal, só o Modo administrador', () => {
  assert.deepEqual(permissoesDaExtra(['widget', 'admin', 'montar']), ['admin']);
  assert.deepEqual(permissoesDaExtra(['widget']), []);
  assert.equal(permissoesDaExtra(null), null, 'o convite que não diz as permissões dá o acesso irrestrito');
  assert.equal(permissoesDaExtra(undefined), null);
});

// Controles negativos: ler o registro do convite mesmo havendo registro de acesso (a mudança feita depois não aparece);
// não reconhecer a equipe extra pela marca (o editor abriria a consulta como participa); ou esquecer o Modo
// administrador que a entrada levou do principal à extra (o resumo diria "só consulta" a quem tem o administrador lá).
test('acessos: o acesso de agora de uma licença é o registrado; sem registro, o que o link deu, e a extra é consulta', () => {
  const registrado = comConvites({ c1: registro() }, { c1: { somenteLeitura: false, perms: ['livre'], t: 3, por: 'x' } });
  assert.deepEqual(acessoDaLicenca(registrado, 'c1'), { somenteLeitura: false, perms: ['livre'], registrado: true });
  assert.deepEqual(acessoDaLicenca(comConvites({ c1: registro() }), 'c1'), { somenteLeitura: false, perms: ['montar', 'widget'], registrado: false });
  const extra = comConvites({ c1: registro({ nome: 'Ana (consulta)', perms: [] }) });
  assert.deepEqual(acessoDaLicenca(extra, 'c1'), { somenteLeitura: true, perms: [], registrado: false });
  assert.deepEqual(acessoDaLicenca(extra, 'c1', ['widget', 'admin']), { somenteLeitura: true, perms: ['admin'], registrado: false },
    'o administrador que a entrada levou, para a extra registrada antes da 0.6.0');
  assert.deepEqual(acessoDaLicenca(comConvites({ c1: registro({ nome: 'Ana (consulta)', perms: ['admin'] }) }), 'c1'),
    { somenteLeitura: true, perms: ['admin'], registrado: false }, 'desde a 0.6.0, a extra registra o que levou');
  assert.deepEqual(acessoDaLicenca(comConvites({ c1: registro({ nome: 'Ana (consulta)', perms: null }) }), 'c1'),
    { somenteLeitura: true, perms: null, registrado: false }, 'a extra de antes da 0.5.4');
  assert.deepEqual(acessoDaLicenca(comConvites({ c1: registro({ nome: 'Ana (consulta)', perms: ['montar'] }) }), 'c1'),
    { somenteLeitura: false, perms: ['montar'], registrado: false }, 'a marca com uma permissão de editar não é de extra');
  assert.deepEqual(acessoDaLicenca(comConvites({ c1: registro({ perms: null }) }), 'c1'), { somenteLeitura: false, perms: null, registrado: false });
  assert.equal(acessoDaLicenca(comConvites({ c1: registro({ superAdmin: true, perms: null }) }), 'c1'), null);
  assert.equal(acessoDaLicenca(comConvites({}), 'c1'), null);
});

// Controle negativo: tomar o primeiro registro como o do principal (o da extra, com a marca, daria as permissões dele).
test('acessos: as permissões do convite principal vêm do registro que não é de equipe extra', () => {
  const extra = comConvites({ c1: registro({ nome: 'Ana (consulta)', perms: [] }) });
  const principal = comConvites({ c1: registro({ perms: ['widget', 'admin'] }) });
  assert.deepEqual(permissoesDoPrincipal([extra, principal], 'c1'), ['widget', 'admin']);
  assert.equal(permissoesDoPrincipal([extra], 'c1'), null, 'o principal não está neste aparelho');
  assert.equal(permissoesDoPrincipal([comConvites({ c1: registro({ superAdmin: true, perms: null }) })], 'c1'), null);
  assert.equal(permissoesDoPrincipal([comConvites({ c1: registro({ perms: null }) })], 'c1'), null, 'o de antes da 0.5.4');
  assert.equal(permissoesDoPrincipal([null, undefined, comConvites({})], 'c1'), null);
});
