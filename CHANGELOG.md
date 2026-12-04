# Mudanças

## 0.2.0 — 2026-12-03

A escala passa a mudar por aceite. **Antes de esta versão ser publicada, cada celular com o widget precisa ter o app do widget 0.1.1 ou mais novo**: ela grava a escala no formato 2, e o app do widget 0.1.0 mostra "Atualize o app do widget." e fica na escala de antes.

O que muda para quem usa:

- **A escala do mês é uma proposta.** "Preencher com modelo" virou "Montar a escala do mês": a semana modelo monta a proposta de um mês e a grava, sem tocar na escala que vale. Ela passa a valer quando todos que têm dia no mês aceitam; até lá vale a escala aceita, e o mês sem escala aceita fica sem ninguém. Mês e Agora dizem quem falta aceitar. O modelo pula quem está ausente e continua o rodízio de um mês para o outro.
- **O aceite pelo WhatsApp.** "Pedir aceite a Bruno" abre o WhatsApp com a mensagem e o link da proposta, que nunca leva o convite. Aceitar confere os dias que a pessoa viu, e editar um dia da proposta faz voltar a faltar só quem teve dia mudado.
- **Trocar e passar dias viraram pedidos.** A folha do dia não escolhe mais a pessoa: no seu dia, "Passar este dia" e "Trocar com outro dia"; no de outra pessoa, "Mandar mensagem"; no dia vazio, "Ficar com este dia". "Passar dias" pede à outra pessoa que fique com os seus dias de um período. O pedido vai pelo WhatsApp, e a escala só muda quando a outra pessoa aceita no app dela. Agora ganha "Esperando você", e Mês, "Pedidos de troca".
- **Ausências.** Férias ou indisponível, marcadas pela própria pessoa, sem aceite: um ponto no dia do calendário, os nomes na folha do dia, um aviso quando a ausência cruza a de outra pessoa e outro quando alguém está escalado durante a própria ausência, com o atalho para passar esses dias.
- **Decisões pedem rede.** Aceitar, recusar e cancelar um pedido, aceitar e descartar a proposta, ficar com um dia vazio e tirar do revezamento só valem confirmados pelo GitHub. Sem rede, a tela diz que não deu para confirmar.
- **O formato 2.** O documento ganha pedidos, propostas, aceites e ausências, e grava `leitura: 1` (docs/PLANO.md §3). Um PWA 0.1.x que encontrar o formato 2 para a sincronia sem gravar e pede para atualizar.
- **No iPhone**, o app funciona no Safari, sem widget (README, "No iPhone").

O que as revisões acharam e foi corrigido antes de publicar:

- **O pedido que ressuscitava.** Um dia que ia para outra pessoa e voltava ao dono fazia o pedido antigo voltar a esperar resposta, e o link velho valia de novo. Agora o pedido com um dia gravado depois dele fica desatualizado para sempre.
- **Salvar a proposta desfazia uma troca.** A tela mandava o mês inteiro para mudar um dia. Aberta antes de uma troca aceita, ela gravava o mês velho com a base de agora, e a efetivação desfaria a troca sem ninguém ver. Editar virou uma operação por dia, sobre a versão mais nova; substituir o mês inteiro ficou para o modelo e para o Refazer; e o aceite perde a validade quando um dia da pessoa muda na escala aceita depois dele (o empate de carimbo também pede aceite).
- **A decisão sem GitHub que se perdia.** Sem GitHub, uma decisão e uma edição feitas juntas partiam da mesma cópia local, e a que terminava por último apagava a outra. Agora toda mudança local passa por uma fila, uma por vez.
- **O e2e que falhava por acaso.** O passo "no arquivo do repositório só há cifra" procurava "Ana" no arquivo, e esse trecho aparecia por acaso no base64 da cifra: o passo caía sem defeito no app. Ele passou a procurar os nomes completos.
- Também: cada chamada ao GitHub ganhou um limite de 20 s (um GitHub mudo prendia a rodada e, com ela, toda decisão que esperava atrás); a resposta que cai no meio do corpo conta como falta de rede, e a que não é JSON, como erro inesperado; e um id herdado de `Object.prototype` (`constructor`, `__proto__`) sai na normalização.

O tamanho da escala, medido em 2026-12-03 com um ano de uso simulado (kB = 1.000 bytes):

- **O documento**: três pessoas com foto (três fotos de paisagem reduzidas pela própria `fotoDe` do app, 256 x 256 em JPEG, de 6,5 a 30,0 kB cada); 12 meses de escala aceita (365 dias), feitos por 12 propostas efetivas com 36 aceites; 60 pedidos, 24 deles de passar dias (30 aceitos, 10 recusados, 12 cancelados e 8 pendentes, que venceram); e 20 ausências, 4 delas canceladas.
- **Como**: montado com as funções do domínio, com o relógio andando pelo ano e o carimbo de cada edição; a normalização não tirou nada; gravado e lido de volta pela sincronia, pelo cliente do GitHub e pela cifra do app, num GitHub falso, e o arquivo decifrado é o documento montado.

| O que | Bytes |
| --- | --- |
| Texto antes da cifra (o JSON que a cifra recebe) | 127.246 |
| Arquivo no repositório (o JSON do envelope) | 169.732 |
| Corpo do PUT | 226.356 |
| Resposta do GET | 233.972 |

Sem as fotos, o mesmo ano ocupa 88.260 bytes no arquivo: é o que um ano de uso acrescenta. Com o pior caso de foto nas três pessoas (ruído puro, que o JPEG quase não comprime: 59 kB de texto cada), o arquivo chega a 324.056 bytes.

Cabe com folga. A API de conteúdo do GitHub entrega pelo tipo de mídia padrão, o que o app usa, arquivos de até 1 MB (docs.github.com, consultado em 2026-12-03): o arquivo medido é 17% disso, e o do pior caso das fotos, 32%. No limite de 20 s por chamada, a resposta do GET pede 11,7 kB/s (94 kbit/s) de descida, e o PUT, 11,3 kB/s de subida; no pior caso das fotos, 22,3 e 21,6 kB/s. Neste computador, com o GitHub falso (sem rede no meio), gravar e ler o ano inteiro pela sincronia levou 21 e 18 ms. As lápides não se podam: no ritmo medido, a folga até 1 MB dura uns nove anos.

## 0.1.1 — 2026-12-03

- O app do widget passa a ler a escala de um formato mais novo quando ela diz que basta a leitura 1 (campo `leitura`, docs/PLANO.md §3). É o preparo para a próxima versão do app, que muda o formato da escala: instale este app do widget por cima nos celulares antes dela. Sem isso, o widget antigo mostra "Atualize o app do widget." e fica na escala de antes.
- Leitura 0 ou negativa não conta: um documento corrompido não destrava um formato que o widget não conhece.

## 0.1.0 — 2026-12-03

Primeira versão.

- PWA com as telas Agora, Mês, Pessoas e Ajustes; modelo de semana que repete igual ou girando; passar dias de uma pessoa para outra; troca de dois dias; cadastro com foto (sem EXIF), WhatsApp e seletor de contatos do Chrome no Android.
- Sincronia pelo GitHub: escala cifrada em AES-256-GCM num repositório privado, mesclagem registro a registro, convite por link; a sincronia para sem gravar quando não consegue abrir o arquivo.
- App Android do widget, sem Gradle, conferido contra os vetores do JavaScript (1.749 verificações no JVM). Ainda não foi visto num celular de verdade.
- "Trocar o token" em Ajustes: o token do GitHub vence e pode ser trocado sem trocar a chave da escala.
- O widget pede confirmação antes de aceitar um convite para outra escala: a tela que recebe o convite é aberta pelo Chrome, e qualquer página poderia mandar um.
- Achado no teste de ponta a ponta antes de publicar: `h()` gravava `data-*="undefined"` para valores ausentes em `dataset`, e todo dia do calendário aparecia como de fora do mês. Corrigido em `ui/dom.js`.
