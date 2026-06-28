# laravel-shop-mcp

Ein **MCP-Server über HTTP** (Streamable HTTP), der Claude Code mit einer
Laravel-Shop-API verbindet. TypeScript + Node, gebaut mit Vite.

## Tools
| Tool | Beschreibung | Argumente |
|------|--------------|-----------|
| `list_products` | Produkte auflisten | `limit?` (Default 5) |
| `products_by_category` | Produkte einer Kategorie | `category` |
| `list_categories` | Kategorien auflisten | – |
| `create_product` | Produkt anlegen | `name`, `price`, `category` |

## Setup
```bash
npm install
cp .env.example .env     # PORT, LARAVEL_API_BASE_URL, MOCK
```

`.env`:
- `MOCK=1` → Beispieldaten, kein Laravel nötig (zum Lernen/Showcase).
- `MOCK=0` → echte Calls an `${LARAVEL_API_BASE_URL}/api/...`.

## Entwicklung
```bash
npm run dev        # vite-node mit Watch, http://localhost:3000/mcp
npm run typecheck  # tsc --noEmit
```

## Build & Start (Produktion)
```bash
npm run build      # -> dist/index.js
npm start          # node dist/index.js
```

## Schnelltest (curl)
```bash
curl http://localhost:3000/health

curl -X POST http://localhost:3000/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call",
       "params":{"name":"list_products","arguments":{"limit":3}}}'
```

## In Claude Code einbinden
```bash
# lokal
claude mcp add --transport http laravel-shop http://localhost:3000/mcp
# remote (hinter nginx) — siehe ../server/README.md
claude mcp add --transport http laravel-shop https://mcp.example.com/mcp
```
Danach in Claude Code z. B.: *„zeige mir 5 Produkte"*, *„welche Produkte mit
Kategorie sport gibt es"*, *„lege ein Produkt an"*, *„zeige die Kategorien"*.

## Erwartete Laravel-Endpunkte (MOCK=0)
- `GET  /api/products?limit=N`
- `GET  /api/products?category=NAME`
- `GET  /api/categories`
- `POST /api/products`  Body: `{ name, price, category }`

Laravel-Resources im Format `{ "data": [...] }` werden automatisch ausgepackt.

## Transport-Design
Stateless Streamable HTTP: pro Request eine frische `McpServer`+Transport-
Instanz, kein Session-State — robust und einfach hinter einem Reverse Proxy.
Siehe [src/index.ts](src/index.ts).
