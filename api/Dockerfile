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

# ---- dev: not shipped. Compose bind-mounts api/, shared/ and supabase/templates over these. ----
# The first build runs before the watchers so node has a main.js to start; tsc still emits on
# type errors, so a broken file doesn't stop the container.
FROM build AS dev
ENV NODE_ENV=development PORT=3000
EXPOSE 3000
CMD ["sh", "-c", "npm run build:api; npx tsc -p api/tsconfig.json --watch --preserveWatchOutput & exec node --watch api/dist/api/src/main.js"]

# The root package.json also carries the whole frontend (astro, react, three, uppy...).
# Rewrite it to only the API's runtime packages, then install against the existing lockfile
# so versions stay pinned while everything else is pruned from the image.
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN node -e " \
  const fs = require('fs'); \
  const keep = [ \
    '@aws-sdk/client-s3', '@aws-sdk/credential-providers', '@aws-sdk/s3-request-presigner', \
    '@nestjs/common', '@nestjs/core', '@nestjs/platform-express', \
    '@supabase/supabase-js', 'bullmq', 'ioredis', 'jsonwebtoken', 'jwks-rsa', \
    'mailgun.js', 'reflect-metadata', 'rxjs', \
  ]; \
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8')); \
  const missing = keep.filter((name) => !pkg.dependencies[name]); \
  if (missing.length) { console.error('Not in package.json dependencies: ' + missing.join(', ')); process.exit(1); } \
  pkg.dependencies = Object.fromEntries(keep.map((name) => [name, pkg.dependencies[name]])); \
  delete pkg.devDependencies; \
  fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2)); \
  " \
  && npm install --omit=dev --ignore-scripts --no-audit --no-fund \
  && npm cache clean --force

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000

COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
# api/package.json marks the compiled output as CommonJS.
COPY api/package.json ./api/package.json
# Only the compiled sources: compiled tests (api/dist/api/test) stay out of the image.
COPY --from=build /app/api/dist/api/src ./api/dist/api/src
COPY --from=build /app/api/dist/shared ./api/dist/shared
# Read at boot, so the branded template has to travel with the image.
COPY supabase/templates ./supabase/templates

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "api/dist/api/src/main.js"]
