# Mudanças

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
