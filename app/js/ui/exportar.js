/**
 * exportar.js — exportação da planilha mensal em PDF A4 em Ajustes.
 *
 * Permite escolher o mês e o modelo (padrão do app ou cabeçalho da empresa
 * com título, código da Qualidade, revisão e telefone de sobreaviso na última
 * linha do cabeçalho), guardando as preferências por equipe neste aparelho.
 */
import { ehMes } from '../dominio/datas.js';
import { gerarPdfMensal, nomeDoArquivoPdf } from '../dominio/pdf.js';
import { avisar, botao, campo, mostrarErros, secao } from './componentes.js';
import { h } from './dom.js';

const PREFIXO_PREFERENCIA = 'sobreavisado:exportar:';

function padraoDoModelo() {
  return { tipo: 'padrao', titulo: '', codigo: '', revisao: '', telefone: '' };
}

function lerModelo(equipeId) {
  try {
    const bruto = localStorage.getItem(`${PREFIXO_PREFERENCIA}${equipeId}`);
    if (!bruto) return padraoDoModelo();
    const lido = JSON.parse(bruto);
    if (!lido || typeof lido !== 'object') return padraoDoModelo();
    return {
      tipo: lido.tipo === 'empresa' ? 'empresa' : 'padrao',
      titulo: typeof lido.titulo === 'string' ? lido.titulo : '',
      codigo: typeof lido.codigo === 'string' ? lido.codigo : '',
      revisao: typeof lido.revisao === 'string' ? lido.revisao : '',
      telefone: typeof lido.telefone === 'string' ? lido.telefone : '',
    };
  } catch {
    return padraoDoModelo();
  }
}

function salvarModelo(equipeId, modelo) {
  try {
    localStorage.setItem(`${PREFIXO_PREFERENCIA}${equipeId}`, JSON.stringify(modelo));
  } catch { /* sem localStorage, vale só nesta sessão */ }
}

function baixarBlob(blob, nomeArquivo) {
  const url = URL.createObjectURL(blob);
  const link = h('a', { href: url, download: nomeArquivo, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Seção de Ajustes para configurar e exportar a planilha mensal em PDF.
 * @param {object} ctx
 * @returns {HTMLElement}
 */
export function grupoDeExportar(ctx) {
  const { estado, equipes, agora } = ctx;
  const equipeId = equipes?.ativa.id ?? 'principal';
  const nomeEquipe = equipes?.ativa.nome ?? '';
  const tituloSecao = equipes && equipes.todas.length > 1 ? `Exportar · ${nomeEquipe}` : 'Exportar';

  let modelo = lerModelo(equipeId);
  const mesPadrao = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;

  const campoMes = h('input', { type: 'month', name: 'mes', value: mesPadrao, required: true });
  const opcaoPadrao = h('input', { type: 'radio', name: 'modelo', value: 'padrao', checked: modelo.tipo === 'padrao' });
  const opcaoEmpresa = h('input', { type: 'radio', name: 'modelo', value: 'empresa', checked: modelo.tipo === 'empresa' });

  const campoTelefone = h('input', {
    type: 'tel',
    name: 'telefone',
    value: modelo.telefone,
    placeholder: 'Ex.: (11) 99999-0000',
    autocomplete: 'off',
  });
  const campoTitulo = h('input', {
    type: 'text',
    name: 'titulo',
    value: modelo.titulo,
    placeholder: 'Escala Mensal de Sobreaviso',
    autocomplete: 'off',
  });
  const campoCodigo = h('input', {
    type: 'text',
    name: 'codigo',
    value: modelo.codigo,
    placeholder: 'Ex.: FOR-MAN-001',
    autocomplete: 'off',
  });
  const campoRevisao = h('input', {
    type: 'text',
    name: 'revisao',
    value: modelo.revisao,
    placeholder: 'Ex.: 01',
    autocomplete: 'off',
  });

  const blocoEmpresa = h('div', { class: 'pilha-curta', hidden: modelo.tipo !== 'empresa' },
    campo({ id: 'exportar-titulo', rotulo: 'Título da planilha', opcional: true, controle: campoTitulo }),
    campo({ id: 'exportar-codigo', rotulo: 'Código da Qualidade', opcional: true, controle: campoCodigo }),
    campo({ id: 'exportar-revisao', rotulo: 'Revisão', opcional: true, controle: campoRevisao }),
  );

  const atualizarModelo = () => {
    modelo = {
      tipo: opcaoEmpresa.checked ? 'empresa' : 'padrao',
      titulo: campoTitulo.value.trim(),
      codigo: campoCodigo.value.trim(),
      revisao: campoRevisao.value.trim(),
      telefone: campoTelefone.value.trim(),
    };
    blocoEmpresa.hidden = modelo.tipo !== 'empresa';
    salvarModelo(equipeId, modelo);
  };

  for (const controle of [opcaoPadrao, opcaoEmpresa]) {
    controle.addEventListener('change', atualizarModelo);
  }
  for (const controle of [campoTelefone, campoTitulo, campoCodigo, campoRevisao]) {
    controle.addEventListener('input', atualizarModelo);
  }

  const montarPdf = () => {
    const valorMes = campoMes.value.trim();
    if (mostrarErros(formulario, ehMes(valorMes) ? {} : { mes: 'Escolha um mês válido (AAAA-MM).' })) return null;
    atualizarModelo();
    const [ano, mes] = valorMes.split('-').map(Number);
    const bytes = gerarPdfMensal({
      documento: estado.documento,
      ano,
      mes,
      equipe: nomeEquipe,
      modelo,
    });
    return {
      bytes,
      nomeArquivo: nomeDoArquivoPdf(nomeEquipe, ano, mes),
    };
  };

  const exportar = botao({
    rotulo: 'Exportar PDF',
    peso: 'primario',
    icone: 'baixar',
    tipo: 'submit',
  });

  const compartilhar = typeof navigator.canShare === 'function' && botao({
    rotulo: 'Compartilhar PDF',
    peso: 'secundario',
    icone: 'compartilhar',
    aoClicar: async () => {
      const gerado = montarPdf();
      if (!gerado) return;
      const arquivo = new File([gerado.bytes], gerado.nomeArquivo, { type: 'application/pdf' });
      if (!navigator.canShare({ files: [arquivo] })) {
        baixarBlob(new Blob([gerado.bytes], { type: 'application/pdf' }), gerado.nomeArquivo);
        avisar('Planilha PDF gerada.');
        return;
      }
      try {
        await navigator.share({ title: gerado.nomeArquivo, files: [arquivo] });
      } catch (erro) {
        if (erro?.name !== 'AbortError') avisar('Não foi possível compartilhar. Use "Exportar PDF".');
      }
    },
  });

  const formulario = h('form', { class: 'formulario', novalidate: true },
    h('p', { class: 'apoio-texto' },
      'Gera uma planilha mensal em PDF A4 (3 colunas: dia, dia da semana e nome) ajustada automaticamente para 28 a 31 dias.'),
    campo({ id: 'exportar-mes', rotulo: 'Mês da planilha', controle: campoMes }),
    h('fieldset', { class: 'campo' },
      h('legend', {}, 'Modelo'),
      h('div', { class: 'opcoes opcoes-lado' },
        h('label', { class: 'opcao' }, opcaoPadrao, h('span', { class: 'opcao-nome' }, 'Padrão do app')),
        h('label', { class: 'opcao' }, opcaoEmpresa, h('span', { class: 'opcao-nome' }, 'Modelo da empresa')),
      )),
    campo({
      id: 'exportar-telefone',
      rotulo: 'Telefone de sobreaviso',
      opcional: true,
      controle: campoTelefone,
      ajuda: 'No modelo da empresa, aparece na última linha do cabeçalho.',
    }),
    blocoEmpresa,
    h('div', { class: 'acoes' }, exportar, compartilhar),
  );

  formulario.addEventListener('submit', (evento) => {
    evento.preventDefault();
    const gerado = montarPdf();
    if (!gerado) return;
    baixarBlob(new Blob([gerado.bytes], { type: 'application/pdf' }), gerado.nomeArquivo);
    avisar('Planilha PDF gerada.');
  });

  return secao(tituloSecao, formulario);
}
