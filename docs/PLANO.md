# Plano do Sobreavisado

Documento vivo: descreve como o app funciona e por quê. Muda junto com o código; o que já aconteceu vai para o `CHANGELOG.md`.

## 1. O problema

Três colegas revezam um celular de sobreaviso. Eles precisam ver, de relance, quem está com o celular agora, até quando, quem é o próximo, como fica a semana e o mês inteiro, com a foto de cada um. A escala muda: os dias variam (um pode ficar com o fim de semana e, durante a semana, cada um fica um dia), e qualquer um dos três troca dias quando combina com outro.

Decisões tomadas com o dono do projeto em 2026-12-03:

| Assunto | Decisão |
| --- | --- |
| Regra da escala | Totalmente configurável. A escala é dia a dia; um modelo de semana preenche os meses, e cada dia pode ser trocado depois. |
| Widget | App Android pequeno, compilado aqui sem Gradle (como o do `VibeCelularPC`), só com o widget. O app completo é o PWA no Chrome, porque o Chrome no Android não oferece widget para app web. |
| Sincronia | Automática, pelo GitHub: um repositório privado guarda a escala cifrada; os três editam. |
| Celulares | Todos Android. |
| Contato | Cada pessoa tem o número do WhatsApp; tocar na foto abre a conversa com ela. A foto do perfil do WhatsApp não pode ser lida por outro app; a foto vem da agenda do celular (seletor de contatos do Chrome), da câmera ou da galeria. |

## 2. As peças

```text
PWA (app/)                      GitHub (repositório privado)        Android (android/)
  telas, edição, modelo   <-->    escala.json = envelope AES-GCM <--  widget: lê, decifra, desenha
  IndexedDB (cópia local)         histórico pelo git                  JobScheduler, sem Gradle
```

- **PWA**: JavaScript em módulos, sem dependência e sem build, como o `cipar`. Funciona sem rede com a cópia local e sincroniza quando há rede.
- **Repositório de dados**: um repositório privado só com o arquivo cifrado. Nada do app mora nele, e nada legível também.
- **Widget**: um APK que só lê. Ele baixa o mesmo arquivo, decifra com a mesma chave e desenha quem está de sobreaviso, até quando e a semana. Tocar na foto abre o WhatsApp da pessoa; tocar no resto abre o PWA.

## 3. O documento da escala

Um objeto JSON só, cifrado inteiro. Todo registro carrega um carimbo `t` (milissegundos, relógio lógico híbrido) e `por` (o identificador do aparelho que gravou), que decidem a mesclagem.

```js
{
  formato: 1,
  pessoas: {
    "<id>": { nome, telefone, foto, ordem, removida, t, por }
  },
  dias: {
    "AAAA-MM-DD": { p: "<id da pessoa>" | null, t, por }
  },
  ajustes: { horaPassagem: "HH:MM", primeiroDia: 0 | 1, t, por } | null,
  modelo: { semana: [7 ids ou null, índice 0 = domingo], girar, ancora: "AAAA-MM-DD", t, por } | null
}
```

- `telefone`: só dígitos, com o código do país (`5511999998888`). A tela aceita qualquer formato e o domínio normaliza.
- `foto`: JPEG em `data:` de no máximo 256 x 256, regravado pelo canvas (sem EXIF).
- `removida`: a pessoa nunca some do documento, para a mesclagem não a ressuscitar; removida, perde a foto e sai da ordem, mas o nome continua para os dias passados.
- `dias` só existe onde alguém gravou. Dia sem registro é dia sem ninguém.

### A leitura exigida

`formato` diz o que é preciso para GRAVAR o documento: o PWA não grava um formato mais novo que o dele (a sincronia para e pede para atualizar). Quem só lê, como o widget, olha outra coisa: o campo `leitura`, a menor versão de leitor capaz de ler `pessoas`, `dias` e `ajustes`. Sem `leitura` vale o `formato` (a regra de antes), e sem os dois vale 1. Só conta um inteiro de 1 para cima (`leituraExigida` em `escala.js`, repetida em `Escala.java`).

O widget é a leitura 1. Um formato novo que só acrescenta coisas que o widget não lê grava `leitura: 1` e não pede APK novo. A `leitura` só sobe quando pessoas, dias ou ajustes mudam de sentido.

### O dia de sobreaviso

O dia `D` vai de `D` na hora da passagem até `D + 1` na hora da passagem. Com passagem às 08:00, quem está escalado na sexta fica com o celular de sexta 08:00 a sábado 08:00. Antes das 08:00 de sábado, quem responde ainda é o da sexta. Passagem às 00:00 faz o dia coincidir com o do calendário.

### O modelo de semana

O modelo é uma semana: para cada dia da semana, uma pessoa (ou ninguém). Duas formas de repetir:

- **Repetir igual**: toda semana é a semana modelo.
- **Girar a cada semana**: na semana seguinte, cada pessoa do modelo passa para a próxima da ordem (A vira B, B vira C, C vira A). Com seg A, ter B, qua C, qui A, sex B, sáb C, dom C, cada um pega o fim de semana a cada três semanas. Rodízio diário contínuo e rodízio semanal também saem daqui.

A semana da `ancora` usa o modelo como está; a semana `k` depois dela gira `k` posições (antes dela, `-k`). A semana começa no `primeiroDia` (segunda, por padrão): com início no domingo, o sábado e o domingo de um fim de semana caem em semanas diferentes e, girando, ficam com pessoas diferentes. Quem não está na ordem (removido) não é escalado pelo modelo.

Aplicar o modelo grava só os dias de um intervalo escolhido cujo resultado muda, e antes mostra quais dias trocados à mão serão sobrescritos.

## 4. Mesclagem

Cada aparelho guarda uma cópia inteira. Mesclar duas cópias é, registro a registro (cada pessoa, cada dia, os ajustes, o modelo), ficar com o de carimbo maior; empate em `t` desempata por `por`. A operação é comutativa, associativa e idempotente: a ordem em que as cópias se encontram não muda o resultado. Duas pessoas que trocam dias diferentes ao mesmo tempo não perdem nada; se trocam o mesmo dia, vale a última.

O carimbo é `max(agora, maior carimbo já visto + 1)`: um relógio de celular atrasado não faz uma edição nova perder para uma velha.

## 5. Sincronia pelo GitHub

O arquivo no repositório é um envelope `{formato: 1, iv, dados}`: AES-256-GCM com uma chave aleatória de 32 bytes e dado adicional `sobreavisado/escala/1`. Sem a chave, o GitHub e quem lê o repositório veem só bytes.

Uma sincronia:

1. `GET /repos/{dono}/{repo}/contents/{caminho}` (sem cache), que traz o `sha` do arquivo.
2. Decifra, mescla com a cópia local.
3. Se o resultado difere do que está lá, cifra e grava com `PUT` informando o `sha` lido. Se alguém gravou no meio (409), volta ao passo 1, até três vezes.
4. Guarda o resultado e o `sha` novo na cópia local.

O app sincroniza ao abrir, ao voltar para a frente, depois de cada edição (com uma pequena espera para juntar toques seguidos) e a cada poucos minutos aberto. Sem rede, as edições ficam marcadas como pendentes e vão na próxima sincronia.

A mensagem de commit é sempre a mesma e não diz nada da escala: o que o git registra às claras é só quando o arquivo mudou.

## 6. O convite

Um link do PWA com tudo o que outro aparelho precisa no fragmento (a parte depois de `#`, que o navegador nunca envia ao servidor):

```text
https://<dono>.github.io/sobreavisado/#convite=<base64url de {v, dono, repo, caminho, token, chave, app}>
```

O `token` é um token de acesso refinado do GitHub com permissão só de conteúdo, só naquele repositório. **O convite é uma senha**: quem tem o link lê e edita a escala. Para revogar: gerar chave e token novos ("Trocar a chave") e mandar um convite novo; os aparelhos com o convite velho passam a dizer que a chave mudou.

O widget recebe o mesmo convite por um toque no PWA ("Configurar o widget"), que abre o app Android por um link `intent://`.

## 7. O widget

- Tamanho pequeno: a foto de quem está de sobreaviso, o nome, "até sex 08:00" e o próximo.
- Tamanho largo: o mesmo e a semana, com a foto de cada dia e o dia de hoje marcado.
- Atualiza o desenho na hora da passagem e à meia-noite (alarme inexato, que o Android aceita sem permissão especial) e baixa a escala de tempos em tempos e no toque em "Atualizar".
- Segue o tema claro ou escuro do sistema, com as cores dos tokens do Ângulo.
- A lógica de "quem está agora" existe nas duas linguagens. Os vetores gerados pelo JavaScript (`tools/gen_vetores.mjs`) conferem o Java no JVM, sem Android: as duas implementações têm de dar a mesma resposta.

## 8. Privacidade e segurança

- Nomes, números e fotos só saem do aparelho cifrados, para o repositório privado.
- O convite, a chave e o token ficam no IndexedDB do navegador e no armazenamento privado do app Android, protegidos pelo bloqueio de tela do celular. Não há PIN no app: o propósito dele é ser olhado de relance.
- A política de segurança de conteúdo do PWA só permite conexão com a própria origem e com `api.github.com`.
- Nada de HTML montado de texto (`innerHTML` reprova no portão do Ângulo).

## 9. Como se prova

| O quê | Como |
| --- | --- |
| Datas, dia de sobreaviso, semana, mês, modelo, edição, mesclagem, convite, número do WhatsApp | testes de unidade (`node --test`), escritos antes do código |
| Cifra | ida e volta, chave errada, envelope adulterado e dado adicional trocado falham |
| Cliente do GitHub e sincronia | um GitHub falso em memória, com `sha` e conflito 409; dois aparelhos que editam ao mesmo tempo convergem |
| Padrão Ângulo | `tools/check_angulo.mjs`, com teste por mutação |
| App inteiro | Playwright no Chromium, com o GitHub falso e dois aparelhos; capturas nos dois temas |
| Widget | vetores do JavaScript conferidos no JVM; compilação do APK; a tela no celular de verdade |

## 10. Etapas

1. Domínio com testes; PWA local (pessoas, mês, semana, agora, modelo, troca de dias, WhatsApp).
2. Sincronia pelo GitHub e convite.
3. App Android do widget.
4. Publicação: repositório do app com Pages, repositório de dados, token e convites.
