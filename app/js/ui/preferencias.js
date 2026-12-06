/**
 * preferencias.js — o que este aparelho lembra fora da escala: o tema.
 *
 * Fica em localStorage, com a mesma chave dos outros sistemas do Ângulo
 * (angulo:tema), que tema.js lê antes da primeira pintura. Se o navegador
 * negar o localStorage (modo restrito), o app segue com o tema do sistema.
 */

const CHAVE_TEMA = 'angulo:tema';
const CHAVE_ADMIN = 'sobreavisado:admin';

/** As escolhas de tema, na ordem em que aparecem em Ajustes. */
export const TEMAS = [
  { id: 'sistema', rotulo: 'Como o celular' },
  { id: 'claro', rotulo: 'Claro' },
  { id: 'escuro', rotulo: 'Escuro' },
];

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
  pintarBarra();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (temaEscolhido() !== 'sistema') return;
    document.documentElement.dataset.theme = temaEmVigor();
    pintarBarra();
  });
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
