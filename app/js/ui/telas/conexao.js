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
 * Formulários: não são redesenhados quando a escala sincroniza. A falha de
 * ligar ou de entrar entra numa região viva só, junto do botão e no mesmo
 * item da grade que ele (o padrão de telas/ausencias.js): vazia, ela não abre
 * folga; e a faixa que entra nela não leva `role`, porque uma região viva
 * dentro de outra é lida duas vezes.
 */
import { lerConvite, linkDoConvite, linkParaWidget, validarConexao } from '../../dominio/convite.js';
import { avisar, botao, cabecalho, campo, faixa, mostrarErros, secao } from '../componentes.js';
import { h, preencher } from '../dom.js';

/** O endereço do app, que vai no convite: a página sem o fragmento. */
export function enderecoDoApp() {
  const url = new URL(location.href);
  url.hash = '';
  url.search = '';
  const caminho = url.pathname.endsWith('/') ? url.pathname : url.pathname.replace(/[^/]*$/, '');
  return `${url.origin}${caminho}`;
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
  const { estado } = ctx;
  const titulo = 'Ligar ao GitHub';
  const dono = h('input', { type: 'text', name: 'dono', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
  const repo = h('input', { type: 'text', name: 'repo', value: 'sobreavisado-dados', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
  const caminho = h('input', { type: 'text', name: 'caminho', value: 'escala.json', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
  const token = h('input', { type: 'password', name: 'token', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
  const resultado = h('div', { class: 'faixa-viva', 'aria-live': 'polite' });
  const enviar = botao({ rotulo: 'Ligar ao GitHub', peso: 'primario', icone: 'nuvem', tipo: 'submit' });

  const formulario = h('form', { class: 'formulario', novalidate: true },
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
    h('div', {}, resultado, h('div', { class: 'acoes' }, enviar, botao({ rotulo: 'Cancelar', peso: 'discreto', href: '#/ajustes' }))),
  );

  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const dados = { dono: dono.value.trim(), repo: repo.value.trim(), caminho: caminho.value.trim(), token: token.value.trim() };
    preencher(resultado);
    if (mostrarErros(formulario, validarConexao(dados))) return;
    const voltar = emCurso(enviar, 'Ligando…');
    try {
      await estado.conectar(dados, enderecoDoApp());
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
    conteudo: [cabecalho({ titulo, voltar: { href: '#/ajustes', rotulo: 'Ajustes' } }), formulario],
  };
}

/**
 * Convidar os colegas.
 * @param {object} ctx
 */
export function telaConvite(ctx) {
  const { estado } = ctx;
  const titulo = 'Convidar colegas';
  const cabeca = cabecalho({ titulo, voltar: { href: '#/ajustes', rotulo: 'Ajustes' } });
  if (!estado.ligada) {
    return {
      titulo, formulario: true,
      conteudo: [cabeca, faixa(['Para convidar, ligue antes a escala ao GitHub. ', h('a', { href: '#/conectar' }, 'Ligar ao GitHub')])],
    };
  }
  const link = linkDoConvite(estado.conexao);
  const texto = 'Convite para a escala do celular do sobreaviso. Abra no Chrome do celular:';

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(link);
      avisar('Convite copiado. Cole na conversa do WhatsApp.');
    } catch {
      avisar('Não foi possível copiar. Use "Compartilhar convite".');
    }
  };
  const compartilhar = typeof navigator.share === 'function' && botao({
    rotulo: 'Compartilhar convite', peso: 'primario', icone: 'compartilhar',
    aoClicar: async () => {
      try {
        await navigator.share({ title: 'Escala do sobreaviso', text: texto, url: link });
      } catch (erro) {
        if (erro?.name !== 'AbortError') avisar('Não foi possível compartilhar. Use "Copiar convite".');
      }
    },
  });

  return {
    titulo,
    formulario: true,
    conteudo: [
      cabeca,
      faixa('O convite é uma senha: quem tiver o link lê e edita a escala. Mande só para quem está no revezamento.', 'alerta'),
      h('p', { class: 'corpo-texto' }, 'Mande o link pelo WhatsApp. Quem abrir no Chrome do celular entra na escala e pode instalar o app na tela inicial.'),
      h('div', { class: 'acoes' },
        compartilhar,
        botao({ rotulo: 'Copiar convite', peso: compartilhar ? 'secundario' : 'primario', icone: 'copiar', aoClicar: copiar }),
      ),
      /Android/i.test(navigator.userAgent) && secao('Widget deste celular',
        h('p', { class: 'apoio-texto' }, 'Com o app do widget instalado, este botão entrega a ele o convite deste aparelho.'),
        h('div', { class: 'acoes' }, botao({ rotulo: 'Configurar o widget', icone: 'widget', href: linkParaWidget(estado.conexao) }))),
    ],
  };
}

/**
 * Entrar numa escala com o convite. `ctx.conviteRecebido` traz o convite que
 * chegou pelo link (app.js); sem ele, a tela pede para colar.
 * @param {object} ctx
 */
export function telaEntrar(ctx) {
  const { estado } = ctx;
  const titulo = 'Entrar na escala';
  const resultado = h('div', { class: 'faixa-viva', 'aria-live': 'polite' });
  const recebido = ctx.conviteRecebido;
  const colado = h('textarea', { name: 'convite', rows: '3', autocomplete: 'off', spellcheck: 'false' });
  const enviar = botao({ rotulo: 'Entrar na escala', peso: 'primario', icone: 'entrar', tipo: 'submit' });

  const entrar = async (convite) => {
    const voltar = emCurso(enviar, 'Entrando…');
    try {
      await estado.entrarComConvite(convite);
      ctx.conviteRecebido = null;
      avisar('Pronto: este aparelho está na escala.');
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
  if (recebido?.convite) {
    const { dono, repo } = recebido.convite;
    const outra = estado.ligada && (estado.conexao.dono !== dono || estado.conexao.repo !== repo || estado.conexao.caminho !== recebido.convite.caminho);
    formulario.append(
      h('p', { class: 'corpo-texto' }, `Este convite liga o app à escala do sobreaviso guardada em ${dono}/${repo}, no GitHub.`),
      outra && faixa('Este aparelho já está em outra escala. Entrando nesta, a cópia deste aparelho é trocada pela do convite.', 'alerta'),
    );
  } else {
    formulario.append(
      h('p', { class: 'corpo-texto' }, 'Cole o convite que chegou pelo WhatsApp. Se o link abrir direto no Chrome, esta tela já vem preenchida.'),
      campo({ id: 'entrar-convite', rotulo: 'Convite', controle: colado }),
    );
  }
  formulario.append(h('div', {}, resultado, h('div', { class: 'acoes' }, enviar, botao({ rotulo: 'Cancelar', peso: 'discreto', href: '#/' }))));

  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    preencher(resultado);
    if (recebido?.convite) {
      await entrar(recebido.convite);
      return;
    }
    try {
      await entrar(lerConvite(colado.value));
    } catch (erro) {
      mostrarErros(formulario, { convite: erro.message });
    }
  });

  return {
    titulo,
    formulario: true,
    conteudo: [cabecalho({ titulo, voltar: { href: '#/', rotulo: 'Agora' } }), formulario],
  };
}
