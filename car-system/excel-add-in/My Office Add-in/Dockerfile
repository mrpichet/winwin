FROM node:22-alpine AS build
WORKDIR /workspace
COPY package.json package-lock.json ./
RUN npm ci
COPY webpack.config.js tsconfig.json babel.config.json ./
COPY manifest.xml ./
COPY assets/ ./assets/
COPY src/ ./src/
ARG CAR_ADDIN_URL=https://localhost:3001/
ENV CAR_ADDIN_URL=${CAR_ADDIN_URL}
RUN npm run build

FROM nginx:alpine
RUN apk add --no-cache openssl
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY docker-entrypoint.sh /usr/local/bin/car-addin-entrypoint
COPY --from=build /workspace/dist/ /usr/share/nginx/html/
RUN sed -i 's/\r$//' /usr/local/bin/car-addin-entrypoint \
    && chmod 755 /usr/local/bin/car-addin-entrypoint
EXPOSE 443
ENTRYPOINT ["/bin/sh", "/usr/local/bin/car-addin-entrypoint"]
