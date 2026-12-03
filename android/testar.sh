#!/usr/bin/env bash
# testar.sh: prova o núcleo do app Android do widget no JVM, sem Android.
#
# O que roda, nesta ordem:
#   1. As conferências de recursos que não precisam de compilador: as cores de
#      res/values*/colors.xml são só tokens de app/assets/angulo.css (mesmo nome,
#      mesmo valor, nos dois temas), nenhuma cor literal fora delas, espaços na
#      grade de 4dp e texto só na escala do Ângulo, tudo vindo de dimens.xml.
#   2. A regra R4: o núcleo (src/.../nucleo) não importa android.*.
#   3. javac das classes do núcleo e de android/teste/ SEM android.jar: se uma
#      classe pura passar a depender do Android, nem compila.
#   4. Os testes, contra os vetores que o JavaScript gera em tests/vetores/
#      (node tools/gen_vetores.mjs). Sem JUnit: android/teste/Teste.java conta as
#      falhas e Testes.main sai com código 1 se houver alguma.
#
# Uso:   bash android/testar.sh          (ou: npm run android:teste)
# Pasta de vetores diferente: SOBREAVISADO_VETORES=/outra/pasta bash android/testar.sh
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "${AQUI}/.." && pwd)"
RES="${AQUI}/res"
NUCLEO="${AQUI}/src/br/com/angelo/sobreavisado/nucleo"
TESTES="${AQUI}/teste"
SAIDA="${AQUI}/build/teste"
VETORES="${SOBREAVISADO_VETORES:-${RAIZ}/tests/vetores}"
CSS="${RAIZ}/app/assets/angulo.css"

FALHAS=0
falhar() {
  echo "  FALHA: $*"
  FALHAS=$((FALHAS + 1))
}

# Os oito papéis de cor do widget (o hífen do token vira sublinhado no Android).
PAPEIS="fundo superficie superficie_2 tinta tinta_2 linha acento acento_tinta"

conferir_cores() {
  echo "== Cores: só tokens de app/assets/angulo.css, nos dois temas"
  if [[ ! -f "${CSS}" ]]; then
    falhar "app/assets/angulo.css não existe"
    return
  fi

  # Os tokens do CSS: "claro fundo #f6f6f4", um por linha.
  declare -A token=()
  while read -r tema nome valor; do
    token["${tema}/${nome}"]="${valor}"
  done < <(awk '
    /^:root,/ || /^\[data-theme="claro"\]/ { tema = "claro"; next }
    /^\[data-theme="escuro"\]/            { tema = "escuro"; next }
    /^:root \{/                           { tema = ""; next }
    tema != "" && match($0, /--[a-z0-9-]+:[ \t]*#[0-9a-fA-F]{6}/) {
      par = substr($0, RSTART + 2, RLENGTH - 2)
      split(par, partes, /:[ \t]*/)
      print tema, partes[1], tolower(partes[2])
    }' "${CSS}")

  local par tema pasta arquivo nome valor minusculo esperado papel
  for par in claro:values escuro:values-night; do
    tema="${par%%:*}"
    pasta="${par#*:}"
    arquivo="${RES}/${pasta}/colors.xml"
    if [[ ! -f "${arquivo}" ]]; then
      falhar "res/${pasta}/colors.xml não existe"
      continue
    fi
    local vistos=" "
    while read -r nome valor; do
      vistos="${vistos}${nome} "
      minusculo="${valor,,}"
      if ! grep -qiF "${valor}" "${CSS}"; then
        falhar "res/${pasta}/colors.xml: ${nome} = ${valor} não aparece em app/assets/angulo.css"
        continue
      fi
      if [[ ! "${minusculo}" =~ ^#[0-9a-f]{6}$ ]]; then
        falhar "res/${pasta}/colors.xml: ${nome} = ${valor} não é um hex #rrggbb"
        continue
      fi
      if [[ " ${PAPEIS} " != *" ${nome} "* ]]; then
        falhar "res/${pasta}/colors.xml: ${nome} não é um dos oito papéis do widget (${PAPEIS})"
        continue
      fi
      esperado="${token["${tema}/${nome//_/-}"]:-}"
      if [[ "${minusculo}" != "${esperado}" ]]; then
        falhar "res/${pasta}/colors.xml: ${nome} = ${valor}, mas --${nome//_/-} no tema ${tema} de angulo.css é ${esperado:-ausente}"
      fi
    done < <(sed -nE 's#.*<color name="([A-Za-z0-9_]+)">(\#[0-9A-Fa-f]+)</color>.*#\1 \2#p' "${arquivo}")
    for papel in ${PAPEIS}; do
      [[ "${vistos}" == *" ${papel} "* ]] || falhar "res/${pasta}/colors.xml: falta o papel ${papel}"
    done
  done

  # Fora de colors.xml, cor só por referência (@color/...): nenhum hex solto.
  local achado
  while IFS= read -r achado; do
    falhar "cor literal fora de colors.xml (use @color/...): ${achado}"
  done < <(grep -rnE '#[0-9A-Fa-f]{3,8}\b' "${RES}" --include='*.xml' | grep -v '/colors.xml:' || true)
}

conferir_medidas() {
  echo "== Medidas: grade de 4dp e escala de texto, só por dimens.xml"
  local dimens="${RES}/values/dimens.xml"
  if [[ ! -f "${dimens}" ]]; then
    falhar "res/values/dimens.xml não existe"
    return
  fi
  local nome valor numero
  while read -r nome valor; do
    case "${valor}" in
      *dp)
        numero="${valor%dp}"
        # Fora da grade, só o que não é distância: a espessura da linha e do foco, o raio de
        # controle (6px no Ângulo), o raio total (o círculo) e os tamanhos do lançador.
        case "${nome}" in
          linha | foco | raio_controle | raio_total | widget_*) ;;
          *)
            if [[ ! "${numero}" =~ ^[0-9]+$ ]] || ((numero % 4 != 0)); then
              falhar "res/values/dimens.xml: ${nome} = ${valor} fora da grade de 4dp"
            fi
            ;;
        esac
        ;;
      *sp)
        numero="${valor%sp}"
        case "${numero}" in
          34 | 24 | 18 | 16 | 13) ;;
          *) falhar "res/values/dimens.xml: ${nome} = ${valor} fora da escala de texto (34, 24, 18, 16, 13)" ;;
        esac
        ;;
      *) falhar "res/values/dimens.xml: ${nome} = ${valor} (use dp ou sp)" ;;
    esac
  done < <(sed -nE 's#.*<dimen name="([A-Za-z0-9_]+)">([^<]+)</dimen>.*#\1 \2#p' "${dimens}")

  # Fora de dimens.xml, medida só por referência (@dimen/...). Exceções: 0dp (o peso do
  # LinearLayout) e o desenho do ícone do app, que tem a geometria dele.
  local achado
  while IFS= read -r achado; do
    falhar "medida literal fora de dimens.xml (use @dimen/...): ${achado}"
  done < <(grep -rnoE '"-?[0-9.]+(dp|sp|dip|px)"' "${RES}" --include='*.xml' \
    | grep -v '/values/dimens.xml:' | grep -v '/ic_launcher_foreground.xml:' | grep -v ':"0dp"$' || true)
}

conferir_nucleo_puro() {
  echo "== Núcleo puro: nenhum import de android.*"
  local achado
  while IFS= read -r achado; do
    falhar "o núcleo importa o Android: ${achado}"
  done < <(grep -rnE '^[[:space:]]*import[[:space:]]+(static[[:space:]]+)?android(x)?\.' "${NUCLEO}" || true)
}

conferir_cores
conferir_medidas
conferir_nucleo_puro
if ((FALHAS > 0)); then
  echo
  echo "Conferências de recursos e do núcleo: ${FALHAS} falha(s). Os testes nem rodaram."
  exit 1
fi
echo "  ok"
echo

echo "== Compilando o núcleo e os testes (javac --release 11, sem android.jar)"
rm -rf "${SAIDA}"
mkdir -p "${SAIDA}"
find "${NUCLEO}" "${TESTES}" -name '*.java' | sort > "${SAIDA}/fontes.txt"
javac --release 11 -encoding UTF-8 -Xlint:all -d "${SAIDA}" @"${SAIDA}/fontes.txt"
echo "  ok: $(wc -l < "${SAIDA}/fontes.txt") arquivos"
echo

java -cp "${SAIDA}" Testes "${VETORES}"
