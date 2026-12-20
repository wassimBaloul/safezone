# Build from the REPO ROOT:  docker build -f services/api/Dockerfile -t safezone-api .
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY services/api/package.json services/api/package.json
RUN npm ci --workspace @safezone/api --include-workspace-root
COPY services/api services/api
WORKDIR /app/services/api
RUN npx prisma generate && npm run build

FROM node:22-slim AS run
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY services/api/package.json services/api/package.json
RUN npm ci --workspace @safezone/api --include-workspace-root --omit=dev && npm cache clean --force
COPY --from=build /app/services/api/dist services/api/dist
COPY services/api/scripts services/api/scripts
COPY services/api/prisma/migrations services/api/prisma/migrations
WORKDIR /app/services/api
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Applies pending SQL migrations, then starts the API (+ in-process push worker). Run ONE instance (see docs/DEPLOYMENT.md).
CMD ["sh", "-c", "node scripts/migrate.mjs && node dist/main.js"]
