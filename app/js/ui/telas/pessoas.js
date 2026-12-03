/**
 * pessoas.js — quem divide o celular do sobreaviso: a lista, na ordem do
 * rodízio, e o cadastro de cada pessoa (nome, WhatsApp e foto).
 *
 * A ORDEM
 * -------
 * A lista é a ordem do rodízio, que o modelo de semana gira (A passa para B,
 * B para C). Subir e descer mudam essa ordem; a tela diz isso, porque é a
 * única consequência que não se vê de imediato.
 *
 * REMOVER
 * -------
 * Quem sai do revezamento continua na escala dos dias passados (com o nome),
 * e os dias dele de hoje em diante ficam sem ninguém, para alguém assumir no
 * mês. A confirmação diz quantos dias são.
 *
 * AUSÊNCIAS
 * ----------
 * Sob a lista fica o acesso à lista de ausências (telas/ausencias.js), com a
 * conta das que ainda vêm: quem mexe na escala olha as férias antes de montar o mês.
 *
 * O cadastro é um formulário: não é redesenhado quando a escala sincroniza.
 */
import { numeroParaWhatsApp, formatarTelefone } from '../../dominio/contatos.js';
import { chaveDe } from '../../dominio/datas.js';
import { atribuirDias, removerPessoa, reordenarPessoas, salvarPessoa } from '../../dominio/edicao.js';
import { pessoasAtivas, validarPessoa } from '../../dominio/escala.js';
import { primeiroNome } from '../../dominio/textos.js';
import { novoId } from '../../estado.js';
import { ausenciasDoRevezamento } from '../ausencia.js';
import { avisar, botao, botaoIcone, cabecalho, campo, confirmar, estadoVazio, faixa, mostrarErros } from '../componentes.js';
import { h, icone, preencher } from '../dom.js';
import { avatar, escolherContato, fotoDe, linkDaConversa, podeEscolherContato } from '../pessoa.js';
import { linhaDeSincronia } from '../sincronia.js';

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
  const pessoas = pessoasAtivas(estado.documento);
  const cabeca = cabecalho({ titulo: 'Pessoas' });
  if (!pessoas.length) {
    return {
      titulo: 'Pessoas',
      conteudo: [cabeca, estadoVazio('Ninguém no revezamento ainda. Cadastre quem divide o celular do sobreaviso.',
        botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' }))],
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
    conteudo: [
      cabeca,
      h('p', { class: 'apoio-texto' }, 'A ordem da lista é a ordem do rodízio: ao girar a semana modelo, cada dia passa para a pessoa de baixo.'),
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
            botaoIcone({ icone: 'subir', rotulo: `Subir ${pessoa.nome} na ordem`, desabilitado: indice === 0, aoClicar: () => mover(indice, -1) }),
            botaoIcone({ icone: 'descer', rotulo: `Descer ${pessoa.nome} na ordem`, desabilitado: indice === pessoas.length - 1, aoClicar: () => mover(indice, 1) }),
          ),
        );
      })),
      acessoAAusencias(ctx),
      h('div', { class: 'acoes' }, botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' })),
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
  const { estado, agora } = ctx;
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

  let foto = existente?.foto ?? null;
  const nome = h('input', { type: 'text', name: 'nome', value: existente?.nome ?? '', maxlength: '40', autocomplete: 'off', required: true });
  const telefone = h('input', {
    type: 'tel', name: 'telefone', inputmode: 'tel', autocomplete: 'off',
    value: existente?.telefone ? formatarTelefone(existente.telefone) : '',
  });
  const arquivo = h('input', { type: 'file', accept: 'image/*', class: 'sr-only', id: 'pessoa-arquivo', tabindex: '-1' });
  const vistaDaFoto = h('div', { class: 'foto-pessoa' });
  const erroDaFoto = h('div', { 'aria-live': 'polite' });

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

  const usarImagem = async (imagem) => {
    preencher(erroDaFoto);
    try {
      foto = await fotoDe(imagem);
      desenharFoto();
    } catch (erro) {
      preencher(erroDaFoto, faixa(erro.message, 'perigo'));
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
        preencher(erroDaFoto, faixa(erro.message, 'perigo'));
      }
    },
  });

  const formulario = h('form', { class: 'formulario', novalidate: true },
    doContato && h('div', { class: 'pilha-curta' }, doContato,
      h('p', { class: 'apoio-texto' }, 'Traz o nome, o número e a foto da agenda do celular. A foto do perfil do WhatsApp não pode ser lida por outro app.')),
    vistaDaFoto,
    arquivo,
    erroDaFoto,
    campo({ id: 'pessoa-nome', rotulo: 'Nome', controle: nome }),
    campo({
      id: 'pessoa-telefone', rotulo: 'WhatsApp', controle: telefone, opcional: true,
      ajuda: 'Com DDD. Tocar na foto da pessoa abre a conversa com ela no WhatsApp.',
    }),
    h('div', { class: 'acoes' },
      botao({ rotulo: 'Salvar pessoa', peso: 'primario', tipo: 'submit' }),
      botao({ rotulo: 'Cancelar', peso: 'discreto', href: '#/pessoas' }),
    ),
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

  const remover = existente && botao({
    rotulo: 'Tirar do revezamento', peso: 'destrutivo', icone: 'excluir',
    aoClicar: async () => {
      const hoje = chaveDe(agora);
      const futuros = Object.entries(estado.documento.dias).filter(([chave, dia]) => chave >= hoje && dia.p === id).map(([chave]) => chave);
      const confirmado = await confirmar({
        titulo: `Tirar ${existente.nome} do revezamento?`,
        texto: futuros.length
          ? `${futuros.length === 1 ? 'O dia' : `Os ${futuros.length} dias`} de ${primeiroNome(existente.nome)} de hoje em diante ${futuros.length === 1 ? 'fica' : 'ficam'} sem ninguém, para outra pessoa assumir no mês. Os dias passados continuam com o nome.`
          : 'Os dias passados continuam com o nome. A foto e o número saem da escala.',
        rotulo: 'Tirar do revezamento',
        destrutivo: true,
      });
      if (!confirmado) return;
      await estado.editar((doc, carimbo) => removerPessoa(atribuirDias(doc, futuros, null, carimbo), id, carimbo));
      avisar(`${existente.nome} saiu do revezamento.`);
      ctx.navegar('#/pessoas');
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
