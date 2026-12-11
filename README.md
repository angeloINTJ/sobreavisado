# Sobreavisado

A escala do celular do sobreaviso: quem está com ele agora, até quando, quem vem depois, a semana e o mês, com a foto de cada um. Os colegas do revezamento veem a mesma escala, cada um no seu celular, e a mudam por acordo: a escala nova de um mês e cada troca de dia só valem quando quem é afetado aceita. Para montar o mês, o app sugere os dias pelo saldo de cada um nos últimos 12 meses, com o fim de semana inteiro para a mesma pessoa e os feriados contados à parte; cada dia pode ser trocado antes de propor. Um widget mostra tudo na tela inicial do Android.

É um PWA, como o `cipar`: abre no Chrome do Android ou do computador e no Safari do iPhone, e pode ser instalado na tela inicial. O widget é um app Android pequeno, à parte, que só lê a escala.

## O que faz

| Tela | O que mostra e o que se faz nela |
| --- | --- |
| Agora | Destaque com a foto grande e o nome de quem está com o celular em cada equipe, encabeçado por `Equipe <Nome>` (seletor de equipe na barra superior). Tocar na pessoa abre os detalhes em caixa sobreposta, com "até quando", quem vem depois e o botão do WhatsApp. Uma faixa diz quem falta aceitar a escala do mês, e "Esperando você" traz os pedidos que você pode aceitar. Mais abaixo ficam as semanas das equipes. |
| Mês | O calendário da escala aceita, com a foto de cada dia, um ponto no dia em que alguém está ausente e o número sublinhado no feriado; a legenda embaixo diz o que cada marca é. Tocar num dia abre a folha dele, que também diz o feriado e quem está ausente: no seu dia, "Passar este dia" e "Trocar com outro dia"; no de outra pessoa, "Mandar mensagem"; no dia sem ninguém, "Ficar com este dia". Daqui saem "Montar a escala do mês", "Passar dias para outra pessoa" e "Pedidos de troca". Embaixo, quantos dias cada um tem no mês e quantos estão sem ninguém. |
| Montar a escala do mês | O construtor: uma tela só, com o mês (um dos 12 a partir do mês de plantão) já sugerido pelo app, ou com a proposta pendente do mês, ou com a escala aceita dele, se houver. Tocar num dia abre a folha dele: escolher uma pessoa, ou "Ninguém", troca o dia e o deixa fixo, com o alfinete, e "Soltar este dia" tira o alfinete. "Sugerir de novo" refaz só os dias soltos, em volta dos fixos, e "Soltar os dias fixos" solta todos. "Como fica o saldo" mostra, por pessoa, os dias e os feriados do mês e o saldo antes e depois, e avisa quando a diferença entre o maior e o menor passa de 3 dias. Uma faixa diz quando o mês anterior ainda espera aceite. "Propor a escala de janeiro" grava a proposta, e "Cancelar" descarta o rascunho, que fica na memória da página até uma das duas. Se alguém marcou ausência, saiu do revezamento ou teve a escala aceita mudada depois que o mês foi montado, o Propor recusa, sem gravar, e diz que dia refazer. |
| Proposta do mês | O mês proposto, no mesmo calendário e na mesma folha do dia do construtor, com o que muda, o painel "Como fica o saldo" (só para ler), quem aceitou e quem falta, "Pedir aceite" pelo WhatsApp a cada um e "Aceitar a escala". Tocar num dia muda a proposta. Quando a escala aceita mudou depois dela, ou alguém ficou ausente ou saiu do revezamento num dos dias, "Refazer a proposta" põe os dias de quem não pode ficar com eles com quem está mais atrás no saldo. "Montar a escala de novo" abre o construtor com os dias da proposta. |
| Pedido | Um pedido de troca ou de passar dias: "Mandar pedido no WhatsApp" para quem pediu; "Aceitar" e "Recusar" para quem recebe; "Cancelar o pedido" enquanto ele espera resposta. |
| Pessoas | Nome, WhatsApp e foto de cada um, na ordem da lista: quando duas pessoas estão iguais no saldo, a de cima fica com o dia na sugestão da escala. "Escolher dos contatos" (no Chrome do Android) traz nome, número e foto da agenda do celular. "Adicionar de outra equipe" traz alguém da escala de outra equipe deste aparelho, e a página da pessoa diz em que outras equipes ela está. Daqui se chega a Ausências. |
| Ausências | As férias e os dias indisponíveis de todos, as próximas primeiro. "Marcar ausência" marca as suas. |
| Ajustes (menu hambúrguer) | Organizado por categorias: **Organização** (Equipes, Escala com hora da passagem aprovada pelos colegas e começo da semana, Feriados), **Conexão e acesso** (Sincronia e GitHub, Convidar colegas com permissões granulares, equipes extras, convite pessoal e Super administrador global, o acesso de cada convite emitido, Entrar com convite), **Sistema** (Este aparelho com identidade, tema, cor de destaque e modo administrador; Permissões listando as funções habilitadas; Widget e versão) e, no rodapé do menu, **Licença** (resumo da Licença MIT, texto oficial e avisos de terceiros). |
| Feriados, em Ajustes | A lista dos feriados do ano de agora ou do seguinte: os nacionais, o do Rio Grande do Sul e os de Montenegro já vêm nela. "Desligar" tira um feriado da conta da sugestão e "Ligar" o devolve; "Marcar feriado" acrescenta outro (por exemplo, um ponto facultativo), e "Remover" tira o que foi marcado. Vale para todos, sem aceite. |

A foto do perfil do WhatsApp não pode ser lida por outro app: o WhatsApp não oferece esse acesso, e as versões recentes para Android nem deixam salvar ou compartilhar essa foto. Por isso a foto vem da agenda do celular, da câmera ou da galeria.

## Como a escala muda

- **A escala do mês.** Em Mês, "Montar a escala do mês" abre o construtor: o app sugere os dias do mês, e a pessoa troca o que quiser antes de propor. "Propor a escala de janeiro" grava a escala como proposta. Ela só passa a valer quando todos que têm dia no mês aceitam; até lá, vale a escala de antes, e o mês sem escala aceita fica sem ninguém. Quem propõe já conta como tendo aceitado.
- **O que a sugestão considera.** O saldo de cada um nos últimos 12 meses: o que a pessoa recebeu menos a parte justa, e a parte justa de cada dia se divide entre quem estava disponível nele. Por isso férias e dias indisponíveis não geram dívida, e cobrir um dia não gera crédito. Sexta a domingo fica com a mesma pessoa, e um feriado na quinta ou na segunda emenda no fim de semana, até 5 dias. Os feriados têm saldo à parte, para se dividirem entre todos. A sugestão ainda evita a mesma pessoa em dias seguidos e em fins de semana seguidos. A conta está descrita, com as garantias e as medições, no topo de [`app/js/dominio/justica.js`](app/js/dominio/justica.js).
- **O aceite pelo WhatsApp.** Na proposta, "Pedir aceite a Bruno" abre o WhatsApp dele com a mensagem e o link. Bruno abre o link, confere os dias dele e toca em "Aceitar a escala de janeiro". Se a proposta mudar depois, só quem teve dia mudado aceita de novo.
- **Trocar ou passar um dia.** No seu dia, "Trocar com outro dia" (depois, toque no dia da outra pessoa) ou "Passar este dia" cria um pedido, e "Mandar pedido no WhatsApp" o leva à outra pessoa. A escala só muda quando ela aceita no app dela. Só quem tem o dia pede; ninguém troca o dia de outra pessoa.
- **Férias e dias indisponíveis.** Em Pessoas, Ausências, "Marcar ausência": Férias ou Indisponível, com o início e o fim. Não pede aceite de ninguém. A sugestão não dá dia a quem está ausente, e a ausência não conta contra ninguém no saldo; marcar uma ausência nos dias da de outra pessoa dá um aviso, sem bloqueio. Se você tem sobreaviso durante uma ausência sua, o app avisa e leva a Passar dias já com esses dias.
- **Feriados.** Os nacionais, o 20/9 do Rio Grande do Sul e os de Montenegro (5/5, São João em 24/6, Carnaval na segunda e na terça, e Corpus Christi) já vêm por regra, para qualquer ano. Em Ajustes, "Feriados" lista os do ano para desligar o que não vale para o sobreaviso, religar e marcar outros. Qualquer pessoa da escala muda a lista, sem aceite: ela só muda o que o app sugere, e não a escala aceita. No calendário, o número do feriado vem sublinhado.
- **Publicar sem aceite (Escala livre).** Quem tem a permissão Escala livre numa equipe vê, no construtor, "Publicar a escala de janeiro": depois de confirmar, o mês passa a valer na hora para todos, sem aceite, e a proposta que esperava aceite é descartada. No Mês e na folha do dia, essa pessoa muda quem fica com os dias que ainda não acabaram. Os dias que já passaram continuam só do modo administrador.
- **A mesma pessoa em mais de uma equipe.** "Adicionar de outra equipe", em Pessoas, traz alguém da escala de outra equipe; "Vincular a um cadastro de outra equipe", na página da pessoa, liga dois cadastros da mesma pessoa feitos à mão. O app nunca deixa a pessoa de sobreaviso nas duas equipes ao mesmo tempo, cada uma contada pela sua hora de passagem: com 08:00 numa e 18:00 na outra, um dia numa equipe impede dois na outra. Um aparelho que não lê a escala da outra equipe não dá dia a essa pessoa, e a frase pede um convite de consulta àquela equipe. O plantão na outra equipe conta como indisponível no saldo, como as férias. Se um conflito passar (duas equipes que escalaram a pessoa ao mesmo tempo), uma faixa avisa em Agora e em Mês.

Com a escala ligada ao GitHub, aceitar, recusar ou cancelar um pedido, aceitar ou descartar a escala do mês, ficar com um dia vazio, tirar alguém do revezamento, publicar a escala e mudar dias com a Escala livre são confirmados na hora com o GitHub e pedem conexão. Sem ela, o app diz que não deu para confirmar, e você tenta de novo com rede. Criar um pedido, marcar uma ausência, marcar um feriado e propor a escala funcionam sem rede e sobem depois.

## No iPhone

- O app funciona no Safari. O widget não existe no iPhone: ele é só do Android.
- O link do WhatsApp de um pedido ou de uma proposta abre no Safari. Por isso, no iPhone, o mais simples é usar o app direto no Safari, sem pô-lo na tela de início: o app instalado na tela de início pode guardar os dados à parte do Safari (isso não foi conferido no iOS 26).
- De todo jeito, os pedidos e as propostas também aparecem dentro do app: em Agora (a faixa da proposta e "Esperando você") e em Mês (a faixa da proposta e "Pedidos de troca").

## Como a escala chega a todos

A escala fica num repositório **privado** do GitHub, num arquivo cifrado (AES-256-GCM) por equipe. Cada aparelho pode gerenciar várias equipes independentes, guarda uma cópia local, edita sem rede e sincroniza sozinho: ao abrir, ao voltar para o app, quando a rede volta, logo depois de cada edição e a cada cinco minutos. Duas pessoas que mudam coisas diferentes ao mesmo tempo não perdem nada. Quem aceita um pedido ou uma proposta lê a escala do GitHub na hora de gravar: dois aceites ao mesmo tempo não se desfazem, e o pedido que a outra pessoa já cancelou não é aceito. Um app mais antigo que o formato do arquivo (a 0.7.1, diante do formato 10) para de sincronizar, sem gravar, e pede para atualizar: em Ajustes, "Procurar atualização" e "Atualizar agora" trocam a versão do app sem tocar na escala.

Quem começa a escala liga o app ao GitHub uma vez (Ajustes, "Ligar ao GitHub") e manda o **convite** pelo WhatsApp. O convite é um link do app que leva a chave da escala e um token do GitHub com acesso só ao repositório de dados, podendo dizer quem usa o aparelho do colega, permissões granulares, equipes extras (só consulta, participa ou participa com a Escala livre) ou perfil de Super administrador global. Quem usa o aparelho do colega é "Qualquer pessoa" (ele escolhe o próprio nome), uma pessoa da escala (o aparelho fica travado nela) ou "Ninguém em especial" (alguém de fora da escala: o aparelho fica sem pessoa e travado, também nas outras equipes do convite). A trava só muda pelo convite, e o modo administrador não a solta. Uma proteção avisa antes de aplicar um convite que reduziria permissões já existentes no aparelho. Depois de emitido, o acesso de cada convite muda em "Mudar acesso", na lista de convites emitidos de Convidar colegas: quem usa o aparelho dele e, em cada equipe dele, só consulta ou participa, e as permissões, até as que você tem naquela equipe. O aparelho do colega segue a mudança na sincronia seguinte. Um convite emitido não ganha equipe nova: para outra equipe, mande outro convite. Cada convite pode levar uma descrição curta, para lembrar a quem você o mandou: no formulário, antes de mandar, ou depois, em "Editar descrição". Ela não vai no link. A lista de convites emitidos fica retraída, com só a descrição à mostra, e um toque abre os detalhes e os botões.

**O convite é uma senha.** Quem tem o link lê e edita a escala. Se ele for parar onde não devia, "Trocar a chave" (em Ajustes) cifra a escala de novo, e só quem receber o convite novo volta a abri-la. Para revogar também o acesso ao repositório, apague o token no GitHub e gere outro.

O passo a passo de quem começa:

1. Crie no GitHub um repositório privado e vazio, por exemplo `sobreavisado-dados`.
2. Gere um [token refinado](https://github.com/settings/personal-access-tokens/new) com acesso só a esse repositório e permissão de leitura e escrita em Contents.
3. No app: Ajustes, "Ligar ao GitHub", preencha e toque em "Ligar ao GitHub".
4. "Compartilhar convite" e mande no grupo do revezamento.

## O widget

O Chrome no Android não deixa um app web pôr widget na tela inicial (isso só existe no Edge do Windows). O widget é então um app Android à parte, com dois tamanhos: o pequeno mostra a foto de quem está com o celular, até quando e o próximo; o largo mostra também a semana. A partir da 0.4.0, o widget também suporta **múltiplas equipes**: recebe todas as equipes conectadas no aparelho, exibe a visão **Todas as equipes** (com atalho individual para o WhatsApp) e permite alternar entre elas pelo botão **Trocar** no cabeçalho. Ele baixa as escalas cifradas de forma independente, se redesenha na hora da passagem e à meia-noite, e tocar na foto abre o WhatsApp da pessoa.

Para instalar: no Chrome do celular, Menu > **Widget e versão**, "Baixar o app do widget"; depois "Configurar o widget", que entrega todas as equipes conectadas ao app; e, no app, "Adicionar o widget à tela inicial". Detalhes em [`android/LEIA-ME.md`](android/LEIA-ME.md).

O widget mostra só a escala aceita: uma proposta, um pedido, uma ausência ou um feriado não aparecem nele. O app do widget 0.1.1 ou mais novo lê a escala nos formatos 2, 3 e 4 (leitura 1), e o 0.4.0 adiciona múltiplas equipes instalando por cima pelo mesmo "Baixar o app do widget"; o 0.1.0 mostra "Atualize o app do widget." e fica na escala de antes.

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
  css/         app.css (estrutura e componentes) e aparencia.css (tema claro/escuro e acento)
  js/          equipes.js (múltiplas equipes), estado.js
  js/dominio/  regras puras: datas, documento, plantão, edição, mesclagem, feriados, justiça
               (o construtor), rascunho, pedidos, propostas, hora, ausências, mensagens, convite,
               assinatura, textos
  js/dados/    IndexedDB, cifra (WebCrypto), cliente do GitHub e sincronia
  js/ui/       DOM, componentes, menu hambúrguer, permissões, tema/acento e telas
  prova/       página isolada de prova de passkey (fora do cache do app)
  widget/      o APK do widget, publicado junto
android/       o app do widget (Java, sem Gradle)
docs/PLANO.md  como o app funciona e por quê
tests/         testes de unidade (node --test), vetores para o Java e tests/e2e/
tools/         servidor, portão do Ângulo, carimbo do service worker, geradores
LICENSE        licença MIT do projeto
THIRD_PARTY_NOTICES.md  avisos de software de terceiros
LICENSES/      licenças de terceiros
```

A interface segue o [Ângulo](ANGULO.md). O que vale para quem mexe no código está no [AGENTS.md](AGENTS.md).

## Autor e licença

Criado por **Ângelo Moisés Alves**. Distribuído sob a **Licença MIT** ([`LICENSE`](LICENSE)) e documentado na tela **Licença** do app (`#/ajustes/licenca`).

### Licenças de terceiros

Bricolage Grotesque, SIL Open Font License 1.1 (`LICENSES/bricolage-grotesque-OFL-1.1.txt`); ícones Lucide, ISC (`LICENSES/lucide-ISC.txt`). Detalhes em [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
