package br.com.angelo.sobreavisado.nucleo;

import java.time.LocalTime;
import java.util.Base64;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Escala.java: o documento da escala, do jeito que o widget o lê.
 *
 * O formato é o de docs/PLANO.md §3 e de app/js/dominio/escala.js (a
 * referência): { formato, pessoas, dias, ajustes, modelo }. O widget só LÊ, e
 * só precisa de três coisas dele: os dias (quem está em cada um), as pessoas
 * (nome, telefone, foto) e os ajustes (hora da passagem, primeiro dia da
 * semana). Não há normalização completa como a do PWA: as leituras abaixo
 * tratam o que estiver fora do formato como ausente, e nunca lançam exceção.
 *
 * UM FORMATO MAIS NOVO É RECUSADO
 * -------------------------------
 * Como no PWA: um `formato` maior que o deste app significa que há campos que
 * ele não conhece. O widget não mostraria errado; ele para, não grava a cópia
 * e diz "Atualize o app do widget." (ErroDeEscala com formatoNovo).
 *
 * ESCOLHAS QUE O PWA NÃO FAZ
 * --------------------------
 * - Um JSON que não é objeto (lista, texto, número) é recusado como ilegível.
 *   O PWA o trataria como escala vazia; o widget não pode trocar a última
 *   escala boa por "nada" por causa de um arquivo estranho.
 * - O nome é só aparado (trim); o corte em 40 letras é do PWA, que grava.
 */
public final class Escala {

    /** A versão do formato que este app lê. */
    public static final int FORMATO = 1;

    /** Hora da passagem e primeiro dia da semana quando o documento não os traz (AJUSTES_PADRAO do PWA). */
    public static final String HORA_PADRAO = "08:00";
    public static final int PRIMEIRO_DIA_PADRAO = 1;

    /** O nome de quem o documento não conhece (nomeDe do PWA). */
    public static final String PESSOA_DESCONHECIDA = "Pessoa desconhecida";

    /** Tamanho máximo da foto em data: (LIMITE_DA_FOTO do PWA). */
    private static final int LIMITE_DA_FOTO = 200_000;
    private static final int LIMITE_DO_TELEFONE = 15;
    private static final Pattern HORA = Pattern.compile("([01]\\d|2[0-3]):([0-5]\\d)");
    private static final Pattern FOTO = Pattern.compile("data:image/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*");

    /** A escala não pôde ser usada; `formatoNovo` diz se é por vir de um app mais novo. */
    public static final class ErroDeEscala extends Exception {
        private static final long serialVersionUID = 1L;

        public final boolean formatoNovo;

        public ErroDeEscala(String mensagem, boolean formatoNovo) {
            super(mensagem);
            this.formatoNovo = formatoNovo;
        }
    }

    /** Os ajustes em vigor. */
    public static final class Ajustes {
        public final LocalTime horaPassagem;
        /** 1 = a semana começa na segunda; 0 = no domingo. */
        public final int primeiroDia;

        Ajustes(LocalTime horaPassagem, int primeiroDia) {
            this.horaPassagem = horaPassagem;
            this.primeiroDia = primeiroDia;
        }
    }

    /** Uma pessoa da escala, pronta para a tela. */
    public static final class Pessoa {
        public final String id;
        public final String nome;
        /** Só dígitos, com o código do país; vazio se não há. */
        public final String telefone;
        /** A foto como data: URL, ou null se não há uma foto válida. */
        public final String foto;

        Pessoa(String id, String nome, String telefone, String foto) {
            this.id = id;
            this.nome = nome;
            this.telefone = telefone;
            this.foto = foto;
        }
    }

    private Escala() {
    }

    /**
     * Lê o texto de uma escala já decifrada.
     *
     * @return o documento (objeto JSON)
     * @throws ErroDeEscala se não for JSON, se não for um objeto ou se for de um formato mais novo
     */
    public static Map<String, Object> ler(String texto) throws ErroDeEscala {
        Map<String, Object> documento;
        try {
            documento = Json.objeto(Json.ler(texto));
        } catch (Json.ErroDeJson e) {
            throw ilegivel();
        }
        if (documento == null) {
            throw ilegivel();
        }
        // Sem `formato`, ou com um valor que não é inteiro, vale o formato atual (como o PWA).
        Long formato = Json.inteiro(documento.get("formato"));
        if (formato != null && formato > FORMATO) {
            throw new ErroDeEscala(
                    "A escala foi gravada por uma versão mais nova do app. Atualize o app do widget.", true);
        }
        return documento;
    }

    /** A hora "HH:MM" como LocalTime, ou null se não for uma hora de 00:00 a 23:59 (ehHora do PWA). */
    public static LocalTime hora(String texto) {
        if (texto == null) {
            return null;
        }
        Matcher partes = HORA.matcher(texto);
        return partes.matches()
                ? LocalTime.of(Integer.parseInt(partes.group(1)), Integer.parseInt(partes.group(2)))
                : null;
    }

    /** Os ajustes do documento; sem eles, ou com eles fora do formato, o padrão (ajustesDe do PWA). */
    public static Ajustes ajustes(Map<String, Object> documento) {
        Map<String, Object> ajustes = documento == null ? null : Json.objeto(documento.get("ajustes"));
        if (ajustes != null) {
            LocalTime hora = hora(Json.texto(ajustes.get("horaPassagem")));
            Long primeiroDia = Json.inteiro(ajustes.get("primeiroDia"));
            if (hora != null && primeiroDia != null && (primeiroDia == 0 || primeiroDia == 1)) {
                return new Ajustes(hora, primeiroDia.intValue());
            }
        }
        return new Ajustes(hora(HORA_PADRAO), PRIMEIRO_DIA_PADRAO);
    }

    /**
     * Os dados de uma pessoa. Quem já saiu da escala continua no documento, com o
     * nome, para os dias passados: o widget a mostra mesmo assim.
     *
     * @param id o id do dia (Plantao.pessoaDoDia); null devolve null
     * @return a pessoa; um id que o documento não conhece vira "Pessoa desconhecida"
     */
    public static Pessoa pessoa(Map<String, Object> documento, String id) {
        if (id == null) {
            return null;
        }
        Map<String, Object> pessoas = documento == null ? null : Json.objeto(documento.get("pessoas"));
        Map<String, Object> bruta = pessoas == null ? null : Json.objeto(pessoas.get(id));
        String nome = bruta == null ? null : Json.texto(bruta.get("nome"));
        nome = nome == null ? "" : nome.trim();
        String telefone = bruta == null ? null : Json.texto(bruta.get("telefone"));
        telefone = telefone == null ? "" : telefone.replaceAll("[^0-9]", "");
        if (telefone.length() > LIMITE_DO_TELEFONE) {
            telefone = telefone.substring(0, LIMITE_DO_TELEFONE);
        }
        String foto = bruta == null ? null : Json.texto(bruta.get("foto"));
        return new Pessoa(id, nome.isEmpty() ? PESSOA_DESCONHECIDA : nome, telefone, fotoValida(foto) ? foto : null);
    }

    /**
     * Os bytes da imagem de uma foto em data: URL (jpeg, png ou webp em base64).
     *
     * @return os bytes, ou null se a foto não existe, está fora do formato ou passa do limite
     */
    public static byte[] fotoEmBytes(String foto) {
        if (!fotoValida(foto)) {
            return null;
        }
        try {
            return Base64.getDecoder().decode(foto.substring(foto.indexOf(',') + 1));
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static boolean fotoValida(String foto) {
        return foto != null && foto.length() <= LIMITE_DA_FOTO && FOTO.matcher(foto).matches();
    }

    private static ErroDeEscala ilegivel() {
        return new ErroDeEscala("A escala abriu, mas o conteúdo não é legível. Avise quem cuida da escala.", false);
    }
}
