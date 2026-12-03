# O app do widget

Um app Android pequeno, só para o widget da tela inicial: mostra quem está com o celular do sobreaviso agora, até quando, quem vem depois e, no tamanho largo, a semana com a foto de cada dia. Ele só lê a escala: quem edita é o PWA.

## Por que um app à parte

O Chrome no Android não deixa um app web pôr widget na tela inicial; isso só existe no Edge do Windows. O widget precisa então de um app nativo, e este é o menor possível: Java do framework, sem Gradle, sem AndroidX e sem biblioteca nenhuma (cerca de 60 KB).

## Como ele funciona

- **O convite chega pelo PWA.** Em Ajustes, "Configurar o widget" abre um link `intent://convite/<código>`, que o Chrome entrega a este app (`ConviteActivity`). O código é o mesmo convite do PWA: repositório, token e chave. Ele fica nas preferências privadas do app, fora da cópia de segurança (`allowBackup` desligado); o app nunca o escreve em log nem na tela. (O próprio Android pode registrar no log do sistema o endereço de uma Intent, e o convite viaja nele; isso está fora do alcance do app.)
- **Todo convite novo pede confirmação.** A tela que recebe o convite precisa ser aberta pelo Chrome, então qualquer página ou app poderia mandar um. O diálogo diz a escala (dono e repositório) e o endereço que o toque no widget vai abrir; confira os dois. Um convite para outra escala apaga a escala antiga deste aparelho. O mesmo convite de novo só pede uma sincronia. Reabrir o app pelos Recentes não reaplica um convite antigo.
- **Um formato novo da escala não trava o widget à toa.** O documento diz a leitura que exige: o campo `leitura`, a menor versão de quem só lê pessoas, dias e ajustes (sem ele, vale o `formato`). O widget é a leitura 1. Ele lê o documento que exige 1, mesmo de um formato mais novo, e ignora o que não conhece. O que exige mais que 1 ele recusa com "Atualize o app do widget.", sem apagar a última escala boa. Leitura 0 ou negativa não conta.
- **A escala vem do GitHub, cifrada.** O `Sincronizador` (um `JobService`) baixa o arquivo a cada 60 minutos com rede, logo depois de um convite e no toque em "Atualizar"; decifra (AES-256-GCM, o mesmo envelope do PWA) e guarda o JSON no armazenamento privado. Uma falha (sem rede, token vencido, arquivo sumido, chave errada) nunca apaga a última escala boa: o widget continua mostrando a última e diz o que aconteceu.
- **O desenho anda sozinho.** Depois de cada desenho, um alarme inexato (`setAndAllowWhileIdle`, que não pede permissão especial) marca o próximo momento em que algo muda: a passagem do celular ou a meia-noite. Inexato quer dizer que o Android pode atrasá-lo alguns minutos (mais, com o aparelho em soneca): logo depois da passagem, o widget pode mostrar a pessoa anterior por esse tempo. O app e o PWA mostram sempre a hora certa. O widget também se redesenha quando a hora ou o fuso mudam, depois de reiniciar o celular e quando o app é atualizado.
- **Toques.** Na foto de quem está de sobreaviso: abre a conversa com a pessoa no WhatsApp (se ela tem número). No resto do widget: abre o PWA. "Atualizar" pede uma sincronia já.
- **Cores e texto.** Só as cores dos tokens do Ângulo, claro e escuro (`res/values/colors.xml` e `res/values-night/colors.xml`); o portão do Ângulo confere.

## O que é conferido, e como

`bash android/testar.sh` compila as classes puras (`src/.../nucleo/`, sem nenhum `android.*`) e os testes de `android/teste/` com o JDK, e roda no JVM. Os testes leem os vetores que o JavaScript gera (`node tools/gen_vetores.mjs`, em `tests/vetores/`): o Java tem de dar as mesmas respostas que o PWA para "quem está agora, até quando, quem vem depois e a semana", para abrir o envelope, para ler o convite e para decidir se lê um documento (a leitura exigida). Um documento do formato 2, com as coleções que o widget não lê, tem de dar as mesmas respostas que o do formato 1. Em 2026-12-03: 2.289 verificações, 0 falhas. Controles negativos conferidos no mesmo dia:
- inverter a regra da hora da passagem no Java dá 66 falhas;
- adulterar um vetor dá exatamente uma;
- voltar à regra antiga do formato (recusar todo formato maior que 1) dá 10.

O que NÃO é conferido por máquina: o desenho do widget num celular de verdade. A máquina de desenvolvimento não tem emulador com aceleração. Confira no aparelho os dois tamanhos, os dois temas, os toques, a confirmação do convite e se o widget continua se atualizando (o receptor dele não é exportado, como no exemplo oficial do Android; se o widget não atualizar num aparelho, é o primeiro lugar a olhar).

## Compilar e instalar

```sh
bash android/compilar.sh     # gera android/dist/sobreavisado-widget.apk, assinado
cp android/dist/sobreavisado-widget.apk app/widget/   # publica junto com o PWA (Ajustes, "Baixar o app do widget")
adb install -r android/dist/sobreavisado-widget.apk   # ou instale direto, com o celular no cabo
```

O `versionCode` é a contagem de commits do repositório e o `versionName` vem do `package.json`: um APK compilado de um commit mais novo instala por cima do anterior. Sem o histórico do git (cópia em zip, clone raso), o `compilar.sh` para com erro em vez de gerar um número menor que o instalado.

No celular, o Android pede para permitir a instalação de apps do Chrome (ou do app em que o APK foi aberto). Depois de instalar: no PWA, Ajustes, "Configurar o widget"; no app do widget, "Adicionar o widget à tela inicial".

## A chave de assinatura

O APK é assinado com uma chave que **não fica no repositório**:

- keystore: `~/.config/sobreavisado/assinatura.jks` (ou o caminho em `SOBREAVISADO_KEYSTORE`);
- senha: `~/.config/sobreavisado/assinatura.senha` (permissão 600, uma linha).

O `compilar.sh` cria os dois na primeira vez, com senha aleatória, e se recusa a criar outra chave quando só um dos dois existe. **Guarde uma cópia dos dois arquivos fora deste computador.** Sem a mesma chave, o Android não instala um APK novo por cima do antigo: seria preciso desinstalar o app (e configurar o widget de novo) em cada celular.
