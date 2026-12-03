package br.com.angelo.sobreavisado.nucleo;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Locale;

/**
 * Textos.java: como datas, horas e nomes aparecem no widget.
 *
 * Espelha app/js/dominio/textos.js (siglas dos dias, "primeiroNome", iniciais
 * do avatar e as frases de "atualizado"). Escrito à mão, sem DateTimeFormatter,
 * por dois motivos: o Locale muda a sigla entre aparelhos ("seg", "seg.",
 * "segunda"), e o texto tem de caber no widget do mesmo jeito em todo celular;
 * e o teste precisa de uma resposta só.
 *
 * Tudo em português, em caixa de sentença (ANGULO.md §7): só a primeira letra
 * da frase em maiúscula, e as siglas dos dias em minúsculas.
 */
public final class Textos {

    /** Os dias da semana em três letras (0 = domingo), como no calendário do PWA. */
    private static final String[] SIGLAS = {"dom", "seg", "ter", "qua", "qui", "sex", "sáb"};

    /** A inicial de cada dia (0 = domingo): D S T Q Q S S. */
    private static final String LETRAS = "DSTQQSS";

    /** A partir de quantos dias de distância a passagem ganha a data ("Até sex 18/12, 08:00"). */
    private static final int DIAS_ATE_A_DATA = 7;

    private static final Locale PORTUGUES = Locale.forLanguageTag("pt-BR");

    private Textos() {
    }

    /** A sigla do dia da semana: "dom", "seg", "ter", "qua", "qui", "sex" ou "sáb". */
    public static String sigla(LocalDate dia) {
        return SIGLAS[dia.getDayOfWeek().getValue() % 7];
    }

    /** A letra do dia da semana, para o cabeçalho das colunas da semana: "D", "S", "T", "Q", "Q", "S", "S". */
    public static String letra(LocalDate dia) {
        return String.valueOf(LETRAS.charAt(dia.getDayOfWeek().getValue() % 7));
    }

    /**
     * Até quando o celular fica com a pessoa: "Até sex, 08:00". Se a passagem
     * está a uma semana ou mais, a data entra para não confundir com a sexta
     * desta semana: "Até sex 18/12, 08:00".
     *
     * @param fimEm a passagem (Plantao.Agora.fimEm)
     * @param hoje o dia de calendário de hoje
     */
    public static String ate(LocalDateTime fimEm, LocalDate hoje) {
        LocalDate dia = fimEm.toLocalDate();
        String data = ChronoUnit.DAYS.between(hoje, dia) >= DIAS_ATE_A_DATA
                ? " " + doisDigitos(dia.getDayOfMonth()) + "/" + doisDigitos(dia.getMonthValue())
                : "";
        return "Até " + sigla(dia) + data + ", " + hora(fimEm);
    }

    /**
     * Quando foi a última sincronia: "Atualizado às 09:05", "Atualizado ontem às
     * 22:00" ou "Atualizado em 28/11 às 07:00".
     *
     * @param quando o instante da sincronia, no relógio do aparelho
     * @param hoje o dia de calendário de hoje
     */
    public static String atualizadoEm(LocalDateTime quando, LocalDate hoje) {
        LocalDate dia = quando.toLocalDate();
        if (dia.equals(hoje)) {
            return "Atualizado às " + hora(quando);
        }
        if (dia.equals(hoje.minusDays(1))) {
            return "Atualizado ontem às " + hora(quando);
        }
        return "Atualizado em " + doisDigitos(dia.getDayOfMonth()) + "/" + doisDigitos(dia.getMonthValue())
                + " às " + hora(quando);
    }

    /** O primeiro nome, para onde o espaço é curto ("Depois: Bruno"). */
    public static String primeiroNome(String nome) {
        return nome == null ? "" : nome.trim().split("\\s+")[0];
    }

    /**
     * As iniciais para o avatar sem foto, em maiúsculas.
     *
     * @param maximo 2 = a do primeiro e a do último nome ("Ana Souza" dá "AS"); 1 = só a do primeiro
     * @return uma ou duas letras; "?" sem nome
     */
    public static String iniciais(String nome, int maximo) {
        String aparado = nome == null ? "" : nome.trim();
        if (aparado.isEmpty()) {
            return "?";
        }
        String[] palavras = aparado.split("\\s+");
        String letras = primeiraLetra(palavras[0]);
        if (maximo > 1 && palavras.length > 1) {
            letras += primeiraLetra(palavras[palavras.length - 1]);
        }
        return letras.toUpperCase(PORTUGUES);
    }

    /** A primeira letra (um ponto de código inteiro, para não partir um emoji ao meio). */
    private static String primeiraLetra(String palavra) {
        return new String(Character.toChars(palavra.codePointAt(0)));
    }

    private static String hora(LocalDateTime instante) {
        return doisDigitos(instante.getHour()) + ":" + doisDigitos(instante.getMinute());
    }

    private static String doisDigitos(int numero) {
        return numero < 10 ? "0" + numero : String.valueOf(numero);
    }
}
