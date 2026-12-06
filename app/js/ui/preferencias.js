/**
 * preferencias.js — o que este aparelho lembra fora da escala: o tema.
 *
 * Fica em localStorage, com a mesma chave dos outros sistemas do Ângulo
 * (angulo:tema), que tema.js lê antes da primeira pintura. Se o navegador
 * negar o localStorage (modo restrito), o app segue com o tema do sistema.
 */

const CHAVE_TEMA = 'angulo:tema';
const CHAVE_ACENTO = 'sobreavisado:acento';
const CHAVE_ADMIN = 'sobreavisado:admin';

/** As escolhas de tema, na ordem em que aparecem em Ajustes. */
export const TEMAS = [
  { id: 'sistema', rotulo: 'Sistema' },
  { id: 'claro', rotulo: 'Claro' },
  { id: 'escuro', rotulo: 'Escuro' },
];

/** Cores únicas de destaque no padrão do cipar. "verde" é a padrão do Ângulo. */
export const CORES_DE_DESTAQUE = [
  { id: 'verde', rotulo: 'Verde' },
  { id: 'azul', rotulo: 'Azul' },
  { id: 'violeta', rotulo: 'Violeta' },
  { id: 'magenta', rotulo: 'Magenta' },
  { id: 'grafite', rotulo: 'Grafite' },
];
const COR_PADRAO = 'verde';

function ler(chave) {
  try { return localStorage.getItem(chave); } catch { return null; }
}

function gravar(chave, valor) {
  try {
    if (valor === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, valor);
  } catch { /* sem localStorage, a escolha vale só nesta sessão */ }
}

/** O tema escolhido: "claro", "escuro" ou "sistema" (nada escolhido). */
export function temaEscolhido() {
  const tema = ler(CHAVE_TEMA);
  return tema === 'claro' || tema === 'escuro' ? tema : 'sistema';
}

/** O tema em vigor agora, resolvendo "sistema" pela preferência do aparelho. */
function temaEmVigor() {
  const escolha = temaEscolhido();
  if (escolha !== 'sistema') return escolha;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
}

/**
 * A cor da barra do sistema acompanha o fundo do tema: lida do token --fundo
 * em vigor, nunca escrita aqui.
 */
function pintarBarra() {
  const meta = document.querySelector('meta[name="theme-color"]');
  const fundo = getComputedStyle(document.documentElement).getPropertyValue('--fundo').trim();
  if (meta && fundo) meta.setAttribute('content', fundo);
}

/**
 * Aplica o tema em vigor e acompanha a troca do tema do sistema.
 */
export function iniciarTema() {
  document.documentElement.dataset.theme = temaEmVigor();
  aplicarAcento(corDeDestaque());
  pintarBarra();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (temaEscolhido() !== 'sistema') return;
    document.documentElement.dataset.theme = temaEmVigor();
    pintarBarra();
  });
}

function aplicarAcento(cor) {
  if (cor === COR_PADRAO) delete document.documentElement.dataset.acento;
  else document.documentElement.dataset.acento = cor;
}

/** A cor de destaque escolhida; "verde" quando nada foi escolhido. */
export function corDeDestaque() {
  const cor = ler(CHAVE_ACENTO);
  return CORES_DE_DESTAQUE.some((item) => item.id === cor) ? cor : COR_PADRAO;
}

/** Grava e aplica uma cor de destaque. */
export function escolherCorDeDestaque(cor) {
  const valida = CORES_DE_DESTAQUE.some((item) => item.id === cor) ? cor : COR_PADRAO;
  gravar(CHAVE_ACENTO, valida === COR_PADRAO ? null : valida);
  aplicarAcento(valida);
}

/**
 * Grava e aplica uma escolha de tema.
 * @param {'sistema'|'claro'|'escuro'} escolha
 */
export function escolherTema(escolha) {
  gravar(CHAVE_TEMA, escolha === 'sistema' ? null : escolha);
  document.documentElement.dataset.theme = temaEmVigor();
  pintarBarra();
}

/** Diz se o modo administrador local está ligado neste aparelho. */
export function modoAdmin() {
  return ler(CHAVE_ADMIN) === '1';
}

/** Liga ou desliga o modo administrador local neste aparelho. */
export function definirModoAdmin(ativo) {
  gravar(CHAVE_ADMIN, ativo ? '1' : null);
}
