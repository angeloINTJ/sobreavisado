/**
 * Testes de app/js/dominio/identidades.js: quem usa o aparelho de cada convite
 * (a licença), que quem convida muda depois de emitido (formato 10), e a regra
 * que diz, a cada rodada, quem usa o aparelho do convidado em cada equipe da
 * licença e se ele fica travado.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MARCA_DA_EXTRA } from '../app/js/dominio/acessos.js';
import { normalizarDocumento } from '../app/js/dominio/escala.js';
import {
  definirIdentidade, ehPrincipalDaLicenca, euQueVale, identidadeDaLicenca, identidadeRegistrada,
} from '../app/js/dominio/identidades.js';

const C = { t: 300, por: 'eu' };

/** Congela o valor por dentro: uma gravação nele lança TypeError. */
function congelar(valor) {
  if (valor && typeof valor === 'object' && !Object.isFrozen(valor)) {
    Object.freeze(valor);
    Object.values(valor).forEach(congelar);
  }
  return valor;
}

/** Um registro de convite, como a emissão o grava. */
function convite(partes = {}) {
  return {
    pessoa: null, nome: 'Convite aberto', superAdmin: false, perms: ['widget'], equipesExtras: [], criadoEm: 1,
    usadoPor: null, usadoEm: null, revogado: false, revogadoEm: null, oculto: false, t: 1, por: 'a', ...partes,
  };
}

/** Uma escala com Ana e Bruno, os convites e as identidades dados. */
function escala({ convites = {}, identidades = {} } = {}) {
  return normalizarDocumento({
    formato: 10,
    pessoas: {
      ana: { nome: 'Ana', telefone: '', foto: null, ordem: 0, removida: false, t: 1, por: 'a' },
      bruno: { nome: 'Bruno', telefone: '', foto: null, ordem: 1, removida: false, t: 1, por: 'a' },
    },
    dias: {},
    convites,
    identidades,
  });
}

// Controles negativos: gravar sem comparar (carimbaria de novo o que não mudou), aceitar a pessoa e o ninguém juntos, ou
// uma pessoa que não é id; ou alterar o documento recebido.
test('identidades: definirIdentidade grava a pessoa, o ninguém ou qualquer pessoa, e carimba só quando muda', () => {
  const doc = congelar(escala({ convites: { c1: convite({ pessoa: 'ana', nome: 'Ana' }) } }));
  assert.equal(definirIdentidade(doc, 'c1', { pessoa: 'ana', ninguem: false }, C), doc,
    'sem registro, a identidade que o convite emitido já diz não grava nada');
  const comBruno = definirIdentidade(doc, 'c1', { pessoa: 'bruno', ninguem: false }, C);
  assert.deepEqual(comBruno.identidades, { c1: { pessoa: 'bruno', ninguem: false, t: 300, por: 'eu' } });
  assert.equal(comBruno.convites, doc.convites, 'o registro do convite não muda');
  assert.deepEqual(normalizarDocumento(comBruno).identidades, comBruno.identidades, 'o registro atravessa a normalização igual');
  congelar(comBruno);
  assert.equal(definirIdentidade(comBruno, 'c1', { pessoa: 'bruno', ninguem: false }, { t: 400, por: 'eu' }), comBruno,
    'a mesma identidade devolve o mesmo documento');
  const semPessoa = definirIdentidade(comBruno, 'c1', { pessoa: null, ninguem: true }, { t: 400, por: 'eu' });
  assert.deepEqual(semPessoa.identidades.c1, { pessoa: null, ninguem: true, t: 400, por: 'eu' });
  const qualquer = definirIdentidade(comBruno, 'c1', { pessoa: null, ninguem: false }, { t: 400, por: 'eu' });
  assert.deepEqual(qualquer.identidades.c1, { pessoa: null, ninguem: false, t: 400, por: 'eu' });
  for (const [conviteId, nova] of [
    ['constructor', { pessoa: 'ana', ninguem: false }],
    ['id ruim', { pessoa: 'ana', ninguem: false }],
    ['c1', { pessoa: 'ana', ninguem: true }],
    ['c1', { pessoa: 'a b', ninguem: false }],
    ['c1', { pessoa: 'constructor', ninguem: false }],
    ['c1', { pessoa: null, ninguem: 'sim' }],
    ['c1', { pessoa: undefined, ninguem: false }],
  ]) {
    assert.throws(() => definirIdentidade(doc, conviteId, nova, C), TypeError, `${conviteId} ${JSON.stringify(nova)}`);
  }
});

test('identidades: identidadeRegistrada lê o registro, e nada sem ele ou para um id que não é id', () => {
  const doc = escala({ identidades: { c1: { pessoa: null, ninguem: true, t: 2, por: 'a' } } });
  assert.deepEqual(identidadeRegistrada(doc, 'c1'), { pessoa: null, ninguem: true });
  assert.equal(identidadeRegistrada(doc, 'c2'), null);
  assert.equal(identidadeRegistrada(doc, 'constructor'), null);
  assert.equal(identidadeRegistrada({ ...doc, identidades: Object.create({ c9: { pessoa: 'ana', ninguem: false } }) }, 'c9'), null,
    'um registro herdado não conta');
});

// Controle negativo: o fallback que ignora o `ninguem` do registro do convite (o convite "Ninguém em especial" sem
// registro de identidade viraria qualquer pessoa).
test('identidades: a identidade de agora é a registrada; sem registro, a do convite emitido', () => {
  const doc = escala({
    convites: {
      pessoal: convite({ pessoa: 'ana', nome: 'Ana' }),
      semPessoa: convite({ nome: 'Ninguém em especial', ninguem: true }),
      aberto: convite(),
      superAdmin: convite({ nome: 'Super administrador', superAdmin: true, perms: null }),
      mudado: convite({ pessoa: 'ana', nome: 'Ana' }),
    },
    identidades: { mudado: { pessoa: 'bruno', ninguem: false, t: 5, por: 'b' } },
  });
  assert.deepEqual(identidadeDaLicenca(doc, 'pessoal'), { pessoa: 'ana', ninguem: false });
  assert.deepEqual(identidadeDaLicenca(doc, 'semPessoa'), { pessoa: null, ninguem: true });
  assert.deepEqual(identidadeDaLicenca(doc, 'aberto'), { pessoa: null, ninguem: false });
  assert.deepEqual(identidadeDaLicenca(doc, 'mudado'), { pessoa: 'bruno', ninguem: false }, 'o registro vence o da emissão');
  assert.equal(identidadeDaLicenca(doc, 'superAdmin'), null, 'o Super administrador não fica preso a ninguém');
  assert.equal(identidadeDaLicenca(doc, 'inexistente'), null);
});

// Controle negativo: tomar a extra por principal (a pessoa de lá não existe aqui).
test('identidades: a escala principal da licença é a do registro sem a marca de extra', () => {
  const principal = escala({ convites: { c1: convite({ pessoa: 'ana', nome: 'Ana' }) } });
  const extra = escala({ convites: { c1: convite({ nome: `Ana${MARCA_DA_EXTRA}`, perms: [] }) } });
  const superAdmin = escala({ convites: { c1: convite({ nome: 'Super administrador', superAdmin: true, perms: null }) } });
  assert.equal(ehPrincipalDaLicenca(principal, 'c1'), true);
  assert.equal(ehPrincipalDaLicenca(extra, 'c1'), false);
  assert.equal(ehPrincipalDaLicenca(superAdmin, 'c1'), false);
  assert.equal(ehPrincipalDaLicenca(principal, 'c2'), false);
});

const ANA = { pessoa: 'ana', ninguem: false };
const NINGUEM = { pessoa: null, ninguem: true };
const QUALQUER = { pessoa: null, ninguem: false };
const LIVRE_COM_BRUNO = { eu: 'bruno', travado: false };
const TRAVADO_EM_ANA = { eu: 'ana', travado: true };

/**
 * [caso, entrada, saída]. Cada um viola uma regra (as mutações no comentário de cada grupo).
 */
const CASOS = [
  // Sem regra (o Super administrador, a licença que este aparelho não lê): null. Mutação: devolver o destravado.
  ['sem identidade', { identidade: null, principal: true, atual: TRAVADO_EM_ANA }, null],
  // Ninguém: sem pessoa e travado em toda equipe, de consulta ou não. Mutação: destravar a extra que participa.
  ['ninguém, na principal', { identidade: NINGUEM, principal: true, pessoaAtiva: false, atual: LIVRE_COM_BRUNO }, { eu: null, travado: true }],
  ['ninguém, na extra que participa', { identidade: NINGUEM, principal: false, consulta: false, atual: LIVRE_COM_BRUNO }, { eu: null, travado: true }],
  ['ninguém, na extra de consulta', { identidade: NINGUEM, principal: false, consulta: true, atual: LIVRE_COM_BRUNO }, { eu: null, travado: true }],
  // A pessoa: na principal, travado nela; fora da escala, sem pessoa e travado. Mutação: destravar quando ela saiu.
  ['pessoa ativa, na principal', { identidade: ANA, principal: true, pessoaAtiva: true, atual: LIVRE_COM_BRUNO }, TRAVADO_EM_ANA],
  ['pessoa que saiu, na principal', { identidade: ANA, principal: true, pessoaAtiva: false, atual: TRAVADO_EM_ANA }, { eu: null, travado: true }],
  // Na extra: a pessoa que corresponde, travado; sem ela, sem pessoa e travado. Mutação: manter o eu de antes.
  ['pessoa, na extra com correspondente', { identidade: ANA, principal: false, correspondente: 'ana-predial', consulta: false, atual: LIVRE_COM_BRUNO },
    { eu: 'ana-predial', travado: true }],
  ['pessoa, na extra sem correspondente', { identidade: ANA, principal: false, correspondente: null, consulta: false, atual: LIVRE_COM_BRUNO },
    { eu: null, travado: true }],
  // Qualquer pessoa: destrava e mantém o eu de agora; na extra de consulta, sem pessoa e travado, como na entrada.
  // Mutação: zerar o eu ao destravar.
  ['qualquer pessoa, na principal travada', { identidade: QUALQUER, principal: true, atual: TRAVADO_EM_ANA }, { eu: 'ana', travado: false }],
  ['qualquer pessoa, na principal de consulta', { identidade: QUALQUER, principal: true, consulta: true, atual: LIVRE_COM_BRUNO }, LIVRE_COM_BRUNO],
  ['qualquer pessoa, na extra que participa', { identidade: QUALQUER, principal: false, consulta: false, atual: { eu: null, travado: true } },
    { eu: null, travado: false }],
  ['qualquer pessoa, na extra de consulta', { identidade: QUALQUER, principal: false, consulta: true, atual: LIVRE_COM_BRUNO },
    { eu: null, travado: true }],
];

for (const [caso, entrada, saida] of CASOS) {
  test(`identidades: euQueVale, ${caso}`, () => {
    assert.deepEqual(euQueVale(congelar({ pessoaAtiva: false, correspondente: null, consulta: false, ...entrada })), saida);
  });
}
