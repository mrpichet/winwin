package car;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/**
 * ตรวจทิศทางการพึ่งพาระหว่างชั้น (แทนการแยก Maven module เดิม) โดยสแกน import ในซอร์สโค้ด
 * จึงไม่ต้องเพิ่ม dependency ใด ๆ.
 *
 * <ul>
 *   <li>{@code car.domain} ต้องเป็น Java ล้วน: ห้าม import Spring, Jackson, application, infrastructure หรือ api</li>
 *   <li>{@code car.application} ห้าม import Spring, infrastructure หรือ api</li>
 *   <li>{@code car.infrastructure} ห้าม import api</li>
 * </ul>
 */
class ArchitectureTest {

    private static final Path MAIN = Path.of("src/main/java/car");

    @Test
    void domainIsPureJava() throws IOException {
        assertNoImports("domain", List.of("org.springframework", "tools.jackson", "jakarta.",
                "car.application", "car.infrastructure", "car.api"));
    }

    @Test
    void applicationDoesNotDependOnFrameworkOrOuterLayers() throws IOException {
        assertNoImports("application", List.of("org.springframework", "car.infrastructure", "car.api"));
    }

    @Test
    void infrastructureDoesNotDependOnApi() throws IOException {
        assertNoImports("infrastructure", List.of("car.api"));
    }

    /**
     * ตรวจว่าไม่มีไฟล์ใดในชั้นที่กำหนด import แพ็กเกจต้องห้าม.
     *
     * @param layer     ชื่อแพ็กเกจย่อยใต้ {@code car}
     * @param forbidden prefix ของแพ็กเกจที่ห้าม import
     */
    private static void assertNoImports(String layer, List<String> forbidden) throws IOException {
        // Step 1: รวบรวมไฟล์ .java ทั้งหมดในชั้นนั้น
        try (Stream<Path> files = Files.walk(MAIN.resolve(layer))) {
            List<String> violations = files.filter(p -> p.toString().endsWith(".java"))
                    .flatMap(ArchitectureTest::importsOf)
                    // Step 2: เก็บเฉพาะ import ที่ขึ้นต้นด้วย prefix ต้องห้าม
                    .filter(line -> forbidden.stream().anyMatch(f -> line.imported().startsWith(f)))
                    .map(Object::toString)
                    .toList();
            // Step 3: ต้องไม่พบการละเมิด
            assertTrue(violations.isEmpty(), "Layer '" + layer + "' has forbidden imports: " + violations);
        }
    }

    private record ImportLine(Path file, String imported) {
        @Override
        public String toString() {
            return file.getFileName() + " -> " + imported;
        }
    }

    private static Stream<ImportLine> importsOf(Path file) {
        try {
            return Files.readAllLines(file).stream()
                    .map(String::strip)
                    .filter(l -> l.startsWith("import "))
                    .map(l -> l.replaceFirst("^import\\s+(static\\s+)?", "").replace(";", ""))
                    .map(i -> new ImportLine(file, i));
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
