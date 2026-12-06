/**
 * Testes do portão do Ângulo (tools/check_angulo.mjs), por MUTAÇÃO: cada
 * teste devolve uma violação a um CSS ou JS limpo e espera exatamente um
 * achado. Um portão que passa com a regra quebrada não é portão
 * (ANGULO.md §13).
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { conferirCoresDeToken, conferirCss, conferirEmoji, conferirJs } from '../tools/check_angulo.mjs';
import { carimboEmDia, listarArquivos, PASTAS_FORA_DO_APP } from '../tools/carimbar_sw.mjs';

const LIMPO = `
/* um comentário com #fff e 5px não conta */
.cartao {
  padding: var(--espaco-4) calc(var(--espaco-2) + var(--espaco-1)); margin: 0 auto; gap: var(--espaco-1);
  padding-bottom: env(safe-area-inset-bottom); border: 1px solid var(--linha); margin-top: -1px;
  border-radius: var(--raio-cartao) var(--raio-cartao) 0 0; box-shadow: var(--sombra-flutuante);
  font: 600 18px/24px var(--font-display); letter-spacing: -0.005em; color: var(--tinta);
}`;

/** Acrescenta uma declaração ao CSS limpo e devolve os achados. */
function comMutacao(declaracao, opcoes) {
  return conferirCss('x.css', `${LIMPO}\n.mutacao { ${declaracao} }`, opcoes);
}

test('ângulo: o CSS de referência não tem achado', () => {
  assert.deepEqual(conferirCss('x.css', LIMPO), []);
});

const MUTACOES = [
  ['cor em hex', 'color: #1f6355;'],
  ['cor em rgb', 'background: rgba(0, 0, 0, 0.5);'],
  ['cor em hsl', 'border-color: hsl(10 20% 30%);'],
  ['gradiente', 'background: linear-gradient(var(--acento), var(--fundo));'],
  ['sombra em cartão', 'box-shadow: 0 1px 2px var(--linha);'],
  ['raio fora dos tokens', 'border-radius: 8px;'],
  ['raio misto', 'border-radius: var(--raio-cartao) 4px;'],
  ['padding fora da grade', 'padding: 10px;'],
  ['margin fora da grade', 'margin-top: 1rem;'],
  ['gap fora da grade', 'gap: var(--espaco-2) 6px;'],
  ['calc com valor fora da grade', 'padding-bottom: calc(var(--espaco-4) + 5px);'],
  ['tamanho de fonte fora da escala', 'font: 400 14px/20px var(--font-texto);'],
  ['entrelinha fora da escala', 'font: 400 16px/22px var(--font-texto);'],
  ['font-size solto', 'font-size: 16px;'],
  ['espaçamento de letra fora da escala', 'letter-spacing: 0.05em;'],
];

for (const [nome, declaracao] of MUTACOES) {
  test(`ângulo: acusa ${nome}`, () => {
    assert.equal(comMutacao(declaracao).length, 1, declaracao);
  });
}

test('ângulo: o achado diz o arquivo e a linha da declaração', () => {
  const [achado] = conferirCss('app/css/app.css', '.a { color: var(--tinta); }\n.b {\n  color: #000000;\n}');
  assert.match(achado, /^app\/css\/app\.css:3: color: #000000 -- /);
});

test('ângulo: acusa emoji, com ou sem seletor de apresentação, e poupa setas', () => {
  assert.equal(conferirEmoji('x.md', 'Feito ✅').length, 1);
  assert.equal(conferirEmoji('x.md', 'Atenção ⚠️ aqui').length, 1);
  assert.equal(conferirEmoji('x.md', 'Ideia \u{1F4A1}').length, 1);
  assert.deepEqual(conferirEmoji('x.md', 'rascunho → análise, 2 × 3, R$ 10 — feito'), []);
});

test('ângulo: acusa cor e HTML montado no JavaScript', () => {
  assert.deepEqual(conferirJs('x.js', "const a = h('p', {}, texto); el.textContent = '#/diario/123';"), []);
  assert.equal(conferirJs('x.js', "el.style.color = '#ff0000';").length, 1);
  assert.equal(conferirJs('x.js', 'el.style.color = `rgb(1, 2, 3)`;').length, 1);
  assert.equal(conferirJs('x.js', 'el.innerHTML = texto;').length, 1);
  assert.equal(conferirJs('x.js', "el.insertAdjacentHTML('beforeend', texto);").length, 1);
});

test('ângulo: cor de manifesto precisa ser um token', () => {
  const tokens = new Set(['#f6f6f4', '#1f6355']);
  assert.deepEqual(conferirCoresDeToken('m.json', '{"theme_color": "#F6F6F4"}', tokens), []);
  assert.equal(conferirCoresDeToken('m.json', '{"theme_color": "#ffffff"}', tokens).length, 1);
});

test('ângulo: cor do widget Android precisa ser um token', () => {
  const tokens = new Set(['#f6f6f4', '#1f6355']);
  const limpo = '<resources>\n  <color name="fundo">#f6f6f4</color>\n  <color name="acento">#1F6355</color>\n</resources>';
  assert.deepEqual(conferirCoresDeToken('colors.xml', limpo, tokens), []);
  const [achado, ...resto] = conferirCoresDeToken('colors.xml', limpo.replace('#1F6355', '#3366ff'), tokens);
  assert.equal(resto.length, 0);
  assert.match(achado, /^colors\.xml:3: #3366ff -- /);
});

test('service worker: o carimbo corresponde à pasta do app e cobre o que a página carrega', () => {
  assert.equal(carimboEmDia(), true, 'rode `node tools/carimbar_sw.mjs`');
  const arquivos = new Set(listarArquivos());
  assert.equal(arquivos.has('sw.js'), false, 'o service worker não guarda a si mesmo');

  // Tudo o que o index.html referencia está na lista do cache.
  const index = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  for (const [, caminho] of index.matchAll(/(?:src|href)="([^"#:]+)"/g)) {
    assert.ok(arquivos.has(caminho), `${caminho} fora do cache do service worker`);
  }
});

test('service worker: a página de prova (prova/) fica fora do app: fora do cache, e declarada ao sw.js para ele não responder', () => {
  // Mutação: tirar 'prova/' de PASTAS_FORA_DO_APP em tools/carimbar_sw.mjs.
  assert.ok(readdirSync(new URL('../app/prova/', import.meta.url)).length > 0, 'a pasta existe, e a exclusão não é vazia');
  assert.ok(PASTAS_FORA_DO_APP.includes('prova/'));
  assert.deepEqual(listarArquivos().filter((caminho) => caminho.startsWith('prova/')), [], 'nada de prova/ no cache');
  // O sw.js recebe a lista no carimbo; quem prova que ele não responde a navegação é tests/e2e/prova.e2e.mjs.
  const sw = readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8');
  assert.match(sw, /^const FORA_DO_APP = \["prova\/"\];$/m);
  assert.match(sw, /if \(foraDoApp\(url\.pathname\)\) return;/);
});

test('ângulo: aparencia.css passa no portão e rejeita hex fora dos tokens de destaque', () => {
  const aparencia = readFileSync('app/css/aparencia.css', 'utf8');
  assert.deepEqual(conferirCss('app/css/aparencia.css', aparencia, { aparencia: true }), []);
  const achados = conferirCss(
    'app/css/aparencia.css',
    `${aparencia}\n[data-acento="verde"] { --fundo: #123456; }`,
    { aparencia: true },
  );
  assert.equal(achados.length, 1);
  assert.match(achados[0], /cor/);
});

test('publicação: versão, autoria e licenças estão alinhadas', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const menu = readFileSync('app/js/ui/menu.js', 'utf8');
  const matchVersao = menu.match(/export const VERSAO = '([^']+)';/);
  assert.ok(matchVersao, 'menu.js exporta VERSAO');
  assert.equal(matchVersao[1], pkg.version, 'VERSAO em menu.js acompanha package.json');
  assert.equal(pkg.author, 'Ângelo Moisés Alves');
  assert.equal(pkg.license, 'MIT');

  const licenca = readFileSync('LICENSE', 'utf8');
  assert.match(licenca, /MIT License/);
  assert.match(licenca, /Ângelo Moisés Alves/);
  assert.ok(readFileSync('LICENSES/bricolage-grotesque-OFL-1.1.txt', 'utf8').includes('SIL OPEN FONT LICENSE'));
  assert.ok(readFileSync('LICENSES/lucide-ISC.txt', 'utf8').includes('ISC License'));
});
