package com.example.car.api;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

/**
 * จุดเริ่มต้นของระบบ CAR (Spring Boot): ให้บริการทั้ง REST API (/api/v1) และหน้า SPA จาก JAR เดียว.
 */
@SpringBootApplication
@ConfigurationPropertiesScan
public class CarSystemApplication {

    /**
     * เริ่มแอปพลิเคชัน.
     *
     * @param args อาร์กิวเมนต์บรรทัดคำสั่ง (เช่น --server.port=9090 --car.data.file=/path/data.json)
     */
    public static void main(String[] args) {
        // Step 1: ส่งต่อให้ Spring Boot สร้าง context และเปิด web server
        SpringApplication.run(CarSystemApplication.class, args);
    }
}
