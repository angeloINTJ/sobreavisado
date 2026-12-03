# AGENTS.md

Manual de quem mexe neste repositório, pessoa ou agente. O `README.md` diz o que o app faz; o `docs/PLANO.md` diz como ele funciona e por quê; este arquivo diz como ele é mantido.

## 1. Portões antes de um push

```sh
node tools/carimbar_sw.mjs   # se qualquer arquivo de app/ mudou
npm run portoes              # testes + portão do Ângulo; o CI roda o mesmo
npm run e2e                  # quando a mudança toca tela, dados, sincronia ou service worker
npm run android:teste        # quando a mudança toca o documento, o plantão ou o android/
```

O `e2e` pede o Playwright com o Chromium, que não é dependência do projeto (`NODE_PATH` apontando para um `node_modules` que o tenha).

## 2. Regras da casa

- **Sem dependência em tempo de execução e sem build.** O app é o que está em `app/`.
- **O domínio é puro.** `app/js/dominio/` não toca em DOM, IndexedDB, rede nem relógio: quem precisa de "agora" recebe um `Date`, e quem grava recebe o carimbo pronto. Regra de negócio nova entra ali, com teste, e a tela só pergunta.
- **Toda edição devolve um documento novo.** Nenhuma função do domínio altera o documento que recebe, e cada edição carimba só os registros que mudou (a mesclagem depende disso; ver `docs/PLANO.md` §4).
- **O dia é texto.** Datas da escala são chaves `"AAAA-MM-DD"` e as contas passam por `dominio/datas.js`; um `Date` só aparece para "agora" e para o instante da passagem.
- **Nada de HTML a partir de texto.** Elementos são criados com `h()` de `ui/dom.js`. `innerHTML` e afins reprovam no portão.
- **Nada da escala às claras fora do aparelho.** O que vai para o GitHub sai de `dados/cripto.js`. A mensagem de commit não diz nada da escala.
- **Comentário explica o porquê.** Cada arquivo abre dizendo para que existe e quais decisões carrega. Código e comentários em português, como o vocabulário do domínio.
- **Indentação de dois espaços**, LF, UTF-8 (`.editorconfig`).

## 3. O padrão de interface: o Ângulo

Tudo o que tem tela segue o `ANGULO.md`, cópia idêntica à do `simut` e do `cipar`. Leia o §2 (as oito regras), o §7 (microcopy) e o §8 (o checklist) antes de desenhar. `app/assets/angulo.css` é cópia byte a byte dos tokens, com sha256 fixado em `tools/check_angulo.mjs`: nunca edite, recopie. Todo o estilo do app fica em `app/css/app.css`, só com `var(--…)`.
