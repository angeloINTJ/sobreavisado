/**
 * pessoas.js — quem divide o celular do sobreaviso: a lista, na ordem do
 * rodízio, e o cadastro de cada pessoa (nome, WhatsApp e foto).
 *
 * A ORDEM
 * -------
 * A ordem da lista desempata a sugestão da escala (dominio/justica.js):
 * entre duas pessoas iguais no saldo, a de cima fica com o dia. Subir e
 * descer mudam essa ordem; a tela diz isso, porque é a única consequência que
 * não se vê de imediato.
 *
 * REMOVER
 * -------
 * Quem sai do revezamento continua na escala dos dias passados (com o nome),
 * e os dias dele que ainda não acabaram ficam sem ninguém, para alguém
 * assumir. A confirmação diz quantos dias são, e qual proposta do mês que
 * espera aceite vai precisar ser refeita. Esvaziar os dias muda a escala
 * aceita: tirar do revezamento é uma decisão (estado.decidir, com
 * edicao.tirarDoRevezamento), que só vale com o PUT aceito pelo GitHub; sem
 * rede, nada muda e a tela diz isso.
 *
 * AUSÊNCIAS
 * ----------
 * Sob a lista fica o acesso à lista de ausências (telas/ausencias.js), com a
 * conta das que ainda vêm: quem mexe na escala olha as férias antes de montar o mês.
 *
 * OUTRAS EQUIPES
 * --------------
 * Uma pessoa pode estar na escala de mais de uma equipe, e nunca de sobreaviso
 * em duas ao mesmo tempo (dominio/vinculos.js). Com o cadastro de pessoas:
 *   - "Adicionar de outra equipe", em Pessoas, abre uma folha com as outras
 *     equipes que este aparelho lê e quem de lá ainda não está aqui (nem com o
 *     mesmo id, nem por uma marca). Escolher grava, nesta ordem e cada um por
 *     estado.editar, a pessoa nesta equipe, com o mesmo id e a marca daqui
 *     (adicionarDeOutraEquipe), e a marca na equipe de origem (marcarVinculo),
 *     mesmo que este aparelho só consulte lá: a marca não muda a escala, e sem
 *     ela os aparelhos de lá não saberiam que precisam conferir a pessoa (o
 *     desvio registrado no AGENTS.md). Depois sincroniza as duas, e só então
 *     avisa;
 *   - na tela da pessoa, "Também na equipe Predial" para cada equipe em que
 *     ela está; "Vincular a um cadastro de outra equipe" liga dois cadastros
 *     feitos à mão, com a marca dos dois lados e os ids cruzados; e "Desfazer
 *     vínculo", com confirmação, desliga as duas marcas. O mesmo id nas duas
 *     escalas é a mesma pessoa, e não se desfaz: para separar, tira-se a
 *     pessoa do revezamento de uma delas.
 * A equipe sem GitHub não tem arquivo, e a marca de vínculo guarda o arquivo:
 * ela não traz nem vincula ninguém.
 *
 * O cadastro é um formulário: não é redesenhado quando a escala sincroniza.
 * A falha da foto, a da decisão e a do vínculo moram numa região viva só,
 * junto das ações do formulário e no mesmo item da grade que elas (o padrão de
 * telas/ausencias.js): vazia, ela não abre uma folga entre a foto e o Nome.
 */
import { numeroParaWhatsApp, formatarTelefone } from '../../dominio/contatos.js';
import { adicionarDeOutraEquipe, reordenarPessoas, salvarPessoa, tirarDoRevezamento } from '../../dominio/edicao.js';
import { ajustesDe, nomeDe, pessoasAtivas, validarPessoa } from '../../dominio/escala.js';
import { diaEncerrado } from '../../dominio/plantao.js';
import { situacaoDaProposta } from '../../dominio/propostas.js';
import { listarNomes, primeiroNome } from '../../dominio/textos.js';
import { marcarVinculo, outrasEquipesDe } from '../../dominio/vinculos.js';
import { novoId } from '../../estado.js';
import { ausenciasDoRevezamento } from '../ausencia.js';
import {
  abrirFolha, avisar, botao, botaoIcone, cabecalho, campo, confirmar, estadoVazio, faixa, mostrarErros, secao,
} from '../componentes.js';
import { fraseDaFalha, tomDaRecusa } from '../decisao.js';
import { h, icone, preencher } from '../dom.js';
import { podeEditarEquipe } from '../hora.js';
import { acessoIndisponivel, podeVer } from '../permissoes.js';
import { avatar, escolherContato, fotoDe, linkDaConversa, podeEscolherContato } from '../pessoa.js';
import { nomeDoMes } from '../proposta.js';
import { linhaDeSincronia } from '../sincronia.js';
import { arquivoDe, cadastrosParaVincular, escalasDeFora, quemTrazerDeOutraEquipe } from '../vinculo.js';

const FALHA_NA_DECISAO = 'Não foi possível terminar a decisão neste aparelho. Libere espaço no navegador, abra o app de novo e confira as pessoas.';
const FALHA_AO_GUARDAR = 'Não foi possível guardar a mudança neste aparelho. Libere espaço no navegador, ou saia do modo anônimo, e tente de novo.';
const SEM_ARQUIVO = 'Para trazer alguém de outra equipe, ligue esta equipe ao GitHub: a marca de que a pessoa está nas duas guarda o arquivo de cada uma.';

/** O Estado da equipe deste aparelho cujo arquivo é `equipe` ("dono/repo/caminho"), ou null. */
function estadoDaEquipe(ctx, equipe) {
  return (ctx.equipes?.todas ?? []).find((entrada) => arquivoDe(entrada.estado) === equipe)?.estado ?? null;
}

/** O nome que este aparelho dá à equipe ativa: vai na marca gravada na outra equipe. */
function nomeDestaEquipe(ctx) {
  return ctx.equipes?.ativa?.nome ?? '';
}

/**
 * Uma opção de pessoa numa folha de escolha: a foto e o nome, e uma linha de
 * apoio, se vier.
 */
function opcaoDePessoa(pessoa, apoio, aoEscolher) {
  return h('button', { class: 'opcao-pessoa', type: 'button', onclick: aoEscolher },
    avatar(pessoa, 40),
    h('span', { class: 'opcao-pessoa-texto' },
      h('span', { class: 'opcao-pessoa-nome' }, pessoa.nome),
      apoio && h('span', { class: 'opcao-pessoa-motivo' }, apoio)));
}

/**
 * Uma folha de escolher alguém de outra equipe ("Adicionar de outra equipe",
 * "Vincular a um cadastro de outra equipe"): uma seção por equipe, com as
 * pessoas de lá, e uma região viva só, para o que está em curso e a falha. A
 * escolha desabilita as opções enquanto grava; `gravar` devolve null quando
 * deu certo (a folha fecha, o foco vai para o título e o aviso sai) ou a frase
 * da falha, e o tom dela.
 * @param {object} opcoes
 * @param {string} opcoes.titulo
 * @param {string} opcoes.explicacao o que a escolha faz
 * @param {Array<{equipe: string, nome: string, legivel?: boolean, pessoas: object[]}>} opcoes.ofertas
 * @param {(pessoa: object) => string} opcoes.emCurso a frase enquanto grava
 * @param {(oferta: object, pessoa: object) => Promise<{frase: string, tom: string}|null>} opcoes.gravar
 * @param {(oferta: object, pessoa: object) => string} opcoes.aviso o aviso de quando deu certo
 * @param {() => void} [opcoes.depois] o que redesenhar na tela de trás
 */
function folhaDeOutraEquipe({ titulo, explicacao, ofertas, emCurso, gravar, aviso, depois }) {
  abrirFolha({
    titulo,
    conteudo: (fechar) => {
      const regiao = h('div', { class: 'faixa-viva', 'aria-live': 'polite' });
      const opcoes = [];
      let gravando = false;
      const escolher = async (oferta, pessoa) => {
        if (gravando) return;
        gravando = true;
        for (const opcao of opcoes) opcao.disabled = true;
        regiao.replaceChildren(h('p', { class: 'apoio-texto' }, emCurso(pessoa)));
        let falha;
        try {
          falha = await gravar(oferta, pessoa);
        } catch (erro) {
          console.error(erro);
          falha = { frase: FALHA_AO_GUARDAR, tom: 'perigo' };
        }
        gravando = false;
        if (!falha) {
          fechar();
          depois?.();
          document.querySelector('#conteudo h1')?.focus({ preventScroll: true });
          avisar(aviso(oferta, pessoa));
          return;
        }
        for (const opcao of opcoes) opcao.disabled = false;
        if (regiao.isConnected) regiao.replaceChildren(faixa(falha.frase, falha.tom));
        else avisar(falha.frase);
      };
      const secoes = ofertas.map((oferta) => {
        let lista;
        if (oferta.legivel === false) {
          lista = h('p', { class: 'apoio-texto' }, `Este aparelho ainda não conseguiu ler a equipe ${oferta.nome}. Sincronize e tente de novo.`);
        } else if (!oferta.pessoas.length) {
          lista = h('p', { class: 'apoio-texto' }, `Todos da equipe ${oferta.nome} já estão nesta equipe.`);
        } else {
          lista = h('ul', { class: 'lista-pessoas' }, oferta.pessoas.map((pessoa) => {
            const opcao = opcaoDePessoa(pessoa, pessoa.telefone ? formatarTelefone(pessoa.telefone) : '', () => escolher(oferta, pessoa));
            opcoes.push(opcao);
            return h('li', {}, opcao);
          }));
        }
        return h('section', { class: 'secao' }, h('h3', { class: 'secao-titulo' }, `Equipe ${oferta.nome}`), lista);
      });
      return h('div', { class: 'pilha' }, h('p', { class: 'corpo-texto' }, explicacao), secoes, regiao);
    },
  });
}

/**
 * "Adicionar de outra equipe" (veja OUTRAS EQUIPES, no começo do arquivo):
 * esta equipe primeiro, a de origem depois, as duas sincronizadas antes do
 * aviso.
 */
function adicionarDeOutra(ctx) {
  const { estado } = ctx;
  const equipeId = ctx.equipes?.ativa?.id;
  const daqui = arquivoDe(estado);
  if (!daqui) return;
  folhaDeOutraEquipe({
    titulo: 'Adicionar de outra equipe',
    explicacao: 'A pessoa entra no revezamento desta equipe com o cadastro de lá, e as duas escalas passam a saber que é a mesma pessoa: ela não fica de sobreaviso nas duas ao mesmo tempo.',
    ofertas: quemTrazerDeOutraEquipe({ equipe: daqui, documento: estado.documento }, escalasDeFora(ctx, equipeId)),
    emCurso: (pessoa) => `Adicionando ${pessoa.nome}…`,
    gravar: async (oferta, pessoa) => {
      let falha = null;
      await estado.editar((documento, carimbo) => {
        // A escala de lá é lida dentro da edição: o cadastro copiado é o da cópia de agora.
        const origem = escalasDeFora(ctx, equipeId).find((escala) => escala.equipe === oferta.equipe);
        const la = origem?.documento && Object.hasOwn(origem.documento.pessoas, pessoa.id) ? origem.documento.pessoas[pessoa.id] : null;
        if (!origem?.documento) falha = `Este aparelho ainda não conseguiu ler a equipe ${oferta.nome}. Sincronize e tente de novo.`;
        else if (!la || la.removida) falha = `${pessoa.nome} saiu da escala da equipe ${oferta.nome}. Escolha outra pessoa.`;
        return falha ? documento : adicionarDeOutraEquipe(documento, pessoa.id, origem, carimbo);
      });
      if (falha) return { frase: falha, tom: 'alerta' };
      const estadoLa = estadoDaEquipe(ctx, oferta.equipe);
      await estadoLa?.editar((documento, carimbo) => marcarVinculo(documento, pessoa.id,
        { equipe: daqui, nome: nomeDestaEquipe(ctx), pessoaLa: pessoa.id }, carimbo));
      await Promise.all([estado.sincronizarAgora(), estadoLa?.sincronizarAgora()]);
      return null;
    },
    aviso: (oferta, pessoa) => `${pessoa.nome} entrou no revezamento, com o cadastro da equipe ${oferta.nome}.`,
  });
}

/**
 * O botão "Adicionar de outra equipe", quando este aparelho tem outra equipe:
 * desabilitado, com o motivo, na equipe sem GitHub.
 * @returns {HTMLElement[]|null} o botão e, desabilitado, a frase do motivo
 */
function botaoDeOutraEquipe(ctx) {
  if (!escalasDeFora(ctx).length) return null;
  const semArquivo = !arquivoDe(ctx.estado);
  const elemento = botao({
    rotulo: 'Adicionar de outra equipe', icone: 'pessoas', desabilitado: semArquivo, aoClicar: () => adicionarDeOutra(ctx),
  });
  if (!semArquivo) return [elemento];
  elemento.setAttribute('aria-describedby', 'pessoas-sem-arquivo');
  return [elemento, h('p', { class: 'apoio-texto', id: 'pessoas-sem-arquivo' }, SEM_ARQUIVO)];
}

/**
 * O que a confirmação de "Tirar do revezamento" diz: quantos dias ficam sem
 * ninguém e quais propostas que esperam aceite vão precisar ser refeitas (a
 * escala aceita do mês muda, e a base delas deixa de bater).
 */
function consequenciaDeTirar(documento, id, nome, agora) {
  const { horaPassagem } = ajustesDe(documento);
  const futuros = Object.entries(documento.dias)
    .filter(([dia, registro]) => registro.p === id && !diaEncerrado(dia, agora, horaPassagem))
    .map(([dia]) => dia);
  if (!futuros.length) return 'Os dias passados continuam com o nome. A foto e o número saem da escala.';
  const meses = [...new Set(futuros.map((dia) => dia.slice(0, 7)))].sort()
    .filter((mes) => situacaoDaProposta(documento, mes, agora).estado === 'pendente');
  const dias = futuros.length === 1 ? `O dia de ${primeiroNome(nome)} que ainda não passou fica` : `Os ${futuros.length} dias de ${primeiroNome(nome)} que ainda não passaram ficam`;
  let propostas = '';
  if (meses.length === 1) propostas = ` A proposta de ${nomeDoMes(meses[0])}, que espera aceite, vai precisar ser refeita.`;
  else if (meses.length > 1) propostas = ` As propostas de ${listarNomes(meses.map(nomeDoMes))}, que esperam aceite, vão precisar ser refeitas.`;
  return `${dias} sem ninguém, para outra pessoa assumir. Os dias passados continuam com o nome.${propostas}`;
}

/** O acesso à lista de ausências, com quantas ainda vêm pela frente. */
function acessoAAusencias(ctx) {
  const { proximas } = ausenciasDoRevezamento(ctx);
  let apoio = `${proximas.length} próximas`;
  if (proximas.length === 0) apoio = 'Nenhuma marcada';
  else if (proximas.length === 1) apoio = '1 próxima';
  return h('a', { class: 'item', href: '#/ausencias' },
    h('span', { class: 'item-marca' }, icone('ausencia', 24),
      h('span', { class: 'item-texto' }, h('span', { class: 'item-titulo' }, 'Ausências'), h('span', { class: 'item-apoio' }, apoio))),
    icone('avancar'));
}

/**
 * A lista de pessoas.
 * @param {object} ctx
 */
export function telaPessoas(ctx) {
  const { estado } = ctx;
  const podeEditarPessoas = podeVer(ctx, 'pessoas');
  const pessoas = pessoasAtivas(estado.documento);
  const cabeca = cabecalho({ titulo: 'Pessoas' });
  const [deOutraEquipe, semArquivo] = (podeEditarPessoas && botaoDeOutraEquipe(ctx)) || [];
  if (!pessoas.length) {
    return {
      titulo: 'Pessoas',
      conteudo: [
        cabeca,
        estadoVazio('Ninguém no revezamento ainda. Cadastre quem divide o celular do sobreaviso.',
          podeEditarPessoas && h('div', { class: 'pilha-curta' },
            h('div', { class: 'acoes' },
              botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' }),
              deOutraEquipe),
            semArquivo)),
      ],
    };
  }

  const mover = async (indice, passo) => {
    const ids = pessoas.map((pessoa) => pessoa.id);
    [ids[indice], ids[indice + passo]] = [ids[indice + passo], ids[indice]];
    await estado.editar((doc, carimbo) => reordenarPessoas(doc, ids, carimbo));
    avisar(`${primeiroNome(pessoas[indice].nome)} passou para a posição ${indice + passo + 1} da ordem.`);
  };

  return {
    titulo: 'Pessoas',
    ampla: true,
    conteudo: [
      cabeca,
      h('div', { class: 'grade-painel' },
        h('div', { class: 'painel-principal' },
          h('p', { class: 'apoio-texto' }, 'A ordem da lista desempata a sugestão da escala quando duas pessoas estão iguais no saldo.'),
          h('ol', { class: 'lista' }, pessoas.map((pessoa, indice) => {
            const conversa = linkDaConversa(pessoa);
            return h('li', { class: 'linha-pessoa' },
              h('a', { class: 'linha-pessoa-dados', href: `#/pessoas/${pessoa.id}` },
                avatar(pessoa, 40),
                h('span', { class: 'item-texto' },
                  h('span', { class: 'item-titulo' }, pessoa.nome),
                  h('span', { class: 'item-apoio' }, pessoa.telefone ? formatarTelefone(pessoa.telefone) : 'Sem WhatsApp cadastrado'))),
              h('span', { class: 'linha-pessoa-acoes' },
                conversa && botaoIcone({ icone: 'mensagem', rotulo: `Mandar mensagem para ${pessoa.nome} no WhatsApp`, href: conversa, alvo: '_blank' }),
                podeEditarPessoas && botaoIcone({ icone: 'subir', rotulo: `Subir ${pessoa.nome} na ordem`, desabilitado: indice === 0, aoClicar: () => mover(indice, -1) }),
                podeEditarPessoas && botaoIcone({ icone: 'descer', rotulo: `Descer ${pessoa.nome} na ordem`, desabilitado: indice === pessoas.length - 1, aoClicar: () => mover(indice, 1) }),
              ),
            );
          })),
          podeEditarPessoas && h('div', { class: 'pilha-curta' },
            h('div', { class: 'acoes' },
              botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' }),
              deOutraEquipe),
            semArquivo),
        ),
        h('div', { class: 'painel-lateral' },
          acessoAAusencias(ctx),
        ),
      ),
      linhaDeSincronia(ctx),
    ],
  };
}

/**
 * O cadastro de uma pessoa (nova, sem `id`).
 * @param {object} ctx
 * @param {string} [id]
 */
export function telaPessoa(ctx, id) {
  const { estado } = ctx;
  // O id vem da barra de endereço: "constructor" ou "__proto__" não podem achar o que o objeto herda.
  const existente = id && Object.hasOwn(estado.documento.pessoas, id) ? estado.documento.pessoas[id] : null;
  if (id && (!existente || existente.removida)) {
    return {
      titulo: 'Pessoa não encontrada',
      conteudo: [cabecalho({ titulo: 'Pessoa não encontrada', voltar: { href: '#/pessoas', rotulo: 'Pessoas' } }),
        estadoVazio('Esta pessoa saiu do revezamento ou foi removida em outro aparelho.',
          botao({ rotulo: 'Ver as pessoas', href: '#/pessoas' }))],
    };
  }
  const titulo = existente ? existente.nome : 'Nova pessoa';
  if (!podeVer(ctx, 'pessoas')) {
    const voltar = { href: '#/pessoas', rotulo: 'Pessoas' };
    if (!existente) {
      return acessoIndisponivel(titulo, voltar);
    }
    const conversa = linkDaConversa(existente);
    return {
      titulo,
      conteudo: [
        cabecalho({ titulo, voltar }),
        h('div', { class: 'foto-pessoa' }, avatar(existente, 96)),
        h('dl', { class: 'ficha' },
          h('div', {}, h('dt', {}, 'Nome'), h('dd', {}, existente.nome)),
          h('div', {}, h('dt', {}, 'WhatsApp'), h('dd', {}, existente.telefone ? formatarTelefone(existente.telefone) : 'Não cadastrado')),
        ),
        conversa && h('div', { class: 'acoes' },
          botao({ rotulo: `Mandar mensagem para ${primeiroNome(existente.nome)}`, peso: 'primario', icone: 'mensagem', href: conversa, alvo: '_blank' })),
      ],
    };
  }

  let foto = existente?.foto ?? null;
  const nome = h('input', { type: 'text', name: 'nome', value: existente?.nome ?? '', maxlength: '40', autocomplete: 'off', required: true });
  const telefone = h('input', {
    type: 'tel', name: 'telefone', inputmode: 'tel', autocomplete: 'off',
    value: existente?.telefone ? formatarTelefone(existente.telefone) : '',
  });
  const arquivo = h('input', { type: 'file', accept: 'image/*', class: 'sr-only', id: 'pessoa-arquivo', tabindex: '-1' });
  const vistaDaFoto = h('div', { class: 'foto-pessoa' });
  // Três espaços (a falha da foto, a da decisão de tirar do revezamento e a do vínculo) numa região viva só; a faixa
  // que entra neles não leva `role`.
  const erroDaFoto = h('div');
  const erroDaDecisao = h('div');
  const erroDoVinculo = h('div');
  const avisos = h('div', { class: 'faixa-viva', 'aria-live': 'polite' }, erroDaFoto, erroDaDecisao, erroDoVinculo);

  const desenharFoto = () => {
    preencher(vistaDaFoto,
      avatar({ nome: nome.value || '?', foto }, 96),
      h('div', { class: 'acoes' },
        h('label', { class: 'botao botao-secundario', for: 'pessoa-arquivo', tabindex: '0', role: 'button',
          onkeydown: (evento) => { if (evento.key === 'Enter' || evento.key === ' ') { evento.preventDefault(); arquivo.click(); } } },
        foto ? 'Trocar foto' : 'Escolher foto'),
        foto && botao({ rotulo: 'Remover foto', peso: 'discreto', aoClicar: () => { foto = null; desenharFoto(); } }),
      ),
    );
  };

  /** Mostra a falha da foto na região viva, que fica longe da foto: ela rola até ficar à vista. */
  const falhaDaFoto = (mensagem) => {
    preencher(erroDaFoto, faixa(mensagem, 'perigo'));
    avisos.scrollIntoView({ block: 'nearest' });
  };

  const usarImagem = async (imagem) => {
    preencher(erroDaFoto);
    try {
      foto = await fotoDe(imagem);
      desenharFoto();
    } catch (erro) {
      falhaDaFoto(erro.message);
    }
  };

  arquivo.addEventListener('change', () => {
    if (arquivo.files?.[0]) usarImagem(arquivo.files[0]);
    arquivo.value = '';
  });
  nome.addEventListener('input', () => { if (!foto) desenharFoto(); });

  const doContato = podeEscolherContato() && botao({
    rotulo: 'Escolher dos contatos', icone: 'contatos', largo: true,
    aoClicar: async () => {
      try {
        const contato = await escolherContato();
        if (!contato) return;
        if (contato.nome) nome.value = contato.nome.slice(0, 40);
        if (contato.telefone) telefone.value = contato.telefone;
        if (contato.foto) await usarImagem(contato.foto);
        else desenharFoto();
        avisar(contato.foto ? 'Nome, número e foto vieram do contato.' : 'Nome e número vieram do contato; ele não tem foto na agenda.');
      } catch (erro) {
        falhaDaFoto(erro.message);
      }
    },
  });

  const formulario = h('form', { class: 'formulario', novalidate: true },
    doContato && h('div', { class: 'pilha-curta' }, doContato,
      h('p', { class: 'apoio-texto' }, 'Traz o nome, o número e a foto da agenda do celular. A foto do perfil do WhatsApp não pode ser lida por outro app.')),
    vistaDaFoto,
    arquivo,
    campo({ id: 'pessoa-nome', rotulo: 'Nome', controle: nome }),
    campo({
      id: 'pessoa-telefone', rotulo: 'WhatsApp', controle: telefone, opcional: true,
      ajuda: 'Com DDD. Tocar na foto da pessoa abre a conversa com ela no WhatsApp.',
    }),
    // A região viva e as ações são UM item da grade: vazia, a região não abre uma folga a mais.
    h('div', {}, avisos, h('div', { class: 'acoes' },
      botao({ rotulo: 'Salvar pessoa', peso: 'primario', tipo: 'submit' }),
      botao({ rotulo: 'Cancelar', peso: 'discreto', href: '#/pessoas' }),
    )),
  );

  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const erros = validarPessoa({ nome: nome.value });
    const numero = telefone.value.trim() ? numeroParaWhatsApp(telefone.value) : '';
    if (numero === null) erros.telefone = 'Informe o número com DDD, como (11) 99999-8888.';
    if (mostrarErros(formulario, erros)) return;
    const alvo = id ?? novoId();
    const dados = { nome: nome.value.trim(), telefone: numero, foto };
    await estado.editar((doc, carimbo) => salvarPessoa(doc, alvo, dados, carimbo));
    avisar(id ? `${dados.nome}: cadastro salvo.` : `${dados.nome} entrou no revezamento.`);
    ctx.navegar('#/pessoas');
  });

  const rotuloDeRemover = 'Tirar do revezamento';
  const remover = existente && botao({
    rotulo: rotuloDeRemover, peso: 'destrutivo', icone: 'excluir',
    aoClicar: async () => {
      if (remover.disabled) return;
      const confirmado = await confirmar({
        titulo: `Tirar ${existente.nome} do revezamento?`,
        texto: consequenciaDeTirar(estado.documento, id, existente.nome, new Date()),
        rotulo: rotuloDeRemover,
        destrutivo: true,
      });
      if (!confirmado || remover.disabled) return;
      preencher(erroDaDecisao);
      remover.disabled = true;
      remover.lastChild.textContent = 'Tirando do revezamento…';
      let resultado;
      try {
        resultado = await estado.decidir((documento, carimbo, quando) => tirarDoRevezamento(documento, id, quando, carimbo));
      } catch (erro) {
        console.error(erro);
        resultado = { feito: false, motivo: null };
      }
      if (resultado.feito) {
        avisar(`${existente.nome} saiu do revezamento.`);
        ctx.navegar('#/pessoas');
        return;
      }
      const frase = resultado.motivo === null ? FALHA_NA_DECISAO : (fraseDaFalha(resultado.motivo) ?? resultado.motivo);
      preencher(erroDaDecisao, faixa(frase, tomDaRecusa(resultado.motivo)));
      avisos.scrollIntoView({ block: 'nearest' });
      remover.disabled = false;
      remover.lastChild.textContent = rotuloDeRemover;
      // A cópia local não se atualiza sozinha depois de uma decisão recusada.
      estado.sincronizarAgora();
    },
  });

  desenharFoto();
  const outrasEquipes = existente && equipesDaPessoa(ctx, id, (frase, tom) => {
    preencher(erroDoVinculo, frase && faixa(frase, tom));
    if (frase) avisos.scrollIntoView({ block: 'nearest' });
  });
  return {
    titulo,
    formulario: true,
    conteudo: [
      cabecalho({ titulo, voltar: { href: '#/pessoas', rotulo: 'Pessoas' } }),
      formulario,
      outrasEquipes,
      remover && h('div', { class: 'zona-final' }, remover),
    ],
  };
}

/**
 * As outras equipes de uma pessoa, na tela dela (veja OUTRAS EQUIPES, no
 * começo do arquivo). A tela é um formulário, que a sincronia não redesenha:
 * a seção se redesenha sozinha depois de vincular e de desfazer, lendo as
 * escalas de agora.
 * @param {object} ctx
 * @param {string} id a pessoa daqui
 * @param {(frase: string|null, tom?: string) => void} mostrarFalha põe a falha na região viva do formulário (null a tira)
 * @returns {HTMLElement|null} null quando o aparelho não tem outra equipe e a pessoa não está em nenhuma
 */
function equipesDaPessoa(ctx, id, mostrarFalha) {
  const { estado } = ctx;
  const equipeId = ctx.equipes?.ativa?.id;
  const lugar = h('div', {});
  const daqui = arquivoDe(estado);

  const desenhar = () => {
    const escalas = escalasDeFora(ctx, equipeId);
    const documento = estado.documento;
    const nome = nomeDe(documento, id);
    const outras = outrasEquipesDe(documento, id, escalas);
    const ofertas = daqui ? cadastrosParaVincular({ equipe: daqui, documento }, id, escalas) : [];
    if (!outras.length && !escalas.length) {
      preencher(lugar);
      return;
    }
    const linhas = outras.map((outra) => {
      let apoio;
      if (outra.pessoa === id) apoio = 'O mesmo cadastro nas duas equipes.';
      else if (outra.documento) apoio = `Vinculado ao cadastro de ${nomeDe(outra.documento, outra.pessoa)}, de lá.`;
      else apoio = 'Vinculado a um cadastro de lá.';
      if (!outra.tem) apoio += ` Este aparelho não lê a equipe ${outra.nome}.`;
      else if (!outra.documento) apoio += ` Este aparelho ainda não conseguiu ler a equipe ${outra.nome}.`;
      // O mesmo id é a mesma pessoa, e não se desfaz; o vínculo feito à mão se desfaz dos dois lados, e por isso pede a escala de lá.
      const desfazivel = outra.pessoa !== id && outra.documento !== null && daqui !== null && estadoDaEquipe(ctx, outra.equipe) !== null;
      return h('li', { class: 'linha-vinculo' },
        h('span', { class: 'item-texto' },
          h('span', { class: 'item-titulo' }, `Também na equipe ${outra.nome}`),
          h('span', { class: 'item-apoio' }, apoio)),
        desfazivel && botao({ rotulo: 'Desfazer vínculo', peso: 'discreto', aoClicar: () => desfazer(outra, nome) }));
    });
    preencher(lugar, secao('Outras equipes',
      linhas.length
        ? h('ul', { class: 'lista-simples' }, linhas)
        : h('p', { class: 'apoio-texto' }, `${primeiroNome(nome)} não está em outra equipe deste aparelho.`),
      ofertas.length > 0 && h('div', { class: 'acoes' },
        botao({ rotulo: 'Vincular a um cadastro de outra equipe', icone: 'link', aoClicar: () => vincular(ofertas, nome) }))));
  };

  /** Liga este cadastro a um de outra equipe: a marca dos dois lados, com os ids cruzados. */
  const vincular = (ofertas, nome) => {
    mostrarFalha(null);
    folhaDeOutraEquipe({
      titulo: 'Vincular a um cadastro de outra equipe',
      explicacao: `Escolha o cadastro de ${primeiroNome(nome)} na outra equipe. As duas escalas passam a saber que é a mesma pessoa: ela não fica de sobreaviso nas duas ao mesmo tempo. Nome, telefone e foto seguem cada um na sua equipe.`,
      ofertas,
      emCurso: (pessoa) => `Vinculando a ${pessoa.nome}…`,
      gravar: async (oferta, pessoa) => {
        const estadoLa = estadoDaEquipe(ctx, oferta.equipe);
        if (!estadoLa) return { frase: `Este aparelho não tem mais a equipe ${oferta.nome}.`, tom: 'alerta' };
        await estado.editar((documento, carimbo) => marcarVinculo(documento, id, { equipe: oferta.equipe, nome: oferta.nome, pessoaLa: pessoa.id }, carimbo));
        await estadoLa.editar((documento, carimbo) => marcarVinculo(documento, pessoa.id, { equipe: daqui, nome: nomeDestaEquipe(ctx), pessoaLa: id }, carimbo));
        await Promise.all([estado.sincronizarAgora(), estadoLa.sincronizarAgora()]);
        return null;
      },
      aviso: (oferta, pessoa) => `O cadastro de ${nome} ficou vinculado ao de ${pessoa.nome}, da equipe ${oferta.nome}.`,
      depois: desenhar,
    });
  };

  /** Desliga as duas marcas do vínculo feito à mão, depois de confirmar. */
  const desfazer = async (outra, nome) => {
    mostrarFalha(null);
    const confirmado = await confirmar({
      titulo: `Desfazer o vínculo com a equipe ${outra.nome}?`,
      texto: `${nome} continua nas duas escalas, mas elas deixam de saber que é a mesma pessoa: ela poderá ficar de sobreaviso nas duas ao mesmo tempo.`,
      rotulo: 'Desfazer vínculo',
    });
    if (!confirmado) return;
    const estadoLa = estadoDaEquipe(ctx, outra.equipe);
    try {
      // As duas marcas saem juntas: a reconciliação das marcas (equipes.js) religaria a de um lado pela do outro.
      await Promise.all([
        estado.editar((documento, carimbo) => marcarVinculo(documento, id, { equipe: outra.equipe, pessoaLa: outra.pessoa, ativo: false }, carimbo)),
        estadoLa.editar((documento, carimbo) => marcarVinculo(documento, outra.pessoa, { equipe: daqui, pessoaLa: id, ativo: false }, carimbo)),
      ]);
      await Promise.all([estado.sincronizarAgora(), estadoLa.sincronizarAgora()]);
    } catch (erro) {
      console.error(erro);
      mostrarFalha(FALHA_AO_GUARDAR, 'perigo');
      return;
    }
    desenhar();
    document.querySelector('#conteudo h1')?.focus({ preventScroll: true });
    avisar(`O vínculo de ${nome} com a equipe ${outra.nome} foi desfeito.`);
  };

  desenhar();
  return lugar;
}
