/**
 * exportar.js — exportação da planilha mensal em PDF A4 em Ajustes.
 *
 * Permite escolher o mês e o modelo (padrão do app ou formulário corporativo
 * com logo, cabeçalho institucional, área, mês/ano, tabela diária de
 * 28 a 31 dias e rodapé com telefone de sobreaviso), guardando as
 * preferências por equipe neste aparelho.
 */
import { ehMes } from '../dominio/datas.js';
import { gerarPdfMensal, nomeDoArquivoPdf } from '../dominio/pdf.js';
import { avisar, botao, campo, mostrarErros, secao } from './componentes.js';
import { h } from './dom.js';

const PREFIXO_PREFERENCIA = 'sobreavisado:exportar:';
const LOGO_LARGURA_MAX = 400;
const LOGO_ALTURA_MAX = 160;

function padraoDoModelo(nomeEquipe = '') {
  return {
    tipo: 'padrao',
    area: nomeEquipe ? String(nomeEquipe).toLocaleUpperCase('pt-BR') : '',
    tituloLinha1: 'SISTEMA DE GESTÃO DA QUALIDADE',
    tituloLinha2: 'SOBREAVISO',
    codigo: '',
    revisao: '',
    dataFormulario: '',
    telefone: '',
    logo: '',
  };
}

function lerModelo(equipeId, nomeEquipe = '') {
  const padrao = padraoDoModelo(nomeEquipe);
  try {
    const bruto = localStorage.getItem(`${PREFIXO_PREFERENCIA}${equipeId}`);
    if (!bruto) return padrao;
    const lido = JSON.parse(bruto);
    if (!lido || typeof lido !== 'object') return padrao;
    return {
      tipo: lido.tipo === 'empresa' ? 'empresa' : 'padrao',
      area: typeof lido.area === 'string' ? lido.area : padrao.area,
      tituloLinha1: typeof lido.tituloLinha1 === 'string' ? lido.tituloLinha1 : padrao.tituloLinha1,
      tituloLinha2: typeof lido.tituloLinha2 === 'string' ? lido.tituloLinha2 : padrao.tituloLinha2,
      codigo: typeof lido.codigo === 'string' ? lido.codigo : padrao.codigo,
      revisao: typeof lido.revisao === 'string' ? lido.revisao : padrao.revisao,
      dataFormulario: typeof lido.dataFormulario === 'string' ? lido.dataFormulario : padrao.dataFormulario,
      telefone: typeof lido.telefone === 'string' ? lido.telefone : '',
      logo: typeof lido.logo === 'string' && lido.logo.startsWith('data:image/jpeg;base64,') ? lido.logo : '',
    };
  } catch {
    return padrao;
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

function converterImagemParaJpeg(arquivo) {
  return new Promise((resolver, rejeitar) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      try {
        const escala = Math.min(1, LOGO_LARGURA_MAX / img.naturalWidth, LOGO_ALTURA_MAX / img.naturalHeight);
        const largura = Math.max(1, Math.round(img.naturalWidth * escala));
        const altura = Math.max(1, Math.round(img.naturalHeight * escala));
        const canvas = document.createElement('canvas');
        canvas.width = largura;
        canvas.height = altura;
        const contexto = canvas.getContext('2d');
        if (!contexto) {
          rejeitar(new Error('Canvas indisponível'));
          return;
        }
        contexto.fillStyle = 'white';
        contexto.fillRect(0, 0, largura, altura);
        contexto.drawImage(img, 0, 0, largura, altura);
        resolver(canvas.toDataURL('image/jpeg', 0.88));
      } catch (erro) {
        rejeitar(erro);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      rejeitar(new Error('Imagem inválida'));
    };
    img.src = url;
  });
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

  let modelo = lerModelo(equipeId, nomeEquipe);
  let logoAtual = modelo.logo;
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
  const campoArea = h('input', {
    type: 'text',
    name: 'area',
    value: modelo.area,
    placeholder: 'Ex.: MANUTENÇÃO',
    autocomplete: 'off',
  });
  const campoTitulo1 = h('input', {
    type: 'text',
    name: 'tituloLinha1',
    value: modelo.tituloLinha1,
    placeholder: 'SISTEMA DE GESTÃO DA QUALIDADE',
    autocomplete: 'off',
  });
  const campoTitulo2 = h('input', {
    type: 'text',
    name: 'tituloLinha2',
    value: modelo.tituloLinha2,
    placeholder: 'SOBREAVISO',
    autocomplete: 'off',
  });
  const campoCodigo = h('input', {
    type: 'text',
    name: 'codigo',
    value: modelo.codigo,
    placeholder: 'Ex.: 0001',
    autocomplete: 'off',
  });
  const campoRevisao = h('input', {
    type: 'text',
    name: 'revisao',
    value: modelo.revisao,
    placeholder: 'Ex.: 01',
    autocomplete: 'off',
  });
  const campoDataFormulario = h('input', {
    type: 'text',
    name: 'dataFormulario',
    value: modelo.dataFormulario,
    placeholder: 'Ex.: 01/01/2026',
    autocomplete: 'off',
  });
  const campoLogo = h('input', {
    type: 'file',
    name: 'logo',
    accept: 'image/*',
  });

  const previaLogo = h('img', {
    class: 'exportar-logo-previa',
    alt: 'Pré-visualização do logo da empresa',
    src: logoAtual || '',
  });
  const removerLogo = botao({
    rotulo: 'Remover logo',
    peso: 'secundario',
    tipo: 'button',
    aoClicar: () => {
      logoAtual = '';
      campoLogo.value = '';
      previaLogo.removeAttribute('src');
      blocoLogoPrevia.hidden = true;
      atualizarModelo();
    },
  });
  const blocoLogoPrevia = h('div', { class: 'exportar-logo-linha', hidden: !logoAtual },
    previaLogo,
    removerLogo,
  );

  const blocoEmpresa = h('div', { class: 'pilha-curta', hidden: modelo.tipo !== 'empresa' },
    campo({ id: 'exportar-area', rotulo: 'Área', opcional: true, controle: campoArea }),
    campo({ id: 'exportar-titulo-1', rotulo: 'Título linha 1', opcional: true, controle: campoTitulo1 }),
    campo({ id: 'exportar-titulo-2', rotulo: 'Título linha 2', opcional: true, controle: campoTitulo2 }),
    campo({ id: 'exportar-codigo', rotulo: 'Código do formulário', opcional: true, controle: campoCodigo }),
    campo({ id: 'exportar-revisao', rotulo: 'Revisão', opcional: true, controle: campoRevisao }),
    campo({ id: 'exportar-data-formulario', rotulo: 'Data do formulário', opcional: true, controle: campoDataFormulario }),
    campo({
      id: 'exportar-logo',
      rotulo: 'Logo da empresa (imagem)',
      opcional: true,
      controle: campoLogo,
      ajuda: 'PNG ou JPEG; convertido localmente para JPEG no cabeçalho do PDF.',
    }),
    blocoLogoPrevia,
  );

  const atualizarModelo = () => {
    modelo = {
      tipo: opcaoEmpresa.checked ? 'empresa' : 'padrao',
      area: campoArea.value.trim(),
      tituloLinha1: campoTitulo1.value.trim(),
      tituloLinha2: campoTitulo2.value.trim(),
      codigo: campoCodigo.value.trim(),
      revisao: campoRevisao.value.trim(),
      dataFormulario: campoDataFormulario.value.trim(),
      telefone: campoTelefone.value.trim(),
      logo: logoAtual,
    };
    blocoEmpresa.hidden = modelo.tipo !== 'empresa';
    salvarModelo(equipeId, modelo);
  };

  for (const controle of [opcaoPadrao, opcaoEmpresa]) {
    controle.addEventListener('change', atualizarModelo);
  }
  for (const controle of [campoTelefone, campoArea, campoTitulo1, campoTitulo2, campoCodigo, campoRevisao, campoDataFormulario]) {
    controle.addEventListener('input', atualizarModelo);
  }

  campoLogo.addEventListener('change', async () => {
    const arquivo = campoLogo.files?.[0];
    if (!arquivo) return;
    try {
      logoAtual = await converterImagemParaJpeg(arquivo);
      previaLogo.src = logoAtual;
      blocoLogoPrevia.hidden = false;
      atualizarModelo();
    } catch {
      avisar('Não foi possível ler a imagem selecionada.');
    }
  });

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
      ajuda: 'Aparece no rodapé amarelo do modelo da empresa e no topo do padrão do app.',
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
