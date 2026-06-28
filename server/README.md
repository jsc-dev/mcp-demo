# Deployment: MCP-Server hinter nginx

## Architektur
```
Claude Code (lokal)  --HTTPS-->  nginx (mcp.example.com)  --proxy-->  127.0.0.1:3000 (Node MCP)
```
Der Node-Server lauscht nur lokal; nach aussen geht ausschliesslich nginx (TLS).

## 1. Node-Server bauen & starten (auf dem Webserver)
```bash
cd mcp
npm ci
npm run build           # erzeugt dist/index.js
# .env anlegen (PORT=3000, LARAVEL_API_BASE_URL=..., MOCK=0)
```

Dauerhaft laufen lassen, z. B. mit **systemd**:

`/etc/systemd/system/laravel-shop-mcp.service`
```ini
[Unit]
Description=Laravel Shop MCP (HTTP)
After=network.target

[Service]
WorkingDirectory=/var/www/mcp
EnvironmentFile=/var/www/mcp/.env
ExecStart=/usr/bin/node dist/index.js
Restart=always
User=www-data

[Install]
WantedBy=multi-user.target
```
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now laravel-shop-mcp
```
(Alternativ `pm2 start dist/index.js --name laravel-shop-mcp`.)

## 2. nginx einrichten
```bash
sudo cp server/nginx-mcp.conf /etc/nginx/sites-available/mcp.conf
# server_name + TLS-Pfade anpassen
sudo ln -s /etc/nginx/sites-available/mcp.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```
TLS-Zertifikat z. B. via `certbot --nginx -d mcp.example.com`.

## 3. Testen
```bash
curl https://mcp.example.com/health
```

## 4. In Claude Code einbinden
```bash
claude mcp add --transport http laravel-shop https://mcp.example.com/mcp
# mit Token-Schutz (siehe nginx-Config):
claude mcp add --transport http laravel-shop https://mcp.example.com/mcp \
  --header "Authorization: Bearer DEIN_TOKEN"
```

## Wichtige nginx-Punkte (warum)
- `proxy_buffering off` — MCP antwortet teils als SSE-Stream; ohne das wuerde
  nginx puffern und Antworten verzoegern.
- `proxy_http_version 1.1` + leerer `Connection`-Header — Keep-Alive/Streaming.
- langer `proxy_read_timeout` — offene Streams sollen nicht abreissen.
