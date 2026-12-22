package car.api.config;

import car.application.flow.CarFlowService;
import car.application.flow.FlowWorkspaceService;
import car.application.flow.ProblemImportService;
import car.application.port.CurrentUserService;
import car.domain.flow.rootcause.RootCauseGenerator;
import car.domain.flow.rootcause.RuleBasedRootCauseGenerator;
import car.infrastructure.llm.LlmRootCauseGenerator;
import car.infrastructure.llm.LlmSettings;
import car.infrastructure.llm.JdkHttpLlmTransport;
import car.infrastructure.llm.LlmTransport;
import car.infrastructure.store.JpaBusinessRepository;
import car.infrastructure.store.JpaFlowRepository;
import car.infrastructure.store.JpaFlowWorkspaceRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;

import java.net.http.HttpClient;
import java.time.Clock;
import java.time.Duration;
import java.util.logging.Logger;

/**
 * ประกอบ CAR Flow: service และตัวสร้างสาเหตุราก (RuleBased เสมอ, LLM เมื่อเปิดใช้และมี transport).
 */
@Configuration
public class FlowConfig {

    private static final Logger LOG = Logger.getLogger(FlowConfig.class.getName());

    /**
     * ตัวสร้างสาเหตุแบบกฎ (ค่าเริ่มต้น).
     *
     * @return RuleBasedRootCauseGenerator
     */
    @Bean
    public RuleBasedRootCauseGenerator ruleBasedRootCauseGenerator() {
        return new RuleBasedRootCauseGenerator();
    }

    /**
     * Use case ของ CAR Flow.
     *
     * @param repo        repository (เก็บทั้ง flow ทะเบียนปัญหา CAR เดิม การตั้งค่า และ audit)
     * @param currentUser ผู้กระทำ
     * @param rule        ตัวสร้างแบบกฎ
     * @param transport   ช่องทางเรียก LLM (ถ้ามี bean)
     * @param props       การตั้งค่า
     * @param clock       นาฬิกา
     * @return CarFlowService
     */
    /**
     * ช่องทางเรียก Claude ด้วย JDK HttpClient — สร้างเฉพาะเมื่อเปิด {@code car.root-cause.llm.enabled=true}
     * และมี API key ใน environment {@code ANTHROPIC_API_KEY} (ไม่อ่านจากไฟล์ตั้งค่าเพื่อไม่ให้ key ถูก commit).
     *
     * @param props การตั้งค่า
     * @return transport หรือ null เมื่อไม่มี API key (ระบบใช้ตัวสร้างแบบกฎแทน)
     */
    @Bean
    @ConditionalOnExpression("${car.root-cause.llm.enabled:false}")
    public LlmTransport llmTransport(CarProperties props) {
        // Step 1: ไม่มี key → ไม่สร้าง (ใช้กฎแทน)
        String key = System.getenv("ANTHROPIC_API_KEY");
        if (key == null || key.isBlank()) {
            LOG.warning("car.root-cause.llm.enabled=true but ANTHROPIC_API_KEY is not set; using rule-based generator");
            return null;
        }
        // Step 2: HttpClient ที่มี connect timeout เดียวกับคำขอ
        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(props.rootCause().llm().timeoutSeconds())).build();
        return new JdkHttpLlmTransport(client, JdkHttpLlmTransport.DEFAULT_ENDPOINT, key);
    }

    @Bean
    public CarFlowService carFlowService(JpaBusinessRepository repo, JpaFlowRepository flows,
                                         CurrentUserService currentUser,
                                         RuleBasedRootCauseGenerator rule, ObjectProvider<LlmTransport> transport,
                                         CarProperties props, Clock clock) {
        // Step 1: เปิด LLM เฉพาะเมื่อ config เปิดและมี transport
        CarProperties.Llm llm = props.rootCause().llm();
        RootCauseGenerator llmGenerator = null;
        LlmTransport t = transport.getIfAvailable();
        if (llm.enabled() && t != null) {
            llmGenerator = new LlmRootCauseGenerator(t, new LlmSettings(llm.model(),
                    Duration.ofSeconds(llm.timeoutSeconds()), llm.maxRetries(), llm.sendProblemDetails(), 4000));
        } else if (llm.enabled()) {
            LOG.warning("car.root-cause.llm.enabled=true but no LlmTransport is configured; using rule-based generator");
        }
        // Step 2: ประกอบ service
        return new CarFlowService(flows, repo, repo, repo, repo, currentUser, rule, llmGenerator, clock);
    }

    @Bean
    public FlowWorkspaceService flowWorkspaceService(JpaFlowRepository flows, JpaFlowWorkspaceRepository workspaces) {
        return new FlowWorkspaceService(flows, workspaces);
    }

    @Bean
    public ProblemImportService problemImportService(CarFlowService flows, JpaBusinessRepository repo) {
        return new ProblemImportService(flows, repo);
    }
}
