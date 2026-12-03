/**
 * dia.js — a folha de um dia: quem fica com o celular, a mensagem para essa
 * pessoa no WhatsApp, e as duas edições que se faz num dia só: trocar a
 * pessoa e trocar com outro dia.
 *
 * Escolher uma pessoa grava na hora e fecha a folha: é o toque mais comum do
 * app, e um botão "Salvar" a mais seria um passo sem decisão. O aviso diz o
 * que ficou gravado.
 *
 * Quem está ausente no dia aparece em texto ("Ausentes neste dia: Ana (férias)"):
 * a ausência não muda a escala, então a lista de quem pode ficar com o celular
 * continua inteira.
 */
import { atribuirDias } from '../dominio/edicao.js';
import { nomeDe, pessoasAtivas } from '../dominio/escala.js';
import { pessoaDoDia } from '../dominio/plantao.js';
import { diaCurto, diaLongo, maiuscula, primeiroNome } from '../dominio/textos.js';
import { linkDoWhatsApp } from '../dominio/contatos.js';
import { ausentesDoDia } from './ausencia.js';
import { abrirFolha, avisar, botao } from './componentes.js';
import { h } from './dom.js';
import { avatar } from './pessoa.js';

/**
 * Uma opção da lista de pessoas da folha.
 * @returns {HTMLElement}
 */
function opcao({ pessoa, rotulo, escolhida, aoEscolher }) {
  return h('li', {},
    h('button', { class: 'opcao-pessoa', type: 'button', 'aria-pressed': escolhida ? 'true' : 'false', onclick: aoEscolher },
      avatar(pessoa, 40),
      h('span', { class: 'opcao-pessoa-nome' }, rotulo),
      escolhida && h('span', { class: 'opcao-pessoa-marca' }, 'Neste dia'),
    ),
  );
}

/**
 * Abre a folha de um dia.
 * @param {object} ctx o contexto do app (app.js)
 * @param {string} chave o dia
 */
export function abrirDia(ctx, chave) {
  const { estado } = ctx;
  abrirFolha({
    titulo: maiuscula(diaLongo(chave)),
    conteudo: (fechar) => {
      const documento = estado.documento;
      const atual = pessoaDoDia(documento, chave);
      const pessoaAtual = atual ? documento.pessoas[atual] : null;
      const conversa = pessoaAtual?.telefone
        ? linkDoWhatsApp(pessoaAtual.telefone, `Oi, ${primeiroNome(pessoaAtual.nome)}! Sobre o sobreaviso de ${diaLongo(chave)}: `)
        : null;

      const escolher = async (pessoa) => {
        fechar();
        if (pessoa === atual) return;
        await estado.editar((doc, carimbo) => atribuirDias(doc, [chave], pessoa, carimbo));
        avisar(`${maiuscula(diaCurto(chave))}: ${pessoa ? nomeDe(estado.documento, pessoa) : 'ninguém'}.`);
      };

      const ativas = pessoasAtivas(documento);
      const ausentes = ausentesDoDia(documento, chave);
      return h('div', { class: 'pilha' },
        h('p', { class: 'corpo-texto' }, atual ? `Neste dia: ${nomeDe(documento, atual)}.` : 'Ninguém escalado neste dia.'),
        ausentes.length > 0 && h('p', { class: 'corpo-texto' }, `Ausentes neste dia: ${ausentes.join(', ')}.`),
        conversa && botao({
          rotulo: `Mandar mensagem para ${primeiroNome(pessoaAtual.nome)}`, icone: 'mensagem', href: conversa, alvo: '_blank', largo: true,
        }),
        h('section', { class: 'secao' },
          h('h3', { class: 'secao-titulo' }, 'Quem fica com o celular'),
          ativas.length
            ? h('ul', { class: 'lista-pessoas' },
              ativas.map((pessoa) => opcao({
                pessoa, rotulo: pessoa.nome, escolhida: pessoa.id === atual, aoEscolher: () => escolher(pessoa.id),
              })),
              opcao({ pessoa: null, rotulo: 'Ninguém', escolhida: atual === null, aoEscolher: () => escolher(null) }))
            : h('p', { class: 'apoio-texto' }, 'Cadastre as pessoas do revezamento em Pessoas.'),
        ),
        botao({
          rotulo: 'Trocar com outro dia', icone: 'trocar', largo: true,
          aoClicar: () => { fechar(); ctx.iniciarTroca(chave); },
        }),
      );
    },
  });
}
