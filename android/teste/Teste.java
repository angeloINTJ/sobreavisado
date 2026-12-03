import java.util.Arrays;
import java.util.Objects;

/**
 * Teste.java: o mínimo de um executor de testes, sem JUnit.
 *
 * Conta verificações e falhas, imprime só o que falhou (e um resumo por
 * grupo), e Testes.main sai com código 1 se houver falha. Um teste que lança
 * exceção sem querer conta como falha, com a exceção à vista: um erro de
 * leitura dos vetores nunca passa por teste verde.
 */
final class Teste {

    /** O corpo de um caso: pode lançar qualquer coisa, que vira uma falha. */
    interface Corpo {
        void executar() throws Exception;
    }

    private static int verificacoes;
    private static int falhas;
    private static int pulados;
    private static int verificacoesDoGrupo;
    private static int falhasDoGrupo;
    private static boolean grupoAberto;

    private Teste() {
    }

    /** Abre um grupo de testes; fecha o anterior com a contagem dele. */
    static void grupo(String nome) {
        fecharGrupo();
        System.out.println("== " + nome);
        grupoAberto = true;
    }

    /** Roda um caso; uma exceção inesperada conta como falha. */
    static void caso(String rotulo, Corpo corpo) {
        try {
            corpo.executar();
        } catch (Throwable erro) {
            verificacoes++;
            verificacoesDoGrupo++;
            registrarFalha(rotulo, "exceção inesperada " + erro);
        }
    }

    /** Registra uma falha direto, para o que não cabe numa comparação (um arquivo que não pôde ser lido). */
    static void falha(String rotulo, String detalhe) {
        verificacoes++;
        verificacoesDoGrupo++;
        registrarFalha(rotulo, detalhe);
    }

    static void verdadeiro(String rotulo, boolean condicao) {
        verificacoes++;
        verificacoesDoGrupo++;
        if (!condicao) {
            registrarFalha(rotulo, "esperava verdadeiro");
        }
    }

    /** Compara com equals (listas e mapas por conteúdo; byte[] por bytes). */
    static void igual(String rotulo, Object esperado, Object obtido) {
        verificacoes++;
        verificacoesDoGrupo++;
        boolean iguais = esperado instanceof byte[] && obtido instanceof byte[]
                ? Arrays.equals((byte[]) esperado, (byte[]) obtido)
                : Objects.equals(esperado, obtido);
        if (!iguais) {
            registrarFalha(rotulo, "esperado <" + mostrar(esperado) + "> obtido <" + mostrar(obtido) + ">");
        }
    }

    /**
     * Confere que o corpo lança uma exceção do tipo pedido.
     *
     * @return a exceção lançada (para o teste olhar a mensagem), ou null se não lançou o tipo esperado
     */
    static <T extends Throwable> T lanca(String rotulo, Class<T> tipo, Corpo corpo) {
        verificacoes++;
        verificacoesDoGrupo++;
        try {
            corpo.executar();
        } catch (Throwable erro) {
            if (tipo.isInstance(erro)) {
                return tipo.cast(erro);
            }
            registrarFalha(rotulo, "esperava " + tipo.getSimpleName() + " mas veio " + erro);
            return null;
        }
        registrarFalha(rotulo, "esperava " + tipo.getSimpleName() + " mas nada foi lançado");
        return null;
    }

    /** Registra que um grupo não pôde rodar, e por quê. Aparece no resumo; não conta como falha. */
    static void pulado(String grupo, String motivo) {
        fecharGrupo();
        pulados++;
        System.out.println("== " + grupo);
        System.out.println("   PULADO: " + motivo);
    }

    /** Fecha o último grupo, imprime o resumo e devolve o código de saída (0 = tudo certo). */
    static int resumo() {
        fecharGrupo();
        System.out.println();
        System.out.println(verificacoes + " verificações, " + falhas + " falhas, " + pulados + " grupos pulados.");
        return falhas == 0 ? 0 : 1;
    }

    private static void registrarFalha(String rotulo, String detalhe) {
        falhas++;
        falhasDoGrupo++;
        System.out.println("   FALHA [" + rotulo + "]: " + detalhe);
    }

    private static void fecharGrupo() {
        if (grupoAberto) {
            System.out.println("   " + verificacoesDoGrupo + " verificações, " + falhasDoGrupo + " falhas");
        }
        grupoAberto = false;
        verificacoesDoGrupo = 0;
        falhasDoGrupo = 0;
    }

    private static String mostrar(Object valor) {
        if (valor instanceof byte[]) {
            return Arrays.toString((byte[]) valor);
        }
        String texto = String.valueOf(valor);
        return texto.length() > 300 ? texto.substring(0, 300) + "..." : texto;
    }
}
