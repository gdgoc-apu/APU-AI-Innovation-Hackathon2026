# syntax=docker/dockerfile:1
#
# Targets:
#   dev      laptop: hot-reload dev server, source is bind-mounted by compose
#   runtime  prod:   static bundle served by nginx (LAST stage, so it is also the default target)
#
# CI should build with:  docker build --target runtime --build-arg PUBLIC_PORTAL_API_URL=/v1 ...

# ---- deps: shared by dev and build ----
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---- dev: not shipped ----
FROM deps AS dev
ENV NODE_ENV=development
EXPOSE 4321
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

# ---- build ----
FROM deps AS build
COPY . .

# PUBLIC_* values are inlined into the static bundle at build time.
ARG PUBLIC_SUPABASE_URL
ARG PUBLIC_SUPABASE_PUBLISHABLE_KEY
ARG PUBLIC_PORTAL_API_URL
ENV PUBLIC_SUPABASE_URL=$PUBLIC_SUPABASE_URL \
    PUBLIC_SUPABASE_PUBLISHABLE_KEY=$PUBLIC_SUPABASE_PUBLISHABLE_KEY \
    PUBLIC_PORTAL_API_URL=$PUBLIC_PORTAL_API_URL

RUN npm run build

# ---- runtime (keep this the LAST stage) ----
FROM nginx:1.27-alpine AS runtime
COPY --from=build /app/dist /usr/share/nginx/html

# nginx's stock config serves on 80; the edge nginx reaches it by container name over the edge network.
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]