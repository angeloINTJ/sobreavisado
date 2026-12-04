/**
 * ajustes.js — o que se ajusta uma vez: a hora da passagem e o começo da
 * semana, e os feriados (valem para todos, vão na escala), quem usa este
 * aparelho e o tema (só neste aparelho), a sincronia, o widget e a versão.
 *
 * Ajustes não tem botão primário: nenhuma ação é "a" da tela (o mesmo desvio
 * registrado no cipar). Cada grupo tem o seu botão secundário. Os feriados
 * (ui/feriado.js) ficam logo depois da escala, porque valem para a escala toda,
 * e antes do que é só deste aparelho.
 *
 * O que se digita no grupo da escala (a hora e o começo da semana) e ainda não
 * se salvou fica num rascunho do módulo (`naoSalvoDaEscala`): toda edição
 * redesenha Ajustes (app.js), ligar ou desligar um feriado também, e o grupo
 * refaz os campos a partir da escala salva. Sem o rascunho, quem digitou uma
 * hora e tocou em "Desligar" num feriado veria o campo voltar à hora salva.
 *
 * O resultado de "Trocar o token" e de "Procurar atualização" entra numa
 * região viva só, junto do botão e no mesmo item da grade que ele (o padrão
 * de telas/ausencias.js): vazia, ela não abre folga; e a faixa que entra nela
 * não leva `role`, porque uma região viva dentro de outra é lida duas vezes.
 *
 * "Salvar ajustes da escala" guarda antes de anunciar, como os feriados
 * (ui/feriado.js): o botão fica desabilitado enquanto a edição corre, e o
 * navegador tira o foco do botão desabilitado. Guardado, a edição redesenha
 * Ajustes, e o foco vai ao botão novo; se o aparelho não guarda, o aviso diz
 * isso, nada muda, o que se digitou continua no rascunho, e o foco volta ao
 * botão, para tentar de novo.
 */
import { salvarAjustes } from '../../dominio/edicao.js';
import { ajustesDe, pessoasAtivas } from '../../dominio/escala.js';
import { ehHora } from '../../dominio/datas.js';
import { linkParaWidget, validarConexao } from '../../dominio/convite.js';
import { quandoSincronizou } from '../../dominio/textos.js';
import { aplicarAtualizacao, haAtualizacao, procurarAtualizacao, versaoEmUso } from '../atualizacao.js';
import { abrirFolha, avisar, botao, cabecalho, campo, confirmar, faixa, mostrarErros, secao } from '../componentes.js';
import { h, preencher } from '../dom.js';
import { grupoDosFeriados } from '../feriado.js';
import { TEMAS, escolherTema, temaEscolhido } from '../preferencias.js';

const ROTULO_DE_SALVAR = 'Salvar ajustes da escala';
const FALHA_AO_GUARDAR = 'Não foi possível guardar os ajustes neste aparelho. Libere espaço no navegador, ou saia do modo anônimo, e tente de novo.';
/** O id de "Salvar ajustes da escala": o foco volta a ele depois de salvar, e depois da falha. */
const ID_DE_SALVAR_A_ESCALA = 'ajustes-salvar-escala';

/** A versão mostrada em Ajustes. Acompanha o package.json. */
export const VERSAO = '0.3.0';

/** O nome do APK do widget publicado junto com o app (app/widget/). */
const APK_DO_WIDGET = 'widget/sobreavisado-widget.apk';

/** Diz se o aparelho é Android (onde o widget e o link intent:// existem). */
function ehAndroid() {
  return /Android/i.test(navigator.userAgent);
}

/**
 * O que se digitou no grupo da escala e ainda não se salvou: só os campos
 * mexidos, `{horaPassagem?, primeiroDia?}`. Vale até salvar ou até a rota
 * mudar, como o ano da lista de feriados (ui/feriado.js): uma visita nova abre
 * com o que está salvo, e o que se salvou deixa de ser rascunho, para a tela
 * mostrar a escala salva que chegar de outro aparelho.
 */
let naoSalvoDaEscala = {};
window.addEventListener('hashchange', () => { naoSalvoDaEscala = {}; });

/** Os ajustes da escala: hora da passagem e começo da semana. */
function grupoDaEscala(ctx) {
  const { estado } = ctx;
  const { horaPassagem, primeiroDia } = { ...ajustesDe(estado.documento), ...naoSalvoDaEscala };
  const hora = h('input', { type: 'time', name: 'horaPassagem', value: horaPassagem, step: '60', required: true });
  const segunda = h('input', { type: 'radio', name: 'primeiroDia', value: '1', checked: primeiroDia === 1 });
  const domingo = h('input', { type: 'radio', name: 'primeiroDia', value: '0', checked: primeiroDia === 0 });
  // O que a pessoa mexe vira rascunho na hora: a próxima edição, de qualquer grupo, redesenha a tela.
  for (const evento of ['input', 'change']) {
    hora.addEventListener(evento, () => { naoSalvoDaEscala = { ...naoSalvoDaEscala, horaPassagem: hora.value }; });
  }
  for (const opcao of [segunda, domingo]) {
    opcao.addEventListener('change', () => { naoSalvoDaEscala = { ...naoSalvoDaEscala, primeiroDia: domingo.checked ? 0 : 1 }; });
  }

  const salvar = botao({ rotulo: ROTULO_DE_SALVAR, tipo: 'submit' });
  salvar.id = ID_DE_SALVAR_A_ESCALA;
  const formulario = h('form', { class: 'formulario', novalidate: true },
    campo({
      id: 'ajuste-hora', rotulo: 'Hora da passagem do celular', controle: hora,
      ajuda: 'O dia de sobreaviso vai desta hora até a mesma hora do dia seguinte. Vale para todos.',
    }),
    h('fieldset', { class: 'campo', dataset: { campo: 'primeiroDia' } },
      h('legend', {}, 'A semana começa'),
      h('div', { class: 'opcoes opcoes-lado' },
        h('label', { class: 'opcao' }, segunda, h('span', { class: 'opcao-nome' }, 'Na segunda')),
        h('label', { class: 'opcao' }, domingo, h('span', { class: 'opcao-nome' }, 'No domingo')),
      ),
      h('p', { class: 'campo-ajuda' }, 'Muda só o desenho da semana e do mês.'),
    ),
    h('div', { class: 'acoes' }, salvar),
  );
  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (salvar.disabled) return;
    if (mostrarErros(formulario, ehHora(hora.value) ? {} : { horaPassagem: 'Escolha uma hora, como 08:00.' })) return;
    const novos = { horaPassagem: hora.value, primeiroDia: domingo.checked ? 0 : 1 };
    salvar.disabled = true;
    salvar.lastChild.textContent = 'Salvando…';
    try {
      await estado.editar((doc, carimbo) => salvarAjustes(doc, novos, carimbo));
    } catch (erro) {
      console.error(erro);
      salvar.disabled = false;
      salvar.lastChild.textContent = ROTULO_DE_SALVAR;
      // A falha chega depois de um quadro, e o navegador já tirou o foco do botão desabilitado: sem isto, ele ficaria no <body>.
      salvar.focus();
      avisar(FALHA_AO_GUARDAR);
      return;
    }
    naoSalvoDaEscala = {};
    // A edição redesenhou Ajustes e tirou do ar o botão tocado: o foco vai para o botão novo.
    document.getElementById(ID_DE_SALVAR_A_ESCALA)?.focus();
    avisar('Ajustes da escala salvos.');
  });
  return secao('Escala', formulario);
}

/** O que vale só neste aparelho: quem o usa e o tema. */
function grupoDoAparelho(ctx) {
  const { estado } = ctx;
  const eu = h('select', { name: 'eu', onchange: async () => {
    await estado.definirEu(eu.value || null);
    avisar(eu.value ? 'Pronto: a tela Agora mostra os seus próximos dias.' : 'Este aparelho não está ligado a ninguém.');
  } },
  h('option', { value: '' }, 'Ninguém em especial'),
  pessoasAtivas(estado.documento).map((pessoa) => h('option', { value: pessoa.id, selected: estado.aparelho.eu === pessoa.id }, pessoa.nome)));

  const escolhido = temaEscolhido();
  const temas = h('div', { class: 'opcoes opcoes-lado' }, TEMAS.map((tema) => h('label', { class: 'opcao' },
    h('input', { type: 'radio', name: 'tema', value: tema.id, checked: tema.id === escolhido, onchange: () => escolherTema(tema.id) }),
    h('span', { class: 'opcao-nome' }, tema.rotulo))));

  return secao('Este aparelho',
    h('div', { class: 'formulario' },
      campo({ id: 'ajuste-eu', rotulo: 'Quem usa este aparelho', controle: eu, ajuda: 'Só neste aparelho: a tela Agora mostra os próximos dias dessa pessoa.' }),
      h('fieldset', { class: 'campo' }, h('legend', {}, 'Tema'), temas),
    ),
  );
}

/** A sincronia com o GitHub. */
function grupoDaSincronia(ctx) {
  const { estado, agora } = ctx;
  if (!estado.ligada) {
    return secao('Sincronia',
      h('p', { class: 'corpo-texto' }, 'A escala está só neste aparelho. Ligue ao GitHub para os colegas verem e editarem, ou entre na escala de alguém com o convite.'),
      h('div', { class: 'acoes' },
        botao({ rotulo: 'Ligar ao GitHub', icone: 'nuvem', href: '#/conectar' }),
        botao({ rotulo: 'Entrar com um convite', icone: 'entrar', href: '#/entrar' }),
      ),
    );
  }
  const { conexao, sincronia } = estado;
  const sincronizar = botao({
    rotulo: 'Sincronizar agora', icone: 'sincronizar',
    aoClicar: async () => {
      sincronizar.disabled = true;
      sincronizar.lastChild.textContent = 'Sincronizando…';
      await estado.sincronizarAgora();
      avisar(estado.sincronia.erro ? 'A sincronia não terminou. Veja o motivo em Sincronia.' : 'Escala sincronizada.');
    },
  });
  const sair = botao({
    rotulo: 'Sair da escala', peso: 'destrutivo', icone: 'sem_nuvem',
    aoClicar: async () => {
      if (!(await confirmar({
        titulo: 'Sair da escala neste aparelho?',
        texto: 'A cópia da escala sai deste aparelho, e ele para de sincronizar. A escala dos colegas não muda. Para voltar, abra o convite de novo.',
        rotulo: 'Sair da escala', destrutivo: true,
      }))) return;
      await estado.sair();
      avisar('Este aparelho saiu da escala.');
      ctx.navegar('#/');
    },
  });
  const trocar = botao({
    rotulo: 'Trocar a chave', icone: 'chave',
    aoClicar: async () => {
      if (!(await confirmar({
        titulo: 'Trocar a chave da escala?',
        texto: 'A escala é cifrada de novo com uma chave nova. Os outros aparelhos, e o widget, param de abrir a escala até receber o convite novo. Use quando um convite foi parar onde não devia.',
        rotulo: 'Trocar a chave',
      }))) return;
      try {
        await estado.trocarChave();
        avisar('Chave trocada. Mande o convite novo a quem está no revezamento.');
        ctx.navegar('#/convite');
      } catch (erro) {
        avisar(`Não foi possível trocar a chave. ${erro.message}`);
      }
    },
  });

  const trocarToken = botao({
    rotulo: 'Trocar o token', icone: 'chave',
    aoClicar: () => abrirFolha({
      titulo: 'Trocar o token',
      conteudo: (fechar) => {
        const token = h('input', { type: 'password', name: 'token', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
        const resultado = h('div', { class: 'faixa-viva', 'aria-live': 'polite' });
        const salvar = botao({ rotulo: 'Salvar token', peso: 'primario', tipo: 'submit' });
        const formulario = h('form', { class: 'formulario', novalidate: true },
          h('p', { class: 'corpo-texto' }, 'Use quando o token do GitHub venceu ou foi revogado. A chave e a escala continuam as mesmas; os colegas precisam do convite novo, que leva o token novo.'),
          campo({ id: 'novo-token', rotulo: 'Token novo do GitHub', controle: token, ajuda: 'Refinado, só para o repositório da escala, com leitura e escrita em Contents.' }),
          h('div', {}, resultado, h('div', { class: 'acoes' }, salvar)));
        formulario.addEventListener('submit', async (evento) => {
          evento.preventDefault();
          const valor = token.value.trim();
          const { token: erro } = validarConexao({ ...estado.conexao, token: valor });
          if (mostrarErros(formulario, erro ? { token: erro } : {})) return;
          salvar.disabled = true;
          salvar.lastChild.textContent = 'Conferindo…';
          try {
            await estado.trocarToken(valor);
            fechar();
            avisar('Token trocado. Mande o convite novo aos colegas.');
            ctx.navegar('#/convite');
          } catch (falha) {
            preencher(resultado, faixa(falha.message, 'perigo'));
            salvar.disabled = false;
            salvar.lastChild.textContent = 'Salvar token';
          }
        });
        return formulario;
      },
    }),
  });

  return secao('Sincronia',
    h('dl', { class: 'ficha' },
      h('div', {}, h('dt', {}, 'Repositório'), h('dd', { class: 'dado-texto' }, `${conexao.dono}/${conexao.repo}`)),
      h('div', {}, h('dt', {}, 'Arquivo'), h('dd', { class: 'dado-texto' }, conexao.caminho)),
      h('div', {}, h('dt', {}, 'Última sincronia'), h('dd', {}, sincronia.ultimaEm ? quandoSincronizou(new Date(sincronia.ultimaEm), agora) : 'Ainda não sincronizou')),
    ),
    sincronia.erro && faixa(sincronia.erro.mensagem, sincronia.erro.tipo === 'rede' ? 'neutro' : 'alerta'),
    h('div', { class: 'acoes' },
      sincronizar,
      botao({ rotulo: 'Convidar colegas', icone: 'compartilhar', href: '#/convite' }),
      trocarToken,
      trocar,
      sair,
    ),
  );
}

/** O widget Android: baixar o app e configurá-lo com o convite deste aparelho. */
function grupoDoWidget(ctx) {
  const { estado } = ctx;
  const android = ehAndroid();
  return secao('Widget na tela inicial',
    h('p', { class: 'corpo-texto' }, 'O widget mostra na tela inicial do Android quem está com o celular, até quando e a semana. É um app à parte, só do widget, instalado fora da Play Store.'),
    !android && h('p', { class: 'apoio-texto' }, 'Abra estes Ajustes no Chrome do celular Android para instalar e configurar o widget.'),
    android && h('ol', { class: 'passos' },
      h('li', {}, 'Baixe e instale o app do widget. O Android pede para permitir a instalação de apps do Chrome.'),
      h('li', {}, 'Toque em "Configurar o widget": o app recebe o convite deste aparelho.'),
      h('li', {}, 'No app do widget, toque em "Adicionar o widget à tela inicial".'),
    ),
    android && h('div', { class: 'acoes' },
      botao({ rotulo: 'Baixar o app do widget', icone: 'baixar', href: APK_DO_WIDGET }),
      estado.ligada
        ? botao({ rotulo: 'Configurar o widget', icone: 'widget', href: linkParaWidget(estado.conexao) })
        : h('p', { class: 'apoio-texto' }, 'Para configurar o widget, ligue a escala ao GitHub ou entre com um convite.'),
    ),
  );
}

/** A versão do app e a procura de atualização. */
function grupoDaVersao() {
  const carimbo = h('span', { class: 'dado-texto' }, '…');
  versaoEmUso().then((versao) => { carimbo.textContent = versao ?? 'sem service worker'; });
  const resultado = h('div', { class: 'faixa-viva', 'aria-live': 'polite' });
  const procurar = botao({
    rotulo: 'Procurar atualização', icone: 'sincronizar',
    aoClicar: async () => {
      procurar.disabled = true;
      procurar.lastChild.textContent = 'Procurando…';
      const achado = await procurarAtualizacao();
      procurar.disabled = false;
      procurar.lastChild.textContent = 'Procurar atualização';
      if (achado === 'nova' || haAtualizacao()) {
        preencher(resultado, faixa(h('div', { class: 'pilha-curta' }, h('p', {}, 'Há uma versão nova do app.'),
          botao({ rotulo: 'Atualizar agora', peso: 'secundario', aoClicar: aplicarAtualizacao })), 'positivo'));
      } else {
        preencher(resultado, h('p', { class: 'apoio-texto' }, achado === 'em_dia' ? 'O app está na versão mais nova.' : 'Sem conexão para procurar. Tente de novo com rede.'));
      }
    },
  });
  return secao('Versão',
    h('p', { class: 'corpo-texto' }, `Sobreavisado ${VERSAO} · `, carimbo),
    h('div', {}, resultado, h('div', { class: 'acoes' }, procurar)),
  );
}

/**
 * @param {object} ctx
 * @returns {{titulo: string, conteudo: Node[], formulario: true}}
 */
export function telaAjustes(ctx) {
  return {
    titulo: 'Ajustes',
    formulario: true,
    conteudo: [
      cabecalho({ titulo: 'Ajustes' }),
      grupoDaEscala(ctx),
      grupoDosFeriados(ctx),
      grupoDoAparelho(ctx),
      grupoDaSincronia(ctx),
      grupoDoWidget(ctx),
      grupoDaVersao(),
    ],
  };
}
