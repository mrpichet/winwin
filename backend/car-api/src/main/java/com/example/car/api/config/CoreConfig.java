package com.example.car.api.config;

import com.example.car.application.port.CurrentUserService;
import com.example.car.application.query.CarQueryService;
import com.example.car.application.query.ReportService;
import com.example.car.application.service.AnalysisMethodService;
import com.example.car.application.service.CarWorkflowService;
import com.example.car.application.service.SettingsService;
import com.example.car.domain.calc.StatisticsService;
import com.example.car.infrastructure.seed.SeedData;
import com.example.car.infrastructure.stats.CommonsMathStatisticsService;
import com.example.car.infrastructure.store.InMemoryCarRepository;
import com.example.car.infrastructure.store.JsonMappers;
import com.example.car.infrastructure.store.SnapshotFile;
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

    /**
     * นาฬิกาของระบบในโซนเวลาธุรกิจ.
     *
     * @param props ค่าตั้งระบบ
     * @return Clock
     */
    @Bean
    public Clock clock(CarProperties props) {
        // Step 1: ใช้โซนเวลาที่ตั้งค่า (ค่าเริ่มต้น Asia/Bangkok) เพื่อให้ "วันนี้" ตรงกับผู้ใช้
        return Clock.system(ZoneId.of(props.timezone()));
    }

    /**
     * ไฟล์ snapshot พร้อมนโยบาย backup.
     *
     * @param props ค่าตั้งระบบ
     * @param clock นาฬิกา
     * @return SnapshotFile
     */
    @Bean
    public SnapshotFile snapshotFile(CarProperties props, Clock clock) {
        // Step 1: แปลง path เป็นแบบ absolute และกำหนดจำนวน backup
        return new SnapshotFile(Path.of(props.data().file()).toAbsolutePath(), props.data().backupCount(),
                JsonMappers.snapshotMapper(), clock);
    }

    /**
     * ที่เก็บข้อมูลในหน่วยความจำ (ใช้เป็นทั้ง CarRepository, SettingsRepository, AuditLogRepository, DataAdminPort).
     *
     * @param file  ไฟล์ snapshot
     * @param clock นาฬิกา
     * @return repository
     */
    @Bean
    public InMemoryCarRepository inMemoryCarRepository(SnapshotFile file, Clock clock) {
        // Step 1: โหลดไฟล์เดิม (พร้อม migrate) หรือใช้ seed ถ้ายังไม่มีไฟล์
        return new InMemoryCarRepository(file, JsonMappers.snapshotMapper(), new SeedData(clock), clock);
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
    public SettingsService settingsService(InMemoryCarRepository repo, CurrentUserService currentUser, Clock clock) {
        // Step 1: ส่ง repository ตัวเดียวกันในบทบาท port ต่าง ๆ
        return new SettingsService(repo, repo, currentUser, repo, clock);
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
    public CarWorkflowService carWorkflowService(InMemoryCarRepository repo, CurrentUserService currentUser,
                                                 Clock clock) {
        // Step 1: ประกอบ service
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
    public CarQueryService carQueryService(InMemoryCarRepository repo, CurrentUserService currentUser,
                                           AnalysisMethodService analysis, Clock clock) {
        // Step 1: ประกอบ service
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
