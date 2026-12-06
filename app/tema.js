/* A aparência antes da primeira pintura: o tema guardado (angulo:tema) ou,
 * sem ele, o do sistema. Um arquivo próprio e não um <script> inline, para a
 * política de segurança de conteúdo da página poder dizer script-src 'self'.
 *
 * js/ui/preferencias.js cuida do resto (a troca pelo usuário, a cor da barra)
 * e usa a mesma chave; mude os dois juntos. */
(function () {
  var tema = null;
  try { tema = localStorage.getItem('angulo:tema'); } catch (erro) { tema = null; }
  if (tema !== 'claro' && tema !== 'escuro') {
    tema = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
  }
  document.documentElement.dataset.theme = tema;
  var acento = null;
  try { acento = localStorage.getItem('sobreavisado:acento'); } catch (erro) { acento = null; }
  if (acento === 'azul' || acento === 'violeta' || acento === 'magenta' || acento === 'grafite') {
    document.documentElement.dataset.acento = acento;
  }
})();
