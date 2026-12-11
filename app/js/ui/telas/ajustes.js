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
import { MAXIMO_DO_NOME, limparNomeDaEquipe } from '../../equipes.js';
import { salvarAjustes } from '../../dominio/edicao.js';
import { ajustesDe, nomeDe, ordemDoRodizio, pessoasAtivas } from '../../dominio/escala.js';
import { definirHoraComoAdmin, efetivarHoraPassagem, proporHoraPassagem } from '../../dominio/hora.js';
import { ehHora } from '../../dominio/datas.js';
import { linkParaWidget, validarConexao } from '../../dominio/convite.js';
import { quandoSincronizou } from '../../dominio/textos.js';
import { aplicarAtualizacao, haAtualizacao, procurarAtualizacao, versaoEmUso } from '../atualizacao.js';
import { abrirFolha, avisar, botao, cabecalho, campo, confirmar, estadoVazio, faixa, mostrarErros, secao } from '../componentes.js';
import { h, preencher } from '../dom.js';
import { grupoDeExportar } from '../exportar.js';
import { grupoDosFeriados } from '../feriado.js';
import { faixaDaHora, podeEditarEquipe } from '../hora.js';
import { RESUMO_LICENCA, TEXTO_LICENCA_MIT, textoAvisosDeTerceiros } from '../licenca.js';
import { CATEGORIAS_DE_AJUSTES, VERSAO } from '../menu.js';
import {
  acessoIndisponivel, adminAtivo, listarPermissoesDaEquipe, podeEscolherUsuario, podeUsarAdmin, podeVer, travaDeQuemUsa,
} from '../permissoes.js';
import { textoDaTrava } from '../pessoa.js';
import {
  CORES_DE_DESTAQUE, TEMAS, corDeDestaque, definirModoAdmin, escolherCorDeDestaque, escolherTema, modoAdmin,
  temaEscolhido,
} from '../preferencias.js';
import { dadosParaWidget } from './conexao.js';

export { VERSAO };

const ROTULO_DE_SALVAR = 'Salvar ajustes da escala';
const FALHA_AO_GUARDAR = 'Não foi possível guardar os ajustes neste aparelho. Libere espaço no navegador, ou saia do modo anônimo, e tente de novo.';
/** O id de "Salvar ajustes da escala": o foco volta a ele depois de salvar, e depois da falha. */
const ID_DE_SALVAR_A_ESCALA = 'ajustes-salvar-escala';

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
let equipeDoNaoSalvo = null;
window.addEventListener('hashchange', () => { naoSalvoDaEscala = {}; equipeDoNaoSalvo = null; });

/** Gerenciamento das equipes no aparelho: criar, abrir, renomear, entrar por convite e remover. */
function grupoDasEquipes(ctx) {
  const { equipes } = ctx;
  if (!equipes) return null;
  const todas = equipes.todas;
  const ativa = equipes.ativa;

  const abrirRenomear = (item) => abrirFolha({
    titulo: 'Renomear equipe',
    conteudo: (fechar) => {
      const nome = h('input', { type: 'text', name: 'nome', value: item.nome, maxlength: String(MAXIMO_DO_NOME), required: true });
      const salvar = botao({ rotulo: 'Salvar nome', peso: 'primario', tipo: 'submit' });
      const formulario = h('form', { class: 'formulario', novalidate: true },
        campo({ id: 'equipe-renomear', rotulo: 'Nome da equipe', controle: nome }),
        h('div', { class: 'acoes' }, salvar));
      formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        const limpo = limparNomeDaEquipe(nome.value);
        if (mostrarErros(formulario, limpo ? {} : { nome: 'Informe o nome da equipe.' })) return;
        fechar();
        await equipes.renomear(item.id, limpo);
        avisar(`Equipe renomeada para ${limpo}.`);
      });
      return formulario;
    },
  });

  const abrirNova = () => abrirFolha({
    titulo: 'Nova equipe',
    conteudo: (fechar) => {
      const nome = h('input', { type: 'text', name: 'nome', maxlength: String(MAXIMO_DO_NOME), required: true });
      const criar = botao({ rotulo: 'Criar equipe', peso: 'primario', icone: 'mais', tipo: 'submit' });
      const formulario = h('form', { class: 'formulario', novalidate: true },
        campo({
          id: 'equipe-nova', rotulo: 'Nome da equipe', controle: nome,
          ajuda: 'Por exemplo: Eletrônica ou Predial. Cada equipe tem sua própria planilha.',
        }),
        h('div', { class: 'acoes' }, criar));
      formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        const limpo = limparNomeDaEquipe(nome.value);
        if (mostrarErros(formulario, limpo ? {} : { nome: 'Informe o nome da equipe.' })) return;
        fechar();
        await equipes.criar(limpo);
        avisar(`Equipe ${limpo} criada. Cadastre as pessoas ou ligue ao GitHub.`);
      });
      return formulario;
    },
  });

  return secao('Equipes',
    h('ul', { class: 'lista' }, todas.map((item) => {
      const ehAtiva = item.id === ativa.id;
      const detalhe = item.estado.ligada
        ? `${item.estado.conexao.dono}/${item.estado.conexao.repo} · ${item.estado.conexao.caminho}`
        : 'Só neste aparelho';
      return h('li', { class: 'equipe-linha', dataset: { ativa: ehAtiva ? 'true' : null } },
        h('div', { class: 'equipe-info' },
          h('strong', { class: 'item-titulo' }, item.nome),
          h('span', { class: 'apoio-texto' }, detalhe),
        ),
        h('div', { class: 'acoes' },
          ehAtiva
            ? h('span', { class: 'selo selo-positivo' }, 'Ativa')
            : botao({ rotulo: 'Abrir', aoClicar: () => equipes.selecionar(item.id) }),
          botao({ rotulo: 'Renomear', peso: 'discreto', aoClicar: () => abrirRenomear(item) }),
          todas.length > 1 && botao({
            rotulo: 'Remover', peso: 'destrutivo',
            aoClicar: async () => {
              if (!(await confirmar({
                titulo: `Remover a equipe ${item.nome} deste aparelho?`,
                texto: 'A cópia desta equipe sai deste aparelho. Se ela estiver ligada ao GitHub, a escala dos colegas continua lá.',
                rotulo: 'Remover', destrutivo: true,
              }))) return;
              await equipes.remover(item.id);
              avisar(`Equipe ${item.nome} removida deste aparelho.`);
            },
          }),
        ),
      );
    })),
    h('div', { class: 'acoes' },
      botao({ rotulo: 'Nova equipe', icone: 'mais', aoClicar: abrirNova }),
      botao({ rotulo: 'Entrar com um convite', icone: 'entrar', href: '#/entrar' }),
    ),
  );
}

/** Os ajustes da escala: hora da passagem e começo da semana. */
function grupoDaEscala(ctx) {
  const { estado, equipes } = ctx;
  const titulo = equipes && equipes.todas.length > 1 ? `Escala · ${equipes.ativa.nome}` : 'Escala';
  const ativaId = equipes?.ativa.id ?? null;
  if (ativaId !== equipeDoNaoSalvo) {
    naoSalvoDaEscala = {};
    equipeDoNaoSalvo = ativaId;
  }
  const atual = ajustesDe(estado.documento);
  if (!podeEditarEquipe(ctx)) {
    return secao(titulo,
      faixaDaHora(ctx),
      h('dl', { class: 'ficha' },
        h('div', {}, h('dt', {}, 'Hora da passagem do celular'), h('dd', {}, atual.horaPassagem)),
        h('div', {}, h('dt', {}, 'A semana começa'), h('dd', {}, atual.primeiroDia === 1 ? 'Na segunda' : 'No domingo')),
      ),
    );
  }
  const { horaPassagem, primeiroDia } = { ...atual, ...naoSalvoDaEscala };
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
  const ajudaHora = adminAtivo(ctx)
    ? 'Modo administrador: a nova hora passa a valer na hora.'
    : 'Mudar a hora precisa da aprovação de todos no revezamento.';
  const formulario = h('form', { class: 'formulario', novalidate: true },
    campo({
      id: 'ajuste-hora', rotulo: 'Hora da passagem do celular', controle: hora,
      ajuda: ajudaHora,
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
    const docAtual = estado.documento;
    const horaMudou = novos.horaPassagem !== ajustesDe(docAtual).horaPassagem;
    const semanaMudou = novos.primeiroDia !== ajustesDe(docAtual).primeiroDia;
    const adminOuUnica = adminAtivo(ctx) || ordemDoRodizio(docAtual).length <= 1;
    const eu = estado.aparelho.eu;
    if (horaMudou && !adminOuUnica && (!eu || !ordemDoRodizio(docAtual).includes(eu))) {
      mostrarErros(formulario, {
        horaPassagem: podeEscolherUsuario(ctx)
          ? 'Escolha quem usa este aparelho em "Este aparelho" para propor a mudança de hora.'
          : 'Só quem está no revezamento propõe a mudança de hora, e quem usa este aparelho não está nele.',
      });
      return;
    }

    salvar.disabled = true;
    salvar.lastChild.textContent = 'Salvando…';
    let aviso = 'Ajustes da escala salvos.';
    try {
      await estado.editar((doc, carimbo) => {
        if (!horaMudou) return salvarAjustes(doc, novos, carimbo);
        if (adminOuUnica) {
          const comSemana = semanaMudou
            ? salvarAjustes(doc, { horaPassagem: ajustesDe(doc).horaPassagem, primeiroDia: novos.primeiroDia }, carimbo)
            : doc;
          return definirHoraComoAdmin(comSemana, novos.horaPassagem, { t: carimbo.t + (semanaMudou ? 1 : 0), por: carimbo.por });
        }
        const comSemana = semanaMudou
          ? salvarAjustes(doc, { horaPassagem: ajustesDe(doc).horaPassagem, primeiroDia: novos.primeiroDia }, carimbo)
          : doc;
        const { documento: proposta } = proporHoraPassagem(comSemana, eu, novos.horaPassagem, { t: carimbo.t + (semanaMudou ? 1 : 0), por: carimbo.por });
        const efetivado = efetivarHoraPassagem(proposta, { t: carimbo.t + 2, por: carimbo.por });
        if (efetivado === proposta) aviso = 'Mudança de horário proposta. Falta os colegas aprovarem.';
        return efetivado;
      });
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
    avisar(aviso);
  });
  return secao(titulo, faixaDaHora(ctx), formulario);
}

/** O que vale só neste aparelho: quem o usa, tema e cor de destaque. */
function grupoDoAparelho(ctx) {
  const { estado } = ctx;
  const eu = h('select', { name: 'eu', onchange: async () => {
    // A trava pode ter chegado depois de a tela se desenhar: só o convite muda quem usa o aparelho.
    if (!podeEscolherUsuario(ctx)) {
      avisar('O convite deste aparelho passou a travar quem o usa. Para mudar, peça a quem convidou você.');
      ctx.navegar(location.hash || '#/ajustes/aparelho');
      return;
    }
    await estado.definirEu(eu.value || null);
    avisar(eu.value ? 'Pronto: a tela Agora mostra os seus próximos dias.' : 'Este aparelho não está ligado a ninguém.');
  } },
  // "Ninguém": sem pessoa, e destravado. "Ninguém em especial" é só o convite que trava sem pessoa (ui/emitidos.js).
  h('option', { value: '' }, 'Ninguém'),
  pessoasAtivas(estado.documento).map((pessoa) => h('option', { value: pessoa.id, selected: estado.aparelho.eu === pessoa.id }, pessoa.nome)));

  const escolhido = temaEscolhido();
  const tema = h('select', {
    name: 'tema',
    onchange: () => {
      escolherTema(tema.value);
    },
  }, TEMAS.map((item) => h('option', { value: item.id, selected: item.id === escolhido }, item.rotulo)));

  const corAtual = corDeDestaque();
  const cores = h('div', { class: 'opcoes opcoes-cores' }, CORES_DE_DESTAQUE.map((cor) => h('label', { class: 'opcao' },
    h('input', {
      type: 'radio',
      name: 'cor',
      value: cor.id,
      checked: cor.id === corAtual,
      onchange: () => escolherCorDeDestaque(cor.id),
    }),
    h('span', { class: 'amostra-de-cor', 'aria-hidden': 'true', dataset: { acento: cor.id } }),
    h('span', { class: 'opcao-nome' }, cor.rotulo))));

  const admin = h('input', {
    type: 'checkbox',
    name: 'admin',
    checked: modoAdmin(),
    onchange: () => {
      definirModoAdmin(admin.checked);
      avisar(admin.checked ? 'Modo administrador ativado neste aparelho.' : 'Modo administrador desativado.');
      ctx.navegar(location.hash || '#/ajustes/aparelho');
    },
  });

  const ehSuper = Boolean(ctx.equipes?.ehSuperAdmin);
  const podeAdmin = podeUsarAdmin(ctx);
  const podeEditar = podeEditarEquipe(ctx);
  const podeEscolher = podeEscolherUsuario(ctx);
  const sufixo = ctx.equipes && ctx.equipes.todas.length > 1 ? ` (${ctx.equipes.ativa.nome})` : '';
  let blocoQuemUsa;
  if (!podeEditar) {
    blocoQuemUsa = null;
  } else if (!podeEscolher) {
    // Travado pelo convite: só ele muda quem usa o aparelho, e o modo administrador não solta a trava.
    const trava = travaDeQuemUsa(ctx);
    const texto = textoDaTrava(trava, trava === 'pessoa' ? nomeDe(estado.documento, estado.aparelho.eu) : '');
    blocoQuemUsa = texto && h('div', { class: 'campo' },
      h('span', { class: 'campo-rotulo' }, `Quem usa este aparelho${sufixo}`),
      h('p', { class: 'corpo-texto' }, h('strong', {}, texto.quem)),
      h('p', { class: 'campo-ajuda' }, texto.porque));
  } else {
    blocoQuemUsa = campo({
      id: 'ajuste-eu',
      rotulo: `Quem usa este aparelho${sufixo}`,
      controle: eu,
      ajuda: ehSuper
        ? 'Opcional: só se quiser ver os próximos dias de alguém na tela Agora.'
        : 'Só neste aparelho: a tela Agora mostra os próximos dias dessa pessoa.',
    });
  }

  return secao('Este aparelho',
    h('div', { class: 'formulario' },
      ehSuper && h('div', { class: 'campo' },
        h('span', { class: 'campo-rotulo' }, 'Perfil neste aparelho'),
        h('p', { class: 'corpo-texto' }, h('strong', {}, 'Super administrador')),
        h('p', { class: 'campo-ajuda' }, 'Acesso total em todas as equipes, sem vínculo fixo com uma equipe ou pessoa.')),
      blocoQuemUsa,
      campo({ id: 'ajuste-tema', rotulo: 'Tema', controle: tema }),
      podeAdmin && h('div', { class: 'campo' },
        h('label', { class: 'caixa' }, admin, h('span', {}, 'Modo administrador')),
        h('p', { class: 'campo-ajuda' }, 'Só neste aparelho: permite editar qualquer dia, preencher meses passados e mudar a hora direto.')),
      h('fieldset', { class: 'campo' },
        h('legend', {}, 'Cor de destaque'),
        cores,
        h('p', { class: 'campo-ajuda' }, 'Cor única dos botões, links e abas ativas neste aparelho.')),
    ),
  );
}

/** A sincronia com o GitHub. */
function grupoDaSincronia(ctx) {
  const { estado, agora } = ctx;
  const tituloSincronia = ctx.equipes && ctx.equipes.todas.length > 1 ? `Sincronia · ${ctx.equipes.ativa.nome}` : 'Sincronia';
  if (!estado.ligada) {
    return secao(tituloSincronia,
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

  const podeEditar = podeEditarEquipe(ctx);
  return secao(tituloSincronia,
    h('dl', { class: 'ficha' },
      h('div', {}, h('dt', {}, 'Repositório'), h('dd', { class: 'dado-texto' }, `${conexao.dono}/${conexao.repo}`)),
      h('div', {}, h('dt', {}, 'Arquivo'), h('dd', { class: 'dado-texto' }, conexao.caminho)),
      h('div', {}, h('dt', {}, 'Última sincronia'), h('dd', {}, sincronia.ultimaEm ? quandoSincronizou(new Date(sincronia.ultimaEm), agora) : 'Ainda não sincronizou')),
    ),
    sincronia.erro && faixa(sincronia.erro.mensagem, sincronia.erro.tipo === 'rede' ? 'neutro' : 'alerta'),
    h('div', { class: 'acoes' },
      sincronizar,
      podeVer(ctx, 'convidar') && botao({ rotulo: 'Convidar colegas', icone: 'compartilhar', href: '#/convite' }),
      podeEditar && trocarToken,
      podeEditar && trocar,
      sair,
    ),
  );
}

/** O widget Android: baixar o app e configurá-lo com o convite deste aparelho. */
function grupoDoWidget(ctx) {
  const android = ehAndroid();
  const dadosWidget = dadosParaWidget(ctx);
  const variasEquipes = Boolean(dadosWidget?.ver?.length);
  return secao('Widget na tela inicial',
    h('p', { class: 'corpo-texto' }, 'O widget mostra na tela inicial do Android quem está com o celular, até quando e a semana. É um app à parte, só do widget, instalado fora da Play Store.'),
    !android && h('p', { class: 'apoio-texto' }, 'Abra estes Ajustes no Chrome do celular Android para instalar e configurar o widget.'),
    android && h('ol', { class: 'passos' },
      h('li', {}, 'Baixe e instale o app do widget. O Android pede para permitir a instalação de apps do Chrome.'),
      h('li', {}, variasEquipes
        ? 'Toque em "Configurar o widget": o app recebe todas as equipes conectadas neste aparelho.'
        : 'Toque em "Configurar o widget": o app recebe o convite deste aparelho.'),
      h('li', {}, 'No app do widget, toque em "Adicionar o widget à tela inicial".'),
    ),
    android && h('div', { class: 'acoes' },
      botao({ rotulo: 'Baixar o app do widget', icone: 'baixar', href: APK_DO_WIDGET }),
      dadosWidget
        ? botao({ rotulo: 'Configurar o widget', icone: 'widget', href: linkParaWidget(dadosWidget) })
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

/** Lista completa de permissões do app, com apenas as habilitadas marcadas. */
function grupoDasPermissoes(ctx) {
  const { equipes } = ctx;
  const ehSuper = Boolean(equipes?.ehSuperAdmin);
  const titulo = ehSuper
    ? 'Permissões · Todas as equipes'
    : (equipes && equipes.todas.length > 1 ? `Permissões · ${equipes.ativa.nome}` : 'Permissões');
  const itens = listarPermissoesDaEquipe(ctx);
  const ativas = itens.filter((item) => item.habilitada).length;
  const resumo = ehSuper
    ? `Super administrador: todas as ${itens.length} funções habilitadas em todas as equipes.`
    : `${ativas} de ${itens.length} funções habilitadas neste aparelho.`;

  return secao(titulo,
    h('p', { class: 'apoio-texto' }, resumo),
    h('ul', { class: 'lista-permissoes' }, itens.map((item) =>
      h('li', { class: 'permissao-linha', dataset: { habilitada: item.habilitada ? 'true' : null } },
        h('input', {
          type: 'checkbox',
          class: 'permissao-marca',
          checked: item.habilitada,
          disabled: true,
          'aria-label': item.rotulo,
        }),
        h('div', { class: 'permissao-texto' },
          h('span', { class: 'permissao-rotulo' }, item.rotulo),
          h('span', { class: 'apoio-texto' }, item.ajuda),
        ),
      ))),
  );
}

/** Aplica o estilo de cartão do simut-pro a uma seção de Ajustes mantendo `section.secao`. */
function cartaoSecao(elemento) {
  elemento?.classList.add('secao-cartao');
  return elemento;
}

/** Licença do software, resumo em linguagem simples e avisos de terceiros (padrão simut-pro). */
function grupoDaLicenca() {
  return [
    cartaoSecao(secao('Em resumo',
      h('p', { class: 'apoio-texto' }, 'Software livre. Abaixo, o que isso significa na prática.'),
      h('div', { class: 'licenca-resumo' }, RESUMO_LICENCA.map((paragrafo) => h('p', { class: 'corpo-texto' }, paragrafo))),
      h('p', { class: 'licenca-nota' }, 'Resumo informativo, escrito para ser entendido. Não substitui o texto da licença.'))),
    cartaoSecao(secao('Licença MIT',
      h('p', { class: 'licenca-nota' }, 'O texto abaixo fica em inglês porque é a versão original — é ela que tem valor legal.'),
      h('pre', { class: 'licenca-texto' }, TEXTO_LICENCA_MIT))),
    cartaoSecao(secao('Avisos de terceiros',
      h('pre', { class: 'licenca-texto' }, textoAvisosDeTerceiros()))),
  ];
}

/**
 * @param {object} ctx
 * @param {string|null} [categoria]
 * @returns {{titulo: string, conteudo: Node[], formulario: true}}
 */
export function telaAjustes(ctx, categoria = 'aparelho') {
  const cat = categoria || 'aparelho';
  const grupos = {
    equipes: () => [cartaoSecao(grupoDasEquipes(ctx))],
    escala: () => [cartaoSecao(grupoDaEscala(ctx))],
    feriados: () => [cartaoSecao(grupoDosFeriados(ctx))],
    exportar: () => [cartaoSecao(grupoDeExportar(ctx))],
    sincronia: () => [cartaoSecao(grupoDaSincronia(ctx))],
    aparelho: () => [cartaoSecao(grupoDoAparelho(ctx))],
    permissoes: () => [cartaoSecao(grupoDasPermissoes(ctx))],
    app: () => [cartaoSecao(grupoDoWidget(ctx)), cartaoSecao(grupoDaVersao())],
    licenca: () => grupoDaLicenca(),
  };

  const info = CATEGORIAS_DE_AJUSTES.find((item) => item.id === cat);
  if (!info || !Object.hasOwn(grupos, cat)) {
    return {
      titulo: 'Categoria não encontrada',
      conteudo: [
        cabecalho({ titulo: 'Categoria não encontrada', voltar: { href: '#/', rotulo: 'Agora' } }),
        estadoVazio('Esta categoria de ajustes não existe.',
          botao({ rotulo: 'Voltar para Agora', href: '#/' })),
      ],
    };
  }
  if (!podeVer(ctx, info.permissao)) {
    return acessoIndisponivel(info.titulo, { href: '#/', rotulo: 'Agora' });
  }
  return {
    titulo: `${info.titulo} · Ajustes`,
    formulario: true,
    conteudo: [
      h('div', { class: 'trilha', 'aria-label': 'Caminho' },
        h('span', {}, 'Ajustes'),
        h('span', { 'aria-hidden': 'true' }, '›'),
        h('span', { class: 'trilha-atual' }, info.titulo)),
      cabecalho({ titulo: info.titulo, voltar: { href: '#/', rotulo: 'Agora' } }),
      ...grupos[cat](),
    ],
  };
}
