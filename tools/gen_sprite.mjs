#!/usr/bin/env node
/**
 * gen_sprite.mjs — monta app/assets/icones.svg a partir do Lucide.
 *
 * POR QUE EXISTE
 * --------------
 * O ANGULO.md §6 pede um conjunto de ícones só, de um traço só. O app usa o
 * Lucide (licença ISC, LICENSES/lucide-ISC.txt) e carrega apenas os ícones que
 * desenha, num sprite de <symbol>: uma requisição, cacheada pelo service
 * worker, e nenhuma dependência em tempo de execução.
 *
 * O sprite é GERADO. Para acrescentar um ícone, inclua o nome dele em ICONES e
 * rode de novo — não edite o SVG à mão, ou a próxima geração desfaz a edição.
 *
 * USO
 * ---
 *   npm pack lucide-static@1.87.0     # baixa lucide-static-1.87.0.tgz
 *   tar xzf lucide-static-*.tgz       # extrai em ./package
 *   node tools/gen_sprite.mjs package/icons
 *
 * O sprite de hoje é o do lucide-static 1.87.0: gerado com ele, o anterior ao
 * ícone `fixo` saiu igual byte a byte (conferido em 2026-12-04). Com outra
 * versão, o desenho de um ícone pode mudar: confira o diff do sprite antes de
 * gravar, e anote aqui a versão nova.
 *
 * O traço (1,5 px), a cor (currentColor) e os tamanhos (20 e 24) não ficam no
 * sprite: são da classe .ic, em app/css/app.css.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SAIDA = join(RAIZ, 'app/assets/icones.svg');

/**
 * Nome no app -> nome do arquivo no Lucide. O nome no app diz o papel do
 * ícone, não o desenho: trocar o desenho de "diario" não muda quem o usa.
 */
const ICONES = {
  agora: 'smartphone',
  mes: 'calendar-days',
  pessoas: 'users',
  ajustes: 'settings',
  voltar: 'arrow-left',
  anterior: 'chevron-left',
  proximo: 'chevron-right',
  avancar: 'chevron-right',
  mensagem: 'message-circle',
  trocar: 'arrow-left-right',
  passar: 'arrow-right',
  // Montar a escala do mês: o nome é o da semana modelo, que o construtor substituiu, e o desenho continua o mesmo.
  modelo: 'calendar-range',
  mais: 'plus',
  editar: 'pencil',
  excluir: 'trash-2',
  subir: 'arrow-up',
  descer: 'arrow-down',
  camera: 'camera',
  contatos: 'contact',
  compartilhar: 'share-2',
  copiar: 'copy',
  sincronizar: 'refresh-cw',
  nuvem: 'cloud',
  sem_nuvem: 'cloud-off',
  link: 'link',
  fechar: 'x',
  feito: 'check',
  atencao: 'triangle-alert',
  sol: 'sun',
  lua: 'moon',
  widget: 'layout-grid',
  baixar: 'download',
  chave: 'key-round',
  pessoa: 'user-round',
  entrar: 'log-in',
  ausencia: 'calendar-x',
  fixo: 'pin',
  menu: 'menu',
  licenca: 'file-text',
};

/**
 * Extrai o miolo de um SVG do Lucide: tudo entre <svg ...> e </svg>, sem o
 * comentário de licença e com os espaços entre elementos removidos.
 * @param {string} svg conteúdo do arquivo .svg
 * @returns {string} os elementos de desenho (<path>, <circle>...)
 */
function miolo(svg) {
  const achado = svg.match(/<svg[^>]*>([\s\S]*?)<\/svg>/);
  if (!achado) throw new Error('arquivo sem <svg>');
  return achado[1].replace(/\s*\n\s*/g, '').replace(/\s+\/>/g, '/>');
}

function principal() {
  const origem = process.argv[2];
  if (!origem) {
    console.error('uso: node tools/gen_sprite.mjs <pasta icons do lucide-static>');
    process.exit(2);
  }

  const simbolos = Object.entries(ICONES).map(([nome, arquivo]) => {
    const svg = readFileSync(join(origem, `${arquivo}.svg`), 'utf8');
    return `  <symbol id="i-${nome}" viewBox="0 0 24 24">${miolo(svg)}</symbol>`;
  });

  const sprite = [
    '<!-- GERADO por tools/gen_sprite.mjs a partir do Lucide (ISC, LICENSES/lucide-ISC.txt). Não edite. -->',
    '<svg xmlns="http://www.w3.org/2000/svg">',
    ...simbolos,
    '</svg>',
    '',
  ].join('\n');

  writeFileSync(SAIDA, sprite);
  console.log(`${simbolos.length} ícones em ${SAIDA}`);
}

principal();
