# Imagen del backend (API REST). Compilación en dos etapas.
FROM node:20-bookworm-slim AS construccion
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci
COPY backend/tsconfig.json ./
COPY backend/src ./src
RUN npm run compilar

FROM node:20-bookworm-slim
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y --no-install-recommends mariadb-client curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=construccion /app/backend/dist ./dist
COPY base_datos /app/base_datos
RUN mkdir -p /app/almacenamiento && chown -R node:node /app
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --retries=5 \
  CMD curl -fsS http://localhost:4000/api/salud || exit 1
CMD ["node", "dist/servidor.js"]
