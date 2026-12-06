/**
 * agora.js — a tela de abertura: quem está com o celular do sobreaviso agora.
 *
 * O que ela responde, de cima para baixo, na ordem em que se pergunta:
 *   1. quem está com o celular (a foto grande; tocar nela abre o WhatsApp);
 *   2. até quando e quem recebe depois;
 *   3. como fica a semana;
 *   4. quando são os meus próximos dias (se o aparelho sabe quem eu sou), e um
 *      aviso se algum deles cai numa ausência minha.
 *
 * Logo abaixo de quem está com o celular, uma faixa por mês diz o que falta
 * para a escala valer: o mês de agora sem escala aceita (os dias ficam sem
 * ninguém) e cada proposta que espera aceite ("Falta Bruno e Carla aceitarem
 * a escala de janeiro."), com o caminho para ela (ui/proposta.js). Depois,
 * "Esperando você": os pedidos de troca que quem usa o aparelho pode aceitar
 * agora (ui/pedido.js).
 *
 * Sem ninguém agora, o botão abre a folha do dia de hoje, onde quem usa o
 * aparelho pode ficar com o dia (por decisão, ui/dia.js): ninguém escolhe o
 * dia por outra pessoa.
 *
 * O título da tela é o nome de quem está de sobreaviso, no estilo display:
 * é a única coisa que se lê de longe. A ação primária é mandar mensagem para
 * essa pessoa.
 */
import { ajustesDe, nomeDe, pessoasAtivas } from '../../dominio/escala.js';
import { linkDoWhatsApp } from '../../dominio/contatos.js';
import { chaveDe, diaDaSemana } from '../../dominio/datas.js';
import { plantaoAgora, proximosPlantoes, semana } from '../../dominio/plantao.js';
import {
  DIAS_CURTOS, diaLongo, emQuantoTempo, intervaloDeDias, maiuscula, primeiroNome, quandoMuda,
} from '../../dominio/textos.js';
import { avisoDeConflito } from '../ausencia.js';
import { botao, estadoVazio, secao } from '../componentes.js';
import { abrirDia } from '../dia.js';
import { h } from '../dom.js';
import { faixaDaHora, faixaSomenteLeitura, podeEditarEquipe } from '../hora.js';
import { avatar } from '../pessoa.js';
import { esperandoVoce } from '../pedido.js';
import { adminAtivo, podeVer } from '../permissoes.js';
import { faixasDasPropostas } from '../proposta.js';
import { linhaDeSincronia } from '../sincronia.js';

/** A pessoa do documento com o id junto, ou null. */
function pessoaDe(documento, id) {
  return id && documento.pessoas[id] ? { id, ...documento.pessoas[id] } : null;
}

/** O cartão de quem está com o celular agora. */
function cartaoDeAgora(ctx) {
  const { estado, agora } = ctx;
  const documento = estado.documento;
  const { horaPassagem } = ajustesDe(documento);
  const plantao = plantaoAgora(documento, agora, { horaPassagem });
  const pessoa = pessoaDe(documento, plantao.pessoa);
  const conversa = pessoa?.telefone ? linkDoWhatsApp(pessoa.telefone) : null;
  const proxima = pessoaDe(documento, plantao.proxima);

  const foto = conversa
    ? h('a', { class: 'agora-foto', href: conversa, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Mandar mensagem para ${pessoa.nome} no WhatsApp` }, avatar(pessoa, 96))
    : h('span', { class: 'agora-foto' }, avatar(pessoa, 96));

  let prazo;
  if (!plantao.fimEm) {
    prazo = h('p', { class: 'apoio-texto' }, pessoa ? 'Nenhuma troca marcada nos próximos dois meses.' : 'Ninguém escalado nos próximos dois meses.');
  } else if (pessoa) {
    prazo = [
      h('p', { class: 'agora-prazo' }, `Até ${quandoMuda(plantao.fimEm, agora)}`),
      h('p', { class: 'apoio-texto' }, `O celular muda de mão ${emQuantoTempo(plantao.fimEm, agora)}.`),
    ];
  } else {
    // Ninguém agora: o que importa é quem assume, e quando. (Depois de um bloco
    // sem ninguém vem sempre alguém: blocos vizinhos têm pessoas diferentes.)
    prazo = [
      h('p', { class: 'agora-prazo' }, `${primeiroNome(proxima?.nome ?? 'Alguém')} assume ${quandoMuda(plantao.fimEm, agora)}`),
      h('p', { class: 'apoio-texto' }, `${maiuscula(emQuantoTempo(plantao.fimEm, agora))}.`),
    ];
  }

  let acao;
  const podeEditar = podeEditarEquipe(ctx);
  if (conversa) {
    acao = botao({ rotulo: 'Mandar mensagem no WhatsApp', peso: 'primario', icone: 'mensagem', href: conversa, alvo: '_blank', largo: true });
  } else if (pessoa && podeVer(ctx, 'pessoas')) {
    acao = botao({ rotulo: `Cadastrar o WhatsApp de ${primeiroNome(pessoa.nome)}`, peso: 'secundario', href: `#/pessoas/${pessoa.id}`, largo: true });
  } else if (!pessoa && podeEditar) {
    acao = botao({ rotulo: 'Abrir o dia de hoje', peso: 'primario', icone: 'mes', largo: true, aoClicar: () => abrirDia(ctx, plantao.dia) });
  }

  return h('section', { class: 'cartao agora', 'aria-labelledby': 'agora-nome' },
    h('p', { class: 'agora-rotulo' }, 'De sobreaviso agora'),
    h('div', { class: 'agora-pessoa' },
      foto,
      h('div', { class: 'agora-texto' },
        h('h1', { id: 'agora-nome', class: 'agora-nome', tabindex: '-1' }, pessoa ? pessoa.nome : 'Ninguém escalado'),
        prazo,
      ),
    ),
    acao,
    pessoa && plantao.ate && h('div', { class: 'agora-depois' },
      h('span', { class: 'rotulo-texto' }, 'Depois'),
      avatar(proxima, 32),
      h('span', { class: 'agora-depois-nome' }, proxima ? proxima.nome : 'Ninguém'),
    ),
  );
}

/** A faixa da semana: sete dias com a foto de quem fica com o celular. */
export function faixaDaSemana(ctx, chave) {
  const { estado, agora } = ctx;
  const documento = estado.documento;
  const { primeiroDia } = ajustesDe(documento);
  const hoje = chaveDe(agora);
  return h('ol', { class: 'semana' },
    semana(documento, chave, hoje, primeiroDia).map((dia) => {
      const pessoa = pessoaDe(documento, dia.pessoa);
      return h('li', {},
        h('button', {
          class: 'semana-dia', type: 'button', 'aria-current': dia.hoje ? 'date' : null,
          'aria-label': `${maiuscula(diaLongo(dia.chave))}${dia.hoje ? ', hoje' : ''}: ${pessoa ? pessoa.nome : 'ninguém'}`,
          onclick: () => abrirDia(ctx, dia.chave),
        },
        h('span', { class: 'semana-dia-nome' }, DIAS_CURTOS[diaDaSemana(dia.chave)]),
        h('span', { class: 'semana-dia-numero' }, String(Number(dia.chave.slice(8)))),
        avatar(pessoa, 32),
        h('span', { class: 'semana-dia-pessoa' }, pessoa ? primeiroNome(pessoa.nome) : '—')),
      );
    }),
  );
}

/** Os próximos dias de quem usa este aparelho. */
function meusDias(ctx) {
  if (!podeEditarEquipe(ctx)) return null;
  const { estado, agora } = ctx;
  const eu = estado.aparelho.eu;
  const documento = estado.documento;
  if (!eu || !documento.pessoas[eu] || documento.pessoas[eu].removida) {
    return h('p', { class: 'apoio-texto' }, 'Diga em Ajustes quem usa este aparelho para ver aqui os seus próximos dias. ',
      h('a', { href: '#/ajustes/aparelho' }, 'Abrir Ajustes'));
  }
  const blocos = proximosPlantoes(documento, eu, chaveDe(agora));
  const bloco = secao(`Próximos dias de ${primeiroNome(nomeDe(documento, eu))}`,
    blocos.length
      ? h('ul', { class: 'lista-simples' }, blocos.map((item) => h('li', { class: 'linha-bloco' },
        h('span', {}, maiuscula(intervaloDeDias(item.inicio, item.fim))),
        h('span', { class: 'apoio-texto' }, item.dias === 1 ? '1 dia' : `${item.dias} dias`),
      )))
      : h('p', { class: 'apoio-texto' }, 'Nenhum dia nos próximos dois meses.'),
  );
  bloco.classList.add('secao-cartao');
  return bloco;
}

/** O cartão de sobreaviso de uma equipe quando há múltiplas equipes no aparelho. */
function cartaoDaEquipe(ctx, entrada, ativaId) {
  const { equipes, agora } = ctx;
  const { id, nome, estado, somenteLeitura: equipeLeitura } = entrada;
  const ativa = id === ativaId;
  const somenteLeitura = Boolean(equipeLeitura && !adminAtivo(ctx, id));
  const documento = estado.documento;
  const { horaPassagem } = ajustesDe(documento);

  const cabeca = h('div', { class: 'agora-equipe-cabeca' },
    h('div', { class: 'agora-equipe-identidade' },
      h('h2', { class: 'agora-equipe-nome' }, nome),
      somenteLeitura && h('span', { class: 'selo' }, 'Só visualização'),
    ),
    h('div', { class: 'agora-equipe-acoes' },
      ativa
        ? h('span', { class: 'selo selo-positivo' }, 'Em exibição')
        : botao({ rotulo: 'Ver semana', peso: 'discreto', aoClicar: () => equipes.selecionar(id) }),
    ),
  );

  if (pessoasAtivas(documento).length === 0) {
    const cadastrar = !somenteLeitura && podeVer(ctx, 'pessoas', id) && botao({
      rotulo: 'Cadastrar pessoa', peso: ativa ? 'primario' : 'secundario', icone: 'mais', largo: true,
      aoClicar: async () => {
        await equipes.selecionar(id);
        ctx.navegar('#/pessoas/nova');
      },
    });
    return h('section', { class: 'cartao agora', dataset: { ativa: ativa ? 'true' : null } },
      cabeca,
      h('p', { class: 'apoio-texto' }, 'Ninguém no revezamento ainda.'),
      cadastrar && h('div', { class: 'agora-equipe-rodape' }, cadastrar),
    );
  }

  const plantao = plantaoAgora(documento, agora, { horaPassagem });
  const pessoa = pessoaDe(documento, plantao.pessoa);
  const conversa = pessoa?.telefone ? linkDoWhatsApp(pessoa.telefone) : null;
  const proxima = pessoaDe(documento, plantao.proxima);

  const foto = conversa
    ? h('a', { class: 'agora-foto', href: conversa, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Mandar mensagem para ${pessoa.nome} no WhatsApp` }, avatar(pessoa, 64))
    : h('span', { class: 'agora-foto' }, avatar(pessoa, 64));

  let prazo;
  if (!plantao.fimEm) {
    prazo = h('p', { class: 'apoio-texto' }, pessoa ? 'Nenhuma troca marcada nos próximos dois meses.' : 'Ninguém escalado nos próximos dois meses.');
  } else if (pessoa) {
    prazo = [
      h('p', { class: 'agora-prazo' }, `Até ${quandoMuda(plantao.fimEm, agora)}`),
      h('p', { class: 'apoio-texto' }, `O celular muda de mão ${emQuantoTempo(plantao.fimEm, agora)}.`),
    ];
  } else {
    prazo = [
      h('p', { class: 'agora-prazo' }, `${primeiroNome(proxima?.nome ?? 'Alguém')} assume ${quandoMuda(plantao.fimEm, agora)}`),
      h('p', { class: 'apoio-texto' }, `${maiuscula(emQuantoTempo(plantao.fimEm, agora))}.`),
    ];
  }

  let acao;
  if (conversa) {
    acao = botao({ rotulo: 'Mandar mensagem no WhatsApp', peso: ativa ? 'primario' : 'secundario', icone: 'mensagem', href: conversa, alvo: '_blank', largo: true });
  } else if (pessoa && !somenteLeitura && podeVer(ctx, 'pessoas', id)) {
    acao = botao({
      rotulo: `Cadastrar o WhatsApp de ${primeiroNome(pessoa.nome)}`, peso: 'secundario', largo: true,
      aoClicar: async () => {
        await equipes.selecionar(id);
        ctx.navegar(`#/pessoas/${pessoa.id}`);
      },
    });
  } else if (!pessoa && !somenteLeitura) {
    acao = botao({
      rotulo: 'Abrir o dia de hoje', peso: ativa ? 'primario' : 'secundario', icone: 'mes', largo: true,
      aoClicar: async () => {
        await equipes.selecionar(id);
        abrirDia({ ...ctx, estado }, plantao.dia);
      },
    });
  }

  const depois = pessoa && plantao.ate && h('div', { class: 'agora-depois' },
    h('span', { class: 'rotulo-texto' }, 'Depois'),
    avatar(proxima, 32),
    h('span', { class: 'agora-depois-nome' }, proxima ? proxima.nome : 'Ninguém'),
  );

  return h('section', { class: 'cartao agora', dataset: { ativa: ativa ? 'true' : null } },
    cabeca,
    h('div', { class: 'agora-pessoa' },
      foto,
      h('div', { class: 'agora-texto' },
        h('p', { class: 'agora-nome-equipe' }, pessoa ? pessoa.nome : 'Ninguém escalado'),
        prazo,
      ),
    ),
    (acao || depois) && h('div', { class: 'agora-equipe-rodape' }, acao, depois),
  );
}

/**
 * @param {object} ctx
 * @returns {{titulo: string, conteudo: Node, ampla?: boolean}}
 */
export function telaAgora(ctx) {
  const { equipes, estado, agora } = ctx;
  if (equipes && equipes.todas.length > 1) {
    const ativa = equipes.ativa;
    const cartoes = equipes.todas.map((entrada) => cartaoDaEquipe(ctx, entrada, ativa.id));
    const seletor = h('div', { class: 'chips', role: 'group', 'aria-label': 'Detalhes da equipe' },
      equipes.todas.map(({ id, nome }) => h('button', {
        class: 'chip', type: 'button', 'aria-pressed': id === ativa.id ? 'true' : 'false',
        onclick: () => equipes.selecionar(id),
      }, nome)));
    const conteudo = [
      h('header', { class: 'cabeca' }, h('h1', { tabindex: '-1' }, 'De sobreaviso agora')),
      h('div', { class: 'agora-equipes' }, cartoes),
      seletor,
      faixaSomenteLeitura(ctx),
    ];
    if (pessoasAtivas(ativa.estado.documento).length > 0) {
      conteudo.push(
        faixaDaHora(ctx),
        faixasDasPropostas(ctx),
        h('div', { class: 'grade-painel' },
          h('div', { class: 'painel-principal' },
            secao(`Esta semana · ${ativa.nome}`, faixaDaSemana(ctx, chaveDe(agora))),
            avisoDeConflito(ctx),
          ),
          h('div', { class: 'painel-lateral' },
            esperandoVoce(ctx),
            meusDias(ctx),
          ),
        ),
      );
    }
    conteudo.push(linhaDeSincronia(ctx));
    return { titulo: 'De sobreaviso agora', ampla: true, conteudo };
  }

  const documento = estado.documento;

  if (pessoasAtivas(documento).length === 0) {
    return {
      titulo: 'Sobreavisado',
      conteudo: [
        h('header', { class: 'cabeca' }, h('h1', { tabindex: '-1' }, 'Escala do sobreaviso')),
        faixaSomenteLeitura(ctx),
        estadoVazio('Ninguém no revezamento ainda. Cadastre as pessoas que dividem o celular do sobreaviso.',
          h('div', { class: 'acoes' },
            podeVer(ctx, 'pessoas') && botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' }),
            !estado.ligada && podeVer(ctx, 'equipes') && botao({ rotulo: 'Entrar com um convite', icone: 'entrar', href: '#/entrar' }),
          )),
        linhaDeSincronia(ctx),
      ],
    };
  }

  const pessoa = pessoaDe(documento, plantaoAgora(documento, agora, { horaPassagem: ajustesDe(documento).horaPassagem }).pessoa);
  return {
    titulo: pessoa ? `${pessoa.nome} está de sobreaviso` : 'Sobreavisado',
    ampla: true,
    conteudo: [
      h('div', { class: 'grade-painel' },
        h('div', { class: 'painel-principal' },
          cartaoDeAgora(ctx),
          faixaSomenteLeitura(ctx),
          faixaDaHora(ctx),
          faixasDasPropostas(ctx),
          avisoDeConflito(ctx),
        ),
        h('div', { class: 'painel-lateral' },
          esperandoVoce(ctx),
          meusDias(ctx),
        ),
      ),
      secao('Esta semana', faixaDaSemana(ctx, chaveDe(agora))),
      linhaDeSincronia(ctx),
    ],
  };
}
