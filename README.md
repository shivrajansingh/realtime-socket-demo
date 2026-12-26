# Realtime Socket Demo

A small, self-contained realtime playground built on **Socket.IO** and **Express**. It demonstrates live chat broadcasts, per-client command handling, and one-off click/ping events. When no Socket.IO server is configured, the same interface runs as a **standalone browser demo** with example messages and a simulated echo reply — which also makes it deployable as a static site on Vercel.

## Overview

- **Live mode** — the bundled Node.js server serves the web client and a Socket.IO endpoint. Messages sent in one tab appear instantly in every other connected tab.
- **Demo mode** — the static client simulates the server locally: it seeds a short example conversation, echoes your messages, and runs the same command engine in the browser. No backend, account, or secrets are required.
- **Automatic fallback** — if a live build cannot reach its Socket.IO server, it switches to demo mode and explains why in the feed.

## Features

- Live chat feed with display names, timestamps, and own-message highlighting.
- Broadcast of chat messages to every connected client.
- Command console with `help`, `help <topic>`, `history`, `history -c`, `ping`, and `clear`.
- "Ping server" button that emits an `onclick` event and displays the server's `message` reply.
- Structured command responses rendered with DOM text APIs only (no `innerHTML`), so HTML or script payloads appear as plain text.
- Per-connection history kept in memory (newest first, capped at 50 entries, cleared on disconnect).
- Same-origin-only CORS by default, optional comma-separated origin allowlist via `CORS_ORIGIN`.
- Lightweight abuse limits: message/command length caps, a 100 KB Socket.IO payload limit, and per-connection rate limits for chat and commands.
- Static build (`npm run build`) that can target either standalone demo mode or a remote Socket.IO server.
- No database, no external CDN, and no runtime secrets.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Server | Node.js (>= 20.12), [Express 5](https://expressjs.com/), [Socket.IO 4](https://socket.io/) |
| Client | Vanilla JavaScript ES modules, HTML, CSS (no framework, no build step) |
| Shared logic | Plain ES module in `public/shared/` used by both server and browser |
| Tests | Node.js built-in test runner (`node --test`) with `socket.io-client` as a dev dependency |
| Hosting | Vercel static hosting for the client; any long-running Node.js host for live Socket.IO |

## Project Structure

```text
realtime-socket-demo/
├── app.js                     # Entry point: loads .env, starts the HTTP + Socket.IO server
├── server/
│   ├── index.js               # Express app, static hosting, /healthz, /config.js, Socket.IO handlers
│   └── load-env.js            # Loads an optional .env file from the project root
├── public/                    # Static client (served by Express and copied to dist/ on build)
│   ├── index.html             # Single-page UI
│   ├── styles.css             # Dark responsive theme
│   ├── app.js                 # UI logic, live transport, demo transport, auto-fallback
│   ├── config.js              # Default runtime config (standalone demo mode)
│   ├── favicon.svg            # App icon
│   └── shared/
│       ├── commands.js        # Command engine, help topics, history store, text helpers
│       └── demo.js            # Example conversation and simulated echo replies
├── scripts/
│   └── build.mjs              # Copies public/ to dist/ and writes the runtime config
├── test/
│   ├── commands.test.js       # Command engine unit tests
│   ├── demo.test.js           # Demo reply and example-data tests
│   └── server.test.js         # HTTP, Socket.IO, CORS, rate-limit, and XSS-regression tests
├── vercel.json                # Static build settings for Vercel
├── .env.example               # Environment variable names with placeholder values
├── .gitignore
└── package.json
```

## Prerequisites

- Node.js **20.12 or newer** (tested on Node 26) and npm.
- A modern browser.
- Optional: Python or any static file server to preview the built `dist/` folder locally.

No database or external service is needed.

## Quick Start

```bash
npm install
# Optional: create a local .env from the example (defaults work without it)
cp .env.example .env
npm start
```

Open <http://localhost:3000> in two browser tabs: messages, ping replies, and commands work per tab while chat broadcasts to both.

- Force the standalone demo while the server is running: <http://localhost:3000/?demo=1>
- Development mode with auto-restart: `npm run dev`

On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp`.

## Environment Variables

All variables are optional. Copy `.env.example` to `.env` to set them locally; the values below are placeholders only.

| Variable | Used by | Placeholder example | Description |
| --- | --- | --- | --- |
| `PORT` | Node server | `3000` | Port for the local Express + Socket.IO server. |
| `CORS_ORIGIN` | Node server | `https://your-site.example.com` | Comma-separated browser origins allowed to connect cross-origin. Empty means same-origin only. |
| `SOCKET_SERVER_URL` | Static build (`npm run build`) and server config | `https://socket-api.example.com` | URL of a running Socket.IO server. Empty builds the client in standalone demo mode (the server also falls back to same-origin connections). |

Notes:

- Values in `.env` are loaded automatically by `app.js` and `scripts/build.mjs` if the file exists. Existing process environment variables take precedence.
- On Vercel, set variables in the project settings; `SOCKET_SERVER_URL` is read at **build time** and baked into the generated `config.js`, so redeploy after changing it.
- Never commit `.env`; only `.env.example` with placeholders belongs in version control.

## Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Starts the local Node.js + Socket.IO server (live mode by default). |
| `npm run dev` | Same as `start` with Node's watch mode for automatic restarts. |
| `npm run build` | Builds the static client into `dist/`: demo mode by default, or live mode when `SOCKET_SERVER_URL` is set. |
| `npm test` | Runs all unit and integration tests with `node --test`. |
| `npm run check` | Syntax-checks every JavaScript source file with `node --check`. |

Preview the static build locally:

```bash
npm run build
python -m http.server 4173 --directory dist --bind 127.0.0.1
# Open http://127.0.0.1:4173
```

## How It Works

### HTTP endpoints (Node server)

| Endpoint | Purpose |
| --- | --- |
| `GET /` | Serves the web client from `public/`. |
| `GET /healthz` | JSON health check: `{ "status": "ok", "clients": <n>, "uptimeSeconds": <n> }`. |
| `GET /config.js` | Per-request runtime config: `{ socketUrl, live: true }`. Overrides the static demo config. |
| `GET /socket.io/socket.io.js` | Socket.IO client library served by the Socket.IO server itself (no CDN). |
| anything else | `404` JSON error. |

### Socket.IO events

Client to server:

| Event | Payload | Description |
| --- | --- | --- |
| `chat:message` | `{ clientId, author, text }` | Sends a chat message. `author` falls back to `Guest`; text is trimmed and clipped to 500 characters. |
| `onCommand` | `string` | Runs a command for this connection (max 120 characters). |
| `onclick` | `{ title }` | Test event; the server replies with a `message` event. |

Server to client:

| Event | Payload | Description |
| --- | --- | --- |
| `thetest` | `{ description }` | Greeting sent right after a client connects. |
| `chat:message` | `{ id, clientId, author, text, sentAt }` | Broadcast to every connected client, including the sender. |
| `command_response` | structured object | Text, list, or clear instruction for the requesting client only. |
| `message` | `{ text }` | Reply to `onclick`, or a rate-limit warning. |

Command responses are plain data instead of HTML strings: `{ type: "text", text }`, `{ type: "list", ordered, items: [{ label, text }] }`, or `{ type: "clear" }`. The browser builds DOM nodes with `textContent`, so user input and command output are never interpreted as HTML.

### Commands

| Command | Behavior |
| --- | --- |
| `help` | Lists every command topic. |
| `help <topic>` | Shows one topic, e.g. `help history -c`. |
| `history` | Lists commands run in this session, newest first. Running `history` does not add itself. |
| `history -c` | Clears this connection's command history. |
| `ping` | Replies `pong`. |
| `clear` | Clears the chat feed in the current browser tab only. |
| anything else | Returns `"<command>" is not a command. Run "help" to see what is available.` |

Commands are matched case-insensitively. History is stored per connection in memory and disappears on disconnect or restart.

### Live mode vs demo mode

| Aspect | Live mode | Demo mode |
| --- | --- | --- |
| When it runs | `live: true` in runtime config and the Socket.IO server is reachable. | Default static build, `?demo=1`, or fallback when the live server cannot be reached. |
| Transport | Socket.IO client to the same origin or `socketUrl`. | In-browser `createDemoTransport()` with `setTimeout` delays. |
| Chat | Broadcast to all connected tabs. | Message appears locally; "Jordan Lee" replies after a short delay with a greeting, hint, or echo. |
| Commands | Executed by the shared command engine on the server. | Same shared command engine executed in the browser. |
| Ping button | Server replies `Click acknowledged by the server: …`. | Simulated reply `Click acknowledged by the demo server: …`. |
| Reconnect | Reload the page to reconnect after a dropped connection. | Not applicable. |

## Example Data

Demo mode starts with three example messages between two fictional people:

- **Alex Morgan** — asks whether the chat is connected to a Socket.IO server, then notes that commands and messages still work.
- **Jordan Lee** (simulated bot) — explains that replies are simulated in the browser.

Display names, the echo bot, and placeholder hints use generic values only (`Alex Morgan`, `Jordan Lee`). The built-in help topics and command usage examples are the only other sample data. Nothing is persisted between sessions.

## Deploying to Vercel

The repository includes `vercel.json`, so the client deploys as a static site with no dashboard configuration beyond importing the repository.

| Setting | Value |
| --- | --- |
| Framework preset | **Other** (no framework) |
| Root directory | `./` |
| Install command | `npm install` (default) |
| Build command | `npm run build` |
| Output directory | `dist` |
| Environment variables | None required. Optional: `SOCKET_SERVER_URL` (build-time) |

Steps:

1. Push this repository to GitHub and import it in Vercel.
2. Confirm the preset is **Other**, build command `npm run build`, and output directory `dist` (already set by `vercel.json`).
3. Leave environment variables empty for the standalone demo, or add `SOCKET_SERVER_URL` (for example `https://socket-api.example.com`) to connect a real Socket.IO server.
4. Deploy. Without `SOCKET_SERVER_URL`, the site opens in demo mode and works entirely as static files, with no functions or secrets.

### Static demo mode and the server limitation

- **Deployable on Vercel Hobby as-is?** Yes — as a static demo. Vercel serves `dist/`, and the browser simulates chat, commands, and ping events locally.
- **Why no live Socket.IO on Vercel Hobby?** Live mode needs a long-running Node.js process that holds persistent WebSocket connections and shares in-memory rate-limit and history state. Vercel Functions are short-lived and Vercel's Hobby plan does not provide a persistent custom WebSocket server, so the bundled `app.js` server is not deployed to Vercel.
- **How to enable live mode on the static site:** deploy the Node server (`npm start`) on a host that keeps processes running, set its `CORS_ORIGIN` to your Vercel site origin (for example `https://your-project.vercel.app`), then set `SOCKET_SERVER_URL` in Vercel to that server's public URL and redeploy.
- The browser loads the Socket.IO client script from the configured server (`<socketUrl>/socket.io/socket.io.js`), so no third-party script CDN is involved.
- If the configured server is unreachable or blocked, the page automatically falls back to demo mode instead of failing.

## Limitations

- **No persistence.** Chat messages, command history, and rate-limit counters live in memory and reset on restart or disconnect.
- **Single server instance.** Rate limits and history are per process; running multiple server instances would need a shared adapter such as Redis.
- **No authentication or moderation.** Anyone who can reach a live server can pick any display name and post messages. Put the demo behind appropriate network controls or add auth before using it with real users.
- **Rate limits are simple.** Per connection: 15 chat messages and 20 commands per 10-second window; limits are based on connection identity, not user accounts.
- **Plain-text rendering.** Messages, names, and command output are intentionally rendered as text only; there is no Markdown, attachments, or rich formatting.
- **Demo mode is local.** Demo replies only appear in the tab that sent them; open two tabs in live mode for real broadcasts.
- **Reconnect is manual.** After a dropped live connection the page shows an offline status; reload to reconnect.
- **No production proxy hardening.** Express serves static files directly; add TLS, a reverse proxy, and security headers such as a CSP at your hosting layer if needed.

## Security Notes

- Cross-origin requests are blocked by default; only origins listed in `CORS_ORIGIN` receive CORS headers.
- All user-controlled content is inserted with `textContent`; a regression test asserts the browser client contains no `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, or `eval(` usage.
- Inputs are normalized and length-limited on the server: display names to 32 characters, messages to 500, commands to 120.
- `express.json()` is not enabled and no request bodies are parsed by Express; Socket.IO payloads are capped at 100 KB.
- Client IP addresses are not logged, stored, or displayed.
- The server prints no request bodies and keeps no secrets; configuration comes from environment variables.

## License and Attribution

- This project was rebuilt and rebranded from a small private Socket.IO learning demo originally created in 2021. The original source did not include a license file, so no upstream license is inherited or implied.
- No license file is included in this repository yet. Until the repository owner adds one (for example MIT), the code is provided for internal/demo use only and all rights are reserved by default.
- Third-party packages keep their own licenses: Express (MIT), Socket.IO and Socket.IO Client (MIT), and their transitive dependencies.
