import br.com.angelo.sobreavisado.nucleo.Textos;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * TesteTextos.java: as frases e siglas do widget saem iguais em qualquer
 * aparelho e dizem o que o desenho do widget precisa dizer: até quando, há
 * quanto tempo foi a última atualização, quem é a pessoa sem foto.
 */
final class TesteTextos {

    private TesteTextos() {
    }

    private static LocalDateTime em(String texto) {
        return LocalDateTime.parse(texto);
    }

    static void executar() {
        Teste.grupo("Textos: dias da semana");
        Teste.caso("sigla e letra de cada dia", () -> {
            LocalDate domingo = LocalDate.of(2026, 11, 29);
            String[] siglas = {"dom", "seg", "ter", "qua", "qui", "sex", "sáb"};
            String[] letras = {"D", "S", "T", "Q", "Q", "S", "S"};
            for (int i = 0; i < 7; i++) {
                Teste.igual("sigla de " + domingo.plusDays(i), siglas[i], Textos.sigla(domingo.plusDays(i)));
                Teste.igual("letra de " + domingo.plusDays(i), letras[i], Textos.letra(domingo.plusDays(i)));
            }
        });

        Teste.grupo("Textos: até quando");
        Teste.caso("Até sex, 08:00", () -> {
            LocalDate quinta = LocalDate.of(2026, 12, 3);
            Teste.igual("amanhã", "Até sex, 08:00", Textos.ate(em("2026-12-04T08:00"), quinta));
            Teste.igual("hoje mesmo", "Até qui, 08:00", Textos.ate(em("2026-12-03T08:00"), quinta));
            Teste.igual("minutos", "Até sex, 18:05", Textos.ate(em("2026-12-04T18:05"), quinta));
            Teste.igual("meia-noite", "Até sáb, 00:00", Textos.ate(em("2026-12-05T00:00"), quinta));
            Teste.igual("seis dias adiante ainda é só o dia da semana", "Até qua, 08:00", Textos.ate(em("2026-12-09T08:00"), quinta));
            Teste.igual("uma semana adiante ganha a data", "Até qui 10/12, 08:00", Textos.ate(em("2026-12-10T08:00"), quinta));
            Teste.igual("quinze dias adiante", "Até sex 18/12, 08:00", Textos.ate(em("2026-12-18T08:00"), quinta));
            Teste.igual("virada de ano", "Até ter 05/01, 08:00", Textos.ate(em("2027-01-05T08:00"), LocalDate.of(2026, 12, 28)));
            Teste.igual("dia e mês com um dígito", "Até ter 05/01, 08:00", Textos.ate(em("2027-01-05T08:00"), LocalDate.of(2026, 12, 29)));
            Teste.igual("passagem no passado ainda tem texto", "Até qua, 08:00", Textos.ate(em("2026-12-02T08:00"), quinta));
        });

        Teste.grupo("Textos: última atualização");
        Teste.caso("Atualizado às 14:32", () -> {
            LocalDate hoje = LocalDate.of(2026, 12, 3);
            Teste.igual("hoje", "Atualizado às 14:32", Textos.atualizadoEm(em("2026-12-03T14:32"), hoje));
            Teste.igual("hoje, hora com zero à esquerda", "Atualizado às 09:05", Textos.atualizadoEm(em("2026-12-03T09:05"), hoje));
            Teste.igual("ontem", "Atualizado ontem às 22:00", Textos.atualizadoEm(em("2026-12-02T22:00"), hoje));
            Teste.igual("antes de ontem", "Atualizado em 01/12 às 07:00", Textos.atualizadoEm(em("2026-12-01T07:00"), hoje));
            Teste.igual("ontem na virada do ano", "Atualizado ontem às 23:59", Textos.atualizadoEm(em("2026-12-31T23:59"), LocalDate.of(2027, 1, 1)));
            Teste.igual("meses atrás", "Atualizado em 28/11 às 07:00", Textos.atualizadoEm(em("2026-11-28T07:00"), hoje));
        });

        Teste.grupo("Textos: nomes");
        Teste.caso("primeiro nome", () -> {
            Teste.igual("dois nomes", "Ana", Textos.primeiroNome("Ana Souza"));
            Teste.igual("espaços em volta", "bruno", Textos.primeiroNome("  bruno "));
            Teste.igual("espaços repetidos", "Maria", Textos.primeiroNome("Maria  da   Silva"));
            Teste.igual("vazio", "", Textos.primeiroNome(""));
            Teste.igual("só espaços", "", Textos.primeiroNome("   "));
            Teste.igual("null", "", Textos.primeiroNome(null));
        });
        Teste.caso("iniciais do avatar sem foto", () -> {
            Teste.igual("primeiro e último", "AS", Textos.iniciais("Ana Souza", 2));
            Teste.igual("um nome só", "B", Textos.iniciais("bruno", 2));
            Teste.igual("o do meio não conta", "AS", Textos.iniciais("Ana Maria de Souza", 2));
            Teste.igual("acento em maiúscula", "É", Textos.iniciais("éva", 2));
            Teste.igual("acentos nos dois", "ÂÜ", Textos.iniciais("ângelo ünal", 2));
            Teste.igual("espaços em volta", "AS", Textos.iniciais("  ana   souza  ", 2));
            Teste.igual("só a primeira, para o avatar pequeno", "A", Textos.iniciais("Ana Souza", 1));
            Teste.igual("vazio", "?", Textos.iniciais("", 2));
            Teste.igual("só espaços", "?", Textos.iniciais("   ", 2));
            Teste.igual("null", "?", Textos.iniciais(null, 2));
            Teste.igual("um caractere fora do plano básico não é partido ao meio", Apoio.SORRISO + "J", Textos.iniciais(Apoio.SORRISO + " Joe", 2));
        });
    }
}
