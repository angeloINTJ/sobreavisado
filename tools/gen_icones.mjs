#!/usr/bin/env node
/**
 * gen_icones.mjs — desenha os ícones do app em app/icones/.
 *
 * A MARCA
 * -------
 * O ícone é o celular do sobreaviso vibrando: o aparelho em pé, com a tela
 * vazada, e duas ondas de cada lado, o sinal de "tocando" que se reconhece a
 * 48 px. Duas cores sólidas, sem degradê nem sombra: o celular e as ondas em
 * `acento-tinta` sobre um disco de `acento` (o par de cores do botão
 * primário), e a tela vazada na cor do disco.
 *
 * O desenho é um SVG escrito à mão numa grade de 100 x 100 (desenho(), mais
 * abaixo).
 *
 * Nada aqui repete um valor de cor: elas são LIDAS de app/assets/angulo.css.
 * Se um token mudar, rodar de novo atualiza os ícones.
 *
 * USO
 * ---
 *   node tools/gen_icones.mjs
 *
 * Precisa do Playwright com o Chromium, que NÃO é dependência do projeto (o
 * app não tem nenhuma): instale-o à parte só para regerar os ícones.
 *
 * SAÍDA
 * -----
 *   icone-192.png, icone-512.png   disco sobre fundo transparente
 *   icone-maskable-512.png         acento até a borda, com o desenho dentro dos
 *                                  80% centrais que o Android garante mostrar
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SAIDA = join(RAIZ, 'app/icones');

/** Lê o valor de um token do tema claro em angulo.css. */
function token(css, nome) {
  const achado = css.match(new RegExp(`--${nome}:\\s*(#[0-9a-fA-F]{6})`));
  if (!achado) throw new Error(`token --${nome} não encontrado em angulo.css`);
  return achado[1];
}

/**
 * O desenho, numa grade de 100 x 100 centrada em (50, 50).
 *
 * O celular é um retângulo de 28 x 52 com cantos de 6, de y = 24 a y = 76; a
 * tela vazada deixa uma borda de 4 e um queixo onde fica o botão. As ondas
 * são arcos de traço 5 com pontas redondas, duas de cada lado, a interna
 * mais baixa que a externa: lidas como vibração, e não como parênteses, por
 * causa da diferença de altura.
 *
 * @param {string} tinta cor do celular e das ondas
 * @param {string} acento cor da tela vazada (a do fundo)
 * @returns {string} os elementos SVG
 */
function desenho(tinta, acento) {
  const onda = 'fill="none" stroke-width="5" stroke-linecap="round"';
  return `
    <rect x="36" y="24" width="28" height="52" rx="6" fill="${tinta}"/>
    <rect x="40" y="30" width="20" height="35" rx="2" fill="${acento}"/>
    <circle cx="50" cy="70.5" r="2.5" fill="${acento}"/>
    <path d="M28 40 Q22 50 28 60" stroke="${tinta}" ${onda}/>
    <path d="M19 33 Q10 50 19 67" stroke="${tinta}" ${onda}/>
    <path d="M72 40 Q78 50 72 60" stroke="${tinta}" ${onda}/>
    <path d="M81 33 Q90 50 81 67" stroke="${tinta}" ${onda}/>`;
}

/**
 * A página que desenha um ícone.
 * @param {object} opcoes
 * @param {number} opcoes.lado tamanho do ícone em px
 * @param {boolean} opcoes.maskable acento até a borda, desenho menor
 * @param {string} opcoes.acento cor do fundo
 * @param {string} opcoes.tinta cor do desenho
 */
function pagina({ lado, maskable, acento, tinta }) {
  // No maskable o desenho encolhe para caber, com folga, nos 80% centrais
  // que o Android garante mostrar: 72 de largura x 0,82 = 59% do lado.
  const escala = maskable ? 0.82 : 1;
  const fundo = maskable
    ? `<rect width="100" height="100" fill="${acento}"/>`
    : `<circle cx="50" cy="50" r="50" fill="${acento}"/>`;
  return `<!doctype html><meta charset="utf-8"><style>
    html, body { margin: 0; background: transparent; }
    svg { display: block; }
  </style><svg class="icone" xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 100 100">
    ${fundo}
    <g transform="translate(50 50) scale(${escala}) translate(-50 -50)">${desenho(tinta, acento)}</g>
  </svg>`;
}

async function principal() {
  // require, e não import: só o require acha um Playwright instalado fora do
  // projeto (global ou via NODE_PATH).
  const { chromium } = createRequire(import.meta.url)('playwright');
  const css = readFileSync(join(RAIZ, 'app/assets/angulo.css'), 'utf8');
  const cores = { acento: token(css, 'acento'), tinta: token(css, 'acento-tinta') };

  const navegador = await chromium.launch();
  try {
    const aba = await navegador.newPage({ deviceScaleFactor: 1 });
    const icones = [
      { arquivo: 'icone-192.png', lado: 192, maskable: false },
      { arquivo: 'icone-512.png', lado: 512, maskable: false },
      { arquivo: 'icone-maskable-512.png', lado: 512, maskable: true },
    ];
    for (const { arquivo, lado, maskable } of icones) {
      await aba.setViewportSize({ width: lado, height: lado });
      await aba.setContent(pagina({ lado, maskable, ...cores }));
      await aba.locator('.icone').screenshot({ path: join(SAIDA, arquivo), omitBackground: true });
      console.log(`app/icones/${arquivo}`);
    }
  } finally {
    await navegador.close();
  }
}

principal().catch((erro) => { console.error(erro); process.exit(1); });
