# Mudanças

## 0.1.0 — 2026-12-03

Primeira versão.

- PWA com as telas Agora, Mês, Pessoas e Ajustes; modelo de semana que repete igual ou girando; passar dias de uma pessoa para outra; troca de dois dias; cadastro com foto (sem EXIF), WhatsApp e seletor de contatos do Chrome no Android.
- Sincronia pelo GitHub: escala cifrada em AES-256-GCM num repositório privado, mesclagem registro a registro, convite por link; a sincronia para sem gravar quando não consegue abrir o arquivo.
- App Android do widget, sem Gradle, conferido contra os vetores do JavaScript.
- Achado no teste de ponta a ponta antes de publicar: `h()` gravava `data-*="undefined"` para valores ausentes em `dataset`, e todo dia do calendário aparecia como de fora do mês. Corrigido em `ui/dom.js`.
