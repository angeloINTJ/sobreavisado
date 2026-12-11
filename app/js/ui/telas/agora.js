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
 * Com mais de uma equipe, quem está de plantão em duas delas em horários que
 * se cruzam (o conflito que passou pela corrida entre dois arquivos,
 * dominio/vinculos.js) aparece numa faixa, logo depois das faixas dos meses:
 * os de todas as equipes que este aparelho lê, cada cruzamento uma vez
 * (ui/vinculo.js).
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
import { chaveDe, diaDaSemana, somarDias } from '../../dominio/datas.js';
import { plantaoAgora, proximosPlantoes, semanaCentrada } from '../../dominio/plantao.js';
import {
  DIAS_CURTOS, diaLongo, emQuantoTempo, intervaloDeDias, maiuscula, primeiroNome, quandoMuda,
} from '../../dominio/textos.js';
import { avisoDeConflito } from '../ausencia.js';
import { abrirFolha, botao, estadoVazio, secao } from '../componentes.js';
import { abrirDia } from '../dia.js';
import { h } from '../dom.js';
import { criarCarrosselHorizontal } from '../gesto.js';
import { faixaDaHora, podeEditarEquipe } from '../hora.js';
import { avatar } from '../pessoa.js';
import { esperandoVoce } from '../pedido.js';
import { adminAtivo, podeEscolherUsuario, podeVer } from '../permissoes.js';
import { faixasDasPropostas } from '../proposta.js';
import { linhaDeSincronia } from '../sincronia.js';
import { faixaDosConflitos } from '../vinculo.js';

/** A pessoa do documento com o id junto, ou null. */
function pessoaDe(documento, id) {
  return id && documento.pessoas[id] ? { id, ...documento.pessoas[id] } : null;
}

/** Texto do prazo do plantão atual. */
function textoDoPrazo(plantao, agora, pessoa, proxima) {
  if (!plantao.fimEm) {
    return [h('p', { class: 'apoio-texto' }, pessoa ? 'Nenhuma troca marcada nos próximos dois meses.' : 'Ninguém escalado nos próximos dois meses.')];
  }
  if (pessoa) {
    return [
      h('p', { class: 'agora-prazo' }, `Até ${quandoMuda(plantao.fimEm, agora)}`),
      h('p', { class: 'apoio-texto' }, `O celular muda de mão ${emQuantoTempo(plantao.fimEm, agora)}.`),
    ];
  }
  return [
    h('p', { class: 'agora-prazo' }, `${primeiroNome(proxima?.nome ?? 'Alguém')} assume ${quandoMuda(plantao.fimEm, agora)}`),
    h('p', { class: 'apoio-texto' }, `${maiuscula(emQuantoTempo(plantao.fimEm, agora))}.`),
  ];
}

/** Abre a caixa sobreposta com os detalhes do plantão atual e ações da pessoa. */
function abrirDetalhesDoPlantao(ctx, { id, nome, estado, somenteLeitura }) {
  const { agora, equipes } = ctx;
  const documento = estado.documento;
  const { horaPassagem } = ajustesDe(documento);
  const semPessoas = pessoasAtivas(documento).length === 0;
  const plantao = plantaoAgora(documento, agora, { horaPassagem });
  const pessoa = semPessoas ? null : pessoaDe(documento, plantao.pessoa);
  const conversa = pessoa?.telefone ? linkDoWhatsApp(pessoa.telefone) : null;
  const proxima = semPessoas ? null : pessoaDe(documento, plantao.proxima);

  abrirFolha({
    titulo: nome || 'De sobreaviso agora',
    conteudo: (fechar) => {
      let acaoPrincipal = null;
      if (semPessoas && !somenteLeitura && podeVer(ctx, 'pessoas', id)) {
        acaoPrincipal = botao({
          rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais',
          aoClicar: async () => {
            fechar();
            if (id && equipes) await equipes.selecionar(id);
            ctx.navegar('#/pessoas/nova');
          },
        });
      } else if (conversa) {
        acaoPrincipal = botao({ rotulo: 'Mandar mensagem no WhatsApp', peso: 'primario', icone: 'mensagem', href: conversa, alvo: '_blank' });
      } else if (pessoa && !somenteLeitura && podeVer(ctx, 'pessoas', id)) {
        acaoPrincipal = botao({
          rotulo: `Cadastrar o WhatsApp de ${primeiroNome(pessoa.nome)}`, peso: 'secundario',
          aoClicar: async () => {
            fechar();
            if (id && equipes) await equipes.selecionar(id);
            ctx.navegar(`#/pessoas/${pessoa.id}`);
          },
        });
      } else if (!semPessoas && !pessoa && !somenteLeitura) {
        acaoPrincipal = botao({
          rotulo: 'Abrir o dia de hoje', peso: 'primario', icone: 'mes',
          aoClicar: async () => {
            fechar();
            if (id && equipes) await equipes.selecionar(id);
            abrirDia({ ...ctx, estado }, plantao.dia);
          },
        });
      }

      const verMes = id && equipes && equipes.todas.length > 1 && botao({
        rotulo: `Ver mês de ${nome}`, peso: 'secundario', icone: 'mes',
        aoClicar: async () => {
          fechar();
          await equipes.selecionar(id);
          ctx.navegar('#/mes');
        },
      });

      const prazo = semPessoas
        ? [h('p', { class: 'apoio-texto' }, 'Ninguém no revezamento ainda.')]
        : textoDoPrazo(plantao, agora, pessoa, proxima);

      return h('div', { class: 'pilha' },
        h('div', { class: 'agora-pessoa' },
          avatar(pessoa, 96),
          h('div', { class: 'agora-texto' },
            h('p', { class: 'agora-nome-equipe' }, pessoa ? pessoa.nome : 'Ninguém escalado'),
            prazo,
          ),
        ),
        pessoa && plantao.ate && h('div', { class: 'agora-depois' },
          h('span', { class: 'rotulo-texto' }, 'Depois'),
          avatar(proxima, 32),
          h('span', { class: 'agora-depois-nome' }, proxima ? proxima.nome : 'Ninguém'),
        ),
        (acaoPrincipal || verMes) && h('div', { class: 'acoes' }, acaoPrincipal, verMes),
      );
    },
  });
}

/** O cartão em destaque de quem está com o celular agora (equipe única). */
function cartaoDeAgora(ctx) {
  const { estado, agora, equipes } = ctx;
  const documento = estado.documento;
  const { horaPassagem } = ajustesDe(documento);
  const plantao = plantaoAgora(documento, agora, { horaPassagem });
  const pessoa = pessoaDe(documento, plantao.pessoa);
  const somenteLeitura = !podeEditarEquipe(ctx);

  return h('section', { class: 'cartao agora agora-destaque agora-destaque-unica', 'aria-labelledby': 'agora-nome' },
    h('button', {
      type: 'button',
      class: 'agora-cartao-botao',
      'aria-label': `${pessoa ? pessoa.nome : 'Ninguém escalado'}. Ver detalhes`,
      onclick: () => abrirDetalhesDoPlantao(ctx, { id: equipes?.ativa.id, nome: null, estado, somenteLeitura }),
    },
    avatar(pessoa, 128),
    h('div', { class: 'agora-destaque-texto' },
      h('p', { class: 'agora-rotulo' }, 'De sobreaviso agora'),
      h('h1', { id: 'agora-nome', class: 'agora-nome', tabindex: '-1' }, pessoa ? pessoa.nome : 'Ninguém escalado'),
      h('span', { class: 'apoio-texto' }, 'Ver detalhes'),
    )),
  );
}

/** Quantas semanas à frente ou atrás da atual a tela inicial está mostrando. */
let deslocamentoSemana = 0;

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const caminho = location.hash.replace(/^#\/?/, '').split('?')[0];
    if (caminho !== '') deslocamentoSemana = 0;
  });
}

/** Rótulo curto da semana, sempre em 1 linha. */
function rotuloDaSemana(deslocamento) {
  if (deslocamento === 0) return 'Esta semana';
  if (deslocamento === 1) return 'Próxima semana';
  if (deslocamento === -1) return 'Semana passada';
  return deslocamento > 1 ? `Em ${deslocamento} semanas` : `Há ${-deslocamento} semanas`;
}

/** A faixa da semana: sete dias centrados em `centro`. */
export function faixaDaSemana(ctx, centro, equipeId = null) {
  const { estado, agora, equipes } = ctx;
  const documento = estado.documento;
  const hoje = chaveDe(agora);
  return h('ol', { class: 'semana' },
    semanaCentrada(documento, centro, hoje).map((dia) => {
      const pessoa = pessoaDe(documento, dia.pessoa);
      return h('li', {},
        h('button', {
          class: 'semana-dia', type: 'button', 'aria-current': dia.hoje ? 'date' : null,
          'aria-label': `${maiuscula(diaLongo(dia.chave))}${dia.hoje ? ', hoje' : ''}: ${pessoa ? pessoa.nome : 'ninguém'}`,
          onclick: async () => {
            if (equipeId && equipes && equipes.ativa.id !== equipeId) await equipes.selecionar(equipeId);
            abrirDia({ ...ctx, estado }, dia.chave);
          },
        },
        h('span', { class: 'semana-dia-nome' }, DIAS_CURTOS[diaDaSemana(dia.chave)]),
        h('span', { class: 'semana-dia-numero' }, String(Number(dia.chave.slice(8)))),
        avatar(pessoa, 32),
        h('span', { class: 'semana-dia-pessoa' }, pessoa ? primeiroNome(pessoa.nome) : '—')),
      );
    }),
  );
}

/** A seção da semana com título, intervalo fixo, atalho Hoje e carrossel fluido. */
function secaoDaSemana(ctx, { estado, equipeId = null, nomeEquipe = null, grupo = [] }) {
  const hoje = chaveDe(ctx.agora);
  const criarFaixa = (desloc) => faixaDaSemana({ ...ctx, estado }, somarDias(hoje, desloc * 7), equipeId);
  const intervaloDe = (desloc) => {
    const dias = semanaCentrada(estado.documento, somarDias(hoje, desloc * 7), hoje);
    return maiuscula(intervaloDeDias(dias[0].chave, dias[6].chave));
  };

  const tituloEl = h('h2', { class: 'secao-titulo' }, '');
  const intervaloEl = h('p', { class: 'apoio-texto semana-intervalo' }, '');
  const botaoHoje = h('button', {
    type: 'button',
    class: 'link-acao',
    'aria-label': 'Voltar para esta semana',
    title: 'Voltar para esta semana',
    onclick: () => navegarGrupo(-deslocamentoSemana),
  }, 'Hoje');

  function atualizarCabeca(desloc) {
    const base = rotuloDaSemana(desloc);
    tituloEl.textContent = nomeEquipe ? `${base} · ${nomeEquipe}` : base;
    intervaloEl.textContent = intervaloDe(desloc);
    const naAtual = desloc === 0;
    if (naAtual) {
      botaoHoje.dataset.inativo = '';
      botaoHoje.setAttribute('aria-hidden', 'true');
      botaoHoje.tabIndex = -1;
    } else {
      delete botaoHoje.dataset.inativo;
      botaoHoje.removeAttribute('aria-hidden');
      botaoHoje.removeAttribute('tabindex');
    }
  }

  atualizarCabeca(deslocamentoSemana);

  const carrossel = criarCarrosselHorizontal({
    indiceInicial: deslocamentoSemana,
    painelAtual: criarFaixa(deslocamentoSemana),
    criarVizinho: (indice) => criarFaixa(indice),
    aoPassoContinuo: (indiceAtual) => {
      for (const item of grupo) item.atualizarCabeca(indiceAtual);
    },
    aoConfirmar: (_passoTotal, _painel, indiceFinal) => {
      deslocamentoSemana = indiceFinal;
      for (const item of grupo) item.atualizarCabeca(deslocamentoSemana);
    },
    aoEspelhar: (estadoEspelho) => {
      for (const item of grupo) {
        if (item !== registro) item.carrossel.espelhar(estadoEspelho);
      }
    },
  });

  const registro = { carrossel, atualizarCabeca, criarFaixa };
  grupo.push(registro);

  function navegarGrupo(passo) {
    if (!passo) return;
    const destino = deslocamentoSemana + passo;
    for (const item of grupo) item.atualizarCabeca(destino);
    grupo.forEach((item, indice) => {
      const painelAlvo = Math.abs(passo) > 1 ? item.criarFaixa(destino) : null;
      item.carrossel.irPara(passo, painelAlvo, {
        notificar: indice === 0,
      });
    });
  }

  const cabeca = h('div', { class: 'secao-cabeca secao-cabeca-semana' },
    tituloEl,
    h('div', { class: 'cabeca-acoes' },
      botaoHoje,
    ),
  );

  return h('section', { class: 'secao' },
    cabeca,
    intervaloEl,
    carrossel.elemento,
  );
}

/** Os próximos dias de quem usa este aparelho. */
function meusDias(ctx) {
  if (!podeEditarEquipe(ctx)) return null;
  const { estado, agora } = ctx;
  const eu = estado.aparelho.eu;
  const documento = estado.documento;
  if (!eu || !documento.pessoas[eu] || documento.pessoas[eu].removida) {
    // O Super administrador não precisa de pessoa, e o aparelho travado pelo convite não a escolhe em Ajustes.
    if (ctx.equipes?.ehSuperAdmin || !podeEscolherUsuario(ctx)) return null;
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

/** O cartão em destaque de quem está de sobreaviso em uma equipe. */
function cartaoDaEquipe(ctx, entrada) {
  const { agora } = ctx;
  const { id, nome, estado, somenteLeitura: equipeLeitura } = entrada;
  const somenteLeitura = Boolean(equipeLeitura && !adminAtivo(ctx, id));
  const documento = estado.documento;
  const { horaPassagem } = ajustesDe(documento);
  const semPessoas = pessoasAtivas(documento).length === 0;
  const plantao = semPessoas ? null : plantaoAgora(documento, agora, { horaPassagem });
  const pessoa = plantao ? pessoaDe(documento, plantao.pessoa) : null;
  const rotuloPessoa = pessoa ? pessoa.nome : 'Ninguém escalado';

  return h('section', { class: 'cartao agora agora-destaque' },
    h('div', { class: 'agora-destaque-cabeca' },
      h('div', { class: 'agora-destaque-equipe' },
        h('span', { class: 'agora-equipe-etiqueta' }, 'Equipe'),
        h('h2', { class: 'agora-equipe-nome' }, nome),
      ),
    ),
    h('button', {
      type: 'button',
      class: 'agora-cartao-botao',
      'aria-label': `${nome}: ${rotuloPessoa}. Ver detalhes`,
      onclick: () => abrirDetalhesDoPlantao(ctx, { id, nome, estado, somenteLeitura }),
    },
    avatar(pessoa, 128),
    h('div', { class: 'agora-destaque-texto' },
      h('p', { class: 'agora-nome-destaque' }, rotuloPessoa),
      h('span', { class: 'apoio-texto' }, 'Ver detalhes'),
    )),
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
    const cartoes = equipes.todas.map((entrada) => cartaoDaEquipe(ctx, entrada));
    const grupoSemanas = [];
    const semanas = equipes.todas
      .filter((entrada) => pessoasAtivas(entrada.estado.documento).length > 0)
      .map((entrada) => secaoDaSemana(ctx, { estado: entrada.estado, equipeId: entrada.id, nomeEquipe: entrada.nome, grupo: grupoSemanas }));
    const conteudo = [
      h('header', { class: 'cabeca' }, h('h1', { tabindex: '-1' }, 'De sobreaviso agora')),
      h('div', { class: 'agora-equipes' }, cartoes),
      faixaDaHora(ctx),
      faixasDasPropostas(ctx),
      faixaDosConflitos(ctx, { todas: true }),
    ];
    if (semanas.length > 0 || pessoasAtivas(ativa.estado.documento).length > 0) {
      conteudo.push(
        h('div', { class: 'grade-painel' },
          h('div', { class: 'painel-principal' },
            semanas.length > 0 && h('div', { class: 'agora-semanas' }, semanas),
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
          faixaDaHora(ctx),
          faixasDasPropostas(ctx),
          avisoDeConflito(ctx),
        ),
        h('div', { class: 'painel-lateral' },
          esperandoVoce(ctx),
          meusDias(ctx),
        ),
      ),
      secaoDaSemana(ctx, { estado }),
      linhaDeSincronia(ctx),
    ],
  };
}
