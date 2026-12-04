#!/usr/bin/env node
/**
 * carimbar_sw.mjs — escreve em app/sw.js a lista de arquivos do app e a
 * versão do conjunto.
 *
 * POR QUE EXISTE
 * --------------
 * O service worker guarda o app inteiro para ele abrir sem rede, e troca de
 * versão quando o nome do cache muda. Manter à mão a lista de arquivos e um
 * número de versão é o tipo de regra que falha em silêncio: esquecer um
 * arquivo deixa o app quebrado offline, e esquecer de subir a versão deixa o
 * usuário preso na antiga. Aqui a lista é a pasta app/, e a versão é o sha256
 * do conteúdo dela.
 *
 * As pastas que não são o app (PASTAS_FORA_DO_APP) também vão no carimbo,
 * como FORA_DO_APP: o service worker não as guarda nem as responde.
 *
 * USO
 * ---
 *   node tools/carimbar_sw.mjs            # carimba app/sw.js
 *   node tools/carimbar_sw.mjs --check    # sai com 1 se o carimbo está velho
 *
 * O --check roda em `npm run portoes` e no CI.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const APP = join(RAIZ, 'app');
const SW = join(APP, 'sw.js');

const INICIO = '/* carimbo:inicio */';
const FIM = '/* carimbo:fim */';

/**
 * O que fica na pasta do app mas não entra no cache: o próprio service worker,
 * a licença da fonte e o APK do widget (baixado uma vez, por quem quer, e
 * grande demais para ir em toda atualização do app).
 */
const FORA_DO_CACHE = new Set(['sw.js', 'assets/fonts/OFL-BricolageGrotesque.txt']);

/**
 * As pastas de app/ que não são o app: páginas à parte, publicadas junto, que
 * o service worker nem guarda nem responde. A navegação até elas vai à rede;
 * sem isso, ele devolveria o index.html do app, como faz com toda navegação
 * no escopo dele. prova/ é a página de prova da passkey.
 */
export const PASTAS_FORA_DO_APP = ['prova/'];
const PASTAS_FORA_DO_CACHE = ['widget/', ...PASTAS_FORA_DO_APP];

/**
 * Lista os arquivos do app que o service worker guarda, em ordem estável.
 * @returns {string[]} caminhos relativos a app/, com barra normal
 */
export function listarArquivos() {
  return readdirSync(APP, { recursive: true, withFileTypes: true })
    .filter((entrada) => entrada.isFile())
    .map((entrada) => relative(APP, join(entrada.parentPath, entrada.name)).split(sep).join('/'))
    .filter((caminho) => !FORA_DO_CACHE.has(caminho) && !PASTAS_FORA_DO_CACHE.some((pasta) => caminho.startsWith(pasta)))
    .sort();
}

/**
 * Calcula o bloco carimbado para o estado atual da pasta app/.
 * @returns {string} o texto entre as marcas, marcas inclusive
 */
export function calcularCarimbo() {
  const arquivos = listarArquivos();
  const resumo = createHash('sha256');
  for (const caminho of arquivos) {
    resumo.update(caminho).update('\0').update(readFileSync(join(APP, caminho))).update('\0');
  }
  // O próprio sw.js entra na versão (sem o carimbo, que depende dela): mudar
  // a lógica do service worker também é uma versão nova, e mudar as pastas
  // que ele não responde também.
  resumo.update(semCarimbo(readFileSync(SW, 'utf8'))).update('\0').update(JSON.stringify(PASTAS_FORA_DO_APP));

  // "./" é a URL de partida do manifesto; guardá-la faz o app abrir pelo ícone.
  const lista = ['./', ...arquivos].map((caminho) => `  ${JSON.stringify(caminho)},`).join('\n');
  return [
    INICIO,
    `const VERSAO = ${JSON.stringify(resumo.digest('hex').slice(0, 16))};`,
    `const ARQUIVOS = [\n${lista}\n];`,
    `const FORA_DO_APP = ${JSON.stringify(PASTAS_FORA_DO_APP)};`,
    FIM,
  ].join('\n');
}

/** O sw.js com o bloco carimbado trocado por um marcador fixo. */
function semCarimbo(texto) {
  return trocarCarimbo(texto, `${INICIO}${FIM}`);
}

/** Troca o bloco entre as marcas. */
function trocarCarimbo(texto, bloco) {
  const inicio = texto.indexOf(INICIO);
  const fim = texto.indexOf(FIM);
  if (inicio < 0 || fim < inicio) throw new Error('app/sw.js perdeu as marcas de carimbo.');
  return texto.slice(0, inicio) + bloco + texto.slice(fim + FIM.length);
}

/**
 * Diz se o carimbo de app/sw.js corresponde à pasta app/.
 * @returns {boolean}
 */
export function carimboEmDia() {
  const atual = readFileSync(SW, 'utf8');
  return trocarCarimbo(atual, calcularCarimbo()) === atual;
}

function principal() {
  if (process.argv.includes('--check')) {
    if (carimboEmDia()) { console.log('carimbo do service worker em dia'); return; }
    console.error('app/sw.js: o carimbo está velho — um arquivo do app mudou. Rode `node tools/carimbar_sw.mjs`.');
    process.exit(1);
  }
  writeFileSync(SW, trocarCarimbo(readFileSync(SW, 'utf8'), calcularCarimbo()));
  console.log(`app/sw.js carimbado: ${listarArquivos().length} arquivos`);
}

// Só executa quando chamado direto; importado (pelos testes), só expõe as funções.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal();
