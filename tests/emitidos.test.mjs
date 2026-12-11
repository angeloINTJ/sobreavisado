/**
 * Testes de app/js/ui/emitidos.js: o que a lista "Convites emitidos" escreve
 * em cada item. Fechado, o item mostra só a descrição; sem ela, o título do
 * convite e a data em que foi criado, para dois convites iguais não ficarem
 * idênticos na lista.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dataHoraCurta } from '../app/js/dominio/textos.js';
import { ehId } from '../app/js/dominio/escala.js';
import {
  NINGUEM_EM_ESPECIAL, VALOR_DO_NINGUEM, decisaoDaDescricao, escolhaDaIdentidade, identidadeDaEscolha, resumoDoConvite,
  tituloDoConvite,
} from '../app/js/ui/emitidos.js';

const DOCUMENTO = Object.freeze({
  pessoas: Object.freeze({
    bruno: Object.freeze({ nome: 'Bruno Reis', telefone: '', foto: null, ordem: 0, removida: false, t: 1, por: 'a' }),
  }),
});

/** Um convite emitido, como convitesDoDocumento o devolve. */
function convite(partes = {}) {
  return Object.freeze({
    id: 'c1', pessoa: null, nome: 'Convite aberto', superAdmin: false, perms: [], equipesExtras: [], criadoEm: 1_000,
    usadoPor: null, usadoEm: null, revogado: false, revogadoEm: null, oculto: false, t: 1, por: 'a', ...partes,
  });
}

// Controle negativo: inverter a precedência (a pessoa antes do Super administrador).
test('emitidos: o título é Super administrador, a pessoa do convite ou o nome dele sem a marca da extra', () => {
  assert.equal(tituloDoConvite(DOCUMENTO, convite({ superAdmin: true, pessoa: 'bruno' })), 'Super administrador');
  assert.equal(tituloDoConvite(DOCUMENTO, convite({ pessoa: 'bruno', nome: 'Outro nome' })), 'Bruno Reis');
  assert.equal(tituloDoConvite(DOCUMENTO, convite({ nome: 'Ana Lima (consulta)' })), 'Ana Lima', 'a marca da extra sai');
  assert.equal(tituloDoConvite(DOCUMENTO, convite({ nome: '' })), 'Convite aberto');
  assert.equal(tituloDoConvite(DOCUMENTO, convite({ pessoa: 'fantasma' })), 'Pessoa desconhecida');
});

// Controles negativos: o resumo que usa sempre o título (a descrição não apareceria), ou o título sem a data (dois
// convites para a mesma pessoa ficariam idênticos na lista).
test('emitidos: fechado, o item mostra a descrição; sem ela, o título e a data em que o convite foi criado', () => {
  assert.equal(resumoDoConvite({ descricao: 'Celular novo do Bruno', titulo: 'Bruno Reis', criadoEm: 1_000 }), 'Celular novo do Bruno');
  const semDescricao = resumoDoConvite({ descricao: '', titulo: 'Bruno Reis', criadoEm: 1_000 });
  assert.equal(semDescricao, `Bruno Reis · ${dataHoraCurta(new Date(1_000))}`);
  const outro = resumoDoConvite({ descricao: '', titulo: 'Bruno Reis', criadoEm: 1_000 + 60 * 60 * 1000 });
  assert.notEqual(outro, semDescricao, 'dois convites da mesma pessoa, criados em horas diferentes, não ficam iguais');
  assert.ok(outro.startsWith('Bruno Reis · '));
});

// Controles negativos: comparar só com a equipe da lista (depois de uma falha no meio, a nova tentativa diria "nada
// mudou" e nunca gravaria na equipe que falhou), ou não olhar a descrição de quando a folha abriu (a que a sincronia
// trouxe de outro aparelho seria sobrescrita, calada).
test('emitidos: a folha grava onde falta, não grava o que já está, e não sobrescreve a descrição que mudou lá fora', () => {
  assert.equal(decisaoDaDescricao({ nova: 'A', deAbertura: 'A', agora: ['A', 'A'] }), 'igual', 'todas as escalas já têm o texto');
  assert.equal(decisaoDaDescricao({ nova: 'N', deAbertura: 'A', agora: ['A', 'A'] }), 'gravar', 'o texto novo');
  assert.equal(decisaoDaDescricao({ nova: 'N', deAbertura: 'N', agora: ['N', 'A'] }), 'gravar',
    'a equipe da lista já foi gravada e a outra falhou: a nova tentativa grava na que falta');
  assert.equal(decisaoDaDescricao({ nova: 'A', deAbertura: 'A', agora: ['B', 'B'] }), 'mudou',
    'a sincronia trouxe outra descrição com a folha aberta: salvar a desfaria');
  assert.equal(decisaoDaDescricao({ nova: 'B', deAbertura: 'A', agora: ['B', 'B'] }), 'igual',
    'quem digitou o mesmo texto que chegou não tem o que gravar');
  assert.equal(decisaoDaDescricao({ nova: '', deAbertura: 'A', agora: ['A'] }), 'gravar', 'apagar é gravar a lápide');
});

const PRINCIPAL = Object.freeze({
  pessoas: Object.freeze({
    bruno: Object.freeze({ nome: 'Bruno Reis', telefone: '', foto: null, ordem: 0, removida: false, t: 1, por: 'a' }),
    diego: Object.freeze({ nome: 'Diego Alves', telefone: '', foto: null, ordem: 1, removida: false, t: 1, por: 'a' }),
  }),
});

// Controles negativos: o título que fica no da emissão depois de a pessoa mudar, ou que lê o nome da pessoa na escala
// da lista (a extra), e não na principal, onde ela existe.
test('emitidos: o título segue quem usa o aparelho do convite agora, lido da escala principal', () => {
  const pessoal = convite({ pessoa: 'bruno' });
  assert.equal(tituloDoConvite(DOCUMENTO, pessoal, { identidade: { pessoa: 'diego', ninguem: false }, documento: PRINCIPAL }), 'Diego Alves');
  assert.equal(tituloDoConvite(DOCUMENTO, pessoal, { identidade: { pessoa: null, ninguem: true }, documento: PRINCIPAL }), NINGUEM_EM_ESPECIAL);
  assert.equal(tituloDoConvite(DOCUMENTO, pessoal, { identidade: { pessoa: null, ninguem: false }, documento: PRINCIPAL }), 'Convite aberto');
  const extra = convite({ nome: 'Bruno Reis (consulta)' });
  assert.equal(tituloDoConvite({ pessoas: {} }, extra, { identidade: { pessoa: 'diego', ninguem: false }, documento: PRINCIPAL }), 'Diego Alves',
    'na extra, o nome vem da principal');
  assert.equal(tituloDoConvite(DOCUMENTO, convite({ nome: 'Ninguém em especial', ninguem: true })), NINGUEM_EM_ESPECIAL, 'sem a principal, o registro');
  assert.equal(tituloDoConvite(DOCUMENTO, convite({ superAdmin: true }), { identidade: null, documento: PRINCIPAL }), 'Super administrador');
});

// Controles negativos: um valor de "ninguém" que pudesse ser o id de uma pessoa, ou a ida e a volta que perdem o ninguém.
test('emitidos: o seletor de quem usa o aparelho do convite vai e volta pela identidade', () => {
  assert.equal(ehId(VALOR_DO_NINGUEM), false, 'o valor do ninguém nunca é o id de uma pessoa');
  for (const identidade of [{ pessoa: 'bruno', ninguem: false }, { pessoa: null, ninguem: true }, { pessoa: null, ninguem: false }]) {
    assert.deepEqual(identidadeDaEscolha(escolhaDaIdentidade(identidade)), identidade, JSON.stringify(identidade));
  }
  assert.equal(escolhaDaIdentidade({ pessoa: null, ninguem: true }), VALOR_DO_NINGUEM);
  assert.equal(escolhaDaIdentidade({ pessoa: null, ninguem: false }), '');
  assert.deepEqual(identidadeDaEscolha(''), { pessoa: null, ninguem: false });
});
