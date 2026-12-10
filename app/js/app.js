/**
 * app.js — a casca do Sobreavisado: partida, rotas, redesenho e os momentos
 * em que a escala sincroniza.
 *
 * COMO O APP DESENHA
 * ------------------
 * Não há framework nem estado de tela: a cada troca de rota, e a cada
 * mudança na escala, a tela atual é montada de novo a partir dos dados. Uma
 * tela é uma função `(ctx, ...parametros) => {titulo, conteudo, formulario?}`.
 * Telas marcadas como `formulario` não são redesenhadas por uma sincronia
 * (apagaria o que está sendo digitado); um aviso diz que a escala mudou.
 *
 * A rota mora no fragmento da URL (#/mes/2026-12): o botão de voltar do
 * aparelho funciona, e nada da navegação precisa de servidor. O convite
 * também chega no fragmento (#convite=...), é lido na hora e sai da URL.
 *
 * QUANDO SINCRONIZA
 * -----------------
 * Ao abrir, ao voltar para a frente (passados 30 s da última), quando a rede
 * volta, a cada 5 minutos com o app aberto, e logo depois de cada edição
 * (estado.js). O relógio redesenha a tela Agora a cada minuto: o "até" e o
 * "em quanto tempo" andam sozinhos, e a passagem do celular aparece sem
 * recarregar.
 */
import { ArmazemIndexedDB } from './dados/armazem.js';
import { API_DO_GITHUB } from './dados/github.js';
import { lerConvite } from './dominio/convite.js';
import { Equipes } from './equipes.js';
import { ErroDeConviteRevogado, ErroDeConviteUsado } from './estado.js';
import { aplicarAtualizacao, iniciarAtualizacao } from './ui/atualizacao.js';
import { avisar, botao, faixa, fecharFlutuantes } from './ui/componentes.js';
import { h, icone, preencher } from './ui/dom.js';
import { gavetaDeAjustes, rotaUsaSeletorDeEquipe } from './ui/menu.js';
import { adminPermitidoEmAlguma } from './ui/permissoes.js';
import { definirModoAdmin, iniciarTema, modoAdmin } from './ui/preferencias.js';
import { telaAgora } from './ui/telas/agora.js';
import { telaAjustes } from './ui/telas/ajustes.js';
import { telaAusencia, telaAusencias } from './ui/telas/ausencias.js';
import { telaConectar, telaConvite, telaEntrar } from './ui/telas/conexao.js';
import { telaConstrutor } from './ui/telas/construtor.js';
import { rotaDoMes, telaMes } from './ui/telas/mes.js';
import { telaPassar } from './ui/telas/passar.js';
import { telaPedido, telaPedidos } from './ui/telas/pedido.js';
import { telaPessoa, telaPessoas } from './ui/telas/pessoas.js';
import { telaProposta } from './ui/telas/proposta.js';

/** Os três destinos principais da navegação inferior. Ajustes fica no menu hambúrguer. */
const DESTINOS = [
  { raiz: '', rotulo: 'Agora', icone: 'agora', href: '#/' },
  { raiz: 'mes', rotulo: 'Mês', icone: 'mes', href: '#/mes' },
  { raiz: 'pessoas', rotulo: 'Pessoas', icone: 'pessoas', href: '#/pessoas' },
];

/** Telas que pertencem a um destino sem começar com o nome dele. */
const DESTINO_DE = {
  montar: 'mes', modelo: 'mes', passar: 'mes', proposta: 'mes', pedido: 'mes', pedidos: 'mes', ausencias: 'pessoas', conectar: 'ajustes', convite: 'ajustes', entrar: '',
};

/** As rotas. ":x" captura o segmento. A ordem importa: "pessoas/nova" antes de "pessoas/:id", e "ausencias/nova" antes de "ausencias/:id". */
const ROTAS = [
  ['', (ctx) => telaAgora(ctx)],
  ['mes', (ctx) => telaMes(ctx)],
  ['mes/:mes', (ctx, mes) => telaMes(ctx, mes)],
  // O construtor da escala. #/modelo e #/modelo/<mês> eram as rotas da semana modelo, que ele substituiu: ficam como
  // apelidos dele, para o link guardado e o histórico do navegador continuarem abrindo a tela de montar o mês.
  ['montar', (ctx) => telaConstrutor(ctx)],
  ['montar/:mes', (ctx, mes) => telaConstrutor(ctx, mes)],
  ['modelo', (ctx) => telaConstrutor(ctx)],
  ['modelo/:mes', (ctx, mes) => telaConstrutor(ctx, mes)],
  ['proposta/:mes', (ctx, mes) => telaProposta(ctx, mes)],
  ['passar', (ctx) => telaPassar(ctx)],
  ['pedidos', (ctx) => telaPedidos(ctx)],
  ['pedido/:id', (ctx, id) => telaPedido(ctx, id)],
  ['pessoas', (ctx) => telaPessoas(ctx)],
  ['pessoas/nova', (ctx) => telaPessoa(ctx)],
  ['pessoas/:id', (ctx, id) => telaPessoa(ctx, id)],
  ['ausencias', (ctx) => telaAusencias(ctx)],
  ['ausencias/nova', (ctx) => telaAusencia(ctx)],
  ['ausencias/:id', (ctx, id) => telaAusencia(ctx, id)],
  ['ajustes', (ctx) => telaAjustes(ctx)],
  ['ajustes/:categoria', (ctx, categoria) => telaAjustes(ctx, categoria)],
  ['conectar', (ctx) => telaConectar(ctx)],
  ['convite', (ctx) => telaConvite(ctx)],
  ['entrar', (ctx) => telaEntrar(ctx)],
].map(([padrao, tela]) => ({ segmentos: padrao ? padrao.split('/') : [], tela }));

const INTERVALO_DE_SINCRONIA = 5 * 60_000;
const VOLTA_MINIMA = 30_000;
const UM_MINUTO = 60_000;

const raizDoApp = document.getElementById('app');

/**
 * A raiz da API do GitHub. Em localhost, e só lá, a preferência
 * `sobreavisado:api` = "falsa" aponta para o GitHub falso de tools/servir.mjs
 * (o teste de ponta a ponta). Em produção ela é ignorada.
 */
function raizDaApi() {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  try {
    if (local && localStorage.getItem('sobreavisado:api') === 'falsa') return `${location.origin}/api-falsa`;
  } catch { /* sem localStorage: a API de verdade */ }
  return API_DO_GITHUB;
}

/**
 * Os segmentos da rota atual ("#/mes/2026-12" -> ["mes", "2026-12"]). Um endereço
 * mal codificado ("#/pessoas/%E0%A4%A") não decodifica: `decodeURIComponent`
 * lançaria uma exceção, e a tela não mudaria. O caminho inteiro vira um segmento
 * só, que não é rota nenhuma (nenhuma rota de um segmento tem parâmetro), e a
 * tela diz que a página não existe.
 */
function segmentosDaRota() {
  const caminho = location.hash.replace(/^#\/?/, '').split('?')[0];
  if (!caminho) return [];
  try {
    return caminho.split('/').map(decodeURIComponent);
  } catch {
    return [caminho];
  }
}

/** A tela da rota atual e os parâmetros dela, ou null. */
function resolverRota(segmentos) {
  for (const rota of ROTAS) {
    if (rota.segmentos.length !== segmentos.length) continue;
    const parametros = [];
    const casa = rota.segmentos.every((parte, indice) => {
      if (parte.startsWith(':')) { parametros.push(segmentos[indice]); return true; }
      return parte === segmentos[indice];
    });
    if (casa) return { tela: rota.tela, parametros };
  }
  return null;
}

/** A barra de navegação, com o destino atual marcado. */
function navegacao(segmentos) {
  const raiz = DESTINO_DE[segmentos[0]] ?? segmentos[0] ?? '';
  return h('nav', { class: 'nav', 'aria-label': 'Principal' },
    h('ul', {}, DESTINOS.map((destino) => h('li', {},
      h('a', { href: destino.href, 'aria-current': destino.raiz === raiz ? 'page' : null },
        icone(destino.icone, 24), destino.rotulo)))));
}

/**
 * O que identifica o elemento em foco, para devolver o foco a ele depois de
 * um redesenho na mesma tela (o relógio redesenha a cada minuto, e quem
 * navega pelo teclado não pode perder o lugar).
 * @returns {{id?: string, rotulo?: string, texto?: string}|null}
 */
function marcaDoFoco() {
  const ativo = document.activeElement;
  if (!ativo || ativo === document.body || !raizDoApp.contains(ativo)) return null;
  return { id: ativo.id || undefined, rotulo: ativo.getAttribute('aria-label') || undefined, texto: ativo.textContent?.trim() || undefined, tag: ativo.tagName };
}

/** Devolve o foco ao elemento equivalente da tela redesenhada. */
function devolverFoco({ id, rotulo, texto, tag }) {
  let alvo = id ? document.getElementById(id) : null;
  alvo ??= rotulo ? raizDoApp.querySelector(`[aria-label="${CSS.escape(rotulo)}"]`) : null;
  alvo ??= [...raizDoApp.querySelectorAll(tag)].find((elemento) => elemento.textContent?.trim() === texto) ?? null;
  alvo?.focus({ preventScroll: true });
}

async function iniciar() {
  iniciarTema();
  let equipes;
  try {
    equipes = new Equipes({ armazem: await ArmazemIndexedDB.abrir(), api: raizDaApi() });
    await equipes.carregar();
  } catch (erro) {
    console.error(erro);
    preencher(raizDoApp, h('p', { class: 'falha' },
      'Não foi possível abrir o armazenamento deste navegador. Saia do modo anônimo, ou libere o armazenamento de sites, e abra o app de novo.'));
    return;
  }

  /** A versão nova à espera, para o aviso no topo. */
  let atualizacaoPendente = false;
  /** A rota desenhada por último: troca de rota leva o foco ao título. */
  let rotaDesenhada = null;
  /** A tela em exibição (para saber se é formulário). */
  let telaAtual = null;
  /** A escala mudou por sincronia enquanto um formulário estava aberto. */
  let mudouDuranteFormulario = false;
  /** Verdadeiro enquanto um link #convite=... está entrando automaticamente. */
  let entrandoPorConvite = false;
  /** Verdadeiro quando a gaveta lateral de ajustes está aberta. */
  let menuAberto = false;

  function alternarMenu(abrir = !menuAberto) {
    menuAberto = Boolean(abrir);
    const gaveta = document.getElementById('gaveta-ajustes');
    const fundo = document.querySelector('.gaveta-fundo');
    const botaoMenu = document.querySelector('.hamburger');
    gaveta?.classList.toggle('aberta', menuAberto);
    gaveta?.setAttribute('aria-hidden', menuAberto ? 'false' : 'true');
    fundo?.classList.toggle('aberta', menuAberto);
    botaoMenu?.setAttribute('aria-expanded', menuAberto ? 'true' : 'false');
    document.body.style.overflow = menuAberto ? 'hidden' : '';
    if (menuAberto) {
      gaveta?.querySelector('nav a')?.focus();
    } else if (botaoMenu && gaveta?.contains(document.activeElement)) {
      botaoMenu.focus();
    }
  }

  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && menuAberto) alternarMenu(false);
  });

  const ctx = {
    equipes,
    get estado() { return equipes.estado; },
    agora: new Date(),
    conviteRecebido: null,
    troca: null,
    navegar(rota) {
      if (location.hash === rota) desenhar();
      else location.hash = rota;
    },
    iniciarTroca(chave) {
      ctx.troca = chave;
      ctx.navegar(rotaDoMes(Number(chave.slice(0, 4)), Number(chave.slice(5, 7))));
      desenhar();
    },
    cancelarTroca() {
      ctx.troca = null;
      desenhar();
    },
  };

  /** Lê um convite do fragmento da URL, se houver, tira da URL e entra automaticamente. */
  async function receberConvite() {
    if (!location.hash.startsWith('#convite=')) return false;
    let convite;
    try {
      convite = lerConvite(location.hash);
    } catch (erro) {
      ctx.conviteRecebido = { erro: erro.message };
      history.replaceState(null, '', `${location.pathname}${location.search}#/entrar`);
      return false;
    }
    if (equipes.rebaixariaAcesso(convite)) {
      ctx.conviteRecebido = { convite, rebaixamento: true };
      history.replaceState(null, '', `${location.pathname}${location.search}#/entrar`);
      return false;
    }
    // O convite não fica na barra de endereço nem no histórico.
    history.replaceState(null, '', `${location.pathname}${location.search}#/`);
    entrandoPorConvite = true;
    preencher(raizDoApp, h('div', { class: 'casca casca-com-nav' },
      h('header', { class: 'topo' }, h('div', { class: 'topo-moldura' },
        h('span', { class: 'marca' }, 'Sobreavisado'),
      )),
      h('main', { id: 'conteudo', class: 'conteudo' },
        h('h1', {}, 'Entrando na escala…'),
        h('p', { class: 'corpo-texto', role: 'status' }, 'Baixando e conferindo os dados da equipe.'),
      ),
    ));
    try {
      await equipes.entrarComConvite(convite);
      if (convite.superAdmin === true) definirModoAdmin(true);
      ctx.conviteRecebido = null;
    } catch (erro) {
      ctx.conviteRecebido = (erro instanceof ErroDeConviteRevogado || erro instanceof ErroDeConviteUsado)
        ? { erro: erro.message }
        : { convite, erro: erro.message };
      history.replaceState(null, '', `${location.pathname}${location.search}#/entrar`);
    } finally {
      entrandoPorConvite = false;
    }
    desenhar();
    return true;
  }

  function desenhar() {
    if (entrandoPorConvite) return;
    ctx.agora = new Date();
    const segmentos = segmentosDaRota();
    if (segmentos.length === 1 && segmentos[0] === 'ajustes') {
      history.replaceState(null, '', `${location.pathname}${location.search}#/ajustes/aparelho`);
    }
    const rota = resolverRota(segmentos);
    const chaveDaRota = location.hash;
    if (chaveDaRota !== rotaDesenhada) {
      fecharFlutuantes();
      menuAberto = false;
      document.body.style.overflow = '';
      if (ctx.troca && segmentos[0] !== 'mes') ctx.troca = null;
      mudouDuranteFormulario = false;
    }

    if (segmentos[0] === 'pedido' && segmentos.length === 2 && !Object.hasOwn(equipes.estado.documento.pedidos, segmentos[1])) {
      const outra = equipes.encontrarPorPedido(segmentos[1]);
      if (outra) equipes.selecionar(outra).catch(() => {});
    }

    const tela = rota
      ? rota.tela(ctx, ...rota.parametros)
      : { titulo: 'Página não encontrada', conteudo: [h('p', { class: 'corpo-texto' }, 'Esta página não existe no app. '), h('a', { href: '#/' }, 'Voltar para Agora')] };
    telaAtual = tela;
    document.title = tela.titulo === 'Sobreavisado' ? 'Sobreavisado' : `${tela.titulo} · Sobreavisado`;

    const mesmaRota = chaveDaRota === rotaDesenhada;
    const mesmoMes = segmentos[0] === 'mes' && (rotaDesenhada === '#/mes' || rotaDesenhada?.startsWith('#/mes/'));
    const rolagem = (mesmaRota || mesmoMes) ? window.scrollY : 0;
    const foco = mesmaRota ? marcaDoFoco() : null;
    const seletorDeEquipe = rota && rotaUsaSeletorDeEquipe(segmentos, equipes) && h('select', {
      class: 'topo-equipe',
      'aria-label': 'Equipe',
      onchange: (evento) => { equipes.selecionar(evento.target.value); },
    }, equipes.todas.map(({ id, nome }) => h('option', { value: id, selected: id === equipes.ativa.id }, nome)));

    preencher(raizDoApp, h('div', { class: 'casca casca-com-nav' },
      h('header', { class: 'topo' }, h('div', { class: 'topo-moldura' },
        h('div', { class: 'topo-esquerda' },
          h('button', {
            class: 'hamburger',
            type: 'button',
            'aria-label': 'Menu de ajustes',
            title: 'Menu de ajustes',
            'aria-expanded': menuAberto ? 'true' : 'false',
            'aria-controls': 'gaveta-ajustes',
            onclick: () => alternarMenu(),
          }, icone('menu', 24)),
          h('a', { class: 'marca', href: '#/' }, 'Sobreavisado'),
        ),
        h('div', { class: 'topo-direita' },
          seletorDeEquipe,
          equipes.algumaLigada && h('button', {
            class: 'botao-icone', type: 'button', 'aria-label': 'Sincronizar agora', title: 'Sincronizar agora',
            onclick: () => equipes.sincronizarTodas(),
          }, icone('sincronizar')),
        ),
      )),
      gavetaDeAjustes(ctx, {
        aberta: menuAberto,
        fechar: () => alternarMenu(false),
      }),
      navegacao(segmentos),
      h('main', { id: 'conteudo', class: tela.ampla ? 'conteudo conteudo-amplo' : 'conteudo' },
        atualizacaoPendente && faixa(h('div', { class: 'pilha-curta' },
          h('p', {}, 'Há uma versão nova do app.'),
          botao({ rotulo: 'Atualizar agora', aoClicar: aplicarAtualizacao })), 'positivo', { role: 'status' }),
        equipes.avisoRevogacao && faixa(h('div', { class: 'pilha-curta' },
          h('p', {}, equipes.avisoRevogacao),
          botao({ rotulo: 'Dispensar', peso: 'discreto', aoClicar: () => equipes.limparAvisoRevogacao() })), 'perigo', { role: 'alert' }),
        tela.conteudo),
    ));
    window.scrollTo(0, rolagem);
    if (foco) devolverFoco(foco);
    if (chaveDaRota !== rotaDesenhada) {
      raizDoApp.querySelector('h1')?.focus({ preventScroll: true });
      rotaDesenhada = chaveDaRota;
    }
  }

  equipes.addEventListener('mudou', ({ detail: { equipeId, motivo } }) => {
    if (motivo === 'sincronizando') return;
    // O acesso de uma equipe pode mudar numa sincronia (dominio/acessos.js): sem nenhuma equipe que permita o modo
    // administrador, a preferência se desliga, para ele não voltar calado se a permissão voltar.
    if (modoAdmin() && !adminPermitidoEmAlguma(ctx)) definirModoAdmin(false);
    if (motivo === 'revogado') {
      fecharFlutuantes();
      if (menuAberto) alternarMenu(false);
      ctx.troca = null;
      mudouDuranteFormulario = false;
      if (!equipes.ehSuperAdmin && !equipes.todas.some((entrada) => entrada.estado.ligada
        && (entrada.permissoes === null || entrada.permissoes?.includes('admin')))) {
        definirModoAdmin(false);
      }
      if (!equipes.algumaLigada) {
        history.replaceState(null, '', `${location.pathname}${location.search}#/`);
      }
      desenhar();
      avisar(equipes.avisoRevogacao || 'Seu convite foi revogado. O acesso neste aparelho foi encerrado.');
      return;
    }
    if (motivo === 'equipe') {
      ctx.troca = null;
      mudouDuranteFormulario = false;
      if (!document.querySelector('dialog[open]')) desenhar();
      return;
    }
    if (equipeId !== equipes.ativa.id) {
      if (segmentosDaRota().length === 0 && !document.querySelector('dialog[open]')) desenhar();
      return;
    }
    if (telaAtual?.formulario && telaAtual?.preservarNaEdicao && motivo === 'edicao') return;
    if (telaAtual?.formulario && ['recebido', 'sincronizado', 'erro'].includes(motivo)) {
      if (motivo === 'recebido' && !mudouDuranteFormulario) {
        if (typeof telaAtual.aoReceber === 'function') {
          telaAtual.aoReceber();
          return;
        }
        mudouDuranteFormulario = true;
        avisar('A escala mudou em outro aparelho. Ao sair desta tela, você vê a versão nova.');
      }
      return;
    }
    // Um diálogo aberto (a folha de um dia) não é fechado por uma sincronia.
    if (document.querySelector('dialog[open]') && motivo !== 'edicao') return;
    desenhar();
  });

  window.addEventListener('hashchange', () => {
    receberConvite().then((tratado) => {
      if (!tratado) desenhar();
    });
  });

  if (!(await receberConvite())) desenhar();

  iniciarAtualizacao(() => {
    atualizacaoPendente = true;
    if (!telaAtual?.formulario) desenhar();
  });

  // Sincronia: agora, ao voltar para a frente, quando a rede volta, e de tempos em tempos.
  let ultimaVolta = Date.now();
  if (equipes.algumaLigada) equipes.sincronizarTodas();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (Date.now() - ultimaVolta > VOLTA_MINIMA) equipes.sincronizarTodas();
    ultimaVolta = Date.now();
    if (!telaAtual?.formulario && !document.querySelector('dialog[open]')) desenhar();
  });
  window.addEventListener('online', () => equipes.sincronizarTodas());
  setInterval(() => { if (!document.hidden) equipes.sincronizarTodas(); }, INTERVALO_DE_SINCRONIA);

  // O relógio: a tela Agora e o mês andam sozinhos (o "até", a passagem, o dia de hoje).
  setInterval(() => {
    if (document.hidden || telaAtual?.formulario || document.querySelector('dialog[open]')) return;
    desenhar();
  }, UM_MINUTO);
}

iniciar();
