/**
 * exportar.js — exportação da planilha mensal em PDF A4 em Ajustes.
 *
 * Permite escolher o mês e gerar o PDF no padrão do app ou no modelo
 * corporativo salvo criptografado no JSON da equipe (com logo JPEG, cabeçalho
 * institucional, área, código, revisão, data e telefone). Apenas administradores
 * podem editar e salvar o modelo compartilhado da equipe.
 */
import { ehMes } from '../dominio/datas.js';
import { salvarExportacao } from '../dominio/edicao.js';
import { LIMITE_DA_FOTO, exportacaoDe } from '../dominio/escala.js';
import { gerarPdfMensal, nomeDoArquivoPdf } from '../dominio/pdf.js';
import { avisar, botao, campo, mostrarErros, secao } from './componentes.js';
import { h } from './dom.js';
import { podeUsarAdmin } from './permissoes.js';

const LOGO_LARGURA_MAX = 400;
const LOGO_ALTURA_MAX = 160;
const ID_SALVAR_MODELO = 'exportar-salvar-modelo';
const ROTULO_SALVAR_MODELO = 'Salvar modelo da equipe';

let rascunhoExportacao = null;
let equipeDoRascunho = null;
window.addEventListener('hashchange', () => {
  rascunhoExportacao = null;
  equipeDoRascunho = null;
});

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
        for (const qualidade of [0.85, 0.7, 0.5]) {
          const dataUrl = canvas.toDataURL('image/jpeg', qualidade);
          if (dataUrl.length <= LIMITE_DA_FOTO) {
            resolver(dataUrl);
            return;
          }
        }
        rejeitar(new Error('A imagem escolhida é muito grande. Tente um arquivo menor.'));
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

function modeloInicial(estado, nomeEquipe) {
  const salvo = exportacaoDe(estado.documento);
  const semExportacao = !estado.documento?.exportacao;
  const area = semExportacao && !salvo.area && nomeEquipe
    ? String(nomeEquipe).toLocaleUpperCase('pt-BR')
    : salvo.area;
  return { ...salvo, area };
}

function textoCodigoRevisao(modelo) {
  if (modelo.codigo && modelo.revisao) return `${modelo.codigo}/${modelo.revisao}`;
  return modelo.codigo || modelo.revisao || '';
}

function resumoSomenteLeitura(modelo) {
  const itens = [
    ['Modelo', modelo.tipo === 'empresa' ? 'Modelo da empresa' : 'Padrão do app'],
  ];
  if (modelo.tipo === 'empresa') {
    if (modelo.area) itens.push(['Área', modelo.area]);
    const codRev = textoCodigoRevisao(modelo);
    if (codRev) itens.push(['Código / Revisão', codRev]);
    if (modelo.dataFormulario) itens.push(['Data do formulário', modelo.dataFormulario]);
  }
  if (modelo.telefone) itens.push(['Telefone de sobreaviso', modelo.telefone]);

  return h('div', { class: 'pilha-curta' },
    h('dl', { class: 'ficha' },
      itens.map(([rotulo, valor]) => h('div', {}, h('dt', {}, rotulo), h('dd', {}, valor))),
    ),
    modelo.tipo === 'empresa' && modelo.logo
      ? h('div', { class: 'exportar-logo-linha' },
        h('img', {
          class: 'exportar-logo-previa',
          alt: 'Logo da empresa configurado para exportação',
          src: modelo.logo,
        }),
      )
      : null,
    h('p', { class: 'apoio-texto' },
      'Apenas administradores podem editar o modelo de exportação da equipe.'),
  );
}

/**
 * Seção de Ajustes para configurar (admin) e exportar a planilha mensal em PDF.
 * @param {object} ctx
 * @returns {HTMLElement}
 */
export function grupoDeExportar(ctx) {
  const { estado, equipes, agora } = ctx;
  const equipeId = equipes?.ativa.id ?? 'principal';
  const nomeEquipe = equipes?.ativa.nome ?? '';
  const tituloSecao = equipes && equipes.todas.length > 1 ? `Exportar · ${nomeEquipe}` : 'Exportar';
  const ehAdmin = podeUsarAdmin(ctx);

  if (equipeId !== equipeDoRascunho) {
    rascunhoExportacao = null;
    equipeDoRascunho = equipeId;
  }

  const baseSalva = modeloInicial(estado, nomeEquipe);
  let modelo = ehAdmin && rascunhoExportacao ? { ...baseSalva, ...rascunhoExportacao } : baseSalva;
  let logoAtual = modelo.logo || null;

  const mesPadrao = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;
  const campoMes = h('input', { type: 'month', name: 'mes', value: mesPadrao, required: true });

  const montarPdfCom = (modeloPdf) => {
    const valorMes = campoMes.value.trim();
    if (mostrarErros(formulario, ehMes(valorMes) ? {} : { mes: 'Escolha um mês válido (AAAA-MM).' })) return null;
    const [ano, mes] = valorMes.split('-').map(Number);
    const bytes = gerarPdfMensal({
      documento: estado.documento,
      ano,
      mes,
      equipe: nomeEquipe,
      modelo: modeloPdf,
    });
    return {
      bytes,
      nomeArquivo: nomeDoArquivoPdf(nomeEquipe, ano, mes),
    };
  };

  let montarModeloAtual = () => baseSalva;
  let blocoConfiguracao;
  let salvarModeloBtn = null;

  if (ehAdmin) {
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
        logoAtual = null;
        campoLogo.value = '';
        previaLogo.removeAttribute('src');
        blocoLogoPrevia.hidden = true;
        atualizarRascunho();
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
        ajuda: 'PNG ou JPEG; convertido localmente para JPEG e salvo cifrado na escala da equipe.',
      }),
      blocoLogoPrevia,
    );

    montarModeloAtual = () => ({
      tipo: opcaoEmpresa.checked ? 'empresa' : 'padrao',
      area: campoArea.value.trim(),
      tituloLinha1: campoTitulo1.value.trim(),
      tituloLinha2: campoTitulo2.value.trim(),
      codigo: campoCodigo.value.trim(),
      revisao: campoRevisao.value.trim(),
      dataFormulario: campoDataFormulario.value.trim(),
      telefone: campoTelefone.value.trim(),
      logo: logoAtual || null,
    });

    const atualizarRascunho = () => {
      modelo = montarModeloAtual();
      blocoEmpresa.hidden = modelo.tipo !== 'empresa';
      rascunhoExportacao = modelo;
    };

    for (const controle of [opcaoPadrao, opcaoEmpresa]) {
      controle.addEventListener('change', atualizarRascunho);
    }
    for (const controle of [campoTelefone, campoArea, campoTitulo1, campoTitulo2, campoCodigo, campoRevisao, campoDataFormulario]) {
      controle.addEventListener('input', atualizarRascunho);
    }

    campoLogo.addEventListener('change', async () => {
      const arquivo = campoLogo.files?.[0];
      if (!arquivo) return;
      try {
        logoAtual = await converterImagemParaJpeg(arquivo);
        previaLogo.src = logoAtual;
        blocoLogoPrevia.hidden = false;
        atualizarRascunho();
      } catch (erro) {
        avisar(erro?.message && erro.message.includes('grande')
          ? erro.message
          : 'Não foi possível ler a imagem selecionada.');
      }
    });

    salvarModeloBtn = botao({
      rotulo: ROTULO_SALVAR_MODELO,
      peso: 'secundario',
      tipo: 'button',
      aoClicar: async () => {
        if (salvarModeloBtn.disabled) return;
        const dados = montarModeloAtual();
        salvarModeloBtn.disabled = true;
        salvarModeloBtn.lastChild.textContent = 'Salvando…';
        try {
          await estado.editar((doc, carimbo) => salvarExportacao(doc, dados, carimbo));
        } catch (erro) {
          console.error(erro);
          salvarModeloBtn.disabled = false;
          salvarModeloBtn.lastChild.textContent = ROTULO_SALVAR_MODELO;
          salvarModeloBtn.focus();
          avisar('Não foi possível guardar o modelo neste aparelho. Tente de novo.');
          return;
        }
        rascunhoExportacao = null;
        document.getElementById(ID_SALVAR_MODELO)?.focus();
        avisar('Modelo de exportação salvo na equipe.');
      },
    });
    salvarModeloBtn.id = ID_SALVAR_MODELO;

    blocoConfiguracao = h('div', { class: 'pilha-curta' },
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
      h('p', { class: 'apoio-texto' },
        'Salve o modelo na equipe para compartilhá-lo de forma criptografada com outros dispositivos (edição restrita a administradores).'),
    );
  } else {
    blocoConfiguracao = resumoSomenteLeitura(baseSalva);
  }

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
      const gerado = montarPdfCom(montarModeloAtual());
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
    blocoConfiguracao,
    h('div', { class: 'acoes' }, salvarModeloBtn, exportar, compartilhar),
  );

  formulario.addEventListener('submit', (evento) => {
    evento.preventDefault();
    const gerado = montarPdfCom(montarModeloAtual());
    if (!gerado) return;
    baixarBlob(new Blob([gerado.bytes], { type: 'application/pdf' }), gerado.nomeArquivo);
    avisar('Planilha PDF gerada.');
  });

  return secao(tituloSecao, formulario);
}
