/**
 * modelo.js (tela) — preencher a escala com uma semana modelo.
 *
 * A pessoa monta uma semana (quem fica com o celular em cada dia), diz se ela
 * se repete igual ou girando, e o período. A primeira semana do período fica
 * como o modelo; as seguintes giram (dominio/modelo.js). A prévia, ao vivo,
 * diz quantos dias mudam e mostra as primeiras semanas; dias que já tinham
 * outra pessoa (trocados à mão) pedem confirmação antes de ser substituídos.
 *
 * É um formulário: atualiza o próprio DOM a cada mudança e não é redesenhado
 * quando a escala sincroniza, para não apagar o que está sendo montado.
 */
import { chaveDe, diaDaSemana, diasDaSemana, ehChave, somarDias, ultimoDiaDoMes } from '../../dominio/datas.js';
import { aplicarModelo, pessoaPeloModelo, previaDoModelo } from '../../dominio/modelo.js';
import { salvarModelo } from '../../dominio/edicao.js';
import { ajustesDe, ordemDoRodizio, pessoasAtivas } from '../../dominio/escala.js';
import { DIAS_CURTOS, NOMES_DOS_DIAS, diaCurto, intervaloDeDias, maiuscula, primeiroNome } from '../../dominio/textos.js';
import { avisar, botao, cabecalho, campo, confirmar, estadoVazio, faixa, mostrarErros, secao } from '../componentes.js';
import { h, preencher } from '../dom.js';
import { avatar } from '../pessoa.js';
import { rotaDoMes } from './mes.js';

/** Quantas semanas a prévia desenha. */
const SEMANAS_NA_PREVIA = 3;

/**
 * Um modelo para começar quando não há nenhum gravado: durante a semana, um
 * dia para cada pessoa em sequência; o fim de semana inteiro com a próxima.
 * Com três pessoas: seg A, ter B, qua C, qui A, sex B, sáb e dom C.
 */
function modeloSugerido(ordem) {
  const semana = Array(7).fill(null);
  if (!ordem.length) return semana;
  [1, 2, 3, 4, 5].forEach((dia, indice) => { semana[dia] = ordem[indice % ordem.length]; });
  const fimDeSemana = ordem[5 % ordem.length];
  semana[6] = fimDeSemana;
  semana[0] = fimDeSemana;
  return semana;
}

/**
 * @param {object} ctx
 * @returns {{titulo: string, conteudo: Node[], formulario: true}}
 */
export function telaModelo(ctx) {
  const { estado, agora } = ctx;
  const documento = estado.documento;
  const { primeiroDia } = ajustesDe(documento);
  const ordem = ordemDoRodizio(documento);
  const pessoas = pessoasAtivas(documento);
  const cabeca = cabecalho({ titulo: 'Preencher com modelo', voltar: { href: '#/mes', rotulo: 'Mês' } });

  if (!pessoas.length) {
    return {
      titulo: 'Preencher com modelo',
      formulario: true,
      conteudo: [cabeca, estadoVazio('Cadastre as pessoas do revezamento antes de montar o modelo.',
        botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' }))],
    };
  }

  const gravado = documento.modelo;
  const semanaInicial = gravado ? gravado.semana.map((id) => (id && ordem.includes(id) ? id : null)) : modeloSugerido(ordem);
  const hoje = chaveDe(agora);
  const inicioPadrao = hoje;
  const proximoMes = agora.getMonth() === 11 ? [agora.getFullYear() + 1, 1] : [agora.getFullYear(), agora.getMonth() + 2];
  const fimPadrao = ultimoDiaDoMes(...proximoMes);

  // Os sete seletores, na ordem da semana do app.
  const ordemDosDias = diasDaSemana(hoje, primeiroDia).map(diaDaSemana);
  const seletores = new Map(ordemDosDias.map((dia) => [dia, h('select', { name: `dia-${dia}` },
    h('option', { value: '' }, 'Ninguém'),
    pessoas.map((pessoa) => h('option', { value: pessoa.id, selected: semanaInicial[dia] === pessoa.id }, pessoa.nome)),
  )]));

  const girar = h('input', { type: 'radio', name: 'repeticao', value: 'girar', checked: gravado ? gravado.girar : true });
  const igual = h('input', { type: 'radio', name: 'repeticao', value: 'igual', checked: gravado ? !gravado.girar : false });
  const inicio = h('input', { type: 'date', name: 'inicio', value: inicioPadrao, required: true });
  const fim = h('input', { type: 'date', name: 'fim', value: fimPadrao, required: true });

  const previa = h('div', { class: 'previa', 'aria-live': 'polite' });
  const enviar = botao({ rotulo: 'Preencher os dias', peso: 'primario', icone: 'modelo', tipo: 'submit' });

  /** O modelo como está no formulário. */
  const modeloAtual = () => ({
    semana: Array.from({ length: 7 }, (_, dia) => seletores.get(dia).value || null),
    girar: girar.checked,
    ancora: inicio.value,
  });

  /** Os erros do período, ou nenhum. */
  const errosDoPeriodo = () => {
    const erros = {};
    if (!ehChave(inicio.value)) erros.inicio = 'Escolha o primeiro dia a preencher.';
    if (!ehChave(fim.value)) erros.fim = 'Escolha o último dia a preencher.';
    else if (ehChave(inicio.value) && fim.value < inicio.value) erros.fim = 'O último dia vem antes do primeiro. Escolha um dia depois dele.';
    else if (ehChave(inicio.value) && fim.value > somarDias(inicio.value, 400)) erros.fim = 'Preencha no máximo um ano e um mês de cada vez.';
    return erros;
  };

  /** Redesenha a prévia com o que está no formulário. */
  const atualizarPrevia = () => {
    if (Object.keys(errosDoPeriodo()).length) {
      preencher(previa, h('p', { class: 'apoio-texto' }, 'Escolha um período válido para ver a prévia.'));
      enviar.disabled = true;
      return;
    }
    const modelo = modeloAtual();
    const mudancas = previaDoModelo(estado.documento, modelo, ordem, inicio.value, fim.value, primeiroDia);
    const substituidos = mudancas.filter((mudanca) => mudanca.antes !== null).length;
    enviar.disabled = mudancas.length === 0;
    enviar.lastChild.textContent = mudancas.length === 1 ? 'Preencher 1 dia' : `Preencher ${mudancas.length} dias`;

    const semanas = Array.from({ length: SEMANAS_NA_PREVIA }, (_, indice) => diasDaSemana(somarDias(inicio.value, indice * 7), primeiroDia));
    preencher(previa,
      h('p', { class: 'corpo-texto' }, mudancas.length === 0
        ? 'Nada muda nesse período: os dias já estão como o modelo.'
        : `${mudancas.length === 1 ? 'Muda 1 dia' : `Mudam ${mudancas.length} dias`}, de ${intervaloDeDias(inicio.value, fim.value)}.`),
      substituidos > 0 && faixa(`${substituidos === 1 ? '1 desses dias já tinha' : `${substituidos} desses dias já tinham`} outra pessoa e ${substituidos === 1 ? 'vai seguir' : 'vão seguir'} o modelo.`, 'alerta'),
      h('div', { class: 'previa-semanas', 'aria-label': 'Prévia das primeiras semanas' },
        h('div', { class: 'previa-semana previa-nomes', 'aria-hidden': 'true' }, ordemDosDias.map((dia) => h('span', {}, DIAS_CURTOS[dia]))),
        semanas.map((dias) => h('div', { class: 'previa-semana' }, dias.map((chave) => {
          const id = pessoaPeloModelo(modelo, ordem, chave, primeiroDia);
          const pessoa = id ? estado.documento.pessoas[id] : null;
          const foraDoPeriodo = chave < inicio.value || chave > fim.value;
          return h('span', { class: 'previa-dia', dataset: { fora: foraDoPeriodo ? '' : undefined }, title: `${diaCurto(chave)}: ${pessoa ? pessoa.nome : 'ninguém'}` },
            h('span', { class: 'previa-numero' }, String(Number(chave.slice(8)))),
            avatar(pessoa, 24),
            h('span', { class: 'sr-only' }, `${diaCurto(chave)}: ${pessoa ? primeiroNome(pessoa.nome) : 'ninguém'}`));
        }))),
      ),
    );
  };

  const formulario = h('form', { class: 'formulario', novalidate: true },
    secao('A semana modelo',
      h('p', { class: 'apoio-texto' }, 'Quem fica com o celular em cada dia da semana. A primeira semana do período fica assim.'),
      h('div', { class: 'grade-semana' }, ordemDosDias.map((dia) => campo({
        id: `modelo-dia-${dia}`, rotulo: maiuscula(NOMES_DOS_DIAS[dia]), controle: seletores.get(dia),
      }))),
    ),
    h('fieldset', { class: 'campo', dataset: { campo: 'repeticao' } },
      h('legend', {}, 'Depois de cada semana'),
      h('div', { class: 'opcoes' },
        h('label', { class: 'opcao' }, girar, h('span', { class: 'opcao-texto' },
          h('span', { class: 'opcao-nome' }, 'Girar as pessoas'),
          h('span', { class: 'opcao-ajuda' }, 'Cada dia passa para a próxima pessoa da ordem do rodízio. Assim todos pegam o fim de semana.'))),
        h('label', { class: 'opcao' }, igual, h('span', { class: 'opcao-texto' },
          h('span', { class: 'opcao-nome' }, 'Repetir igual'),
          h('span', { class: 'opcao-ajuda' }, 'Toda semana fica igual ao modelo.'))),
      ),
    ),
    h('div', { class: 'grade-periodo' },
      campo({ id: 'modelo-inicio', rotulo: 'Primeiro dia', controle: inicio }),
      campo({ id: 'modelo-fim', rotulo: 'Último dia', controle: fim }),
    ),
    secao('Prévia', previa),
    h('div', { class: 'acoes' }, enviar, botao({ rotulo: 'Cancelar', peso: 'discreto', href: '#/mes' })),
  );

  formulario.addEventListener('change', atualizarPrevia);
  formulario.addEventListener('input', atualizarPrevia);
  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (mostrarErros(formulario, errosDoPeriodo())) return;
    const modelo = modeloAtual();
    const mudancas = previaDoModelo(estado.documento, modelo, ordem, inicio.value, fim.value, primeiroDia);
    const substituidos = mudancas.filter((mudanca) => mudanca.antes !== null).length;
    if (substituidos > 0 && !(await confirmar({
      titulo: 'Substituir dias que já tinham alguém?',
      texto: `${substituidos === 1 ? '1 dia já tinha' : `${substituidos} dias já tinham`} outra pessoa. Eles passam a seguir o modelo, e a troca feita neles se perde.`,
      rotulo: 'Preencher e substituir',
    }))) return;

    const [primeiro, ultimo] = [inicio.value, fim.value];
    await estado.editar((doc, carimbo) => aplicarModelo(salvarModelo(doc, modelo, carimbo), modelo, ordem, primeiro, ultimo, carimbo, primeiroDia));
    avisar(mudancas.length === 1 ? '1 dia preenchido.' : `${mudancas.length} dias preenchidos.`);
    const [ano, mes] = primeiro.split('-').map(Number);
    ctx.navegar(rotaDoMes(ano, mes));
  });

  atualizarPrevia();
  return { titulo: 'Preencher com modelo', formulario: true, conteudo: [cabeca, formulario] };
}
