# MCP-Server als Docker-Setup

Variante für **Docker-Umgebungen** (lokal & auf anderen Docker-Webservern).
Die Nicht-Docker-Variante (systemd/pm2 + Host-nginx) liegt eine Ebene höher in
[`../`](../) und bleibt für Bare-Metal-/VM-Setups gültig.

## Wo läuft npm/Node? → Eigener Container

| Container | Aufgabe | npm/Node? |
|-----------|---------|-----------|
| **mcp**   | Node-MCP-Server (`dist/index.js`) | **ja** – hier lebt npm/node |
| **nginx** | Reverse Proxy → `http://mcp:3000` | nein |
| **php82** | Laravel / PHP-FPM (das *Backend*) | nein |

Ein Container = ein Dienst. Node gehört **nicht** in den nginx- oder
php-Container. Im Docker-Netz reden die Container über ihren Servicenamen:

```
Claude Code → nginx(:80) → mcp(node :3000) → php82/laravel
```

## Schnellstart (eigenständig, ohne Laravel)

```bash
cd server/docker
docker compose -f docker-compose.mcp.yml up --build
```
In einem zweiten Terminal:
```bash
curl http://localhost:8080/health
claude mcp add --transport http laravel-shop http://localhost:8080/mcp
```
Läuft mit `MOCK=1` – Beispieldaten, kein Laravel nötig.

## Dateien
- `docker-compose.mcp.yml` — eigenständiger Stack: `mcp` (Node) + `nginx`.
- `nginx/mcp.conf` — nginx-Site im Container, proxyt auf `mcp:3000`.
- `../../mcp/Dockerfile` — Multi-Stage-Build (Vite-Build → schlankes Runtime-Image).
- `../../mcp/.dockerignore` — hält `node_modules`/`dist`/`.env` aus dem Build.

## Build-Prinzip (Dockerfile)
1. **build-Stage** (`node:22-alpine`): `npm ci` inkl. devDeps → `npm run build` (Vite) → `dist/`.
2. **runtime-Stage**: nur `npm ci --omit=dev` (express, zod, MCP-SDK) + `dist/`.

Ergebnis: kleines Image, kein Vite/TypeScript zur Laufzeit.

## Mit echtem Laravel verbinden
In `docker-compose.mcp.yml` beim `mcp`-Service:
```yaml
environment:
  - MOCK=0
  - LARAVEL_API_BASE_URL=http://php82:8087   # Servicename:Port des PHP-Containers
```
Wichtig: `mcp` und `php82` müssen im **selben Docker-Netz** liegen.

## Integration in deinen bestehenden LEMP-Stack (`docker-compose.yml`)

Statt des separaten Compose kannst du den `mcp`-Dienst in deinen großen Stack
übernehmen. Dort hängen die Container am Netz `awdefault` (172.16.238.0/24).
Ergänze in `docker-compose.yml`:

```yaml
    mcp:
        container_name: mcp
        build:
            context: ./www/claude-tests/mcp/mcp   # Pfad zum mcp/-Projekt anpassen
            dockerfile: Dockerfile
        hostname: mcp
        restart: always
        expose:
            - "3000"
        environment:
            - PORT=3000
            - MOCK=0
            - LARAVEL_API_BASE_URL=http://php82:8087
        networks:
            awdefault:
                ipv4_address: 172.16.238.30
```

Und in deiner Host-nginx-Site (`./server/nginx/sites-available/...`) einen
`location /mcp`-Block ergänzen, der auf den mcp-Container zeigt:
```nginx
location /mcp {
    proxy_pass http://172.16.238.30:3000;   # oder http://mcp:3000
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $host;
    proxy_buffering off;
    proxy_read_timeout 3600s;
}
```
Dann `docker compose up -d --build mcp` und nginx neu laden.

## Auf einem anderen Docker-Webserver
Repo (mind. `mcp/` + `server/docker/`) übertragen, dort:
```bash
cd server/docker && docker compose -f docker-compose.mcp.yml up -d --build
```
Für Internet-Betrieb TLS am äußeren nginx terminieren — siehe
[`../nginx-mcp.conf`](../nginx-mcp.conf) (HTTPS + optionaler Bearer-Token).
