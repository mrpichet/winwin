package com.example.car.api.web;

import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

import java.io.IOException;

/**
 * ให้บริการ SPA ที่ build แล้ว (classpath:/static) พร้อม fallback ไป index.html สำหรับเส้นทางของ React Router.
 * <p>ไม่ fallback เส้นทาง /api/** และ /actuator/** เพื่อให้ API ที่ไม่พบตอบ 404 ProblemDetail ตามจริง.</p>
 */
@Configuration
public class SpaWebConfig implements WebMvcConfigurer {

    /**
     * ลงทะเบียน resource handler ของไฟล์ static.
     *
     * @param registry registry ของ Spring MVC
     */
    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        // Step 1: ให้บริการทุกเส้นทางจาก classpath:/static/
        // Step 2: ใช้ resolver ที่ fallback ไป index.html เมื่อไม่พบไฟล์
        registry.addResourceHandler("/**")
                .addResourceLocations("classpath:/static/")
                .resourceChain(true)
                .addResolver(new SpaFallbackResolver());
    }

    /**
     * Resolver ที่คืน index.html เมื่อไม่พบไฟล์ (ยกเว้น API และไฟล์ที่มีนามสกุล).
     */
    static final class SpaFallbackResolver extends PathResourceResolver {

        /**
         * หา resource ตาม path หรือ fallback ไป index.html.
         *
         * @param resourcePath path ที่ร้องขอ (ไม่มี / นำหน้า)
         * @param location     ตำแหน่งฐาน
         * @return resource หรือ null
         * @throws IOException เมื่ออ่านไม่ได้
         */
        @Override
        protected Resource getResource(String resourcePath, Resource location) throws IOException {
            // Step 1: ถ้าพบไฟล์จริงให้ส่งไฟล์นั้น
            Resource requested = location.createRelative(resourcePath);
            if (requested.exists() && requested.isReadable()) {
                return requested;
            }
            // Step 2: ไม่ fallback สำหรับ API/actuator และไฟล์ที่มีนามสกุล (ให้เป็น 404)
            if (!isSpaRoute(resourcePath)) {
                return null;
            }
            // Step 3: fallback ไป index.html ถ้ามี (กรณี build frontend แล้ว)
            Resource index = new ClassPathResource("/static/index.html");
            return index.exists() ? index : null;
        }

        /**
         * ตรวจว่าเป็นเส้นทางของ SPA หรือไม่.
         *
         * @param path path ที่ร้องขอ
         * @return true ถ้าควร fallback ไป index.html
         */
        static boolean isSpaRoute(String path) {
            // Step 1: ตัดเส้นทาง API และ actuator ออก
            if (path.startsWith("api/") || path.equals("api") || path.startsWith("actuator")) {
                return false;
            }
            // Step 2: ไฟล์ที่มีนามสกุล (เช่น .js .css .png) ไม่ fallback
            String last = path.substring(path.lastIndexOf('/') + 1);
            return !last.contains(".");
        }
    }
}
