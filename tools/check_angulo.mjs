#!/usr/bin/env node
/**
 * check_angulo.mjs — o padrão Ângulo (ANGULO.md), onde uma máquina consegue
 * conferi-lo.
 *
 * POR QUE EXISTE
 * --------------
 * O ANGULO.md §13 diz: um guia que só existe em prosa é um guia que se
 * descobre violado na tela de alguém. Este é o portão do Sobreavisado, o
 * mesmo do cipar (e equivalente ao tools/check_angulo.py do simut). Roda em
 * `npm run portoes` e no CI, e sai com 1 em qualquer achado.
 *
 * O QUE CONFERE
 * -------------
 *   1. app/assets/angulo.css continua sendo a cópia byte a byte do simut-rx:
 *      o sha256 está fixado abaixo. Editar a cópia à mão reprova; recopiar
 *      atualiza o hash na mesma mudança. A face de display e a licença OFL
 *      viajam juntas.
 *   2. app/css/app.css não nomeia cor (hex, rgb, hsl), não desenha gradiente,
 *      não tem sombra além de --sombra-flutuante, não arredonda canto fora
 *      dos três raios, não usa margin, padding ou gap fora da grade de 4 px,
 *      nem tamanho de fonte, entrelinha ou espaçamento de letra fora da
 *      escala de texto.
 *   3. As cores do manifesto do app, do theme-color do index.html e das
 *      cores do widget Android (os colors.xml de android/res/values e
 *      values-night) são tokens.
 *   4. Nenhum emoji faz papel de ícone: no app, no widget, nos testes, nas
 *      ferramentas, nos documentos e nos guias da raiz.
 *   5. O JavaScript do app não nomeia cor e não monta HTML a partir de texto
 *      (innerHTML e afins): todo texto do usuário entra como nó de texto.
 *   6. O carimbo do service worker corresponde à pasta app/.
 *
 * O QUE NÃO CONFERE
 * -----------------
 * Hierarquia, microcopy e se todo estado foi desenhado são do checklist do
 * ANGULO.md §8, para pessoa. AGENTS.md diz qual parte é de quem.
 *
 * Cada regra tem um teste que devolve a violação e espera exatamente um
 * achado (tests/angulo.test.mjs): um portão que passa com a regra quebrada
 * não é portão.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { carimboEmDia } from './carimbar_sw.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const ANGULO_CSS = 'app/assets/angulo.css';
// sha256 de simut-rx/web/angulo.css, copiado do simut-pro em 02/12/2026.
// Nunca edite a cópia: recopie do simut-rx e ponha o hash novo aqui.
const ANGULO_CSS_SHA256 = 'f90637eda3a93dc112833fb24b582d2a2cd0e4680fcd54c84784141054488ff5';
const FACE = ['app/assets/fonts/angulo-display-600.woff2', 'app/assets/fonts/OFL-BricolageGrotesque.txt'];

const CSS_DO_APP = 'app/css/app.css';
const CSS_DA_APARENCIA = 'app/css/aparencia.css';
const TOKENS_DA_APARENCIA = new Set(['--acento', '--acento-forte', '--acento-tinta']);
const MANIFESTO = 'app/manifest.webmanifest';
const INDEX = 'app/index.html';
/** As cores do widget Android, nos dois temas: só tokens, como no app. */
const CORES_DO_WIDGET = ['android/res/values/colors.xml', 'android/res/values-night/colors.xml'];

/** Onde emoji é procurado: pastas (por extensão) e arquivos soltos. */
const PASTAS_SEM_EMOJI = ['app', 'android', 'tests', 'tools', 'docs', '.github'];
const EXTENSOES_DE_TEXTO = new Set(['.js', '.mjs', '.html', '.css', '.webmanifest', '.json', '.md', '.yml', '.java', '.xml', '.sh']);
const GUIAS = ['README.md', 'AGENTS.md', 'CLAUDE.md', 'ANGULO.md', 'CHANGELOG.md', 'THIRD_PARTY_NOTICES.md', 'package.json'];

// Pictogramas e dingbats, cada um com o seletor de apresentação se houver. As
// setas ficam de fora de propósito: são pontuação em diagrama de texto.
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{23E9}-\u{23FA}\u{231A}\u{231B}\u{2139}\u{203C}\u{2049}\u{24C2}]️?|️/gu;

// Os estilos de texto do ANGULO.md §3.2 (e os 15 px dos botões).
const FONTE_PX = new Set([13, 15, 16, 18, 24, 34]);
const LINHA_PX = new Set([16, 18, 20, 24, 30, 38]);
const ESPACAMENTO_DE_LETRA = new Set(['-0.02em', '-0.01em', '-0.005em', '0']);
const RAIOS = new Set(['0', 'var(--raio-controle)', 'var(--raio-cartao)', 'var(--raio-total)']);
const PROP_DE_DISTANCIA = /^(margin|padding|gap|row-gap|column-gap)(-(top|right|bottom|left|block|inline)(-(start|end))?)?$/;
// 1 e 2 px são espessura de linha, não distância; env() é a área segura do aparelho.
const VALOR_DE_DISTANCIA = /^(0|auto|-?[12]px|var\(--espaco-[1-7]\)|env\(safe-area-inset-(top|right|bottom|left)\))$/;
const COR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;

/** A linha (a partir de 1) de uma posição num texto. */
function linhaDe(texto, posicao) {
  return texto.slice(0, posicao).split('\n').length;
}

/** Apaga os comentários de um CSS mantendo as posições, para o achado ainda dizer a linha. */
function semComentarios(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (comentario) => comentario.replace(/[^\n]/g, ' '));
}

/**
 * Separa um valor de distância em partes, abrindo calc(): "calc(a + b)" vale
 * se cada operando valer.
 */
function partesDeDistancia(valor) {
  const aberto = valor.replace(/calc\(((?:[^()]|\([^()]*\))*)\)/g, (_, dentro) => dentro.replace(/\s[+-]\s/g, ' '));
  return aberto.replace(/\s*!important$/, '').match(/(?:[^\s(]+\([^)]*\)|[^\s]+)/g) ?? [];
}

/**
 * Confere um CSS contra as regras do Ângulo.
 *
 * @param {string} caminho para a mensagem
 * @param {string} css o conteúdo
 * @returns {string[]} os achados, um por linha: "arquivo:linha: declaração -- regra"
 */
export function conferirCss(caminho, css, { aparencia = false } = {}) {
  const achados = [];
  const limpo = semComentarios(css);

  for (const bloco of limpo.matchAll(/\{([^{}]*)\}/g)) {
    for (const declaracao of bloco[1].matchAll(/([a-z-]+)\s*:\s*([^;]+)/g)) {
      const prop = declaracao[1];
      const valor = declaracao[2].trim();
      const posicao = bloco.index + 1 + declaracao.index;
      const acusar = (regra) => achados.push(`${caminho}:${linhaDe(css, posicao)}: ${prop}: ${valor} -- ${regra}`);

      if (COR_LITERAL.test(valor) && !(aparencia && TOKENS_DA_APARENCIA.has(prop))) {
        acusar(aparencia ? 'cor literal fora dos tokens que a aparência pode trocar' : 'cor literal; use um token (ANGULO.md §8)');
      }
      if (valor.includes('gradient(')) acusar('gradiente; só gráfico de dados tem um (regra 1)');
      if (prop === 'box-shadow' && !['none', 'var(--sombra-flutuante)'].includes(valor)) {
        acusar('sombra que não é --sombra-flutuante; cartão nunca tem sombra (regra 3)');
      }
      if (prop === 'border-radius' && valor.split(/\s+/).some((parte) => !RAIOS.has(parte))) {
        acusar('raio fora dos três tokens (regra 4)');
      }
      if (PROP_DE_DISTANCIA.test(prop) && partesDeDistancia(valor).some((parte) => !VALOR_DE_DISTANCIA.test(parte))) {
        acusar('distância fora da grade de 4 px; use um --espaco-N (regra 5)');
      }
      if (prop === 'font') {
        const medida = valor.match(/(\d+)px\/(\d+)px/);
        if (!medida || !FONTE_PX.has(Number(medida[1])) || !LINHA_PX.has(Number(medida[2]))) {
          acusar('tamanho ou entrelinha fora da escala de texto (ANGULO.md §3.2)');
        }
      }
      if (prop === 'font-size' || prop === 'line-height') acusar('use a abreviação font com um estilo da escala (ANGULO.md §3.2)');
      if (prop === 'letter-spacing' && !ESPACAMENTO_DE_LETRA.has(valor)) {
        acusar('espaçamento de letra fora da escala de texto (ANGULO.md §3.2)');
      }
    }
  }
  return achados;
}

/**
 * Procura emoji num texto.
 * @returns {string[]}
 */
export function conferirEmoji(caminho, texto) {
  return [...texto.matchAll(EMOJI)].map((achado) => (
    `${caminho}:${linhaDe(texto, achado.index)}: emoji U+${achado[0].codePointAt(0).toString(16).toUpperCase()} -- emoji nunca faz papel de ícone nem de palavra (regra 6)`
  ));
}

/**
 * Confere o JavaScript do app: nenhuma cor literal e nenhum HTML montado a
 * partir de texto.
 * @returns {string[]}
 */
export function conferirJs(caminho, js) {
  const achados = [];
  const regras = [
    [/(['"`])#[0-9a-fA-F]{3,8}\1|\brgba?\(|\bhsla?\(/g, 'cor literal no JavaScript; a cor vem do CSS, por token'],
    [/\.(innerHTML|outerHTML)\b|\binsertAdjacentHTML\b|\bdocument\.write\b|\beval\(|\bnew Function\(/g,
      'HTML ou código montado a partir de texto; use h() de ui/dom.js'],
  ];
  for (const [padrao, regra] of regras) {
    for (const achado of js.matchAll(padrao)) {
      achados.push(`${caminho}:${linhaDe(js, achado.index)}: ${achado[0]} -- ${regra}`);
    }
  }
  return achados;
}

/**
 * Confere que toda cor de um texto (manifesto, meta theme-color) é um token.
 * @param {Set<string>} tokens os hex de angulo.css, em minúsculas
 * @returns {string[]}
 */
export function conferirCoresDeToken(caminho, texto, tokens) {
  return [...texto.matchAll(/#[0-9a-fA-F]{6}\b/g)]
    .filter((achado) => !tokens.has(achado[0].toLowerCase()))
    .map((achado) => `${caminho}:${linhaDe(texto, achado.index)}: ${achado[0]} -- cor que não é um token do Ângulo`);
}

/**
 * Confere a cópia dos tokens e devolve os hex que ela define.
 * @returns {{achados: string[], tokens: Set<string>}}
 */
function conferirTokens() {
  const achados = [];
  const dados = readFileSync(join(RAIZ, ANGULO_CSS));
  const resumo = createHash('sha256').update(dados).digest('hex');
  if (resumo !== ANGULO_CSS_SHA256) {
    achados.push(`${ANGULO_CSS}:1: sha256 ${resumo.slice(0, 16)}... não é a cópia fixada de simut-rx/web/angulo.css -- recopie do simut-rx e atualize ANGULO_CSS_SHA256 em tools/check_angulo.mjs`);
  }
  for (const arquivo of FACE) {
    if (!existsSync(join(RAIZ, arquivo))) achados.push(`${arquivo}:1: ausente -- a face de display e a licença OFL viajam juntas`);
  }
  const tokens = new Set([...dados.toString('utf8').matchAll(/--[a-z0-9-]+:\s*(#[0-9a-fA-F]{6})/g)].map((a) => a[1].toLowerCase()));
  return { achados, tokens };
}

/** Lista, recursivamente, os arquivos de texto de uma pasta. */
function arquivosDeTexto(pasta) {
  const inicio = join(RAIZ, pasta);
  if (!existsSync(inicio)) return [];
  return readdirSync(inicio, { recursive: true, withFileTypes: true })
    .filter((entrada) => entrada.isFile() && EXTENSOES_DE_TEXTO.has(entrada.name.slice(entrada.name.lastIndexOf('.'))))
    .map((entrada) => relative(RAIZ, join(entrada.parentPath, entrada.name)).split(sep).join('/'))
    .filter((caminho) => !caminho.includes('/saida/') && !caminho.includes('node_modules/'));
}

/** Roda todas as conferências sobre o repositório. */
function conferirTudo() {
  const ler = (caminho) => readFileSync(join(RAIZ, caminho), 'utf8');
  const { achados, tokens } = conferirTokens();

  achados.push(...conferirCss(CSS_DO_APP, ler(CSS_DO_APP)));
  achados.push(...conferirCss(CSS_DA_APARENCIA, ler(CSS_DA_APARENCIA), { aparencia: true }));
  achados.push(...conferirCoresDeToken(MANIFESTO, ler(MANIFESTO), tokens));
  achados.push(...conferirCoresDeToken(INDEX, ler(INDEX), tokens));
  for (const cores of CORES_DO_WIDGET.filter((caminho) => existsSync(join(RAIZ, caminho)))) {
    achados.push(...conferirCoresDeToken(cores, ler(cores), tokens));
  }

  const textos = [...PASTAS_SEM_EMOJI.flatMap(arquivosDeTexto), ...GUIAS.filter((guia) => existsSync(join(RAIZ, guia)))];
  for (const caminho of textos) {
    // Este arquivo e o teste dele descrevem os emojis que procuram.
    if (caminho === 'tools/check_angulo.mjs' || caminho === 'tests/angulo.test.mjs') continue;
    achados.push(...conferirEmoji(caminho, ler(caminho)));
  }

  for (const caminho of arquivosDeTexto('app').filter((c) => c.endsWith('.js'))) {
    achados.push(...conferirJs(caminho, ler(caminho)));
  }

  if (!carimboEmDia()) {
    achados.push('app/sw.js:1: carimbo velho -- um arquivo do app mudou; rode `node tools/carimbar_sw.mjs`');
  }
  return achados;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const achados = conferirTudo();
  if (achados.length === 0) {
    console.log('Ângulo: nenhum achado');
  } else {
    console.error(achados.join('\n'));
    console.error(`\nÂngulo: ${achados.length} ${achados.length === 1 ? 'achado' : 'achados'}`);
    process.exit(1);
  }
}
