# Multi-Stage Build erklärt (mcp/Dockerfile)

Erklärung der zweistufigen `mcp/Dockerfile` mit den Stages `AS build` und `AS runtime`.

## Das Grundproblem, das Multi-Stage löst

Der Server ist in **TypeScript** geschrieben und wird mit **Vite** gebaut. Das heißt:

- Zum **Bauen** braucht man `typescript`, `vite`, `@types/*` usw. — die `devDependencies`.
- Zum **Laufen** braucht man davon **nichts** mehr. Es läuft nur fertig kompiliertes JS (`dist/index.js`) plus die `dependencies` (express, zod, sdk).

Ohne Multi-Stage hätte das fertige Image den kompletten Compiler-Werkzeugkasten, den TS-Quellcode und alle Build-Tools dabei — unnötig groß und mehr Angriffsfläche. Multi-Stage trennt „Werkstatt" von „Auslieferung".

## Wie `AS build` / `AS runtime` funktioniert

Jedes `FROM` startet eine **neue, eigene Stage** (quasi ein eigenes Zwischen-Image). Mit `AS <name>` bekommt die Stage einen Namen, auf den man sich später beziehen kann.

```dockerfile
FROM node:22-alpine AS build      # Stage 1 — die "Werkstatt"
...
FROM node:22-alpine AS runtime    # Stage 2 — das, was wirklich ausgeliefert wird
```

Wichtig: **Nur die letzte Stage landet im finalen Image.** Stage 1 (`build`) wird beim Bauen verwendet und danach weggeworfen. Was von Stage 1 übrig bleibt, ist *nur* das, was explizit rüberkopiert wird.

## Stage 1 — `build`

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci                        # installiert ALLE deps inkl. devDependencies
COPY tsconfig.json vite.config.ts ./
COPY src ./src
RUN npm run build                 # vite build -> erzeugt /app/dist
```

Hier wird kompiliert. `npm ci` installiert hier **alles** (auch vite/typescript), weil `npm run build` die braucht. Ergebnis ist `/app/dist`.

Detail, das gut gemacht ist: Erst werden nur `package*.json` kopiert und installiert, **dann** der Quellcode. Das nutzt Dockers **Layer-Cache** — solange sich die Dependencies nicht ändern, wird `npm ci` bei erneuten Builds aus dem Cache geholt und nicht neu ausgeführt. Würde man `COPY src` vor `npm ci` setzen, würde jede Code-Änderung die Installation neu auslösen.

## Stage 2 — `runtime`

```dockerfile
FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force   # NUR prod-deps
COPY --from=build /app/dist ./dist                 # <-- der entscheidende Schritt
EXPOSE 3000
USER node
CMD ["node", "dist/index.js"]
```

Das ist ein **frisches** node-Image, das nichts von Stage 1 weiß. Zwei Dinge passieren:

1. `npm ci --omit=dev` — installiert **nur** die `dependencies` (express, zod, sdk), keine Build-Tools. Vite bundlet `node_modules` nicht mit hinein („externalisiert"), deshalb müssen diese Pakete zur Laufzeit real im Image liegen.

2. **`COPY --from=build /app/dist ./dist`** — das ist das Herzstück von Multi-Stage. `--from=build` sagt: „Hol diese Dateien nicht vom Host, sondern aus der Stage namens `build`." So wandert nur das fertige `dist/` ins finale Image — Quellcode, TS-Compiler und devDeps bleiben draußen.

## Die anderen Runtime-Direktiven kurz

- `ENV NODE_ENV=production` — viele Libs (u.a. express) schalten dann in den optimierten Modus.
- `EXPOSE 3000` — reine **Dokumentation**, welcher Port gemeint ist. Öffnet nichts; das Mapping macht man weiter wie gewohnt in `docker compose` per `ports:`.
- `USER node` — läuft als unprivilegierter User statt root. Sicherheitspraxis; das `node`-Image bringt diesen User schon mit.
- `CMD [...]` — der Startbefehl des Containers.

## Mentales Modell

Wie eine zweistufige Fabrik: In Halle 1 (`build`) stehen alle Maschinen und Rohstoffe und produzieren das Produkt. In Halle 2 (`runtime`) liegt nur das **fertige Produkt plus das, was es zum Betrieb braucht**. Der Kunde bekommt nur Halle 2 — die Maschinen aus Halle 1 sieht er nie.

## Nützlich zu wissen

- Man kann gezielt nur eine Stage bauen: `docker build --target build -t debug .` — praktisch zum Debuggen.
- In `docker-compose.yml` referenziert man das normal über `build: { context: ./mcp }` oder `build: ./mcp`. Compose baut automatisch bis zur letzten Stage. Optional kann man mit `build.target: runtime` explizit werden.

## Update-Fall: ein neues npm-Paket hinzufügen

Wichtig: Die `package.json` wird nie „im Container" editiert, sondern immer lokal — danach wird das Image neu gebaut.

### Schritt 1 — Paket lokal hinzufügen

Im `mcp/`-Verzeichnis:

```bash
npm install <paket>          # Laufzeit-Abhängigkeit -> landet in "dependencies"
npm install -D <paket>       # Build/Dev-Abhängigkeit -> landet in "devDependencies"
```

Das macht **zwei** Dinge gleichzeitig:
- trägt das Paket in die `package.json` ein
- aktualisiert die **`package-lock.json`** (die exakten Versionen)

Beide Dateien gehören zusammen ins Git. Die `package-lock.json` ist entscheidend, weil das Dockerfile `npm ci` benutzt — und `npm ci` **verlangt** eine zur `package.json` passende Lockfile. Wenn die beiden auseinanderlaufen, bricht der Build mit einem Fehler ab. (Genau das ist gewollt: reproduzierbare Builds.)

### Schritt 2 — In welche Stage gehört das Paket?

| Art des Pakets | Beispiel | Wo wird es gebraucht? |
|---|---|---|
| **Runtime** (`dependencies`) | express, zod, sdk | Stage `build` **und** Stage `runtime` |
| **Dev** (`devDependencies`) | vite, typescript, @types/* | **nur** Stage `build` |

Am Dockerfile muss man **nichts ändern**. Das regelt sich automatisch:
- Stage `build` macht `npm ci` (ohne Flag) → installiert **alles**, also auch ein neues Dev-Paket.
- Stage `runtime` macht `npm ci --omit=dev` → installiert nur die `dependencies`, also nur ein neues Runtime-Paket.

Ein neues Runtime-Paket ist nach dem Rebuild automatisch im finalen Image. Ein Dev-Tool (per `-D`) bleibt draußen, weil `--omit=dev` es rauswirft — das finale Image bleibt schlank.

### Schritt 3 — Image neu bauen

```bash
docker compose build mcp        # oder: docker compose up --build
```

### Was beim Layer-Cache passiert

```dockerfile
COPY package.json package-lock.json ./
RUN npm ci
COPY src ./src          # erst danach der Code
```

- **Nur `src/` geändert** → der `COPY package*.json` + `npm ci`-Layer bleibt im Cache, Installation wird übersprungen. Schneller Build.
- **`package.json`/`package-lock.json` geändert** → dieser Layer wird invalidiert, `npm ci` läuft neu — **und alle folgenden Layer ebenfalls** (Cache-Invalidierung kaskadiert nach unten). Korrekt und gewollt: neue Deps müssen installiert werden.

Deshalb steht `COPY src` bewusst **nach** dem `npm ci` — eine reine Code-Änderung kostet so kein erneutes Installieren.

### Typischer Ablauf

```bash
cd mcp/
npm install neues-paket          # package.json + lock werden aktualisiert
# ggf. Code in src/ anpassen, der das Paket nutzt
docker compose up --build mcp    # Image neu bauen + starten
git add package.json package-lock.json src/
git commit -m "feat: neues-paket hinzugefügt"
```

### Stolperfallen

- **Nur `package.json` von Hand editieren, ohne `npm install`** → Lockfile passt nicht mehr → `npm ci` schlägt im Build fehl. Faustregel: immer über `npm install` gehen, nie nur die JSON von Hand frisieren.
- **`package-lock.json` nicht committen** → andere (und CI) bekommen `npm ci`-Fehler. Lockfile gehört immer mit ins Repo.
- **Runtime-Paket versehentlich mit `-D` installiert** → es fehlt im finalen Image, weil `--omit=dev` es entfernt. Container startet, stürzt aber zur Laufzeit mit „module not found" ab. Dann mit `npm install <paket>` (ohne `-D`) in die richtige Sektion verschieben.
