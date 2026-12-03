# Sobreavisado

A escala do celular do sobreaviso: quem está com ele agora, até quando, quem vem depois, a semana e o mês, com a foto de cada um. Os colegas do revezamento veem e editam a mesma escala, cada um no seu celular, e um widget mostra tudo na tela inicial do Android.

É um PWA, como o `cipar`: abre no Chrome do celular ou do computador e pode ser instalado na tela inicial. O widget é um app Android pequeno, à parte, que só lê a escala.

## O que faz

| Tela | O que mostra e o que se faz nela |
| --- | --- |
| Agora | A foto e o nome de quem está com o celular, até quando ("até amanhã às 08:00") e quem recebe depois. Tocar na foto abre a conversa com a pessoa no WhatsApp. Embaixo, a semana com a foto de cada dia e os próximos dias de quem usa o aparelho. |
| Mês | O calendário com a foto de cada dia. Tocar num dia troca a pessoa, manda mensagem para ela ou troca com outro dia. Embaixo, quantos dias cada um tem no mês e quantos estão sem ninguém. |
| Preencher com modelo | Uma semana modelo (por exemplo: segunda a sexta um dia para cada um, o fim de semana inteiro com um só) que se repete igual ou girando as pessoas a cada semana, num período escolhido. Mostra a prévia e avisa quando vai substituir dias trocados à mão. |
| Passar dias | Os dias de uma pessoa num período vão para outra: férias, folga, cobertura. |
| Pessoas | Nome, WhatsApp e foto de cada um, na ordem do rodízio. "Escolher dos contatos" traz nome, número e foto da agenda do celular. |
| Ajustes | A hora da passagem do celular e o começo da semana (valem para todos), quem usa este aparelho, o tema, a sincronia, o widget e a versão. |

A foto do perfil do WhatsApp não pode ser lida por outro app: o WhatsApp não oferece esse acesso, e as versões recentes para Android nem deixam salvar ou compartilhar essa foto. Por isso a foto vem da agenda do celular, da câmera ou da galeria.

## Como a escala chega a todos

A escala fica num repositório **privado** do GitHub, num arquivo cifrado (AES-256-GCM). Cada aparelho guarda uma cópia, edita sem rede e sincroniza sozinho: ao abrir, ao voltar para o app, logo depois de cada edição e a cada cinco minutos. Duas pessoas que trocam dias diferentes ao mesmo tempo não perdem nada; se trocam o mesmo dia, vale a última.

Quem começa a escala liga o app ao GitHub uma vez (Ajustes, "Ligar ao GitHub") e manda o **convite** pelo WhatsApp. O convite é um link do app que leva a chave da escala e um token do GitHub com acesso só ao repositório de dados.

**O convite é uma senha.** Quem tem o link lê e edita a escala. Se ele for parar onde não devia, "Trocar a chave" (em Ajustes) cifra a escala de novo, e só quem receber o convite novo volta a abri-la. Para revogar também o acesso ao repositório, apague o token no GitHub e gere outro.

O passo a passo de quem começa:

1. Crie no GitHub um repositório privado e vazio, por exemplo `sobreavisado-dados`.
2. Gere um [token refinado](https://github.com/settings/personal-access-tokens/new) com acesso só a esse repositório e permissão de leitura e escrita em Contents.
3. No app: Ajustes, "Ligar ao GitHub", preencha e toque em "Ligar ao GitHub".
4. "Compartilhar convite" e mande no grupo do revezamento.

## O widget

O Chrome no Android não deixa um app web pôr widget na tela inicial (isso só existe no Edge do Windows). O widget é então um app Android à parte, com dois tamanhos: o pequeno mostra a foto de quem está com o celular, até quando e o próximo; o largo mostra também a semana. Ele baixa a mesma escala cifrada, se redesenha na hora da passagem e à meia-noite, e tocar na foto abre o WhatsApp da pessoa.

Para instalar: no Chrome do celular, Ajustes, "Baixar o app do widget"; depois "Configurar o widget", que entrega o convite ao app; e, no app, "Adicionar o widget à tela inicial". Detalhes em [`android/LEIA-ME.md`](android/LEIA-ME.md).

## Usar e desenvolver

O app é a pasta `app/`, só arquivos estáticos, sem dependência e sem etapa de build. Node 20 ou mais novo para os testes.

```sh
npm run servir          # http://localhost:8080
node tools/servir.mjs 8080 --github   # com um GitHub falso em memória, para testar a sincronia
npm run portoes         # testes de unidade e o padrão Ângulo
npm run e2e             # o fluxo inteiro num Chromium, com dois aparelhos (pede o Playwright)
npm run vetores         # as respostas que o Java do widget tem de repetir
npm run android:teste   # o Java do widget contra os vetores, no JVM
npm run android         # compila e assina o APK do widget
```

Para instalar no celular, a pasta `app/` precisa estar num endereço HTTPS: o workflow `.github/workflows/pages.yml` a publica no GitHub Pages quando o Pages está ligado no repositório com a fonte "GitHub Actions". O que é publicado é só o código e o APK; a escala nunca passa por ali.

```text
app/
  index.html, tema.js, sw.js, manifest.webmanifest
  assets/      tokens do Ângulo (cópia), face de display, sprite de ícones
  css/app.css  todo o estilo, só com tokens
  js/dominio/  regras puras: datas, documento, plantão, modelo, edição, mesclagem, convite, textos
  js/dados/    IndexedDB, cifra (WebCrypto), cliente do GitHub e sincronia
  js/ui/       DOM, componentes e telas
  widget/      o APK do widget, publicado junto
android/       o app do widget (Java, sem Gradle)
docs/PLANO.md  como o app funciona e por quê
tests/         testes de unidade (node --test), vetores para o Java e tests/e2e/
tools/         servidor, portão do Ângulo, carimbo do service worker, geradores
```

A interface segue o [Ângulo](ANGULO.md). O que vale para quem mexe no código está no [AGENTS.md](AGENTS.md).

## Licenças de terceiros

Bricolage Grotesque, SIL Open Font License 1.1 (`LICENSES/bricolage-grotesque-OFL-1.1.txt`); ícones Lucide, ISC (`LICENSES/lucide-ISC.txt`). O projeto em si ainda não tem licença definida.
