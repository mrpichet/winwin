package car.api.config;

import car.application.port.CurrentUserService;
import car.application.query.CarQueryService;
import car.application.query.ReportService;
import car.application.service.AnalysisMethodService;
import car.application.service.CarWorkflowService;
import car.application.service.SettingsService;
import car.domain.calc.StatisticsService;
import car.infrastructure.stats.CommonsMathStatisticsService;
import car.infrastructure.store.JsonMappers;
import car.infrastructure.store.JpaBusinessRepository;
import car.infrastructure.store.SnapshotFile;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.nio.file.Path;
import java.time.Clock;
import java.time.ZoneId;

/**
 * ประกอบชั้น domain/application/infrastructure เข้าด้วยกัน (composition root).
 * <p>ชั้น application ไม่รู้จัก Spring — ทุก service ถูกสร้างด้วย constructor ธรรมดาที่นี่
 * เพื่อให้ MCP server ในอนาคตนำไปประกอบใช้ซ้ำได้ทันที.</p>
 */
@Configuration
public class CoreConfig {

    @Bean
    public Clock clock(CarProperties props) {
        return Clock.system(ZoneId.of(props.timezone()));
    }

    @Bean
    public SnapshotFile snapshotFile(CarProperties props, Clock clock) {
        return new SnapshotFile(Path.of(props.data().file()), props.data().backupCount(),
                JsonMappers.snapshotMapper(), clock);
    }

    /**
     * บริการสถิติ (ห่อ Apache Commons Math).
     *
     * @return StatisticsService
     */
    @Bean
    public StatisticsService statisticsService() {
        // Step 1: ใช้ implementation จาก infrastructure
        return new CommonsMathStatisticsService();
    }

    /**
     * บริการการตั้งค่า.
     *
     * @param repo        repository
     * @param currentUser ผู้กระทำ
     * @param clock       นาฬิกา
     * @return SettingsService
     */
    @Bean
    public SettingsService settingsService(JpaBusinessRepository repo, CurrentUserService currentUser,
                                           car.application.port.DataAdminPort dataAdmin, Clock clock) {
        return new SettingsService(repo, repo, currentUser, dataAdmin, clock);
    }

    /**
     * บริการแคตตาล็อกและคำนวณผลวิธีวิเคราะห์.
     *
     * @param stats    บริการสถิติ
     * @param settings บริการการตั้งค่า
     * @return AnalysisMethodService
     */
    @Bean
    public AnalysisMethodService analysisMethodService(StatisticsService stats, SettingsService settings) {
        // Step 1: ประกอบ service
        return new AnalysisMethodService(stats, settings);
    }

    /**
     * จุดเปลี่ยนแปลงข้อมูล CAR จุดเดียว.
     *
     * @param repo        repository
     * @param currentUser ผู้กระทำ
     * @param clock       นาฬิกา
     * @return CarWorkflowService
     */
    @Bean
    public CarWorkflowService carWorkflowService(JpaBusinessRepository repo, CurrentUserService currentUser,
                                                 Clock clock) {
        return new CarWorkflowService(repo, repo, repo, currentUser, clock);
    }

    /**
     * บริการอ่านข้อมูล (query).
     *
     * @param repo        repository
     * @param currentUser ผู้กระทำ
     * @param analysis    บริการวิเคราะห์
     * @param clock       นาฬิกา
     * @return CarQueryService
     */
    @Bean
    public CarQueryService carQueryService(JpaBusinessRepository repo, CurrentUserService currentUser,
                                           AnalysisMethodService analysis, Clock clock) {
        return new CarQueryService(repo, repo, repo, currentUser, analysis, clock);
    }

    /**
     * บริการรายงาน CSV.
     *
     * @param query บริการอ่านข้อมูล
     * @return ReportService
     */
    @Bean
    public ReportService reportService(CarQueryService query) {
        // Step 1: ประกอบ service
        return new ReportService(query);
    }
}
