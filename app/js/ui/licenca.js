/**
 * licenca.js — textos oficiais da licença do Sobreavisado e dos componentes de
 * terceiros exibidos na tela Licença (#/ajustes/licenca).
 *
 * Mantido no mesmo padrão do simut / simut-pro:
 *   - resumo informativo em português;
 *   - texto integral da Licença MIT em inglês (idêntico a LICENSE);
 *   - avisos de terceiros correspondentes a THIRD_PARTY_NOTICES.md e LICENSES/.
 */

/** Resumo em linguagem simples da Licença MIT (não substitui o texto oficial). */
export const RESUMO_LICENCA = [
  'Você pode usar, copiar, alterar, juntar, publicar, distribuir, sublicenciar e vender cópias deste software, de graça e sem restrição.',
  'A única obrigação é manter o aviso de copyright e o aviso de permissão em todas as cópias.',
  'O software é fornecido "como está", sem garantia de espécie alguma. O autor não responde por nenhum dano decorrente do uso.',
];

/** Texto integral da Licença MIT (idêntico ao arquivo LICENSE na raiz). */
export const TEXTO_LICENCA_MIT = `MIT License

Copyright (c) 2026 Ângelo Moisés Alves

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

/** Componentes de terceiros embarcados no app e suas licenças em LICENSES/. */
export const AVISOS_DE_TERCEIROS = [
  {
    nome: 'Bricolage Grotesque',
    descricao: 'Família tipográfica de display usada nos títulos do PWA (app/assets/fonts/angulo-display-600.woff2).',
    titular: 'The Bricolage Grotesque Project Authors',
    licenca: 'SIL Open Font License 1.1',
    arquivoLicenca: 'LICENSES/bricolage-grotesque-OFL-1.1.txt',
    url: 'https://github.com/ateliertriay/bricolage',
  },
  {
    nome: 'Lucide Icons (incluindo ícones derivados de Feather Icons)',
    descricao: 'Conjunto de ícones em sprite SVG (app/assets/icones.svg).',
    titular: 'Lucide Icons and Contributors (ISC) / Cole Bemis (MIT, Feather)',
    licenca: 'ISC License',
    arquivoLicenca: 'LICENSES/lucide-ISC.txt',
    url: 'https://lucide.dev',
  },
];

/** Texto completo dos avisos de terceiros no formato exibido na tela Licença. */
export function textoAvisosDeTerceiros() {
  const cabecalho = [
    '================================================================================',
    'Sobreavisado — Avisos de Software de Terceiros',
    '================================================================================',
    '',
    'O Sobreavisado é distribuído sob a Licença MIT acima. O app também inclui os',
    'componentes de terceiros listados abaixo, cujas licenças integrais ficam em',
    'THIRD_PARTY_NOTICES.md e na pasta LICENSES/ do repositório:',
    'https://github.com/angeloINTJ/sobreavisado',
  ];
  const blocos = AVISOS_DE_TERCEIROS.map((item, indice) => [
    '',
    '================================================================================',
    `${indice + 1}. ${item.nome}`,
    '================================================================================',
    `Descrição: ${item.descricao}`,
    `Titular:   ${item.titular}`,
    `Licença:   ${item.licenca}`,
    `Arquivo:   ${item.arquivoLicenca}`,
    `URL:       ${item.url}`,
  ].join('\n'));
  return [...cabecalho, ...blocos].join('\n');
}
