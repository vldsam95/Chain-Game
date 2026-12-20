# Chain Mayhem 2.2.1

Play Quick Game at [chain-game.greener-business.com](https://chain-game.greener-business.com).

## Run locally

Requires Node.js 22 or newer and a browser with WebGL enabled.

```sh
npm ci
npm start
```

Open `http://localhost:4387`. Choose a skin and enter a nickname, or use the random-name button. Names support Hebrew, letters from other languages, numbers and simple punctuation. The nickname is saved in the browser.

Quick Game is a single shared arena with 23 slots, including up to 22 bots when one player joins. Each additional player takes the place of one bot. Leaving through the menu immediately restores a bot. A lost connection reserves its slot for 12 seconds so the browser can reconnect to the same knight. The empty arena is removed. Rounds restart every 30 minutes, with a five-minute warning and countdown. Players keep their connection, nickname and skin and start with fresh power and statistics.

## Multiplayer server

The server simulates movement, weapons, bots, collisions, pickups and timers at a 60 Hz fixed step and sends state snapshots at a target rate of 20 Hz. Players receive immediate visual movement feedback through local prediction with server reconciliation. Remote knights interpolate between snapshots with limited extrapolation during brief network jitter. During play, the server compresses the shared binary state frame once for the room and sends it to clients that support decompression, including target changes, pickups, player state and events. A Web Worker receives and merges state changes even when rendering is busy, keeping one update in flight to the rendering thread. Movement, dash and the initial throw animation provide local visual feedback. The client automatically adjusts 3D rendering resolution and displays WebSocket round-trip time and FPS. Use the AUTO/LOW graphics button for a lighter visual mode.

The server validates input structure, ranges, names, message frequency, connection limits and handshake origins. Reconnect tokens are randomly generated. Only public game assets, `/robots.txt` and `/healthz` are served over HTTP. The `noindex, nofollow, noarchive` directives are sent in the document and HTTP headers. Versioned game assets are cached by browsers. On the first visit to a new release, the HTTP response requests cache invalidation for this origin only, while retaining the saved nickname and graphics setting.

Production runs the Node process behind a TLS reverse proxy, bound to loopback. Configure the service environment:

```ini
NODE_ENV=production
HOST=127.0.0.1
PORT=4387
ALLOWED_ORIGINS=https://chain-game.greener-business.com
TRUST_PROXY=1
```

Enable `TRUST_PROXY` when a trusted reverse proxy overwrites `X-Real-IP`. Proxy `/ws` using HTTP/1.1 with the `Upgrade` and `Connection` headers and a read timeout of at least 35 seconds. Serve other paths through the same HTTP service. Use HTTPS for the page and WSS for the game connection. Configure automatic TLS renewal and service restart on failure.

Default round and warning durations are 1800 and 300 seconds. `ROUND_SECONDS` and `WARNING_SECONDS` can shorten them for local verification. No database or external account is needed.

## Verification

```sh
npm test
npm audit --omit=dev
```

Tests exercise bot replacement, independent simulation state, shared movement, nickname validation, reconnection, binary target deltas, origin and input validation, warnings and round resets.
