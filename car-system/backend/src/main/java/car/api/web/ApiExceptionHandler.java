package car.api.web;

import car.domain.error.AccessDeniedException;
import car.domain.error.BusinessRuleException;
import car.domain.error.DomainValidationException;
import car.domain.error.FieldError;
import car.domain.error.NotFoundException;
import car.domain.error.VersionConflictException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.io.IOException;
import java.net.URI;
import java.util.List;

/**
 * แปลงข้อผิดพลาดทั้งหมดเป็น RFC 9457 ProblemDetail ที่มีรูปแบบคงที่.
 * <ul>
 *     <li>400 ข้อมูลไม่ถูกต้อง → {@code errors: [{field, message}]}</li>
 *     <li>404 ไม่พบข้อมูล</li>
 *     <li>409 เวอร์ชันชนกัน → {@code currentVersion}</li>
 *     <li>422 ผิดกฎธุรกิจ → {@code blockers: [...]}, {@code warnings: [...]}</li>
 *     <li>500 ข้อความทั่วไป ไม่เปิดเผยรายละเอียดภายใน</li>
 * </ul>
 */
@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
public class ApiExceptionHandler {

    private static final Logger LOG = LoggerFactory.getLogger(ApiExceptionHandler.class);
    private static final String TYPE_BASE = "https://car-system.local/problems/";

    /**
     * ข้อมูลนำเข้าไม่ผ่านการตรวจของ domain.
     *
     * @param ex      ข้อยกเว้น
     * @param request คำขอ
     * @return ProblemDetail 400
     */
    @ExceptionHandler(DomainValidationException.class)
    public ProblemDetail handleDomainValidation(DomainValidationException ex, HttpServletRequest request) {
        // Step 1: สร้าง problem พร้อมรายการฟิลด์ที่ผิด
        ProblemDetail pd = problem(HttpStatus.BAD_REQUEST, "validation", "ข้อมูลไม่ถูกต้อง",
                "กรุณาตรวจสอบข้อมูลที่ระบุ", request);
        pd.setProperty("errors", ex.errors());
        return pd;
    }

    /**
     * ข้อมูลนำเข้าไม่ผ่าน Bean Validation ของ DTO.
     *
     * @param ex      ข้อยกเว้น
     * @param request คำขอ
     * @return ProblemDetail 400
     */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ProblemDetail handleBeanValidation(MethodArgumentNotValidException ex, HttpServletRequest request) {
        // Step 1: แปลง field error ของ Spring เป็นรูปแบบเดียวกับ domain
        List<FieldError> errors = ex.getBindingResult().getFieldErrors().stream()
                .map(e -> new FieldError(e.getField(), e.getDefaultMessage()))
                .toList();
        ProblemDetail pd = problem(HttpStatus.BAD_REQUEST, "validation", "ข้อมูลไม่ถูกต้อง",
                "กรุณาตรวจสอบข้อมูลที่ระบุ", request);
        pd.setProperty("errors", errors);
        return pd;
    }

    /**
     * พารามิเตอร์ของเมธอดไม่ผ่าน method validation (Spring 6.1+).
     *
     * @param ex      ข้อยกเว้น
     * @param request คำขอ
     * @return ProblemDetail 400
     */
    @ExceptionHandler(HandlerMethodValidationException.class)
    public ProblemDetail handleMethodValidation(HandlerMethodValidationException ex, HttpServletRequest request) {
        // Step 1: รวมข้อความผิดพลาดของแต่ละพารามิเตอร์
        List<FieldError> errors = ex.getParameterValidationResults().stream()
                .flatMap(r -> r.getResolvableErrors().stream()
                        .map(e -> new FieldError(r.getMethodParameter().getParameterName() == null ? "param"
                                : r.getMethodParameter().getParameterName(), e.getDefaultMessage())))
                .toList();
        ProblemDetail pd = problem(HttpStatus.BAD_REQUEST, "validation", "ข้อมูลไม่ถูกต้อง",
                "กรุณาตรวจสอบข้อมูลที่ระบุ", request);
        pd.setProperty("errors", errors);
        return pd;
    }

    /**
     * พารามิเตอร์ไม่ผ่าน constraint (เช่น @Min บน query param).
     *
     * @param ex      ข้อยกเว้น
     * @param request คำขอ
     * @return ProblemDetail 400
     */
    @ExceptionHandler(ConstraintViolationException.class)
    public ProblemDetail handleConstraint(ConstraintViolationException ex, HttpServletRequest request) {
        // Step 1: แปลง violation เป็น field error
        List<FieldError> errors = ex.getConstraintViolations().stream()
                .map(v -> new FieldError(lastNode(v.getPropertyPath().toString()), v.getMessage()))
                .toList();
        ProblemDetail pd = problem(HttpStatus.BAD_REQUEST, "validation", "ข้อมูลไม่ถูกต้อง",
                "กรุณาตรวจสอบข้อมูลที่ระบุ", request);
        pd.setProperty("errors", errors);
        return pd;
    }

    /**
     * รูปแบบคำขอผิด: JSON อ่านไม่ได้ ชนิดพารามิเตอร์ผิด หรือขาดพารามิเตอร์.
     *
     * @param ex      ข้อยกเว้น
     * @param request คำขอ
     * @return ProblemDetail 400
     */
    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class})
    public ProblemDetail handleMalformed(Exception ex, HttpServletRequest request) {
        // Step 1: บันทึกสาเหตุไว้ฝั่ง server (ระดับ debug) เพื่อช่วยตรวจปัญหา
        LOG.debug("Malformed request on {}: {}", request.getRequestURI(), ex.getMessage());
        // Step 2: ระบุชื่อพารามิเตอร์ถ้าทราบ โดยไม่เปิดเผยข้อความภายในของ parser
        String field = switch (ex) {
            case MethodArgumentTypeMismatchException m -> m.getName();
            case MissingServletRequestParameterException m -> m.getParameterName();
            default -> "body";
        };
        ProblemDetail pd = problem(HttpStatus.BAD_REQUEST, "malformed", "รูปแบบคำขอไม่ถูกต้อง",
                "ไม่สามารถอ่านข้อมูลที่ส่งมาได้ กรุณาตรวจสอบรูปแบบ JSON และชนิดข้อมูล", request);
        pd.setProperty("errors", List.of(new FieldError(field, "รูปแบบหรือชนิดข้อมูลไม่ถูกต้อง")));
        return pd;
    }

    /**
     * ไฟล์อัปโหลดใหญ่เกินกำหนด.
     *
     * @param ex      ข้อยกเว้น
     * @param request คำขอ
     * @return ProblemDetail 400
     */
    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ProblemDetail handleTooLarge(MaxUploadSizeExceededException ex, HttpServletRequest request) {
        // Step 1: แจ้งขนาดเกิน
        ProblemDetail pd = problem(HttpStatus.BAD_REQUEST, "validation", "ไฟล์ใหญ่เกินไป",
                "ไฟล์ต้องมีขนาดไม่เกิน 100 KB", request);
        pd.setProperty("errors", List.of(new FieldError("file", "ไฟล์ต้องมีขนาดไม่เกิน 100 KB")));
        return pd;
    }

    /**
     * ไม่มีสิทธิ์ (ระดับองค์กร/โครงการ).
     *
     * @param ex      ข้อยกเว้น
     * @param request คำขอ
     * @return ProblemDetail 403
     */
    @ExceptionHandler(AccessDeniedException.class)
    public ProblemDetail handleAccessDenied(AccessDeniedException ex, HttpServletRequest request) {
        // Step 1: ข้อความจาก domain เป็นภาษาไทยและไม่เปิดเผยข้อมูลภายใน
        return problem(HttpStatus.FORBIDDEN, "forbidden", "ไม่มีสิทธิ์", ex.getMessage(), request);
    }

    /**
     * ไม่พบข้อมูล.
     *
     * @param ex      ข้อยกเว้น
     * @param request คำขอ
     * @return ProblemDetail 404
     */
    @ExceptionHandler(NotFoundException.class)
    public ProblemDetail handleNotFound(NotFoundException ex, HttpServletRequest request) {
        // Step 1: ข้อความจาก domain เป็นภาษาไทยที่ปลอดภัยต่อการแสดง
        return problem(HttpStatus.NOT_FOUND, "not-found", "ไม่พบข้อมูล", ex.getMessage(), request);
    }

    /**
     * ไม่พบเส้นทาง API.
     *
     * @param ex      ข้อยกเว้น
     * @param request คำขอ
     * @return ProblemDetail 404
     */
    @ExceptionHandler(NoResourceFoundException.class)
    public ProblemDetail handleNoResource(NoResourceFoundException ex, HttpServletRequest request) {
        // Step 1: แจ้งว่าไม่พบเส้นทาง
        return problem(HttpStatus.NOT_FOUND, "not-found", "ไม่พบข้อมูล", "ไม่พบเส้นทางที่ร้องขอ", request);
    }

    /**
     * HTTP method หรือ content type ไม่รองรับ.
     *
     * @param ex      ข้อยกเว้น
     * @param request คำขอ
     * @return ProblemDetail 405/415
     */
    @ExceptionHandler({HttpRequestMethodNotSupportedException.class, HttpMediaTypeNotSupportedException.class})
    public ProblemDetail handleUnsupported(Exception ex, HttpServletRequest request) {
        // Step 1: เลือกสถานะตามชนิดข้อยกเว้น
        HttpStatus status = ex instanceof HttpRequestMethodNotSupportedException
                ? HttpStatus.METHOD_NOT_ALLOWED : HttpStatus.UNSUPPORTED_MEDIA_TYPE;
        return problem(status, "unsupported", "ไม่รองรับคำขอนี้", "รูปแบบคำขอไม่รองรับ", request);
    }

    /**
     * เวอร์ชันข้อมูลไม่ตรง (มีคนแก้ไขก่อน).
     *
     * @param ex      ข้อยกเว้น
     * @param request คำขอ
     * @return ProblemDetail 409
     */
    @ExceptionHandler(VersionConflictException.class)
    public ProblemDetail handleConflict(VersionConflictException ex, HttpServletRequest request) {
        // Step 1: แนบเวอร์ชันปัจจุบันให้ client โหลดใหม่
        ProblemDetail pd = problem(HttpStatus.CONFLICT, "version-conflict", "ข้อมูลถูกแก้ไขโดยผู้อื่น",
                "ข้อมูลนี้ถูกแก้ไขหลังจากที่คุณเปิดอ่าน กรุณาโหลดข้อมูลล่าสุดแล้วลองอีกครั้ง", request);
        pd.setProperty("currentVersion", ex.currentVersion());
        return pd;
    }

    /**
     * ผิดกฎธุรกิจ (Rules Engine ปฏิเสธ).
     *
     * @param ex      ข้อยกเว้น
     * @param request คำขอ
     * @return ProblemDetail 422
     */
    @ExceptionHandler(BusinessRuleException.class)
    public ProblemDetail handleRule(BusinessRuleException ex, HttpServletRequest request) {
        // Step 1: แนบ blockers/warnings เป็นภาษาไทยจาก Rules Engine
        ProblemDetail pd = problem(HttpStatus.UNPROCESSABLE_CONTENT, "business-rule", "ไม่สามารถดำเนินการได้",
                String.join(" / ", ex.blockers()), request);
        pd.setProperty("blockers", ex.blockers());
        pd.setProperty("warnings", ex.warnings());
        return pd;
    }

    /**
     * ข้อผิดพลาดอื่นที่ไม่คาดคิด: บันทึก log แต่ตอบข้อความทั่วไป.
     *
     * @param ex      ข้อยกเว้น
     * @param request คำขอ
     * @return ProblemDetail 500
     */
    @ExceptionHandler(Exception.class)
    public ProblemDetail handleUnexpected(Exception ex, HttpServletRequest request) {
        // Step 1: บันทึกรายละเอียดฝั่ง server เท่านั้น
        if (isClientDisconnected(ex)) {
            LOG.debug("Client disconnected while writing {} {}", request.getMethod(), request.getRequestURI());
            return null;
        }
        LOG.error("Unexpected error on {} {}", request.getMethod(), request.getRequestURI(), ex);
        // Step 2: ตอบข้อความทั่วไป
        return problem(HttpStatus.INTERNAL_SERVER_ERROR, "internal", "เกิดข้อผิดพลาดภายในระบบ",
                "เกิดข้อผิดพลาดที่ไม่คาดคิด กรุณาลองใหม่อีกครั้ง", request);
    }

    /**
     * สร้าง ProblemDetail ตามรูปแบบมาตรฐานของระบบ.
     *
     * @param status  สถานะ HTTP
     * @param code    รหัสสั้นของปัญหา
     * @param title   หัวข้อ
     * @param detail  รายละเอียด
     * @param request คำขอ
     * @return ProblemDetail
     */
    private static boolean isClientDisconnected(Throwable ex) {
        for (Throwable cause = ex; cause != null && cause.getCause() != cause; cause = cause.getCause()) {
            String className = cause.getClass().getSimpleName();
            if (className.equals("ClientAbortException") || className.equals("AsyncRequestNotUsableException")) {
                return true;
            }
            if (cause instanceof IOException && cause.getMessage() != null) {
                String message = cause.getMessage().toLowerCase(java.util.Locale.ROOT);
                if (message.contains("connection was aborted") || message.contains("connection reset")
                        || message.contains("broken pipe")) {
                    return true;
                }
            }
        }
        return false;
    }

    private static ProblemDetail problem(HttpStatus status, String code, String title, String detail,
                                         HttpServletRequest request) {
        // Step 1: กำหนดฟิลด์มาตรฐาน RFC 9457
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(status, detail);
        pd.setType(URI.create(TYPE_BASE + code));
        pd.setTitle(title);
        pd.setInstance(URI.create(request.getRequestURI()));
        // Step 2: เพิ่มรหัสสั้นให้ frontend แยกชนิดได้ง่าย
        pd.setProperty("code", code);
        return pd;
    }

    /**
     * ส่วนสุดท้ายของ property path (เช่น "list.size" → "size").
     *
     * @param path property path
     * @return ชื่อฟิลด์
     */
    private static String lastNode(String path) {
        // Step 1: ตัดเอาหลังจุดสุดท้าย
        int i = path.lastIndexOf('.');
        return i < 0 ? path : path.substring(i + 1);
    }
}
