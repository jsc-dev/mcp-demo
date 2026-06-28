# Task: MCP über HTTP lernen & als Showcase aufsetzen

Ziel: Einen eigenen MCP-Server schreiben, der **über HTTP** (nicht stdio) läuft,
hinter **nginx** auf einem Webserver betrieben werden kann und vom **lokalen
Claude Code** angesprochen wird. Der MCP ruft eine **Laravel-API** auf
(Produkte, Kategorien) und stellt Tools wie "zeige 5 Produkte", "Produkte der
Kategorie Sport", "lege ein Produkt an", "zeige Kategorien" bereit.

## Architektur

```
Claude Code (lokal)
      │  Streamable HTTP (MCP)
      ▼
   nginx  (Reverse Proxy, TLS, /mcp)
      │  proxy_pass 127.0.0.1:3000
      ▼
  MCP-Server (Node/TS, Express + Streamable HTTP)
      │  HTTP fetch  ${LARAVEL_API_BASE_URL}/api/...
      ▼
  Laravel API (Produkte / Kategorien)
```

Transport: **Streamable HTTP** (aktueller MCP-Standard, ersetzt das alte
HTTP+SSE). Wir fahren **stateless** — einfachste Variante hinter einem
Reverse Proxy, eine McpServer-Instanz pro Request.

---

## Step 1 — MCP mit TypeScript / Node (HTTP) + nginx ✅ FERTIG

### 1.1 Projekt-Setup (Ordner `mcp/`)
- [x] `package.json` mit Vite + TypeScript, ESM, Node 20+.
- [x] Dependencies: `@modelcontextprotocol/sdk`, `express`, `zod`.
- [x] Dev-Deps: `vite`, `vite-node`, `typescript`, `@types/express`, `@types/node`.
- [x] `tsconfig.json` (ESNext, moduleResolution bundler, strict).
- [x] `vite.config.ts` — SSR/Node-Build, Entry `src/index.ts` → `dist/`.
- [x] `.env.example` (PORT, LARAVEL_API_BASE_URL, MOCK).

### 1.2 MCP-Server-Logik
- [x] `src/laravelClient.ts` — fetch-Wrapper auf die Laravel-API
      + **MOCK-Modus** mit Beispiel-Daten, damit der Showcase ohne laufendes
      Laravel sofort testbar ist.
- [x] `src/mcpServer.ts` — `McpServer` + Tools registrieren:
  - [x] `list_products` (limit)
  - [x] `products_by_category` (category)
  - [x] `list_categories`
  - [x] `create_product` (name, price, category, …)
- [x] `src/index.ts` — Express + `StreamableHTTPServerTransport` (stateless),
      Route `POST /mcp`, `GET/DELETE /mcp` → 405, `GET /health`.

### 1.3 Lokal testen
- [x] `npm install`
- [x] `npm run dev` → Server auf `http://localhost:3000/mcp`
- [x] `curl /health` geprüft (ok).
- [x] MCP-Handshake (initialize/tools/list/tools/call) per curl getestet — alle 4 Tools liefern.
- [ ] In Claude Code einbinden (vom Nutzer):
      `claude mcp add --transport http laravel-shop http://localhost:3000/mcp`

### 1.4 nginx-Config (Ordner `server/`)
- [x] `server/nginx-mcp.conf` — Reverse Proxy auf den Node-Server:
  - [x] `proxy_buffering off` (Streaming/SSE)
  - [x] `proxy_http_version 1.1`, langer `proxy_read_timeout`
  - [x] TLS-Block + optionaler Bearer-Token-Schutz als Beispiel.
- [x] `server/README.md` — Deploy-Schritte (systemd/pm2 + nginx reload).

### 1.5 Build & Deploy-Doku
- [x] `npm run build` → `dist/index.js`, `npm start` getestet.
- [x] `mcp/README.md` — wie starten, env-Variablen, Claude-Code-Anbindung.

### 1.6 Docker-Variante (Ordner `server/docker/`) ✅ FERTIG
Grundsatz: Node/npm leben in einem **eigenen `mcp`-Container** — NICHT in nginx
(nur Proxy) und NICHT in php82 (nur Laravel-Backend). Ein Container = ein Dienst.
- [x] `mcp/Dockerfile` — Multi-Stage (Vite-Build → schlankes Runtime-Image, nur prod-Deps).
- [x] `mcp/.dockerignore`.
- [x] `server/docker/nginx/mcp.conf` — Proxy auf `mcp:3000` (SSE-tauglich).
- [x] `server/docker/docker-compose.mcp.yml` — eigenständig lauffähig (`mcp` + `nginx`, MOCK=1),
      Host-Port via `MCP_HTTP_PORT` überschreibbar.
- [x] `server/docker/README.md` — npm-Verortung, Schnellstart, Laravel-Anbindung,
      Integration in den bestehenden LEMP-Stack (`docker-compose.yml`).
- [x] Getestet: `docker compose up --build` → health + tools/call via nginx-Container OK.
- Bestehende `server/docker/docker-compose.yml` (LEMP-Referenz) bleibt unangetastet.

---

## Step 2 — Python-Variante (später)
- [ ] Gleicher MCP in Python (`mcp`-SDK / FastMCP, Streamable HTTP).
- [ ] Eigener Ordner z. B. `mcp-python/`.
- [ ] Gleiche nginx-Strategie, anderer Upstream-Port.
- [ ] Beide Varianten parallel hinter nginx betreibbar.

---

## Offene Punkte / Entscheidungen
- Laravel-API-URL: per `LARAVEL_API_BASE_URL` konfigurierbar; bis Laravel steht
  läuft alles über `MOCK=1`.
- Auth: für den Showcase offen; später Bearer-Token-Header an nginx/MCP.
- Domain/TLS: Beispiel in der nginx-Config, vom Nutzer anzupassen.
