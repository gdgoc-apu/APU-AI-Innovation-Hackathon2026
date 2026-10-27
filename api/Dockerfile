# syntax=docker/dockerfile:1
# Build from the repository root: docker build -f api/Dockerfile .
# The API shares the root package.json, lockfile and shared/ sources.

FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY api ./api
COPY shared ./shared
RUN npm run build:api

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000

COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
# api/package.json marks the compiled output as CommonJS.
COPY api/package.json ./api/package.json
COPY --from=build /app/api/dist ./api/dist
# Read at boot, so the branded template has to travel with the image.
COPY supabase/templates ./supabase/templates

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "api/dist/api/src/main.js"]
