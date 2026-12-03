package car.api.config;

import car.application.flow.CarFlowService;
import car.application.port.CurrentUserService;
import car.domain.flow.rootcause.RootCauseGenerator;
import car.domain.flow.rootcause.RuleBasedRootCauseGenerator;
import car.infrastructure.llm.LlmRootCauseGenerator;
import car.infrastructure.llm.LlmSettings;
import car.infrastructure.llm.LlmTransport;
import car.infrastructure.store.InMemoryCarRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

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
    @Bean
    public CarFlowService carFlowService(InMemoryCarRepository repo, CurrentUserService currentUser,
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
        return new CarFlowService(repo, repo, repo, repo, repo, currentUser, rule, llmGenerator, clock);
    }
}
