# Multi-Stage Build fuer den MCP-HTTP-Server.
# Stage 1 baut mit Vite (braucht devDeps), Stage 2 enthaelt nur Runtime + prod-Deps.

# ---- build ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json vite.config.ts ./
COPY src ./src
RUN npm run build

# ---- runtime ----
FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
# nur Produktions-Dependencies (express, zod, @modelcontextprotocol/sdk),
# Vite externalisiert node_modules -> muessen zur Laufzeit vorhanden sein.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
EXPOSE 3000
USER node
CMD ["node", "dist/index.js"]
