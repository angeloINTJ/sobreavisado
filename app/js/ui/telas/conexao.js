/**
 * conexao.js — as três telas da sincronia:
 *
 *   conectar  liga a escala deste aparelho a um repositório privado do GitHub,
 *             criando a chave (quem começa a escala faz isso uma vez);
 *   convite   manda o link que leva a escala aos colegas;
 *   entrar    recebe o convite (do link ou colado à mão) e entra na escala.
 *
 * O convite é uma senha (docs/PLANO.md §6): as telas dizem isso onde ele é
 * mostrado, e nenhuma delas o escreve no meio da página.
 *
 * O acesso de cada convite emitido (a licença) muda depois de emitido, na folha
 * "Mudar acesso" da lista de convites; no formulário, cada equipe extra do
 * convite tem o acesso dela (só consulta, participa ou participa com a Escala
 * livre). As regras e as contas estão em ui/acesso.js.
 *
 * Cada convite pode levar uma descrição, que quem convida escreve para lembrar
 * a quem o mandou (formato 9, dominio/escala.js): no formulário, antes de
 * mandar, e na folha "Editar descrição" da lista. Ela não vai no link, e
 * digitá-la não troca o convite. A lista fica retraída: o item fechado mostra
 * só a descrição, ou o título e a data quando não há (ui/emitidos.js); o
 * aberto mostra o selo, os detalhes e os botões, numa grade de colunas iguais.
 * O item aberto continua aberto quando a sincronia redesenha a lista.
 *
 * Quem usa o aparelho do convite (formato 10, dominio/identidades.js): o
 * formulário escolhe "Qualquer pessoa", "Ninguém em especial" (fora da escala,
 * travado sem pessoa) ou uma pessoa (travado nela), e a folha "Mudar acesso"
 * a muda depois, na escala principal da licença. O aparelho do convidado
 * segue a mudança na sincronia dele, e o modo administrador não solta a trava.
 *
 * Formulários: não são redesenhados quando a escala sincroniza. A falha de
 * ligar ou de entrar entra numa região viva só, junto do botão e no mesmo
 * item da grade que ele (o padrão de telas/ausencias.js): vazia, ela não abre
 * folga; e a faixa que entra nela não leva `role`, porque uma região viva
 * dentro de outra é lida duas vezes.
 */
import { MARCA_DA_EXTRA, definirAcesso } from '../../dominio/acessos.js';
import { definirIdentidade, ehPrincipalDaLicenca, identidadeDaLicenca } from '../../dominio/identidades.js';
import { linkDoWhatsApp } from '../../dominio/contatos.js';
import { lerConvite, linkDoConvite, linkParaWidget, validarConexao } from '../../dominio/convite.js';
import {
  definirDescricao, ocultarConviteRevogado, ocultarConvitesRevogados, registrarConvite, revogarConvite,
} from '../../dominio/edicao.js';
import {
  LIMITE_DA_DESCRICAO, convitesDoDocumento, descricaoDe, descricaoLimpa, nomeDe, pessoasAtivas,
} from '../../dominio/escala.js';
import { dataHoraCurta, listarNomes, maiuscula, primeiroNome } from '../../dominio/textos.js';
import { MAXIMO_DO_NOME, arquivoSugerido, nomeSugeridoDoCaminho } from '../../equipes.js';
import { novoId } from '../../estado.js';
import {
  acessoEscolhido, emissaoNaExtra, equipesDaLicenca, fraseDoAcesso, mesmoAcesso, mudancasDaLicenca, opcoesDaExtra, resumoDaLicenca,
} from '../acesso.js';
import { abrirFolha, avisar, botao, cabecalho, campo, confirmar, faixa, mostrarErros, secao, selo } from '../componentes.js';
import { h, icone, preencher } from '../dom.js';
import {
  NINGUEM_EM_ESPECIAL, VALOR_DO_NINGUEM, decisaoDaDescricao, escolhaDaIdentidade, identidadeDaEscolha, resumoDoConvite,
  tituloDoConvite,
} from '../emitidos.js';
import { podeEditarEquipe } from '../hora.js';
import {
  DESCRICAO_DAS_PERMISSOES, acessoIndisponivel, equipesParaSuperAdmin, exigeEdicao, permissoesQuePodeConceder, podeCriarSuperAdmin,
  podeEditarPessoa, podeGravarAcesso, podeGravarPessoa, podeVer,
} from '../permissoes.js';
import { definirModoAdmin } from '../preferencias.js';

const ROTULO_PERMISSAO = new Map(DESCRICAO_DAS_PERMISSOES.map((perm) => [perm.id, perm.rotulo]));

function resumoPermissoesDoConvite(item) {
  if (item.superAdmin) return 'Permissões: Super administrador (acesso total em todas as equipes)';
  if (!Array.isArray(item.perms)) return 'Permissões: não registradas (convite anterior)';
  const nomes = item.perms.map((id) => ROTULO_PERMISSAO.get(id)).filter(Boolean);
  const textoPerms = nomes.length > 0 ? nomes.join(', ') : 'Apenas visualização e trocas básicas';
  if (item.equipesExtras?.length > 0) {
    return `Permissões: ${textoPerms} · Equipes extras (consulta): ${item.equipesExtras.join(', ')}`;
  }
  return `Permissões: ${textoPerms}`;
}

/** O endereço do app, que vai no convite: a página sem o fragmento. */
export function enderecoDoApp() {
  const url = new URL(location.href);
  url.hash = '';
  url.search = '';
  const caminho = url.pathname.endsWith('/') ? url.pathname : url.pathname.replace(/[^/]*$/, '');
  return `${url.origin}${caminho}`;
}

/**
 * Monta os dados de convite para o app Android do widget, incluindo todas as
 * equipes conectadas neste aparelho (ativa como principal e demais em `ver`).
 * Devolve null se nenhuma equipe estiver ligada ao GitHub.
 */
export function dadosParaWidget(ctx) {
  const { estado, equipes } = ctx;
  const ligadas = equipes
    ? equipes.todas.filter((entrada) => entrada.estado.ligada)
    : (estado?.ligada ? [{ id: 'principal', nome: '', estado }] : []);
  if (ligadas.length === 0) return null;

  const principal = (equipes && ligadas.find((entrada) => entrada.id === equipes.ativa.id)) ?? ligadas[0];
  const extras = ligadas
    .filter((entrada) => entrada.id !== principal.id)
    .map((entrada) => ({
      dono: entrada.estado.conexao.dono,
      repo: entrada.estado.conexao.repo,
      caminho: entrada.estado.conexao.caminho,
      token: entrada.estado.conexao.token,
      chave: entrada.estado.conexao.chave,
      ...(entrada.estado.conexao.conviteId ? { id: entrada.estado.conexao.conviteId } : {}),
      ...(entrada.nome ? { equipe: entrada.nome } : {}),
    }));
  const incluirNomePrincipal = Boolean(principal.nome && ((equipes && equipes.todas.length > 1) || extras.length > 0));
  return {
    ...principal.estado.conexao,
    ...(principal.estado.conexao.conviteId ? { id: principal.estado.conexao.conviteId } : {}),
    app: principal.estado.conexao.app || enderecoDoApp(),
    ...(incluirNomePrincipal ? { equipe: principal.nome } : {}),
    ...(extras.length > 0 ? { ver: extras } : {}),
  };
}

/** Põe o botão em "carregando": desabilitado, com o rótulo do que está em curso (ANGULO.md §4.1). */
function emCurso(botaoDeEnvio, rotulo) {
  const original = botaoDeEnvio.lastChild.textContent;
  botaoDeEnvio.disabled = true;
  botaoDeEnvio.lastChild.textContent = rotulo;
  return () => {
    botaoDeEnvio.disabled = false;
    botaoDeEnvio.lastChild.textContent = original;
  };
}

/**
 * Ligar a escala ao GitHub.
 * @param {object} ctx
 */
export function telaConectar(ctx) {
  if (!podeVer(ctx, 'equipes')) return acessoIndisponivel('Ligar ao GitHub');
  const { estado, equipes } = ctx;
  const titulo = equipes && equipes.todas.length > 1 ? `Ligar ao GitHub · ${equipes.ativa.nome}` : 'Ligar ao GitHub';
  const referencia = equipes?.conexaoDeReferencia();
  const dono = h('input', { type: 'text', name: 'dono', value: referencia?.dono ?? '', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
  const repo = h('input', { type: 'text', name: 'repo', value: referencia?.repo ?? 'sobreavisado-dados', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
  const caminhoPadrao = equipes ? arquivoSugerido(equipes.ativa.nome) : 'escala.json';
  const caminho = h('input', { type: 'text', name: 'caminho', value: caminhoPadrao, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
  const token = h('input', { type: 'password', name: 'token', value: referencia?.token ?? '', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
  const destinoVoltar = podeVer(ctx, 'sincronia') ? '#/ajustes/sincronia' : '#/';
  const rotuloVoltar = podeVer(ctx, 'sincronia') ? 'Sincronia' : 'Agora';
  const resultado = h('div', { class: 'faixa-viva', 'aria-live': 'polite' });
  const enviar = botao({ rotulo: 'Ligar ao GitHub', peso: 'primario', icone: 'nuvem', tipo: 'submit' });

  const formulario = h('form', { class: 'formulario', novalidate: true },
    referencia && faixa('Dono, repositório e token vieram da outra equipe deste aparelho. Mude só o nome do arquivo para criar uma planilha separada no mesmo repositório.', 'neutro'),
    h('ol', { class: 'passos' },
      h('li', {}, 'Crie no GitHub um repositório privado e vazio, só para a escala. ',
        h('a', { href: 'https://github.com/new', target: '_blank', rel: 'noopener noreferrer' }, 'Criar repositório')),
      h('li', {}, 'Gere um token refinado com acesso só a esse repositório e permissão de leitura e escrita em Contents. ',
        h('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener noreferrer' }, 'Gerar token')),
      h('li', {}, 'Preencha abaixo. O app cria a chave da escala e grava o arquivo cifrado: o GitHub guarda só bytes que ninguém sem o convite lê.'),
    ),
    campo({ id: 'conectar-dono', rotulo: 'Dono do repositório', controle: dono, ajuda: 'O nome de usuário do GitHub, como aparece no endereço do repositório.' }),
    campo({ id: 'conectar-repo', rotulo: 'Repositório', controle: repo }),
    campo({ id: 'conectar-caminho', rotulo: 'Arquivo da escala', controle: caminho, ajuda: 'O caminho do arquivo dentro do repositório. Ele é criado se não existir.' }),
    campo({ id: 'conectar-token', rotulo: 'Token do GitHub', controle: token, ajuda: 'Fica só neste aparelho e vai no convite dos colegas, para eles também gravarem a escala.' }),
    h('div', {}, resultado, h('div', { class: 'acoes' }, enviar, botao({ rotulo: 'Cancelar', peso: 'discreto', href: destinoVoltar }))),
  );

  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const dados = { dono: dono.value.trim(), repo: repo.value.trim(), caminho: caminho.value.trim(), token: token.value.trim() };
    preencher(resultado);
    if (mostrarErros(formulario, validarConexao(dados))) return;
    const voltar = emCurso(enviar, 'Ligando…');
    try {
      await estado.conectar(dados, enderecoDoApp());
      await equipes?.limparAvisoRevogacao?.();
      avisar('Escala ligada ao GitHub. Agora convide os colegas.');
      ctx.navegar('#/convite');
    } catch (erro) {
      preencher(resultado, faixa(erro.message, 'perigo'));
      voltar();
    }
  });

  return {
    titulo,
    formulario: true,
    conteudo: [cabecalho({ titulo, voltar: { href: destinoVoltar, rotulo: rotuloVoltar } }), formulario],
  };
}

const FALHA_AO_GUARDAR = 'Não foi possível guardar a mudança neste aparelho. Libere espaço no navegador, ou saia do modo anônimo, e tente de novo.';

/**
 * A equipe ligada deste aparelho que é a escala principal da licença (dominio/identidades.js), onde a pessoa dela
 * existe, ou null quando ele não a tem. Só a ligada, como em equipesDaLicenca: a mudança na outra não sobe.
 */
function principalDaLicenca(ctx, conviteId) {
  const todas = ctx.equipes?.todas ?? [{ id: 'principal', nome: '', estado: ctx.estado }];
  return todas.find((entrada) => entrada.estado?.ligada && ehPrincipalDaLicenca(entrada.estado.documento, conviteId)) ?? null;
}

/** A identidade de agora da licença e a escala principal dela, para o título do convite (ui/emitidos.js), ou null. */
function licencaDoConvite(ctx, conviteId) {
  const principal = principalDaLicenca(ctx, conviteId);
  if (!principal) return null;
  return { identidade: identidadeDaLicenca(principal.estado.documento, conviteId), documento: principal.estado.documento };
}

/** Diz se duas identidades (dominio/identidades.js) são a mesma; null só é igual a null. */
function mesmaIdentidade(a, b) {
  if (a === null || b === null) return a === b;
  return a.pessoa === b.pessoa && a.ninguem === b.ninguem;
}

/** O que a escolha de quem usa o aparelho do convite faz, para a ajuda do campo. */
function ajudaDaIdentidade({ pessoa, ninguem }, documento) {
  if (pessoa) return `O aparelho do convite fica com ${nomeDe(documento, pessoa)}, sem deixar trocar.`;
  if (ninguem) return 'O aparelho do convite fica sem pessoa da escala, aqui e nas outras equipes do convite.';
  return 'Quem usa o aparelho do convite escolhe o próprio nome nele.';
}

/** Quem usa o aparelho do convite, em palavras, onde a folha só mostra. */
function nomeDaIdentidade({ pessoa, ninguem }, documento) {
  if (pessoa) return nomeDe(documento, pessoa);
  return ninguem ? NINGUEM_EM_ESPECIAL : 'Qualquer pessoa (escolhe no aparelho)';
}

/** O fim do título de uma folha sobre o convite: "do convite aberto", "do convite sem pessoa" ou "de Ana Lima". */
function doConvite(nome) {
  if (nome === 'Convite aberto') return 'do convite aberto';
  if (nome === NINGUEM_EM_ESPECIAL) return 'do convite sem pessoa';
  return `de ${nome}`;
}

/** A ajuda do campo da descrição, no formulário e na folha: o que o app faz com ela, e o que ela não faz. */
const AJUDA_DA_DESCRICAO = 'Para lembrar a quem você mandou. Quem convida nesta equipe também a vê na lista de convites emitidos. Não vai no link.';

/**
 * As escalas em que a descrição de um convite se grava: a da lista e cada outra
 * equipe deste aparelho que tem o convite e que ele edita, como em "Revogar".
 * A lista de cada equipe mostra a descrição da escala dela.
 * @param {object} ctx
 * @param {string} conviteId
 * @returns {{nome: string, estado: object}[]}
 */
function escalasDaDescricao(ctx, conviteId) {
  const { estado, equipes } = ctx;
  if (!equipes) return [{ nome: '', estado }];
  const outras = equipes.todas.filter((entrada) => entrada.id !== equipes.ativa.id && entrada.estado.ligada
    && podeEditarEquipe(ctx, entrada.id) && Object.hasOwn(entrada.estado.documento.convites, conviteId));
  return [{ nome: equipes.ativa.nome, estado }, ...outras.map((entrada) => ({ nome: entrada.nome, estado: entrada.estado }))];
}

/**
 * A folha "Editar descrição" de um convite emitido: o texto que quem convida
 * escreve para lembrar a quem o mandou. O texto vazio tira a descrição. Grava
 * em cada escala de escalasDaDescricao que ainda não tem o texto e sincroniza
 * antes do aviso, que diz se ela subiu; se a gravação falha, a frase diz isso e
 * em que equipe ela já ficou, e a nova tentativa grava só onde falta. Se a
 * descrição mudou noutro aparelho com a folha aberta, ela não grava: a folha
 * mostrava a velha, e salvar desfaria a nova sem ninguém ver (decisaoDaDescricao).
 * @param {object} ctx
 * @param {object} item o convite, como convitesDoDocumento o dá
 * @param {string} nome o título do convite (tituloDoConvite)
 * @param {() => void} depois redesenha a lista
 */
function abrirEditarDescricao(ctx, item, nome, depois) {
  const { estado, equipes } = ctx;
  abrirFolha({
    titulo: nome === 'Convite aberto' || nome === NINGUEM_EM_ESPECIAL
      ? `Editar a descrição ${doConvite(nome)}`
      : `Editar a descrição do convite de ${nome}`,
    conteudo: (fechar) => {
      // A descrição da equipe da lista quando a folha abriu; passa a ser a gravada, quando a folha grava nela.
      let deAbertura = descricaoDe(estado.documento, item.id);
      const texto = h('input', {
        type: 'text', name: 'descricao', value: deAbertura, maxlength: LIMITE_DA_DESCRICAO, autocomplete: 'off',
      });
      const resultado = h('div', { class: 'faixa-viva', 'aria-live': 'polite' });
      const salvar = botao({ rotulo: 'Salvar descrição', peso: 'primario', tipo: 'submit' });
      const formulario = h('form', { class: 'formulario', novalidate: true },
        campo({ id: 'descricao-do-convite', rotulo: 'Descrição', controle: texto, opcional: true, ajuda: AJUDA_DA_DESCRICAO }),
        h('div', {}, resultado, h('div', { class: 'acoes' }, salvar, botao({ rotulo: 'Cancelar', peso: 'discreto', aoClicar: () => fechar() }))));

      formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        preencher(resultado);
        const nova = descricaoLimpa(texto.value);
        // As descrições de agora se leem de novo: uma sincronia, com a folha aberta, pode ter trazido a de outro aparelho.
        const escalas = escalasDaDescricao(ctx, item.id);
        const decisao = decisaoDaDescricao({
          nova, deAbertura, agora: escalas.map(({ estado: daEscala }) => descricaoDe(daEscala.documento, item.id)),
        });
        if (decisao === 'igual') {
          fechar();
          avisar('Nada mudou: a descrição continua a mesma.');
          return;
        }
        if (decisao === 'mudou') {
          preencher(resultado, faixa('A descrição deste convite mudou noutro aparelho desde que você abriu esta folha. Feche e abra de novo para ver a de agora.', 'alerta'));
          return;
        }
        const voltar = emCurso(salvar, 'Salvando…');
        const salvas = [];
        try {
          for (const escala of escalas) {
            await escala.estado.editar((doc, carimbo) => definirDescricao(doc, item.id, nova, carimbo));
            salvas.push(escala.nome);
            if (escala.estado === estado) deAbertura = nova;
          }
        } catch (erro) {
          console.error(erro);
          // A equipe gravada antes da falha fica gravada e sobe na sincronia: a frase diz qual é.
          depois();
          const nomes = salvas.filter(Boolean);
          preencher(resultado, faixa(nomes.length > 0
            ? `${FALHA_AO_GUARDAR} A descrição em ${listarNomes(nomes)} já foi salva.`
            : FALHA_AO_GUARDAR, 'perigo'));
          voltar();
          return;
        }
        fechar();
        depois();
        document.querySelector('#conteudo h1')?.focus({ preventScroll: true });
        await (equipes ? equipes.sincronizarTodas() : estado.sincronizarAgora()).catch(() => {});
        depois();
        const subiu = escalas.every(({ estado: daEscala }) => {
          const sincronia = daEscala.sincronia;
          return Boolean(sincronia) && !sincronia.pendente && !sincronia.erro;
        });
        if (nova === '') {
          avisar(subiu ? 'Descrição removida.' : 'Descrição removida neste aparelho. A mudança vai ao GitHub na próxima sincronia.');
        } else {
          avisar(subiu ? 'Descrição salva.' : 'Descrição salva neste aparelho. Ela vai ao GitHub na próxima sincronia.');
        }
      });
      return formulario;
    },
  });
}

/**
 * A folha "Mudar acesso" de uma licença (um convite emitido): em cada equipe
 * deste aparelho em que ela está, só consulta ou participa e as permissões, até
 * o que este aparelho concede lá; onde ele não pode mudar, o acesso de agora e
 * o motivo. Grava só as equipes que mudam, depois de conferir cada uma
 * (podeGravarAcesso), e sincroniza antes do aviso, que diz se o acesso subiu.
 * Se o acesso de agora mudou noutro aparelho com a folha aberta, não grava: a
 * folha mostrava o velho, e salvar o desfaria sem ninguém ver. A licença sem
 * permissões registradas só entra na gravação se a pessoa mexeu nela, porque
 * gravá-la como a folha a abre tiraria tudo de quem tinha o acesso irrestrito.
 * O primeiro campo é quem usa o aparelho do convite, na escala principal da
 * licença (podeEditarPessoa); onde este aparelho não a muda, a folha diz quem
 * é e o motivo.
 * @param {object} ctx
 * @param {object} item o convite, como convitesDoDocumento o dá
 * @param {string} nome o nome da licença na lista
 * @param {() => void} depois redesenha a lista
 */
function abrirMudarAcesso(ctx, item, nome, depois) {
  const { equipes } = ctx;
  abrirFolha({
    titulo: `Mudar o acesso ${doConvite(nome)}`,
    conteudo: (fechar) => {
      const principal = principalDaLicenca(ctx, item.id);
      const identidadeAoAbrir = principal ? identidadeDaLicenca(principal.estado.documento, item.id) : null;
      const motivoDaPessoa = principal ? podeEditarPessoa(ctx, principal.id, item.id) : null;
      let seletorDaPessoa = null;
      let grupoDaPessoa = null;
      if (identidadeAoAbrir) {
        const documentoPrincipal = principal.estado.documento;
        if (motivoDaPessoa === null) {
          const ativasLa = pessoasAtivas(documentoPrincipal);
          const foraDaEscala = identidadeAoAbrir.pessoa !== null && !ativasLa.some((pessoa) => pessoa.id === identidadeAoAbrir.pessoa);
          const ajudaDaPessoa = h('p', { class: 'campo-ajuda', id: 'licenca-pessoa-ajuda' });
          seletorDaPessoa = h('select', { id: 'licenca-pessoa', name: 'licenca-pessoa', 'aria-describedby': ajudaDaPessoa.id },
            h('option', { value: '' }, 'Qualquer pessoa (escolhe no aparelho)'),
            h('option', { value: VALOR_DO_NINGUEM }, `${NINGUEM_EM_ESPECIAL} (fora da escala)`),
            ativasLa.map((pessoa) => h('option', { value: pessoa.id }, pessoa.nome)),
            // A pessoa de agora que saiu da escala aparece marcada, mas não se escolhe de novo.
            foraDaEscala && h('option', { value: identidadeAoAbrir.pessoa, disabled: true },
              `${nomeDe(documentoPrincipal, identidadeAoAbrir.pessoa)} (fora da escala)`));
          seletorDaPessoa.value = escolhaDaIdentidade(identidadeAoAbrir);
          const aplicarAjuda = () => {
            ajudaDaPessoa.textContent = ajudaDaIdentidade(identidadeDaEscolha(seletorDaPessoa.value), documentoPrincipal);
          };
          seletorDaPessoa.addEventListener('change', aplicarAjuda);
          aplicarAjuda();
          grupoDaPessoa = h('div', { class: 'campo' },
            h('label', { for: 'licenca-pessoa' }, 'Quem usa o aparelho do convite'), seletorDaPessoa, ajudaDaPessoa);
        } else {
          grupoDaPessoa = h('div', { class: 'campo' },
            h('span', { class: 'campo-rotulo' }, 'Quem usa o aparelho do convite'),
            h('p', { class: 'corpo-texto' }, nomeDaIdentidade(identidadeAoAbrir, documentoPrincipal)),
            h('p', { class: 'campo-ajuda' }, motivoDaPessoa));
        }
      }
      const editaveis = [];
      const aoAbrir = equipesDaLicenca(ctx, item.id);
      const grupos = aoAbrir.map((equipe) => {
        const legenda = h('legend', {}, equipe.nome);
        if (equipe.motivo !== null) {
          return h('fieldset', { class: 'campo' }, legenda,
            h('p', { class: 'corpo-texto' }, maiuscula(fraseDoAcesso(equipe.acesso))),
            h('p', { class: 'campo-ajuda' }, equipe.motivo));
        }
        const grupo = `licenca-${equipe.id}`;
        const participa = h('input', { type: 'radio', name: grupo, value: 'participa', checked: !equipe.acesso.somenteLeitura });
        const consulta = h('input', { type: 'radio', name: grupo, value: 'consulta', checked: equipe.acesso.somenteLeitura });
        const ajudaDoModo = h('p', { class: 'campo-ajuda' });
        const marcadas = new Set(equipe.acesso.perms ?? []);
        const caixas = DESCRICAO_DAS_PERMISSOES.filter((perm) => equipe.concediveis.includes(perm.id)).map((perm) => {
          const caixa = h('input', { type: 'checkbox', name: `${grupo}-perms`, value: perm.id, checked: marcadas.has(perm.id) });
          return { perm, caixa, rotulo: h('label', { class: 'caixa', title: perm.ajuda }, caixa, h('span', {}, perm.rotulo)) };
        });
        // Na consulta, as permissões de editar não valem (exigeEdicao): somem da folha e não são gravadas.
        const aplicarModo = () => {
          const soConsulta = consulta.checked;
          ajudaDoModo.textContent = soConsulta
            ? 'Vê a escala sem mudar nada nela, a não ser com o Modo administrador. As permissões de editar ficam de fora.'
            : 'Troca e passa dias, marca ausências e aceita propostas, e faz o que estiver marcado abaixo.';
          for (const { perm, rotulo } of caixas) rotulo.hidden = soConsulta && exigeEdicao(perm.id);
        };
        participa.addEventListener('change', aplicarModo);
        consulta.addEventListener('change', aplicarModo);
        aplicarModo();
        const editavel = { equipe, consulta, caixas, mexida: false };
        editaveis.push(editavel);
        return h('fieldset', { class: 'campo', onchange: () => { editavel.mexida = true; } }, legenda,
          h('div', { class: 'opcoes opcoes-lado' },
            h('label', { class: 'opcao' }, participa, h('span', { class: 'opcao-nome' }, 'Participa da escala')),
            h('label', { class: 'opcao' }, consulta, h('span', { class: 'opcao-nome' }, 'Só consulta'))),
          ajudaDoModo,
          equipe.acesso.perms === null && h('p', { class: 'campo-ajuda' },
            'As permissões deste convite não foram registradas quando ele foi emitido. Marque as que ele deve ter: o que ficar desmarcado sai do aparelho do convidado.'),
          caixas.length > 0 && h('div', { class: 'opcoes opcoes-grade' }, caixas.map(({ rotulo }) => rotulo)));
      });
      const resultado = h('div', { class: 'faixa-viva', 'aria-live': 'polite' });
      const salvar = botao({ rotulo: 'Salvar acesso', peso: 'primario', tipo: 'submit' });
      const formulario = h('form', { class: 'formulario', novalidate: true },
        h('p', { class: 'corpo-texto' }, seletorDaPessoa
          ? 'O aparelho que entrou por este convite segue a pessoa e o acesso novos na próxima sincronia dele. O que ficar desmarcado some de lá.'
          : 'O aparelho que entrou por este convite passa a seguir o acesso novo na próxima sincronia dele. O que ficar desmarcado some de lá.'),
        grupoDaPessoa,
        grupos,
        h('div', {}, resultado, h('div', { class: 'acoes' }, salvar, botao({ rotulo: 'Cancelar', peso: 'discreto', aoClicar: () => fechar() }))));

      formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        preencher(resultado);
        // O acesso de agora se lê de novo: uma sincronia, com a folha aberta, pode ter trazido a mudança de outro aparelho.
        const agora = equipesDaLicenca(ctx, item.id);
        const identidadeAgora = principal ? identidadeDaLicenca(principal.estado.documento, item.id) : null;
        const mudouLaFora = !mesmaIdentidade(identidadeAgora, identidadeAoAbrir) || editaveis.some(({ equipe }) => {
          const deAgora = agora.find(({ id }) => id === equipe.id);
          return !deAgora || !mesmoAcesso(deAgora.acesso, equipe.acesso);
        });
        if (mudouLaFora) {
          preencher(resultado, faixa('Este convite mudou noutro aparelho desde que você abriu esta folha. Feche e abra de novo para ver como ele está agora.', 'alerta'));
          return;
        }
        const novaIdentidade = seletorDaPessoa ? identidadeDaEscolha(seletorDaPessoa.value) : null;
        const mudaPessoa = novaIdentidade !== null && !mesmaIdentidade(novaIdentidade, identidadeAgora);
        const escolhas = Object.fromEntries(editaveis
          .filter(({ equipe, mexida }) => equipe.acesso.perms !== null || mexida)
          .map(({ equipe, consulta, caixas }) => [equipe.id, acessoEscolhido(
            consulta.checked ? 'consulta' : 'participa',
            caixas.filter(({ caixa }) => caixa.checked).map(({ perm }) => perm.id),
            equipe.concediveis,
          )]));
        const mudancas = mudancasDaLicenca(agora, escolhas);
        if (mudancas.length === 0 && !mudaPessoa) {
          fechar();
          avisar('Nada mudou: o acesso deste convite continua o mesmo.');
          return;
        }
        if (mudaPessoa) {
          const motivo = podeGravarPessoa(ctx, principal.id, item.id, novaIdentidade);
          if (motivo) {
            preencher(resultado, faixa(motivo, 'perigo'));
            return;
          }
        }
        for (const { equipeId, acesso } of mudancas) {
          const motivo = podeGravarAcesso(ctx, equipeId, item.id, acesso);
          if (motivo) {
            preencher(resultado, faixa(`${equipes.porId(equipeId)?.nome ?? 'Equipe'}: ${motivo}`, 'perigo'));
            return;
          }
        }
        const voltar = emCurso(salvar, 'Salvando…');
        const salvas = [];
        let pessoaSalva = false;
        try {
          if (mudaPessoa) {
            await principal.estado.editar((doc, carimbo) => definirIdentidade(doc, item.id, novaIdentidade, carimbo));
            pessoaSalva = true;
          }
          for (const { equipeId, acesso } of mudancas) {
            const entrada = equipes.porId(equipeId);
            await entrada.estado.editar((doc, carimbo) => definirAcesso(doc, item.id, acesso, carimbo));
            salvas.push(entrada.nome);
          }
        } catch (erro) {
          console.error(erro);
          // O que foi gravado antes da falha fica gravado e sobe na sincronia: a frase diz o quê, e a lista atrás mostra.
          depois();
          preencher(resultado, faixa([
            FALHA_AO_GUARDAR,
            pessoaSalva && 'A pessoa do convite já foi salva.',
            salvas.length > 0 && `O acesso em ${listarNomes(salvas)} já foi salvo.`,
          ].filter(Boolean).join(' '), 'perigo'));
          voltar();
          return;
        }
        fechar();
        depois();
        document.querySelector('#conteudo h1')?.focus({ preventScroll: true });
        await equipes.sincronizarTodas().catch(() => {});
        depois();
        const subiu = [...(mudaPessoa ? [principal.id] : []), ...mudancas.map(({ equipeId }) => equipeId)].every((equipeId) => {
          const sincronia = equipes.porId(equipeId)?.estado?.sincronia;
          return Boolean(sincronia) && !sincronia.pendente && !sincronia.erro;
        });
        if (mudaPessoa) {
          avisar(subiu
            ? 'Convite salvo. O aparelho que entrou por ele passa a seguir a mudança na próxima sincronia dele.'
            : 'Convite salvo neste aparelho. A mudança vai ao GitHub na próxima sincronia, e o aparelho do convite a segue depois.');
        } else {
          avisar(subiu
            ? 'Acesso salvo. O aparelho que entrou por este convite passa a segui-lo na próxima sincronia dele.'
            : 'Acesso salvo neste aparelho. Ele vai ao GitHub na próxima sincronia, e o aparelho do convite o segue depois.');
        }
      });
      return formulario;
    },
  });
}

/**
 * Convidar os colegas.
 * @param {object} ctx
 */
export function telaConvite(ctx) {
  if (!podeVer(ctx, 'convidar')) return acessoIndisponivel('Convidar colegas', { href: '#/', rotulo: 'Agora' });
  const { estado, equipes } = ctx;
  const nomeEquipe = equipes && equipes.todas.length > 1 ? equipes.ativa.nome : null;
  const titulo = nomeEquipe ? `Convidar colegas · ${nomeEquipe}` : 'Convidar colegas';
  const cabeca = cabecalho({ titulo, voltar: podeVer(ctx, 'sincronia') ? { href: '#/ajustes/sincronia', rotulo: 'Sincronia' } : { href: '#/', rotulo: 'Agora' } });
  if (!estado.ligada) {
    return {
      titulo, formulario: true,
      conteudo: [cabeca, faixa(['Para convidar, ligue antes a escala ao GitHub. ', h('a', { href: '#/conectar' }, 'Ligar ao GitHub')])],
    };
  }
  const conexaoAtual = estado.conexao.app ? estado.conexao : { ...estado.conexao, app: enderecoDoApp() };
  const ativas = pessoasAtivas(estado.documento);
  // O seletor existe mesmo sem ninguém na escala: o "Ninguém em especial" não depende dela.
  const seletorPessoa = h('select', { id: 'convite-pessoa', name: 'pessoa' },
    h('option', { value: '' }, 'Qualquer pessoa (escolhe no aparelho)'),
    h('option', { value: VALOR_DO_NINGUEM }, `${NINGUEM_EM_ESPECIAL} (fora da escala)`),
    ativas.map((pessoa) => h('option', { value: pessoa.id }, pessoa.nome)));
  const ajudaPessoa = h('p', { class: 'campo-ajuda' });
  const outrasLigadas = (equipes?.todas ?? []).filter((entrada) => entrada.id !== equipes.ativa.id && entrada.estado.ligada);
  const caixasVer = outrasLigadas.map((entrada) => {
    const idDoAcesso = `convite-acesso-${entrada.id}`;
    const seletor = h('select', { id: idDoAcesso, name: `acesso-${entrada.id}` },
      h('option', { value: 'consulta' }, 'Só consulta'),
      h('option', { value: 'participa' }, 'Participa da escala'),
      h('option', { value: 'livre' }, 'Participa, com Escala livre'));
    const ajudaDoAcesso = h('p', { class: 'campo-ajuda', id: `${idDoAcesso}-ajuda`, hidden: true });
    seletor.setAttribute('aria-describedby', ajudaDoAcesso.id);
    return {
      entrada,
      caixa: h('input', { type: 'checkbox', name: 'ver', value: entrada.id, 'aria-describedby': `convite-fora-${entrada.id}` }),
      seletor,
      ajudaDoAcesso,
      foraDoConvite: h('p', { class: 'campo-ajuda', id: `convite-fora-${entrada.id}`, hidden: true }),
      campoDoAcesso: h('div', { class: 'campo', hidden: true },
        h('label', { for: idDoAcesso }, `Acesso em ${entrada.nome}`), seletor, ajudaDoAcesso),
    };
  });
  const concediveis = new Set(permissoesQuePodeConceder(ctx));
  const permissoesDisponiveis = DESCRICAO_DAS_PERMISSOES.filter((perm) => concediveis.has(perm.id));
  const caixasPerms = permissoesDisponiveis.map((perm) => ({
    perm,
    caixa: h('input', { type: 'checkbox', name: 'perms', value: perm.id, checked: perm.padrao }),
  }));
  const podeSuperAdmin = podeCriarSuperAdmin(ctx);
  const idsSuperAdmin = new Set(equipesParaSuperAdmin(ctx).map((entrada) => entrada.id));
  const caixaSuperAdmin = podeSuperAdmin ? h('input', { type: 'checkbox', name: 'superAdmin' }) : null;
  const ajudaVer = h('p', { class: 'campo-ajuda' });
  // A descrição não vai no link: ela fica de fora de aoAlterarOpcoes, e digitá-la não troca o convite.
  const campoDescricao = h('input', { type: 'text', name: 'descricao', maxlength: LIMITE_DA_DESCRICAO, autocomplete: 'off' });
  const lugarAcoes = h('div', { class: 'acoes' });
  const lugarEmitidos = h('div');
  /** Os convites abertos na lista: continuam abertos quando ela se redesenha (a sincronia, um botão). */
  const abertos = new Set();
  let idAtual = novoId();
  let registradoAtual = false;

  const pessoaEscolhida = () => {
    const { pessoa } = identidadeDaEscolha(seletorPessoa.value);
    return pessoa ? ativas.find((ativa) => ativa.id === pessoa) ?? null : null;
  };
  /** "Ninguém em especial": o convite entra sem pessoa da escala e não deixa escolher uma (dominio/identidades.js). */
  const ninguemEscolhido = () => identidadeDaEscolha(seletorPessoa.value).ninguem;
  const permissoesMarcadas = () => caixasPerms
    .filter(({ caixa, perm }) => caixa.checked && concediveis.has(perm.id))
    .map(({ perm }) => perm.id);
  /**
   * O que cada equipe extra oferece agora (opcoesDaExtra): a caixa fica de fora,
   * com o motivo, quando o Modo administrador marcado a levaria aonde este
   * aparelho não o concede; o acesso aparece só para a equipe marcada, com as
   * opções que não valem desabilitadas e o motivo embaixo. No Super
   * administrador, as equipes vêm marcadas e travadas, sem escolha de acesso.
   */
  const atualizarExtras = () => {
    const superAtivo = Boolean(caixaSuperAdmin?.checked);
    const permsDoPrincipal = permissoesMarcadas();
    for (const { entrada, caixa, seletor, ajudaDoAcesso, foraDoConvite, campoDoAcesso } of caixasVer) {
      if (superAtivo) {
        caixa.checked = idsSuperAdmin.has(entrada.id);
        caixa.disabled = true;
        foraDoConvite.hidden = true;
        campoDoAcesso.hidden = true;
        continue;
      }
      const opcoes = opcoesDaExtra(ctx, entrada.id, permsDoPrincipal);
      if (opcoes.fora) caixa.checked = false;
      caixa.disabled = Boolean(opcoes.fora);
      foraDoConvite.textContent = opcoes.fora ?? '';
      foraDoConvite.hidden = !opcoes.fora;
      for (const opcao of seletor.options) opcao.disabled = Boolean(opcoes[opcao.value]);
      if (seletor.selectedOptions[0]?.disabled) seletor.value = 'consulta';
      ajudaDoAcesso.textContent = opcoes.participa ?? opcoes.livre ?? '';
      ajudaDoAcesso.hidden = !ajudaDoAcesso.textContent;
      campoDoAcesso.hidden = !caixa.checked;
    }
  };
  const dadosAtuais = () => {
    if (caixaSuperAdmin?.checked && podeSuperAdmin) {
      const ver = outrasLigadas
        .filter((entrada) => idsSuperAdmin.has(entrada.id))
        .map((entrada) => ({
          dono: entrada.estado.conexao.dono,
          repo: entrada.estado.conexao.repo,
          caminho: entrada.estado.conexao.caminho,
          token: entrada.estado.conexao.token,
          chave: entrada.estado.conexao.chave,
          equipe: entrada.nome,
          id: idAtual,
        }));
      return {
        ...conexaoAtual,
        id: idAtual,
        ...(nomeEquipe ? { equipe: nomeEquipe } : {}),
        superAdmin: true,
        ...(ver.length > 0 ? { ver } : {}),
      };
    }
    const escolhida = pessoaEscolhida();
    const ver = caixasVer
      .filter(({ caixa }) => caixa.checked)
      .map(({ entrada }) => ({
        dono: entrada.estado.conexao.dono,
        repo: entrada.estado.conexao.repo,
        caminho: entrada.estado.conexao.caminho,
        token: entrada.estado.conexao.token,
        chave: entrada.estado.conexao.chave,
        equipe: entrada.nome,
        id: idAtual,
      }));
    const perms = permissoesMarcadas();
    return {
      ...conexaoAtual,
      id: idAtual,
      ...(nomeEquipe ? { equipe: nomeEquipe } : {}),
      ...(escolhida ? { pessoa: escolhida.id, pessoaNome: escolhida.nome } : {}),
      ...(ninguemEscolhido() ? { ninguem: true } : {}),
      perms,
      ...(ver.length > 0 ? { ver } : {}),
    };
  };
  const textoAtual = (escolhida) => {
    if (caixaSuperAdmin?.checked) {
      return outrasLigadas.length > 0
        ? 'Convite de Super administrador para todas as equipes do sobreaviso. Abra no Chrome do celular:'
        : 'Convite de Super administrador para a escala do sobreaviso. Abra no Chrome do celular:';
    }
    const daEquipe = nomeEquipe ? ` de ${nomeEquipe}` : '';
    if (escolhida) {
      return `${primeiroNome(escolhida.nome)}, seu convite para a escala${daEquipe} do sobreaviso. Abra no Chrome do celular:`;
    }
    return nomeEquipe
      ? `Convite para a escala de ${nomeEquipe} do sobreaviso. Abra no Chrome do celular:`
      : 'Convite para a escala do celular do sobreaviso. Abra no Chrome do celular:';
  };

  const sincronizarModoSuperAdmin = () => {
    const ativo = Boolean(caixaSuperAdmin?.checked);
    if (ativo) seletorPessoa.value = '';
    seletorPessoa.disabled = ativo;
    for (const { caixa } of caixasPerms) {
      if (ativo) caixa.checked = true;
      caixa.disabled = ativo;
    }
  };

  const desenharEmitidos = () => {
    const lista = convitesDoDocumento(estado.documento);
    if (lista.length === 0) {
      preencher(lugarEmitidos, h('p', { class: 'apoio-texto' },
        'Os convites copiados, compartilhados ou enviados pelo WhatsApp aparecem aqui para você acompanhar ou revogar.'));
      return;
    }
    preencher(lugarEmitidos,
      h('ul', { class: 'lista' }, lista.map((item) => {
        const ehDesteAparelho = !item.revogado && item.id === estado.conexao?.conviteId;
        const tituloItem = tituloDoConvite(estado.documento, item, licencaDoConvite(ctx, item.id));
        const descricao = descricaoDe(estado.documento, item.id);
        const partesDetalhe = [`Criado em ${dataHoraCurta(new Date(item.criadoEm))}`];
        if (item.usadoEm !== null) partesDetalhe.push(`Usado em ${dataHoraCurta(new Date(item.usadoEm))}`);
        if (item.revogado && item.revogadoEm !== null) partesDetalhe.push(`Revogado em ${dataHoraCurta(new Date(item.revogadoEm))}`);
        const detalhe = partesDetalhe.join(' · ');
        const revogar = !item.revogado && !ehDesteAparelho && botao({
          rotulo: 'Revogar',
          peso: 'destrutivo',
          icone: 'fechar',
          aoClicar: async () => {
            if (!(await confirmar({
              titulo: 'Revogar este convite?',
              texto: 'Quem entrou usando este convite perde totalmente o acesso à escala na próxima sincronia e o link deixa de funcionar.',
              rotulo: 'Revogar convite',
              destrutivo: true,
            }))) return;
            const agora = (ctx.agora instanceof Date ? ctx.agora : new Date()).getTime();
            await estado.editar((doc, carimbo) => revogarConvite(doc, item.id, agora, carimbo));
            if (equipes) {
              for (const entrada of equipes.todas) {
                if (entrada.id === equipes.ativa.id || !entrada.estado.ligada) continue;
                if (!podeEditarEquipe(ctx, entrada.id)) continue;
                if (!Object.hasOwn(entrada.estado.documento.convites, item.id)) continue;
                await entrada.estado.editar((doc, carimbo) => revogarConvite(doc, item.id, agora, carimbo));
              }
            }
            desenharEmitidos();
            await (equipes ? equipes.sincronizarTodas() : estado.sincronizarAgora());
            avisar('Convite revogado. Quem entrou por ele perde o acesso na próxima sincronia.');
          },
        });
        // Mudar acesso: na licença ativa de outro aparelho, quando a pessoa dela ou alguma equipe dela deixa; sem
        // nenhuma, o motivo.
        const deOutroAparelho = !item.revogado && !item.superAdmin && !ehDesteAparelho;
        const daLicenca = deOutroAparelho ? equipesDaLicenca(ctx, item.id) : [];
        const principalDoItem = deOutroAparelho ? principalDaLicenca(ctx, item.id) : null;
        const pessoaMudavel = principalDoItem !== null && podeEditarPessoa(ctx, principalDoItem.id, item.id) === null;
        const mudavel = pessoaMudavel || daLicenca.some((equipe) => equipe.motivo === null);
        const mudarAcesso = mudavel && botao({
          rotulo: 'Mudar acesso',
          peso: 'secundario',
          icone: 'chave',
          aoClicar: () => abrirMudarAcesso(ctx, item, tituloItem, desenharEmitidos),
        });
        const porQueNaoMuda = daLicenca.length > 0 && !mudavel
          && (daLicenca.find((equipe) => equipe.id === equipes?.ativa.id) ?? daLicenca[0]).motivo;
        const linhaDoAcesso = item.superAdmin
          ? resumoPermissoesDoConvite(item)
          : (resumoDaLicenca(ctx, item.id, item) ?? resumoPermissoesDoConvite(item));
        const seloEstado = item.revogado
          ? selo('Revogado', 'perigo')
          : (ehDesteAparelho
            ? selo('Este aparelho', 'positivo')
            : (item.usadoPor !== null ? selo('Usado', 'alerta') : selo('Disponível', 'positivo')));
        const excluir = item.revogado && botao({
          rotulo: 'Excluir',
          peso: 'discreto',
          icone: 'excluir',
          aoClicar: async () => {
            if (!(await confirmar({
              titulo: 'Excluir este convite do histórico?',
              texto: 'Ele some desta lista, mas o link continua bloqueado por segurança.',
              rotulo: 'Excluir do histórico',
              destrutivo: true,
            }))) return;
            await estado.editar((doc, carimbo) => ocultarConviteRevogado(doc, item.id, carimbo));
            if (equipes) {
              for (const entrada of equipes.todas) {
                if (entrada.id === equipes.ativa.id || !entrada.estado.ligada) continue;
                if (!podeEditarEquipe(ctx, entrada.id)) continue;
                if (!Object.hasOwn(entrada.estado.documento.convites, item.id)) continue;
                await entrada.estado.editar((doc, carimbo) => ocultarConviteRevogado(doc, item.id, carimbo));
              }
            }
            desenharEmitidos();
            await (equipes ? equipes.sincronizarTodas() : estado.sincronizarAgora()).catch(() => {});
            avisar('Convite revogado removido do histórico.');
          },
        });
        const editarDescricao = botao({
          rotulo: 'Editar descrição',
          peso: 'secundario',
          icone: 'editar',
          classe: 'botao-descricao',
          aoClicar: () => abrirEditarDescricao(ctx, item, tituloItem, desenharEmitidos),
        });
        // Fechado, o item mostra só a descrição; aberto, o selo, o título (quando a descrição o tirou do resumo), os
        // detalhes e os botões. O selo fica fora da grade dos botões, para eles ficarem alinhados.
        const detalhes = h('details', {
          class: 'convite-detalhes',
          open: abertos.has(item.id),
          ontoggle: () => { if (detalhes.open) abertos.add(item.id); else abertos.delete(item.id); },
        },
        h('summary', {}, icone('proximo', 24), h('span', { class: 'item-titulo' }, resumoDoConvite({ descricao, titulo: tituloItem, criadoEm: item.criadoEm }))),
        h('div', { class: 'convite-corpo' },
          h('div', { class: 'convite-info' },
            h('div', { class: 'convite-estado' }, seloEstado, descricao !== '' && h('strong', { class: 'convite-nome' }, tituloItem)),
            h('span', { class: 'apoio-texto' }, detalhe),
            h('span', { class: 'apoio-texto' }, linhaDoAcesso),
            porQueNaoMuda && h('span', { class: 'apoio-texto' }, porQueNaoMuda),
          ),
          h('div', { class: 'convite-acoes' },
            editarDescricao,
            mudarAcesso,
            revogar,
            excluir,
          ),
        ));
        return h('li', { class: 'convite-linha', dataset: { revogado: item.revogado ? 'true' : null } }, detalhes);
      })),
      lista.some((item) => item.revogado) && h('div', { class: 'acoes' },
        botao({
          rotulo: 'Excluir histórico de revogados',
          peso: 'secundario',
          icone: 'excluir',
          aoClicar: async () => {
            if (!(await confirmar({
              titulo: 'Excluir histórico de convites revogados?',
              texto: 'Os convites revogados somem desta lista, mas os links continuam bloqueados por segurança.',
              rotulo: 'Excluir histórico',
              destrutivo: true,
            }))) return;
            await estado.editar((doc, carimbo) => ocultarConvitesRevogados(doc, carimbo));
            if (equipes) {
              for (const entrada of equipes.todas) {
                if (entrada.id === equipes.ativa.id || !entrada.estado.ligada) continue;
                if (!podeEditarEquipe(ctx, entrada.id)) continue;
                await entrada.estado.editar((doc, carimbo) => ocultarConvitesRevogados(doc, carimbo));
              }
            }
            desenharEmitidos();
            await (equipes ? equipes.sincronizarTodas() : estado.sincronizarAgora()).catch(() => {});
            avisar('Histórico de convites revogados excluído.');
          },
        }),
      ),
    );
  };

  const registrarAtual = async () => {
    if (registradoAtual) return;
    registradoAtual = true;
    const id = idAtual;
    const superAtivo = Boolean(caixaSuperAdmin?.checked && podeSuperAdmin);
    const escolhida = superAtivo ? null : pessoaEscolhida();
    const ninguem = !superAtivo && ninguemEscolhido();
    const nomeBase = superAtivo ? 'Super administrador' : (escolhida?.nome ?? (ninguem ? NINGUEM_EM_ESPECIAL : 'Convite aberto'));
    const criadoEm = (ctx.agora instanceof Date ? ctx.agora : new Date()).getTime();
    const permsAtuais = superAtivo ? null : permissoesMarcadas();
    const extrasSelecionadas = superAtivo
      ? outrasLigadas.filter((entrada) => idsSuperAdmin.has(entrada.id)).map((entrada) => ({ entrada, escolha: null }))
      : caixasVer.filter(({ caixa }) => caixa.checked).map(({ entrada, seletor }) => ({ entrada, escolha: seletor.value }));
    const nomesExtras = extrasSelecionadas.map(({ entrada }) => entrada.nome);
    // A descrição se lê antes de qualquer espera: ela é deste convite, e o campo se esvazia para o seguinte.
    const digitada = campoDescricao.value;
    const descricao = descricaoLimpa(digitada);
    // Gira imediatamente para um novo id de uso único, mantendo as opções marcadas no formulário.
    idAtual = novoId();
    registradoAtual = false;
    desenharAcoes();
    await estado.editar((doc, carimbo) => definirDescricao(registrarConvite(doc, id, {
      pessoa: escolhida?.id ?? null,
      ninguem,
      nome: nomeBase,
      superAdmin: superAtivo,
      perms: permsAtuais,
      equipesExtras: nomesExtras,
      criadoEm,
    }, carimbo), id, descricao, carimbo));
    // Só esvazia se ninguém digitou de novo enquanto o registro gravava.
    if (campoDescricao.value === digitada) campoDescricao.value = '';
    if (equipes) {
      for (const { entrada, escolha } of extrasSelecionadas) {
        if (!podeEditarEquipe(ctx, entrada.id)) continue;
        if (superAtivo) {
          await entrada.estado.editar((doc, carimbo) => definirDescricao(registrarConvite(doc, id, {
            pessoa: null, nome: 'Super administrador', superAdmin: true, perms: null, equipesExtras: [], criadoEm,
          }, carimbo), id, descricao, carimbo));
          continue;
        }
        // O registro do convite guarda o que o link dá na extra; o acesso escolhido, quando difere, vai no registro de acesso.
        const { perms, acesso } = emissaoNaExtra(ctx, entrada.id, escolha, permsAtuais);
        await entrada.estado.editar((doc, carimbo) => {
          const registrado = definirDescricao(registrarConvite(doc, id, {
            pessoa: null, ninguem, nome: `${nomeBase}${MARCA_DA_EXTRA}`, superAdmin: false, perms, equipesExtras: [], criadoEm,
          }, carimbo), id, descricao, carimbo);
          return acesso ? definirAcesso(registrado, id, acesso, carimbo) : registrado;
        });
      }
    }
    desenharEmitidos();
    await (equipes ? equipes.sincronizarTodas() : estado.sincronizarAgora()).catch(() => {});
  };

  const desenharAcoes = () => {
    const superAtivo = Boolean(caixaSuperAdmin?.checked);
    const escolhida = superAtivo ? null : pessoaEscolhida();
    const link = linkDoConvite(dadosAtuais());
    const texto = textoAtual(escolhida);
    if (superAtivo) {
      ajudaPessoa.textContent = 'Super administrador não fica preso a uma pessoa e pode atuar em todas as equipes.';
    } else if (ninguemEscolhido()) {
      ajudaPessoa.textContent = 'Ao abrir este link, o app entra sem pessoa da escala e não deixa escolher uma, nem nas outras equipes do convite.';
    } else {
      ajudaPessoa.textContent = escolhida
        ? `Ao abrir este link, o app já entra validado como ${escolhida.nome} (sem deixar trocar de pessoa em Ajustes).`
        : 'Quem abrir escolhe o próprio nome no aparelho.';
    }
    ajudaVer.textContent = superAtivo
      ? (outrasLigadas.every((e) => idsSuperAdmin.has(e.id))
        ? 'Todas as equipes conectadas entram com acesso total (leitura, edição e administrador).'
        : 'Apenas as equipes em que você tem acesso total entram no convite de Super administrador.')
      : 'Em cada equipe marcada, escolha o acesso: só consulta, participar da escala ou participar com a Escala livre.';

    const copiar = async () => {
      try {
        await navigator.clipboard.writeText(link);
        await registrarAtual().catch(() => {});
        avisar('Convite copiado. Cole na conversa do WhatsApp.');
      } catch {
        avisar('Não foi possível copiar. Use "Compartilhar convite".');
      }
    };
    const whatsapp = escolhida?.telefone && botao({
      rotulo: `Mandar pelo WhatsApp de ${primeiroNome(escolhida.nome)}`,
      peso: 'primario', icone: 'mensagem',
      href: linkDoWhatsApp(escolhida.telefone, `${texto}\n${link}`),
      alvo: '_blank',
      aoClicar: () => { registrarAtual().catch(() => {}); },
    });
    const compartilhar = typeof navigator.share === 'function' && botao({
      rotulo: 'Compartilhar convite', peso: whatsapp ? 'secundario' : 'primario', icone: 'compartilhar',
      aoClicar: async () => {
        try {
          await navigator.share({ title: 'Escala do sobreaviso', text: texto, url: link });
          await registrarAtual().catch(() => {});
        } catch (erro) {
          if (erro?.name !== 'AbortError') avisar('Não foi possível compartilhar. Use "Copiar convite".');
        }
      },
    });
    preencher(lugarAcoes,
      whatsapp,
      compartilhar,
      botao({ rotulo: 'Copiar convite', peso: (whatsapp || compartilhar) ? 'secundario' : 'primario', icone: 'copiar', aoClicar: copiar }),
    );
  };

  const aoAlterarOpcoes = () => {
    atualizarExtras();
    idAtual = novoId();
    registradoAtual = false;
    desenharAcoes();
  };

  seletorPessoa.addEventListener('change', aoAlterarOpcoes);
  for (const { caixa, seletor } of caixasVer) {
    caixa.addEventListener('change', aoAlterarOpcoes);
    seletor.addEventListener('change', aoAlterarOpcoes);
  }
  for (const { caixa } of caixasPerms) caixa.addEventListener('change', aoAlterarOpcoes);
  caixaSuperAdmin?.addEventListener('change', () => {
    sincronizarModoSuperAdmin();
    aoAlterarOpcoes();
  });
  const aplicarPerfil = (todas) => {
    if (caixaSuperAdmin) {
      caixaSuperAdmin.checked = false;
      sincronizarModoSuperAdmin();
    }
    for (const { perm, caixa } of caixasPerms) caixa.checked = todas ? true : perm.padrao;
    aoAlterarOpcoes();
  };
  atualizarExtras();
  desenharAcoes();
  desenharEmitidos();

  const dadosWidget = dadosParaWidget(ctx);
  const variasEquipesNoWidget = Boolean(dadosWidget?.ver?.length);
  return {
    titulo,
    formulario: true,
    preservarNaEdicao: true,
    aoReceber: desenharEmitidos,
    conteudo: [
      cabeca,
      faixa('O convite é uma senha de uso único: vale para um aparelho e pode ser revogado abaixo. Mande só para quem está no revezamento.', 'alerta'),
      h('p', { class: 'corpo-texto' }, 'Mande o link pelo WhatsApp. Quem abrir no Chrome do celular já entra na escala direto e pode instalar o app na tela inicial.'),
      h('div', { class: 'campo' },
        h('label', { for: 'convite-pessoa' }, 'Para quem é este convite?'),
        seletorPessoa,
        ajudaPessoa),
      campo({ id: 'convite-descricao', rotulo: 'Descrição', controle: campoDescricao, opcional: true, ajuda: AJUDA_DA_DESCRICAO }),
      caixasVer.length > 0 && h('fieldset', { class: 'campo' },
        h('legend', {}, 'Outras equipes neste convite'),
        h('div', { class: 'opcoes opcoes-grade' }, caixasVer.map(({ entrada, caixa, foraDoConvite, campoDoAcesso }) =>
          h('div', { class: 'equipe-extra' },
            h('label', { class: 'caixa' }, caixa, h('span', {}, entrada.nome)),
            foraDoConvite,
            campoDoAcesso))),
        ajudaVer),
      h('fieldset', { class: 'campo' },
        h('legend', {}, 'Permissões deste convite'),
        h('div', { class: 'acoes' },
          botao({ rotulo: 'Padrão (usuário comum)', peso: 'secundario', aoClicar: () => aplicarPerfil(false) }),
          botao({ rotulo: podeSuperAdmin ? 'Acesso completo' : 'Mesmas que tenho', peso: 'secundario', aoClicar: () => aplicarPerfil(true) }),
        ),
        caixaSuperAdmin && h('div', { class: 'opcoes' },
          h('label', { class: 'caixa' }, caixaSuperAdmin, h('span', {}, 'Super administrador (acesso total em todas as equipes)')),
          h('p', { class: 'campo-ajuda' }, 'Dá acesso completo de leitura, edição, ajustes e modo administrador em todas as equipes conectadas neste aparelho, sem trava de usuário.')),
        h('div', { class: 'opcoes opcoes-grade' }, caixasPerms.map(({ perm, caixa }) =>
          h('label', { class: 'caixa', title: perm.ajuda }, caixa, h('span', {}, perm.rotulo)))),
        h('p', { class: 'campo-ajuda' }, podeSuperAdmin
          ? 'Tudo que ficar desmarcado fica invisível e bloqueado no aparelho do convidado.'
          : 'Você só pode liberar permissões que este aparelho possui. Tudo que ficar desmarcado fica invisível e bloqueado no aparelho do convidado.')),
      lugarAcoes,
      secao('Convites emitidos',
        lugarEmitidos,
        h('p', { class: 'apoio-texto' },
          'Revogar encerra o acesso no app e no widget e bloqueia o link. ',
          podeVer(ctx, 'sincronia')
            ? ['Se o link vazou fora do app, use também ', h('a', { href: '#/ajustes/sincronia' }, 'Trocar a chave'), '.']
            : 'Se o link vazou fora do app, peça para quem administra trocar a chave em Sincronia.')),
      /Android/i.test(navigator.userAgent) && dadosWidget && secao('Widget deste celular',
        h('p', { class: 'apoio-texto' }, variasEquipesNoWidget
          ? 'Com o app do widget instalado, este botão entrega a ele todas as equipes conectadas neste aparelho.'
          : 'Com o app do widget instalado, este botão entrega a ele o convite deste aparelho.'),
        h('div', { class: 'acoes' }, botao({ rotulo: 'Configurar o widget', icone: 'widget', href: linkParaWidget(dadosWidget) }))),
    ],
  };
}

/**
 * Entrar numa escala com o convite. `ctx.conviteRecebido` traz o convite que
 * chegou pelo link (app.js); sem ele, a tela pede para colar.
 * @param {object} ctx
 */
export function telaEntrar(ctx) {
  if (!podeVer(ctx, 'equipes') && !ctx.conviteRecebido) return acessoIndisponivel('Entrar na escala');
  const { estado, equipes } = ctx;
  const titulo = 'Entrar na escala';
  const resultado = h('div', { class: 'faixa-viva', 'aria-live': 'polite' });
  const recebido = ctx.conviteRecebido;
  const ehRebaixamento = Boolean(recebido?.rebaixamento);
  const colado = h('textarea', { name: 'convite', rows: '3', autocomplete: 'off', spellcheck: 'false' });
  const nome = h('input', {
    type: 'text',
    name: 'nome',
    value: recebido?.convite ? (recebido.convite.equipe || nomeSugeridoDoCaminho(recebido.convite.caminho)) : '',
    maxlength: String(MAXIMO_DO_NOME),
    autocomplete: 'off',
  });
  const enviar = ehRebaixamento
    ? botao({ rotulo: 'Aplicar convite mesmo assim', peso: 'destrutivo', icone: 'entrar', tipo: 'submit' })
    : botao({ rotulo: 'Entrar na escala', peso: 'primario', icone: 'entrar', tipo: 'submit' });

  const entrar = async (convite) => {
    const voltar = emCurso(enviar, 'Entrando…');
    try {
      if (equipes) await equipes.entrarComConvite(convite, { nome: nome.value });
      else await estado.entrarComConvite(convite);
      if (convite.superAdmin === true) definirModoAdmin(true);
      ctx.conviteRecebido = null;
      const atual = equipes ? equipes.estado : estado;
      if (convite.superAdmin === true) {
        avisar('Pronto: acesso de Super administrador ativado em todas as equipes.');
      } else if (convite.pessoa && atual.aparelho.eu === convite.pessoa) {
        avisar(`Pronto: você entrou como ${nomeDe(atual.documento, atual.aparelho.eu)}.`);
      } else {
        avisar('Pronto: este aparelho está na escala.');
      }
      ctx.navegar('#/');
    } catch (erro) {
      preencher(resultado, faixa(erro.message, 'perigo'));
      voltar();
    }
  };

  const formulario = h('form', { class: 'formulario', novalidate: true });
  // O convite que chegou estragado é o que a tela diz primeiro, ao abrir: texto fixo, fora da região viva das falhas de agora.
  if (recebido?.erro) {
    formulario.append(faixa(recebido.erro, 'perigo'));
  }
  if (ehRebaixamento) {
    formulario.append(faixa(
      'Atenção: este convite reduz as permissões deste aparelho. Ele já tem acesso amplo a pelo menos uma equipe deste convite. Para testar o convite de um colega sem perder seu acesso de administrador, abra o link em uma aba anônima.',
      'perigo',
    ));
  }
  if (recebido?.convite) {
    const { dono, repo, caminho, pessoa, pessoaNome, superAdmin, ninguem } = recebido.convite;
    const jaExiste = equipes?.todas.some(({ estado: est }) => est.conexao
      && est.conexao.dono === dono && est.conexao.repo === repo && est.conexao.caminho === caminho);
    const temDados = equipes && (equipes.todas.length > 1 || equipes.algumaLigada
      || pessoasAtivas(equipes.estado.documento).length > 0 || Object.keys(equipes.estado.documento.dias).length > 0);
    // O append nativo escreveria "undefined" e "false" na tela: as faixas que não valem saem antes.
    formulario.append(...[
      h('p', { class: 'corpo-texto' }, `Este convite liga o app à escala do sobreaviso guardada em ${dono}/${repo}, no GitHub.`),
      superAdmin && faixa('Convite de Super administrador. Libera acesso total e modo administrador em todas as equipes incluídas.', 'positivo'),
      pessoa && faixa(pessoaNome
        ? `Convite pessoal para ${pessoaNome}. O app já entra validado com o seu nome.`
        : 'Convite pessoal. O app já entra validado com o seu nome.', 'positivo'),
      ninguem && faixa('Convite sem pessoa da escala. O app entra sem nome e não deixa escolher um.', 'neutro'),
      !jaExiste && temDados && faixa('Este convite adiciona uma nova equipe neste aparelho, mantendo as outras.', 'neutro'),
    ].filter(Boolean));
  } else {
    formulario.append(
      h('p', { class: 'corpo-texto' }, 'Cole o convite que chegou pelo WhatsApp. Se o link abrir direto no Chrome, esta tela já vem preenchida.'),
      campo({ id: 'entrar-convite', rotulo: 'Convite', controle: colado }),
    );
  }
  const acoes = ehRebaixamento
    ? h('div', { class: 'acoes' },
      botao({ rotulo: 'Manter meu acesso', peso: 'primario', aoClicar: () => { ctx.conviteRecebido = null; ctx.navegar('#/'); } }),
      enviar)
    : h('div', { class: 'acoes' }, enviar, botao({ rotulo: 'Cancelar', peso: 'discreto', href: '#/' }));
  formulario.append(
    campo({ id: 'entrar-nome', rotulo: 'Nome da equipe', opcional: true, controle: nome, ajuda: 'Por exemplo: Eletrônica ou Predial.' }),
    h('div', {}, resultado, acoes),
  );

  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    preencher(resultado);
    if (recebido?.convite) {
      await entrar(recebido.convite);
      return;
    }
    let lido;
    try {
      lido = lerConvite(colado.value);
    } catch (erro) {
      mostrarErros(formulario, { convite: erro.message });
      return;
    }
    if (equipes?.rebaixariaAcesso(lido)) {
      const ok = await confirmar({
        titulo: 'Reduzir permissões deste aparelho?',
        texto: 'Este aparelho já tem acesso amplo a uma ou mais equipes deste convite. Para testar o convite de um colega sem perder seu acesso, use uma aba anônima.',
        rotulo: 'Aplicar mesmo assim',
        destrutivo: true,
      });
      if (!ok) return;
    }
    await entrar(lido);
  });

  return {
    titulo,
    formulario: true,
    conteudo: [cabecalho({ titulo, voltar: { href: '#/', rotulo: 'Agora' } }), formulario],
  };
}
