/**
 * menu.js — gaveta lateral (menu hambúrguer) para os ajustes do app,
 * organizada por categorias no estilo do simut-pro.
 */
import { h, icone } from './dom.js';
import { podeVer } from './permissoes.js';

/** A versão mostrada no rodapé do menu e em Ajustes. Acompanha o package.json. */
export const VERSAO = '0.5.2';

/** As categorias da tela de Ajustes, na ordem de apresentação. */
export const CATEGORIAS_DE_AJUSTES = [
  { id: 'equipes', grupo: 'Organização', titulo: 'Equipes', icone: 'pessoas', permissao: 'equipes' },
  { id: 'escala', grupo: 'Organização', titulo: 'Escala', icone: 'mes', permissao: 'escala' },
  { id: 'feriados', grupo: 'Organização', titulo: 'Feriados', icone: 'ausencia', permissao: 'feriados' },
  { id: 'exportar', grupo: 'Organização', titulo: 'Exportar', icone: 'baixar', permissao: null },
  { id: 'sincronia', grupo: 'Conexão e acesso', titulo: 'Sincronia e GitHub', icone: 'nuvem', permissao: 'sincronia' },
  { id: 'aparelho', grupo: 'Sistema', titulo: 'Este aparelho', icone: 'agora', permissao: null },
  { id: 'permissoes', grupo: 'Sistema', titulo: 'Permissões', icone: 'chave', permissao: null },
  { id: 'app', grupo: 'Sistema', titulo: 'Widget e versão', icone: 'widget', permissao: 'widget' },
  { id: 'licenca', grupo: 'Rodape', titulo: 'Licença', icone: 'licenca', permissao: null },
];

const ROTAS_COM_EQUIPE = new Set(['mes', 'montar', 'modelo', 'proposta', 'passar', 'pedidos', 'conectar', 'convite']);
const AJUSTES_COM_EQUIPE = new Set(['escala', 'feriados', 'exportar', 'sincronia', 'aparelho']);

/**
 * Diz se a rota atual tem efeito prático ao trocar a equipe no seletor do topo.
 * Fica oculto em telas globais ou que já exibem todas as equipes (Agora, Equipes,
 * Widget e versão, Licença, Entrar) e em telas presas a um registro específico
 * (pedido/:id, pessoas/:id, ausencias/:id).
 *
 * @param {string[]} segmentos
 * @param {{todas: unknown[], ehSuperAdmin?: boolean}|null} equipes
 * @returns {boolean}
 */
export function rotaUsaSeletorDeEquipe(segmentos, equipes) {
  if (!equipes || equipes.todas.length <= 1 || !Array.isArray(segmentos) || segmentos.length === 0) return false;
  const [raiz, segundo] = segmentos;
  if (ROTAS_COM_EQUIPE.has(raiz)) return true;
  if (raiz === 'pessoas' || raiz === 'ausencias') return !segundo || segundo === 'nova';
  if (raiz === 'ajustes') {
    const categoria = segundo || 'aparelho';
    if (categoria === 'permissoes') return !equipes.ehSuperAdmin;
    return AJUSTES_COM_EQUIPE.has(categoria);
  }
  return false;
}

/**
 * Monta o fundo escurecido e a gaveta lateral de Ajustes.
 * @param {object} ctx
 * @param {{aberta: boolean, fechar: () => void, aoTrocarTema?: () => void}} opcoes
 * @returns {Node[]}
 */
export function gavetaDeAjustes(ctx, { aberta, fechar }) {
  const { estado, equipes } = ctx;
  const ativa = equipes?.todas.length > 1 ? equipes.ativa.nome : null;
  const rotaAtual = location.hash || '#/';

  const link = ({ href, rotulo, nomeDoIcone }) => h('a', {
    class: 'gaveta-link',
    href,
    'aria-current': rotaAtual === href ? 'page' : null,
    onclick: () => fechar(),
  }, icone(nomeDoIcone), h('span', {}, rotulo));

  const grupos = [
    {
      titulo: 'Organização',
      itens: CATEGORIAS_DE_AJUSTES
        .filter((cat) => cat.grupo === 'Organização' && podeVer(ctx, cat.permissao))
        .map((cat) => link({ href: `#/ajustes/${cat.id}`, rotulo: cat.titulo, nomeDoIcone: cat.icone })),
    },
    {
      titulo: 'Conexão e acesso',
      itens: [
        podeVer(ctx, 'sincronia') && link({ href: '#/ajustes/sincronia', rotulo: 'Sincronia e GitHub', nomeDoIcone: 'nuvem' }),
        estado.ligada && podeVer(ctx, 'convidar') && link({ href: '#/convite', rotulo: 'Convidar colegas', nomeDoIcone: 'compartilhar' }),
        podeVer(ctx, 'equipes') && link({ href: '#/entrar', rotulo: 'Entrar com convite', nomeDoIcone: 'entrar' }),
      ].filter(Boolean),
    },
    {
      titulo: 'Sistema',
      itens: CATEGORIAS_DE_AJUSTES
        .filter((cat) => cat.grupo === 'Sistema' && podeVer(ctx, cat.permissao))
        .map((cat) => link({ href: `#/ajustes/${cat.id}`, rotulo: cat.titulo, nomeDoIcone: cat.icone })),
    },
  ].filter((grupo) => grupo.itens.length > 0);

  const fundo = h('div', {
    class: `gaveta-fundo${aberta ? ' aberta' : ''}`,
    'aria-hidden': 'true',
    onclick: () => fechar(),
  });

  const gaveta = h('aside', {
    id: 'gaveta-ajustes',
    class: `gaveta${aberta ? ' aberta' : ''}`,
    'aria-label': 'Menu de ajustes',
    'aria-hidden': aberta ? 'false' : 'true',
  },
    h('div', { class: 'gaveta-cabeca' },
      h('div', { class: 'gaveta-titulo-bloco' },
        h('strong', { class: 'gaveta-titulo' }, 'Ajustes'),
        ativa && h('span', { class: 'gaveta-subtitulo' }, ativa)),
      h('button', {
        class: 'botao-icone',
        type: 'button',
        'aria-label': 'Fechar menu',
        title: 'Fechar menu',
        onclick: () => fechar(),
      }, icone('fechar')),
    ),
    h('nav', { class: 'gaveta-nav', 'aria-label': 'Categorias de ajustes' },
      grupos.map((grupo) => h('div', { class: 'gaveta-grupo' },
        h('p', { class: 'gaveta-grupo-titulo' }, grupo.titulo),
        grupo.itens))),
    h('div', { class: 'gaveta-rodape' },
      h('span', { class: 'gaveta-versao' }, `Sobreavisado ${VERSAO}`),
      link({ href: '#/ajustes/licenca', rotulo: 'Licença', nomeDoIcone: 'licenca' })),
  );

  return [fundo, gaveta];
}
