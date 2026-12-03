import br.com.angelo.sobreavisado.nucleo.Json;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Map;

/**
 * Testes.java: o ponto de entrada dos testes do núcleo do widget (android/testar.sh).
 *
 * Uso: java -cp <classes> Testes <pasta dos vetores>
 *
 * Roda no JVM, sem Android. Os vetores são os arquivos que o JavaScript gera
 * (node tools/gen_vetores.mjs) em tests/vetores/. O que acontece quando um
 * deles falta:
 * - cripto.json, convite.json e leitura.json: FALHA. Sem eles não há prova de
 *   que o Java abre o que o JavaScript cifra, lê o que o JavaScript convida e
 *   lê (ou recusa) o que o JavaScript diz que o widget lê (ou recusa), e um
 *   teste que não pôde olhar não pode passar.
 * - plantao.json: o grupo é PULADO, com a mensagem "vetores de plantão
 *   ausentes", e os demais testes de plantão (escritos à mão) rodam do mesmo
 *   jeito. O pulo aparece no resumo. Se o arquivo existe, mas é de antes do
 *   documentoFormato2, a falha manda gerar de novo.
 * Sai com código 1 se houver qualquer falha.
 */
public final class Testes {

    private Testes() {
    }

    public static void main(String[] args) throws Exception {
        Path vetores = Paths.get(args.length > 0 ? args[0] : "tests/vetores");
        System.out.println("Vetores: " + vetores.toAbsolutePath().normalize()
                + (Files.isDirectory(vetores) ? "" : " (a pasta não existe)"));

        TesteJson.executar();

        Map<String, Object> cripto = obrigatorio(vetores, "cripto.json", "Cripto: vetores do JavaScript");
        if (cripto != null) {
            TesteCripto.executar(cripto);
        }

        Map<String, Object> convite = obrigatorio(vetores, "convite.json", "Convite: vetores do JavaScript");
        if (convite != null) {
            TesteConvite.executar(convite);
        }

        TesteEscala.executar();
        Map<String, Object> leitura = obrigatorio(vetores, "leitura.json", "Escala: vetores de leitura do JavaScript");
        if (leitura != null) {
            TesteEscala.executarVetores(leitura);
        }
        TestePlantao.executar();
        executarVetoresDePlantao(vetores);
        TesteTextos.executar();
        TesteGitHub.executar();
        if (cripto != null) {
            TesteSincronia.executar(cripto);
        } else {
            Teste.pulado("Sincronia", "ela usa a chave e o envelope de cripto.json, que não pôde ser lido");
        }

        System.exit(Teste.resumo());
    }

    /** Lê um arquivo de vetores obrigatório; se faltar ou não for um objeto JSON, registra a falha e devolve null. */
    private static Map<String, Object> obrigatorio(Path pasta, String nome, String grupo) {
        try {
            Object bruto = Apoio.lerVetor(pasta, nome);
            Map<String, Object> lido = Json.objeto(bruto);
            if (lido == null) {
                Teste.grupo(grupo);
                Teste.falha(nome, bruto == null
                        ? "vetores ausentes em " + pasta.resolve(nome) + "; rode: node tools/gen_vetores.mjs"
                        : "o arquivo não é um objeto JSON");
            }
            return lido;
        } catch (Exception erro) {
            Teste.grupo(grupo);
            Teste.falha(nome, "não foi possível ler os vetores: " + erro);
            return null;
        }
    }

    /** Os vetores de plantão: ausentes, o grupo é pulado e dito; ilegíveis, é falha. */
    private static void executarVetoresDePlantao(Path pasta) {
        String grupo = "Plantão: vetores do JavaScript";
        try {
            Object bruto = Apoio.lerVetor(pasta, "plantao.json");
            if (bruto == null) {
                Teste.pulado(grupo, "vetores de plantão ausentes (" + pasta.resolve("plantao.json")
                        + "); rode: node tools/gen_vetores.mjs");
            } else if (Json.objeto(bruto) == null) {
                Teste.grupo(grupo);
                Teste.falha("plantao.json", "o arquivo não é um objeto JSON");
            } else {
                TestePlantao.executarVetores(Json.objeto(bruto));
            }
        } catch (Exception erro) {
            Teste.grupo(grupo);
            Teste.falha("plantao.json", "o arquivo existe, mas não foi possível ler: " + erro);
        }
    }
}
