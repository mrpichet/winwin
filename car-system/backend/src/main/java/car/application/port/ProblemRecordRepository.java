package car.application.port;

import car.domain.flow.ProblemRecord;

import java.util.List;

/**
 * ทะเบียนปัญหา (แหล่งข้อมูลของตารางปัญหาในขั้นที่ 2).
 */
public interface ProblemRecordRepository {

    /**
     * บันทึกปัญหาทั้งหมด.
     *
     * @return รายการ
     */
    List<ProblemRecord> findAllProblemRecords();
}
