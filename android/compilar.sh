#!/usr/bin/env bash
# compilar.sh: compila e assina android/dist/sobreavisado-widget.apk, sem Gradle.
#
# Só o SDK do Android e o JDK da máquina (R1): aapt2 compile e link, javac --release 11
# contra o android.jar, d8 --min-api 26, zipalign e apksigner. É a abordagem do build_apk.sh
# do VibeCelularPC, com três diferenças:
#   - a chave de assinatura NUNCA fica no repositório nem no script (veja abaixo);
#   - o versionCode vem da contagem de commits e o versionName do package.json, para a
#     atualização do app já instalado não depender de alguém editar um número;
#   - no fim confere o APK (apksigner verify e aapt2 dump badging).
#
# A CHAVE DE ASSINATURA
# ---------------------
# O Android só atualiza um app instalado se a versão nova for assinada com a MESMA chave.
# Perdida a chave, só resta desinstalar e instalar de novo (e abrir o convite outra vez).
# Por isso ela fica fora do repositório (.gitignore também ignora *.jks):
#   keystore: $SOBREAVISADO_KEYSTORE, ou ~/.config/sobreavisado/assinatura.jks
#   senha:    ~/.config/sobreavisado/assinatura.senha (chmod 600, uma linha)
# Se nenhum dos dois existe, o script cria os dois (senha aleatória) e AVISA para guardar uma
# cópia. Se só um existe, ele para: criar o outro orfanaria a chave. A senha é lida do arquivo
# (apksigner --ks-pass file:, keytool -storepass:file) e por isso não aparece na linha de
# comando de nenhum processo. A chave tem a mesma senha do keystore; o apksigner, sem
# --key-pass, tenta a do keystore.
#
# Uso:   bash android/compilar.sh          (ou: npm run android)
# SDK em outro lugar: ANDROID_SDK_ROOT=/caminho bash android/compilar.sh
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "${AQUI}/.." && pwd)"
BUILD="${AQUI}/build"
DIST="${AQUI}/dist"
APK="${DIST}/sobreavisado-widget.apk"

CONFIG="${HOME}/.config/sobreavisado"
KEYSTORE="${SOBREAVISADO_KEYSTORE:-${CONFIG}/assinatura.jks}"
SENHA="${CONFIG}/assinatura.senha"
ALIAS="sobreavisado"

SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-${HOME}/Android/Sdk}}"

erro() {
  echo "erro: $*" >&2
  exit 1
}

# ---- Ferramentas ----

[[ -d "${SDK}" ]] || erro "o SDK do Android não está em ${SDK}; aponte ANDROID_SDK_ROOT para ele."
BUILD_TOOLS="$(ls -d "${SDK}"/build-tools/*/ 2> /dev/null | sort -V | tail -n 1)"
BUILD_TOOLS="${BUILD_TOOLS%/}"
[[ -n "${BUILD_TOOLS}" ]] || erro "nenhum build-tools em ${SDK}/build-tools."
if [[ -f "${SDK}/platforms/android-35/android.jar" ]]; then
  PLATAFORMA="${SDK}/platforms/android-35/android.jar"
else
  PLATAFORMA="$(ls "${SDK}"/platforms/*/android.jar 2> /dev/null | sort -V | tail -n 1)"
fi
[[ -f "${PLATAFORMA}" ]] || erro "nenhum android.jar em ${SDK}/platforms."
for ferramenta in aapt2 d8 zipalign apksigner; do
  [[ -x "${BUILD_TOOLS}/${ferramenta}" ]] || erro "${ferramenta} não está em ${BUILD_TOOLS}."
done
for ferramenta in javac keytool zip; do
  command -v "${ferramenta}" > /dev/null || erro "${ferramenta} não está no PATH."
done

# ---- Versão ----

VERSION_NAME="$(sed -nE 's/^[[:space:]]*"version":[[:space:]]*"([^"]+)".*/\1/p' "${RAIZ}/package.json" | head -n 1)"
[[ -n "${VERSION_NAME}" ]] || erro "não achei a versão em package.json."
# Sem o histórico do git (cópia em zip, clone raso), não há como saber o versionCode certo:
# um número menor que o do app instalado gera um APK que não atualiza nada. Melhor parar.
VERSION_CODE="$(git -C "${RAIZ}" rev-list --count HEAD 2> /dev/null)" \
  || erro "não foi possível contar os commits do repositório (o versionCode vem daí). Compile de um clone completo do git."
[[ "$(git -C "${RAIZ}" rev-parse --is-shallow-repository 2> /dev/null)" == "false" ]] \
  || erro "o clone é raso: a contagem de commits seria menor que a real. Rode git fetch --unshallow."

echo "== Compilando o app do widget ${VERSION_NAME} (versionCode ${VERSION_CODE})"
echo "   plataforma:  ${PLATAFORMA}"
echo "   build-tools: ${BUILD_TOOLS}"

# ---- A chave (antes de compilar: se faltar um dos arquivos, não gasta o build) ----

if [[ ! -f "${KEYSTORE}" && ! -f "${SENHA}" ]]; then
  NOVA_CHAVE=1
elif [[ -f "${KEYSTORE}" && -f "${SENHA}" ]]; then
  NOVA_CHAVE=0
elif [[ -f "${KEYSTORE}" ]]; then
  erro "o keystore ${KEYSTORE} existe, mas a senha ${SENHA} não. Restaure a cópia da senha: criar outra chave impediria atualizar o app já instalado."
else
  erro "a senha ${SENHA} existe, mas o keystore ${KEYSTORE} não. Restaure a cópia do keystore (ou aponte SOBREAVISADO_KEYSTORE para ele)."
fi

# ---- 1. Recursos ----

rm -rf "${BUILD}"
mkdir -p "${BUILD}/gen" "${BUILD}/classes" "${BUILD}/dex" "${DIST}"

"${BUILD_TOOLS}/aapt2" compile --dir "${AQUI}/res" -o "${BUILD}/recursos.zip"
"${BUILD_TOOLS}/aapt2" link \
  -I "${PLATAFORMA}" \
  --manifest "${AQUI}/AndroidManifest.xml" \
  --version-code "${VERSION_CODE}" \
  --version-name "${VERSION_NAME}" \
  --java "${BUILD}/gen" \
  -o "${BUILD}/sem-codigo.apk" \
  "${BUILD}/recursos.zip"

# ---- 2. Java (inclui o R.java que o aapt2 gerou) ----

find "${AQUI}/src" "${BUILD}/gen" -name '*.java' | sort > "${BUILD}/fontes.txt"
javac --release 11 -encoding UTF-8 -Xlint:all \
  -classpath "${PLATAFORMA}" \
  -d "${BUILD}/classes" \
  @"${BUILD}/fontes.txt"

# ---- 3. Dex ----

find "${BUILD}/classes" -name '*.class' | sort > "${BUILD}/classes.txt"
"${BUILD_TOOLS}/d8" \
  --lib "${PLATAFORMA}" \
  --min-api 26 \
  --output "${BUILD}/dex" \
  @"${BUILD}/classes.txt"
(cd "${BUILD}/dex" && zip -q "${BUILD}/sem-codigo.apk" classes.dex)

# ---- 4. Alinhar ----

"${BUILD_TOOLS}/zipalign" -f -p 4 "${BUILD}/sem-codigo.apk" "${BUILD}/alinhado.apk"
"${BUILD_TOOLS}/zipalign" -c -p 4 "${BUILD}/alinhado.apk"

# ---- 5. A chave, se for a primeira vez ----

if ((NOVA_CHAVE == 1)); then
  mkdir -p "$(dirname "${KEYSTORE}")" "${CONFIG}"
  chmod 700 "${CONFIG}"
  (
    umask 077
    { head -c 24 /dev/urandom | base64 | tr -d '=+/\n'; echo; } > "${SENHA}"
    keytool -genkeypair -keystore "${KEYSTORE}" -alias "${ALIAS}" \
      -keyalg RSA -keysize 2048 -sigalg SHA256withRSA -validity 10000 \
      -dname "CN=Sobreavisado" \
      -storepass:file "${SENHA}" -keypass:file "${SENHA}" > /dev/null 2>&1
  )
  chmod 600 "${SENHA}" "${KEYSTORE}"
  echo
  echo "   ATENÇÃO: criei a chave de assinatura do app."
  echo "     keystore: ${KEYSTORE}"
  echo "     senha:    ${SENHA}"
  echo "   Guarde uma cópia dos DOIS arquivos num lugar seguro. Sem eles não há atualização do app"
  echo "   instalado: o Android recusa uma versão assinada com outra chave."
  echo
fi

# ---- 6. Assinar e conferir ----

rm -f "${APK}"
"${BUILD_TOOLS}/apksigner" sign \
  --ks "${KEYSTORE}" \
  --ks-key-alias "${ALIAS}" \
  --ks-pass "file:${SENHA}" \
  --out "${APK}" \
  "${BUILD}/alinhado.apk"

echo "== Conferindo o APK"
"${BUILD_TOOLS}/apksigner" verify --verbose --print-certs "${APK}" | grep -E '^(Verifies|Verified using|Number of signers|Signer #1 certificate (DN|SHA-256))' | sed 's/^/   /'
"${BUILD_TOOLS}/aapt2" dump badging "${APK}" | grep -E '^(package|sdkVersion|minSdkVersion|targetSdkVersion|uses-permission|launchable-activity|application-label:)' | sed 's/^/   /'

echo
echo "[ok] APK compilado e assinado: ${APK}"
ls -l "${APK}"
