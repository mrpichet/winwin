package com.example.car.api.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.security.web.header.writers.XXssProtectionHeaderWriter;

/**
 * การตั้งค่าความปลอดภัยของ HTTP.
 * <ul>
 *     <li>ไม่มีการยืนยันตัวตน (permitAll) — ไม่เหมาะกับอินเทอร์เน็ตสาธารณะ</li>
 *     <li>CSRF แบบ cookie-to-header: cookie XSRF-TOKEN → header X-XSRF-TOKEN</li>
 *     <li>CSP เข้มงวด (script-src 'self'), security headers, ไม่เปิด CORS (same-origin เท่านั้น)</li>
 * </ul>
 */
@Configuration
public class SecurityConfig {

    /** นโยบาย CSP: อนุญาตเฉพาะทรัพยากรจาก origin เดียวกัน. */
    public static final String CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
            + "font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; "
            + "frame-ancestors 'none'";

    /**
     * สร้าง filter chain.
     *
     * @param http ตัวสร้าง HttpSecurity
     * @return SecurityFilterChain
     * @throws Exception เมื่อสร้างไม่สำเร็จ
     */
    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        // Step 1: ทุกเส้นทางเปิดให้ใช้ (ไม่มี auth) แต่ยังคงป้องกัน CSRF สำหรับคำขอที่เปลี่ยนแปลงข้อมูล
        http.authorizeHttpRequests(auth -> auth.anyRequest().permitAll());
        // Step 2: CSRF สำหรับ SPA (cookie XSRF-TOKEN อ่านได้จาก JS, ส่งกลับทาง header X-XSRF-TOKEN)
        http.csrf(csrf -> csrf.spa());
        // Step 3: security headers
        http.headers(h -> h
                .contentSecurityPolicy(csp -> csp.policyDirectives(CSP))
                .frameOptions(f -> f.deny())
                .contentTypeOptions(Customizer.withDefaults())
                .referrerPolicy(r -> r.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.SAME_ORIGIN))
                .xssProtection(x -> x.headerValue(XXssProtectionHeaderWriter.HeaderValue.DISABLED))
                .permissionsPolicyHeader(p -> p.policy("camera=(), microphone=(), geolocation=()")));
        // Step 4: ปิดกลไก login/logout/basic ที่ไม่ใช้ และสร้าง session เมื่อจำเป็นเท่านั้น
        http.formLogin(f -> f.disable());
        http.httpBasic(b -> b.disable());
        http.logout(l -> l.disable());
        http.requestCache(c -> c.disable());
        http.anonymous(Customizer.withDefaults());
        http.sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED));
        return http.build();
    }
}
