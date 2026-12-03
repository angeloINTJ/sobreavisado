/**
 * sincronia.js — a linha que diz, em toda tela principal, se a escala deste
 * aparelho é a mesma dos colegas.
 *
 * Quatro situações, cada uma com o que fazer: só neste aparelho (ligar ao
 * GitHub), com erro (a mensagem do erro, que já diz o que fazer, e "Tentar de
 * novo"), com mudança esperando para subir, e em dia.
 */
import { quandoSincronizou } from '../dominio/textos.js';
import { botao, faixa } from './componentes.js';
import { h } from './dom.js';

/** Os tipos de erro que não se resolvem tentando de novo: pedem uma ação de alguém. */
const PEDEM_ACAO = new Set(['token', 'permissao', 'nao-encontrado', 'ErroDeCifra', 'ErroDeFormato']);

/**
 * @param {object} ctx o contexto do app
 * @returns {HTMLElement}
 */
export function linhaDeSincronia(ctx) {
  const { estado, agora } = ctx;
  if (!estado.ligada) {
    return faixa([
      'A escala está só neste aparelho. Ligue ao GitHub para os colegas verem e editarem. ',
      h('a', { href: '#/conectar' }, 'Ligar ao GitHub'),
    ]);
  }

  const { erro, pendente, ultimaEm } = estado.sincronia;
  if (erro) {
    const acao = PEDEM_ACAO.has(erro.tipo);
    return faixa(h('div', { class: 'pilha-curta' },
      h('p', {}, erro.mensagem),
      !acao && botao({ rotulo: 'Tentar de novo', icone: 'sincronizar', aoClicar: () => estado.sincronizarAgora() }),
      acao && h('a', { href: '#/ajustes' }, 'Abrir a sincronia em Ajustes'),
    ), erro.tipo === 'rede' ? 'neutro' : 'alerta', { role: 'status' });
  }

  const quando = ultimaEm ? quandoSincronizou(new Date(ultimaEm), agora) : null;
  const texto = pendente
    ? 'Há mudanças deste aparelho esperando para subir.'
    : `Escala em dia com os colegas${quando ? `, ${quando}` : ''}.`;
  return h('p', { class: 'linha-sincronia', role: 'status' }, texto);
}
