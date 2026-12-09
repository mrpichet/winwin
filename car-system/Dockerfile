# Build the frontend assets.
FROM node:22-alpine AS frontend-build
WORKDIR /workspace/frontend/car-ui
COPY frontend/car-ui/package.json frontend/car-ui/package-lock.json ./
RUN npm ci
COPY frontend/car-ui/ ./
RUN npm run build

# Build the Spring Boot application and package the SPA into the JAR.
FROM eclipse-temurin:25-jdk AS backend-build
WORKDIR /workspace
COPY backend/ ./backend/
COPY --from=frontend-build /workspace/frontend/car-ui/dist ./frontend/car-ui/dist
WORKDIR /workspace/backend
RUN sed -i 's/\r$//' ./mvnw && chmod +x ./mvnw && ./mvnw -B -DskipTests package

# Run as a non-root user.
FROM eclipse-temurin:25-jre
WORKDIR /app
RUN groupadd --system car && useradd --system --gid car --home-dir /app car \
    && mkdir -p /app/data && chown -R car:car /app
COPY --from=backend-build --chown=car:car /workspace/backend/target/car-system.jar /app/car-system.jar
ENV PORT=8080
EXPOSE 8080
VOLUME ["/app/data"]
USER car
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-jar", "/app/car-system.jar"]
