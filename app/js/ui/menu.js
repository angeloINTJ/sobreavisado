/**
 * menu.js — gaveta lateral (menu hambúrguer) para os ajustes do app,
 * organizada por categorias no estilo do simut-pro.
 */
import { h, icone } from './dom.js';
import { podeVer } from './permissoes.js';
import { escolherTema } from './preferencias.js';

/** A versão mostrada no rodapé do menu e em Ajustes. Acompanha o package.json. */
export const VERSAO = '0.3.0';

/** As categorias da tela de Ajustes, na ordem de apresentação. */
export const CATEGORIAS_DE_AJUSTES = [
  { id: 'equipes', grupo: 'Organização', titulo: 'Equipes', icone: 'pessoas', permissao: 'equipes' },
  { id: 'escala', grupo: 'Organização', titulo: 'Escala', icone: 'mes', permissao: 'escala' },
  { id: 'feriados', grupo: 'Organização', titulo: 'Feriados', icone: 'ausencia', permissao: 'feriados' },
  { id: 'sincronia', grupo: 'Conexão e acesso', titulo: 'Sincronia e GitHub', icone: 'nuvem', permissao: 'sincronia' },
  { id: 'aparelho', grupo: 'Sistema', titulo: 'Este aparelho', icone: 'agora', permissao: null },
  { id: 'app', grupo: 'Sistema', titulo: 'Widget e versão', icone: 'widget', permissao: 'widget' },
];

/**
 * Monta o fundo escurecido e a gaveta lateral de Ajustes.
 * @param {object} ctx
 * @param {{aberta: boolean, fechar: () => void, aoTrocarTema?: () => void}} opcoes
 * @returns {Node[]}
 */
export function gavetaDeAjustes(ctx, { aberta, fechar, aoTrocarTema }) {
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
      itens: [
        ...CATEGORIAS_DE_AJUSTES
          .filter((cat) => cat.grupo === 'Sistema' && podeVer(ctx, cat.permissao))
          .map((cat) => link({ href: `#/ajustes/${cat.id}`, rotulo: cat.titulo, nomeDoIcone: cat.icone })),
        link({ href: '#/ajustes', rotulo: 'Todos os ajustes', nomeDoIcone: 'ajustes' }),
      ],
    },
  ].filter((grupo) => grupo.itens.length > 0);

  const escuro = document.documentElement.dataset.theme === 'escuro';
  const alternarTema = h('button', {
    class: 'botao-tema',
    type: 'button',
    'aria-label': escuro ? 'Mudar para tema claro' : 'Mudar para tema escuro',
    title: escuro ? 'Tema claro' : 'Tema escuro',
    onclick: () => {
      const emEscuro = document.documentElement.dataset.theme === 'escuro';
      escolherTema(emEscuro ? 'claro' : 'escuro');
      aoTrocarTema?.();
    },
  }, icone(escuro ? 'sol' : 'lua'));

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
      alternarTema),
  );

  return [fundo, gaveta];
}
