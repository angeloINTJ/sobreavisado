/**
 * Testes de app/js/ui/vinculo.js: as outras equipes na tela. As regras do
 * plantão que cruza moram em dominio/vinculos.js (tests/vinculos.test.mjs);
 * aqui fica o que a tela monta com elas: as escalas de fora da equipe pedida,
 * os conflitos que a faixa mostra (sem repetir o cruzamento visto dos dois
 * lados), a frase da faixa, quem se traz de outra equipe e com quem se vincula
 * um cadastro.
 *
 * Cada teste traz, no comentário, o controle negativo: a mutação do código que
 * o faz falhar.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { documentoVazio, normalizarDocumento } from '../app/js/dominio/escala.js';
import {
  cadastrosParaVincular, conflitosParaAFaixa, escalasDeFora, frasesDosConflitosEntreEquipes, quemTrazerDeOutraEquipe,
} from '../app/js/ui/vinculo.js';

const DONO = 'angelo';
const REPO = 'sobreavisado-dados';
const ELETRONICA = `${DONO}/${REPO}/eletronica.json`;
const PREDIAL = `${DONO}/${REPO}/predial.json`;
const FROTA = `${DONO}/${REPO}/frota.json`;

/** Uma quarta-feira de março de 2027, longe de qualquer virada de mês. */
const D = '2027-03-10';

const pessoa = (nome, ordem = 0, extra = {}) => ({ nome, telefone: '', foto: null, ordem, removida: false, t: 1, por: 'x', ...extra });
const marca = (pessoaLa, ativo = true, nome = 'Predial') => ({ nome, pessoa: pessoaLa, ativo, t: 1, por: 'x' });

/** Uma escala com a hora da passagem, as pessoas, os dias ({dia: id}) e as marcas dadas. */
function escala({ hora = '08:00', pessoas = {}, dias = {}, vinculos = {} } = {}) {
  return normalizarDocumento({
    ...documentoVazio(),
    ajustes: { horaPassagem: hora, primeiroDia: 1, t: 1, por: 'x' },
    pessoas,
    dias: Object.fromEntries(Object.entries(dias).map(([dia, p]) => [dia, { p, t: 1, por: 'x' }])),
    vinculos,
  });
}

/**
 * Um contexto do app com as equipes dadas, na ordem da lista do aparelho, todas ligadas ao GitHub. As escalas de fora
 * de cada uma são as das outras, como equipes.escalasDeFora as dá.
 */
function ctxCom(equipes, { ativa = equipes[0].id, agora = new Date(2027, 2, 1, 12) } = {}) {
  const todas = equipes.map(({ id, nome, caminho, documento }) => ({
    id, nome, estado: { ligada: true, conexao: { dono: DONO, repo: REPO, caminho }, documento },
  }));
  const arquivo = (entrada) => `${DONO}/${REPO}/${entrada.estado.conexao.caminho}`;
  return {
    agora,
    estado: todas.find((entrada) => entrada.id === ativa).estado,
    equipes: {
      ativa: todas.find((entrada) => entrada.id === ativa),
      todas,
      escalasDeFora: (id) => todas.filter((entrada) => entrada.id !== id)
        .map((entrada) => ({ equipe: arquivo(entrada), nome: entrada.nome, documento: entrada.estado.documento })),
    },
  };
}

// Controle negativo: pedir a equipes.escalasDeFora sem o id (vem a da equipe ativa no lugar da que se pediu), ou
// devolver undefined sem equipes (a regra do domínio quebraria no `for`).
test('vínculo (tela): as escalas de fora são as da equipe pedida, a ativa por padrão, e sem equipes não há nenhuma', () => {
  const pedidas = [];
  const predial = { equipe: PREDIAL, nome: 'Predial', documento: null };
  const ctx = { equipes: { ativa: { id: 'e' }, escalasDeFora: (id) => { pedidas.push(id); return [predial]; } } };
  assert.deepEqual(escalasDeFora(ctx), [predial]);
  escalasDeFora(ctx, 'p');
  assert.deepEqual(pedidas, ['e', 'p']);
  assert.deepEqual(escalasDeFora({}), [], 'o aparelho sem equipes (um contexto de teste) não tem escala de fora');
});

// Controles negativos: juntar os conflitos só pela pessoa (o da Frota entra na frase da Predial), ou não juntar (uma
// frase por dia).
test('vínculo (tela): a frase do conflito diz quem, os dias das duas equipes e o que fazer, uma por pessoa e par de equipes', () => {
  const itens = [
    { quem: 'Ana Lima', equipes: ['Eletrônica', 'Predial'], arquivos: [ELETRONICA, PREDIAL], dias: [D, D] },
    { quem: 'Ana Lima', equipes: ['Eletrônica', 'Predial'], arquivos: [ELETRONICA, PREDIAL], dias: ['2027-03-11', D] },
    { quem: 'Ana Lima', equipes: ['Eletrônica', 'Frota'], arquivos: [ELETRONICA, FROTA], dias: ['2027-03-20', '2027-03-20'] },
  ];
  assert.deepEqual(frasesDosConflitosEntreEquipes(itens), [
    'Ana Lima está de sobreaviso em duas equipes em horários que se cruzam: na equipe Eletrônica em qua, 10 a qui, 11 de mar, '
      + 'e na equipe Predial em qua, 10 de mar. Passe ou troque um desses dias com um colega.',
    'Ana Lima está de sobreaviso em duas equipes em horários que se cruzam: na equipe Eletrônica em sáb, 20 de mar, '
      + 'e na equipe Frota em sáb, 20 de mar. Passe ou troque um desses dias com um colega.',
  ]);
  assert.deepEqual(frasesDosConflitosEntreEquipes([]), [], 'sem conflito, nenhuma frase');
});

// Controles negativos: tirar a conferência do cruzamento já visto (ele aparece duas vezes em Agora, uma de cada lado),
// ou não pôr as equipes na ordem da lista do aparelho (o lado da Predial diria "na equipe Predial ... e na equipe
// Eletrônica").
test('vínculo (tela): Agora mostra cada cruzamento uma vez, visto de qualquer lado; Mês, os da equipe ativa', () => {
  const eletronica = escala({ pessoas: { ana: pessoa('Ana Lima') }, dias: { [D]: 'ana', '2027-03-20': 'ana' } });
  const predial = escala({ hora: '18:00', pessoas: { ana: pessoa('Ana L.') }, dias: { [D]: 'ana' } });
  const equipes = [
    { id: 'e', nome: 'Eletrônica', caminho: 'eletronica.json', documento: eletronica },
    { id: 'p', nome: 'Predial', caminho: 'predial.json', documento: predial },
  ];
  const umaVez = [{ quem: 'Ana Lima', equipes: ['Eletrônica', 'Predial'], arquivos: [ELETRONICA, PREDIAL], dias: [D, D] }];
  assert.deepEqual(conflitosParaAFaixa(ctxCom(equipes), { todas: true }), umaVez,
    'o dia 10 das 18:00 da Predial cruza o dia 10 das 08:00 da Eletrônica, e o cruzamento aparece uma vez');
  assert.deepEqual(conflitosParaAFaixa(ctxCom(equipes, { ativa: 'p' })),
    [{ quem: 'Ana L.', equipes: ['Eletrônica', 'Predial'], arquivos: [ELETRONICA, PREDIAL], dias: [D, D] }],
    'Mês, na Predial, mostra o cruzamento dela, com as equipes na ordem da lista e a pessoa como a Predial a chama');
  assert.deepEqual(conflitosParaAFaixa(ctxCom([...equipes].reverse(), { ativa: 'e' })),
    [{ quem: 'Ana Lima', equipes: ['Predial', 'Eletrônica'], arquivos: [PREDIAL, ELETRONICA], dias: [D, D] }],
    'com a Predial primeiro na lista, ela vem primeiro na frase');
  assert.deepEqual(conflitosParaAFaixa({ agora: new Date(2027, 2, 1), estado: { documento: eletronica } }), [],
    'sem outras equipes, não há com quem cruzar');
});

// Controles negativos: comparar só o id (quem está aqui por uma marca, com outro id, aparece de novo), deixar de fora
// quem saiu daqui (ele volta com o cadastro de lá), ou oferecer quem saiu de lá.
test('vínculo (tela): de outra equipe se traz quem ainda não está aqui, nem pelo mesmo id nem por marca de um dos lados', () => {
  const predial = escala({
    pessoas: {
      bruno: pessoa('Bruno', 0), 'ana-p': pessoa('Ana P.', 1), 'carla-p': pessoa('Carla P.', 2), davi: pessoa('Davi', 3),
      eva: pessoa('Eva', 4), fabio: pessoa('Fábio', 5, { removida: true }),
    },
    vinculos: { [`carla-p/${ELETRONICA}`]: marca('carla', true, 'Eletrônica') },
  });
  const aqui = escala({
    pessoas: { bruno: pessoa('Bruno'), ana: pessoa('Ana', 1), carla: pessoa('Carla', 2), davi: pessoa('Davi', 3, { removida: true }) },
    vinculos: { [`ana/${PREDIAL}`]: marca('ana-p') },
  });
  const ofertas = quemTrazerDeOutraEquipe({ equipe: ELETRONICA, documento: aqui },
    [{ equipe: PREDIAL, nome: 'Predial', documento: predial }, { equipe: FROTA, nome: 'Frota', documento: null }]);
  assert.deepEqual(ofertas.map(({ equipe, nome, legivel, pessoas }) => ({ equipe, nome, legivel, pessoas: pessoas.map(({ id }) => id) })), [
    { equipe: PREDIAL, nome: 'Predial', legivel: true, pessoas: ['davi', 'eva'] },
    { equipe: FROTA, nome: 'Frota', legivel: false, pessoas: [] },
  ]);
  assert.equal(ofertas[0].pessoas[0].nome, 'Davi', 'cada pessoa vem com o cadastro de lá');
});

// Controles negativos: oferecer a equipe em que a pessoa já está (pela marca ou pelo mesmo id), ou alguém de lá que já
// é outra pessoa daqui.
test('vínculo (tela): vincular oferece as equipes lidas em que a pessoa não está, com quem lá ainda não é ninguém daqui', () => {
  const predial = escala({ pessoas: { 'ana-p': pessoa('Ana P.'), 'bruno-p': pessoa('Bruno P.', 1), carla: pessoa('Carla', 2) } });
  const frota = escala({ pessoas: { 'ana-f': pessoa('Ana F.') } });
  const aqui = escala({
    pessoas: { ana: pessoa('Ana'), bruno: pessoa('Bruno', 1), carla: pessoa('Carla', 2) },
    vinculos: { [`ana/${PREDIAL}`]: marca('ana-p') },
  });
  const escalas = [
    { equipe: PREDIAL, nome: 'Predial', documento: predial },
    { equipe: FROTA, nome: 'Frota', documento: frota },
    { equipe: `${DONO}/${REPO}/ti.json`, nome: 'TI', documento: null },
  ];
  const resumo = (ofertas) => ofertas.map(({ equipe, pessoas }) => [equipe, pessoas.map(({ id }) => id)]);
  const lado = { equipe: ELETRONICA, documento: aqui };
  assert.deepEqual(resumo(cadastrosParaVincular(lado, 'bruno', escalas)), [[PREDIAL, ['bruno-p']], [FROTA, ['ana-f']]],
    'Bruno: Ana P. já é a Ana daqui, Carla é a mesma pessoa pelo id, e a TI não foi lida');
  assert.deepEqual(resumo(cadastrosParaVincular(lado, 'ana', escalas)), [[FROTA, ['ana-f']]], 'Ana já está na Predial');
  assert.deepEqual(resumo(cadastrosParaVincular(lado, 'carla', escalas)), [[FROTA, ['ana-f']]], 'Carla já está na Predial pelo mesmo id');
});
