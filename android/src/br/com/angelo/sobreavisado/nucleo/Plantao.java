package br.com.angelo.sobreavisado.nucleo;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * Plantao.java: quem está de sobreaviso agora, até quando, quem vem depois e a
 * semana, para o widget.
 *
 * É o espelho de app/js/dominio/plantao.js (a referência). As duas
 * implementações têm de dar a mesma resposta; os vetores de
 * tools/gen_vetores.mjs conferem isso no JVM (android/teste).
 *
 * O DIA DE SOBREAVISO
 * -------------------
 * O dia D vai de D na hora da passagem até D + 1 na mesma hora. Antes da hora
 * da passagem vale o dia anterior. Dia sem registro é dia sem ninguém, e
 * "ninguém" também forma bloco.
 *
 * BLOCO E LIMITE
 * --------------
 * Um bloco é a sequência de dias seguidos com a mesma pessoa. As procuras para
 * trás (`desde`) e para a frente (`ate`) andam no máximo `limite` dias (62):
 * uma escala vazia no futuro não faz o widget percorrer anos.
 *
 * DATAS SEM FUSO
 * --------------
 * Tudo aqui é LocalDate e LocalDateTime: o dia é o do calendário do aparelho e
 * a hora da passagem é um relógio de parede. Quem agenda o alarme converte
 * para o fuso do aparelho (ZonedDateTime), que resolve o horário de verão.
 *
 * O documento é o Map que Json.ler devolve, e nada aqui o altera. Um documento
 * fora do formato (sem dias, com dia que não é objeto, com pessoa que não é
 * texto) vale como escala vazia: nenhuma função lança exceção por causa dele.
 */
public final class Plantao {

    /** Quantos dias as procuras andam, para trás e para a frente, no máximo. */
    public static final int LIMITE_PADRAO = 62;

    /** Quem está de sobreaviso num instante, e o bloco em que está. */
    public static final class Agora {
        /** O dia de sobreaviso que contém o instante. */
        public final LocalDate dia;
        /** O id de quem está de sobreaviso, ou null se ninguém. */
        public final String pessoa;
        /** O primeiro dia do bloco (no máximo `limite` dias para trás). */
        public final LocalDate desde;
        /** O primeiro dia depois do bloco, quando o celular muda de mão; null se não muda no limite. */
        public final LocalDate ate;
        /** O instante dessa passagem (`ate` na hora da passagem); null se `ate` é null. */
        public final LocalDateTime fimEm;
        /** O id de quem recebe o celular na passagem, ou null. */
        public final String proxima;

        Agora(LocalDate dia, String pessoa, LocalDate desde, LocalDate ate, LocalDateTime fimEm, String proxima) {
            this.dia = dia;
            this.pessoa = pessoa;
            this.desde = desde;
            this.ate = ate;
            this.fimEm = fimEm;
            this.proxima = proxima;
        }
    }

    /** Um dia da semana desenhada. */
    public static final class Dia {
        public final LocalDate chave;
        /** O id de quem está escalado no dia, ou null. */
        public final String pessoa;
        /** Se é o dia de calendário de hoje. */
        public final boolean hoje;

        Dia(LocalDate chave, String pessoa, boolean hoje) {
            this.chave = chave;
            this.pessoa = pessoa;
            this.hoje = hoje;
        }
    }

    private Plantao() {
    }

    /**
     * A pessoa escalada num dia.
     *
     * @return o id, ou null sem registro e com registro de ninguém
     */
    public static String pessoaDoDia(Map<String, Object> documento, LocalDate dia) {
        Map<String, Object> dias = documento == null ? null : Json.objeto(documento.get("dias"));
        Map<String, Object> registro = dias == null ? null : Json.objeto(dias.get(dia.toString()));
        return registro == null ? null : Json.texto(registro.get("p"));
    }

    /** O dia de sobreaviso que contém o instante: antes da hora da passagem, o dia anterior. */
    public static LocalDate diaDePlantao(LocalDateTime agora, LocalTime horaPassagem) {
        LocalDate hoje = agora.toLocalDate();
        return agora.toLocalTime().isBefore(horaPassagem) ? hoje.minusDays(1) : hoje;
    }

    /**
     * Quem está de sobreaviso no instante, e o bloco em que está.
     *
     * @param limite quantos dias andar para trás e para a frente (Plantao.LIMITE_PADRAO)
     */
    public static Agora plantaoAgora(Map<String, Object> documento, LocalDateTime agora, LocalTime horaPassagem,
            int limite) {
        LocalDate dia = diaDePlantao(agora, horaPassagem);
        String pessoa = pessoaDoDia(documento, dia);

        LocalDate desde = dia;
        for (int passo = 1; passo <= limite; passo++) {
            LocalDate anterior = dia.minusDays(passo);
            if (!Objects.equals(pessoaDoDia(documento, anterior), pessoa)) {
                break;
            }
            desde = anterior;
        }

        LocalDate ate = null;
        for (int passo = 1; passo <= limite; passo++) {
            LocalDate seguinte = dia.plusDays(passo);
            if (!Objects.equals(pessoaDoDia(documento, seguinte), pessoa)) {
                ate = seguinte;
                break;
            }
        }

        return new Agora(
                dia,
                pessoa,
                desde,
                ate,
                ate == null ? null : ate.atTime(horaPassagem),
                ate == null ? null : pessoaDoDia(documento, ate));
    }

    /**
     * Os sete dias da semana que contém `dia`, para desenhar.
     *
     * @param dia um dia da semana pedida
     * @param hoje o dia de calendário de hoje, para o destaque
     * @param primeiroDia 1 = a semana começa na segunda; 0 = no domingo (outro valor vale 1)
     */
    public static List<Dia> semana(Map<String, Object> documento, LocalDate dia, LocalDate hoje, int primeiroDia) {
        int primeiro = primeiroDia == 0 ? 0 : 1;
        int diaDaSemana = dia.getDayOfWeek().getValue() % 7; // 0 = domingo ... 6 = sábado
        LocalDate inicio = dia.minusDays(Math.floorMod(diaDaSemana - primeiro, 7));
        List<Dia> dias = new ArrayList<>(7);
        for (int i = 0; i < 7; i++) {
            LocalDate chave = inicio.plusDays(i);
            dias.add(new Dia(chave, pessoaDoDia(documento, chave), chave.equals(hoje)));
        }
        return Collections.unmodifiableList(dias);
    }

    /**
     * O próximo instante em que o desenho do widget muda sem ninguém ter mexido
     * em nada: o menor entre a passagem do celular (`fimEm`) e a próxima
     * meia-noite (quando "hoje" anda na semana). Uma passagem que já passou
     * (ou é agora) é ignorada, para o alarme nunca ser agendado para o passado.
     *
     * @param fimEm a passagem de Agora.fimEm, ou null
     */
    public static LocalDateTime proximoRedesenho(LocalDateTime agora, LocalDateTime fimEm) {
        LocalDateTime meiaNoite = agora.toLocalDate().plusDays(1).atStartOfDay();
        return fimEm != null && fimEm.isAfter(agora) && fimEm.isBefore(meiaNoite) ? fimEm : meiaNoite;
    }
}
