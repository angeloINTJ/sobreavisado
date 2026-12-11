/**
 * Testes de app/js/dominio/convite.js e app/js/dominio/base64.js: o link
 * que leva a escala a outro aparelho.
 *
 * O convite carrega o repositório, o token e a chave no fragmento do link
 * (depois do #), que o navegador nunca manda ao servidor. Ele é uma senha:
 * os testes conferem que um convite incompleto, adulterado ou de uma versão
 * mais nova do app é recusado com uma frase que diz o que fazer.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { deBase64, deBase64Url, paraBase64, paraBase64Url } from '../app/js/dominio/base64.js';
import {
  PACOTE_ANDROID, PERMISSOES_DO_CONVITE, PERMISSOES_PADRAO, arquivoDaEquipe, criarConvite, lerArquivoDaEquipe, lerConvite,
  linkDoConvite, linkParaWidget,
  validarConexao,
} from '../app/js/dominio/convite.js';

const CHAVE = 'q83vEjRWeJq83vEjRWeJq83vEjRWeJq83vEjRWeJq80';
const DADOS = {
  dono: 'angeloINTJ',
  repo: 'sobreavisado-dados',
  caminho: 'escala.json',
  token: 'github_pat_11ABCDEFG0123456789_abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJ',
  chave: CHAVE,
  app: 'https://angelointj.github.io/sobreavisado/',
};

test('base64: ida e volta de bytes, nas duas variantes', () => {
  const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
  assert.deepEqual(deBase64(paraBase64(bytes)), bytes);
  assert.deepEqual(deBase64Url(paraBase64Url(bytes)), bytes);
  assert.equal(paraBase64Url(new Uint8Array([251, 255])), '-_8', 'sem + / nem =');
  assert.equal(paraBase64(new Uint8Array([251, 255])), '+/8=');
});

test('convite: ida e volta pelo link inteiro', () => {
  const link = linkDoConvite(DADOS);
  assert.match(link, /^https:\/\/angelointj\.github\.io\/sobreavisado\/#convite=[A-Za-z0-9_-]+$/);
  assert.deepEqual(lerConvite(link), DADOS);
});

test('convite: aceita só o código, e tolera espaços e quebras de linha', () => {
  const codigo = criarConvite(DADOS);
  assert.deepEqual(lerConvite(codigo), DADOS);
  assert.deepEqual(lerConvite(`  ${codigo.slice(0, 40)}\n${codigo.slice(40)}  `), DADOS);
});

test('convite: recusa o que não é convite, dizendo o que fazer', () => {
  for (const ruim of ['', 'https://exemplo.com/', 'oi', '#convite=', null]) {
    assert.throws(() => lerConvite(ruim), /convite/i, String(ruim));
  }
});

test('convite: recusa um convite adulterado ou incompleto', () => {
  const semToken = paraBase64Url(new TextEncoder().encode(JSON.stringify({ v: 1, ...DADOS, token: '' })));
  assert.throws(() => lerConvite(semToken), /incompleto/);
  const chaveCurta = paraBase64Url(new TextEncoder().encode(JSON.stringify({ v: 1, ...DADOS, chave: 'abc' })));
  assert.throws(() => lerConvite(chaveCurta), /incompleto/);
  const appHttp = paraBase64Url(new TextEncoder().encode(JSON.stringify({ v: 1, ...DADOS, app: 'http://exemplo.com/' })));
  assert.throws(() => lerConvite(appHttp), /incompleto/);
});

test('convite: o endereço do app aceita localhost para desenvolvimento', () => {
  const local = { ...DADOS, app: 'http://localhost:8080/' };
  assert.deepEqual(lerConvite(linkDoConvite(local)), local);
});

test('convite: versão mais nova pede para atualizar o app', () => {
  const futuro = paraBase64Url(new TextEncoder().encode(JSON.stringify({ ...DADOS, v: 99 })));
  assert.throws(() => lerConvite(futuro), /Atualize o app/);
});

test('convite: campos a mais no convite não passam adiante', () => {
  const comExtra = paraBase64Url(new TextEncoder().encode(JSON.stringify({ v: 1, ...DADOS, api: 'https://malicioso.example/' })));
  assert.deepEqual(lerConvite(comExtra), DADOS);
});

test('convite: criarConvite recusa dados que não formariam um convite válido', () => {
  assert.throws(() => criarConvite({ ...DADOS, repo: 'com espaço' }));
  assert.throws(() => criarConvite({ ...DADOS, caminho: '../fora.json' }));
});

test('convite: o link para o widget abre o app Android pelo esquema próprio', () => {
  const link = linkParaWidget(DADOS);
  assert.equal(link, `intent://convite/${criarConvite(DADOS)}#Intent;scheme=sobreavisado;package=${PACOTE_ANDROID};end`);
});

test('convite: validarConexao diz qual campo corrigir', () => {
  assert.deepEqual(validarConexao(DADOS), {});
  const erros = validarConexao({ dono: '', repo: 'a b', caminho: '/abs.json', token: 'senha123' });
  assert.deepEqual(Object.keys(erros).sort(), ['caminho', 'dono', 'repo', 'token']);
  assert.match(erros.token, /github_pat_/);
});

test('convite: caminho longo demais ou com milhares de pastas é recusado sem travar', () => {
  const longo = `${'a/'.repeat(127)}b`;
  assert.equal(longo.length, 255);
  assert.deepEqual(lerConvite(linkDoConvite({ ...DADOS, caminho: longo })).caminho, longo, '255 caracteres ainda valem');
  assert.throws(() => criarConvite({ ...DADOS, caminho: `${longo}c` }), undefined, '256 não');
  const milhares = paraBase64Url(new TextEncoder().encode(JSON.stringify({ v: 1, ...DADOS, caminho: `${'a/'.repeat(20_000)}b` })));
  assert.throws(() => lerConvite(milhares), /convite/);
  assert.throws(() => lerConvite('A'.repeat(8193)), /convite/, 'código acima de 8192 caracteres');
  assert.throws(() => criarConvite({ ...DADOS, caminho: 'a//b' }), undefined, 'pasta vazia no meio');
});

test('convite: convite pessoal leva pessoa, pessoaNome e equipe, e widget leva equipe mas omite dados pessoais', () => {
  const pessoal = { ...DADOS, pessoa: 'bruno', pessoaNome: 'Bruno Reis', equipe: 'Eletrônica' };
  const link = linkDoConvite(pessoal);
  assert.deepEqual(lerConvite(link), pessoal);

  const widget = linkParaWidget(pessoal);
  assert.equal(widget, linkParaWidget({ ...DADOS, equipe: 'Eletrônica' }), 'widget leva equipe sem pessoa');
  assert.equal(linkParaWidget(DADOS), `intent://convite/${criarConvite(DADOS)}#Intent;scheme=sobreavisado;package=${PACOTE_ANDROID};end`);

  for (const ruim of ['', 'com espaço', 'constructor', '__proto__']) {
    const lido = lerConvite(linkDoConvite({ ...DADOS, pessoa: ruim, pessoaNome: 'Ignorado', equipe: 'Predial' }));
    assert.deepEqual(lido, { ...DADOS, equipe: 'Predial' });
  }
});

test('convite: somenteLeitura e ver levam equipes extras válidas e widget preserva equipe e ver sem somenteLeitura', () => {
  const extra1 = {
    dono: DADOS.dono,
    repo: DADOS.repo,
    caminho: 'predial.json',
    token: DADOS.token,
    chave: CHAVE,
    equipe: 'Predial',
  };
  const extraDuplicada = { ...extra1, equipe: 'Duplicada' };
  const extraIgualPrincipal = { ...DADOS, equipe: 'Principal' };
  const extraInvalida = { ...extra1, caminho: '../fora.json' };
  const completo = {
    ...DADOS,
    equipe: 'Eletrônica',
    somenteLeitura: true,
    ver: [extra1, extraDuplicada, extraIgualPrincipal, extraInvalida],
  };
  const lido = lerConvite(linkDoConvite(completo));
  assert.deepEqual(lido, {
    ...DADOS,
    equipe: 'Eletrônica',
    somenteLeitura: true,
    ver: [extra1],
  });
  const widgetLido = lerConvite(linkParaWidget(completo).replace(/^intent:\/\/convite\/([^#]+)#.*$/, '$1'));
  assert.deepEqual(widgetLido, {
    ...DADOS,
    equipe: 'Eletrônica',
    ver: [extra1],
  });
});

test('convite: perms filtra desconhecidas, preserva lista vazia e não vai no widget', () => {
  assert.deepEqual(PERMISSOES_PADRAO, ['widget']);
  assert.ok(PERMISSOES_DO_CONVITE.includes('admin'));

  const restrito = { ...DADOS, perms: ['desconhecida', 'widget', 'escala', 'widget'] };
  const lido = lerConvite(linkDoConvite(restrito));
  assert.deepEqual(lido.perms, ['escala', 'widget']);
  assert.equal(linkParaWidget(restrito), linkParaWidget(DADOS));

  const vazio = lerConvite(linkDoConvite({ ...DADOS, perms: [] }));
  assert.deepEqual(vazio.perms, []);

  const legado = lerConvite(linkDoConvite(DADOS));
  assert.equal(Object.hasOwn(legado, 'perms'), false);
});

// Controle negativo: tirar `livre` de PERMISSOES_DO_CONVITE (o link perde a permissão na leitura) ou pô-la fora de
// ordem (a lista do link sai em outra ordem que a do documento).
test('convite: a Escala livre vai no link, logo depois de Montar escalas', () => {
  assert.deepEqual(PERMISSOES_DO_CONVITE, ['equipes', 'escala', 'feriados', 'pessoas', 'montar', 'livre', 'sincronia', 'convidar', 'widget', 'admin']);
  const lido = lerConvite(linkDoConvite({ ...DADOS, perms: ['widget', 'livre', 'montar'] }));
  assert.deepEqual(lido.perms, ['montar', 'livre', 'widget']);
});

test('convite: superAdmin omite trava de pessoa/perms/somenteLeitura, preserva ver e widget preserva equipes sem superAdmin', () => {
  const extra = {
    dono: DADOS.dono,
    repo: DADOS.repo,
    caminho: 'predial.json',
    token: DADOS.token,
    chave: CHAVE,
    equipe: 'Predial',
  };
  const link = linkDoConvite({
    ...DADOS,
    equipe: 'Eletrônica',
    superAdmin: true,
    pessoa: 'ana',
    pessoaNome: 'Ana Lima',
    somenteLeitura: true,
    perms: ['widget'],
    ver: [extra],
  });
  const lido = lerConvite(link);
  assert.deepEqual(lido, {
    ...DADOS,
    equipe: 'Eletrônica',
    superAdmin: true,
    ver: [extra],
  });
  const widgetLido = lerConvite(linkParaWidget(lido).replace(/^intent:\/\/convite\/([^#]+)#.*$/, '$1'));
  assert.deepEqual(widgetLido, {
    ...DADOS,
    equipe: 'Eletrônica',
    ver: [extra],
  });
});

test('convite: id válido é preservado no convite e no link do widget; id inválido é descartado', () => {
  const extra = {
    dono: DADOS.dono,
    repo: DADOS.repo,
    caminho: 'predial.json',
    token: DADOS.token,
    chave: CHAVE,
    equipe: 'Predial',
    id: 'conv-1',
  };
  const lido = lerConvite(linkDoConvite({ ...DADOS, id: 'conv-1', ver: [extra] }));
  assert.equal(lido.id, 'conv-1');
  assert.equal(lido.ver[0].id, 'conv-1');

  const widgetLido = lerConvite(linkParaWidget({ ...DADOS, conviteId: 'conv-1', ver: [{ ...extra, conviteId: 'conv-1' }] })
    .replace(/^intent:\/\/convite\/([^#]+)#.*$/, '$1'));
  assert.equal(widgetLido.id, 'conv-1');
  assert.equal(widgetLido.ver[0].id, 'conv-1');

  const invalido = lerConvite(linkDoConvite({ ...DADOS, id: 'constructor' }));
  assert.equal(Object.hasOwn(invalido, 'id'), false);
});

// Controle negativo: validar dono e repositório convertendo em texto (`DONO.test(dono ?? '')`, o código de antes): o
// número 123 e a lista ['ana'] passariam como dono, e um convite com eles valeria.
test('convite: dono e repositório que não são texto não formam uma conexão', () => {
  const base = { dono: 'angelo', repo: 'dados', caminho: 'escala.json', token: DADOS.token };
  for (const ruim of [123, true, ['angelo'], { toString: () => 'angelo' }]) {
    assert.ok(Object.hasOwn(validarConexao({ ...base, dono: ruim }), 'dono'), `dono ${JSON.stringify(ruim)}`);
    assert.ok(Object.hasOwn(validarConexao({ ...base, repo: ruim }), 'repo'), `repo ${JSON.stringify(ruim)}`);
  }
  assert.deepEqual(validarConexao(base), {});
});

// Controle negativo: guardar dono e repositório como vieram (a mesma equipe digitada com outra caixa em dois aparelhos
// viraria duas, e a conferência entre equipes não as juntaria).
test('convite: o arquivo da equipe tem dono e repositório em minúsculas, como o GitHub os trata', () => {
  assert.equal(arquivoDaEquipe({ dono: 'Angelo', repo: 'Sobreavisado-Dados', caminho: 'Equipes/Predial.json' }),
    'angelo/sobreavisado-dados/Equipes/Predial.json', 'o caminho do arquivo distingue a caixa no GitHub, e fica como está');
  assert.deepEqual(lerArquivoDaEquipe('angelo/sobreavisado-dados/Equipes/Predial.json'),
    { dono: 'angelo', repo: 'sobreavisado-dados', caminho: 'Equipes/Predial.json' });
  assert.equal(lerArquivoDaEquipe('Angelo/sobreavisado-dados/predial.json'), null, 'a forma com maiúsculas não é a da identidade');
});

/** A versão gravada no código do convite, lida direto do base64. */
function versaoDo(codigo) {
  return JSON.parse(new TextDecoder().decode(deBase64Url(codigo))).v;
}

// Controles negativos: o link "ninguém em especial" na versão 1 (o app 0.7.x o leria e entraria destravado), todo link
// na versão 2 (o widget, que lê só a 1, recusaria o "Configurar o widget"), ou o `ninguem` junto de uma pessoa.
test('convite: "ninguém em especial" vai no link da versão 2, e o resto continua na 1', () => {
  const semPessoa = { ...DADOS, ninguem: true, equipe: 'Eletrônica' };
  const codigo = criarConvite(semPessoa);
  assert.equal(versaoDo(codigo), 2, 'o app de antes recusa o convite e pede para atualizar, em vez de entrar destravado');
  assert.deepEqual(lerConvite(codigo), semPessoa);
  assert.equal(versaoDo(criarConvite(DADOS)), 1, 'o convite sem o ninguém continua na versão 1');
  assert.equal(versaoDo(criarConvite({ ...DADOS, pessoa: 'bruno', pessoaNome: 'Bruno Reis' })), 1);
  const comPessoa = lerConvite(linkDoConvite({ ...DADOS, pessoa: 'bruno', pessoaNome: 'Bruno Reis', ninguem: true }));
  assert.equal(comPessoa.pessoa, 'bruno');
  assert.equal(Object.hasOwn(comPessoa, 'ninguem'), false, 'com uma pessoa, o ninguém não vai');
  const comSuper = lerConvite(linkDoConvite({ ...DADOS, superAdmin: true, ninguem: true }));
  assert.equal(comSuper.superAdmin, true);
  assert.equal(Object.hasOwn(comSuper, 'ninguem'), false, 'o Super administrador não fica preso a ninguém');
  assert.equal(Object.hasOwn(lerConvite(linkDoConvite({ ...DADOS, ninguem: 'sim' })), 'ninguem'), false, 'só o true vale');
  const widget = linkParaWidget(semPessoa);
  assert.equal(widget, linkParaWidget({ ...DADOS, equipe: 'Eletrônica' }), 'o widget não leva o ninguém');
  assert.equal(versaoDo(widget.slice('intent://convite/'.length, widget.indexOf('#'))), 1, 'e fica na versão 1, a que o widget lê');
  const tres = paraBase64Url(new TextEncoder().encode(JSON.stringify({ v: 3, ...DADOS })));
  assert.throws(() => lerConvite(tres), /Atualize o app/, 'a versão 3 ainda é de um app mais novo');
});
