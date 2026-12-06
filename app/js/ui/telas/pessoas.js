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
 * O cadastro é um formulário: não é redesenhado quando a escala sincroniza.
 * A falha da foto e a da decisão moram numa região viva só, junto das ações
 * do formulário e no mesmo item da grade que elas (o padrão de
 * telas/ausencias.js): vazia, ela não abre uma folga entre a foto e o Nome.
 */
import { numeroParaWhatsApp, formatarTelefone } from '../../dominio/contatos.js';
import { reordenarPessoas, salvarPessoa, tirarDoRevezamento } from '../../dominio/edicao.js';
import { ajustesDe, pessoasAtivas, validarPessoa } from '../../dominio/escala.js';
import { diaEncerrado } from '../../dominio/plantao.js';
import { situacaoDaProposta } from '../../dominio/propostas.js';
import { listarNomes, primeiroNome } from '../../dominio/textos.js';
import { novoId } from '../../estado.js';
import { ausenciasDoRevezamento } from '../ausencia.js';
import { avisar, botao, botaoIcone, cabecalho, campo, confirmar, estadoVazio, faixa, mostrarErros } from '../componentes.js';
import { fraseDaFalha, tomDaRecusa } from '../decisao.js';
import { h, icone, preencher } from '../dom.js';
import { faixaSomenteLeitura, podeEditarEquipe } from '../hora.js';
import { acessoIndisponivel, podeVer } from '../permissoes.js';
import { avatar, escolherContato, fotoDe, linkDaConversa, podeEscolherContato } from '../pessoa.js';
import { nomeDoMes } from '../proposta.js';
import { linhaDeSincronia } from '../sincronia.js';

const FALHA_NA_DECISAO = 'Não foi possível terminar a decisão neste aparelho. Libere espaço no navegador, abra o app de novo e confira as pessoas.';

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
  if (!pessoas.length) {
    return {
      titulo: 'Pessoas',
      conteudo: [
        cabeca,
        faixaSomenteLeitura(ctx),
        estadoVazio('Ninguém no revezamento ainda. Cadastre quem divide o celular do sobreaviso.',
          podeEditarPessoas && botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' })),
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
      faixaSomenteLeitura(ctx),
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
          podeEditarPessoas && h('div', { class: 'acoes' }, botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' })),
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
        faixaSomenteLeitura(ctx),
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
  // Dois espaços (a falha da foto e a da decisão de tirar do revezamento) numa região viva só; a faixa que entra neles não leva `role`.
  const erroDaFoto = h('div');
  const erroDaDecisao = h('div');
  const avisos = h('div', { class: 'faixa-viva', 'aria-live': 'polite' }, erroDaFoto, erroDaDecisao);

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
  return {
    titulo,
    formulario: true,
    conteudo: [
      cabecalho({ titulo, voltar: { href: '#/pessoas', rotulo: 'Pessoas' } }),
      formulario,
      remover && h('div', { class: 'zona-final' }, remover),
    ],
  };
}
