# Chain Mayhem 2.0

Play at [chain-game.greener-business.com](https://chain-game.greener-business.com).

## Run locally

Requires Node.js 22 or newer and a browser with WebGL enabled.

```sh
npm ci
npm start
```

Open `http://localhost:4387`. The competitive modes use the server's shared arenas. Zen Garden runs locally in the browser.

| Mode | Arena capacity | Bots with one player |
| --- | ---: | ---: |
| Quick Clash | 23 | 22 |
| Long Run | 31 | 30 |
| Zen Garden | 1 | 0 |

Every additional player takes the place of one bot. Leaving through the menu immediately restores a bot. A lost connection reserves its slot for 12 seconds so the browser can reconnect to the same knight. A room with no remaining players is removed. Competitive rounds restart every 30 minutes with a five-minute warning and a countdown. Players keep their connection and selected skin, and start with fresh power and statistics.

## Multiplayer server

The server simulates movement, weapons, bots, collisions, pickups and timers at a 60 Hz fixed step. Clients send normalized controls and receive compact state snapshots at 20 Hz. Each room has independent state and a bounded player count. Clients interpolate visible positions between snapshots, and reconnect with a random session token when the connection drops. The server validates message structure, ranges, message frequency, connection limits and handshake origins. Only the public game assets and `/healthz` are served over HTTP.

Production runs the Node process behind a TLS reverse proxy, bound to loopback. Configure the following environment variables for the service:

```ini
NODE_ENV=production
HOST=127.0.0.1
PORT=4387
ALLOWED_ORIGINS=https://chain-game.greener-business.com
TRUST_PROXY=1
```

Enable `TRUST_PROXY` only behind a trusted reverse proxy that overwrites `X-Real-IP`. Proxy `/ws` using HTTP/1.1 with the `Upgrade` and `Connection` headers and a read timeout of at least 35 seconds. Serve the other paths through the same HTTP service. Use HTTPS for the page and WSS for the game connection. Configure automatic TLS renewal and service restart on failure.

The default round and warning durations are 1800 and 300 seconds. `ROUND_SECONDS` and `WARNING_SECONDS` can shorten them for local verification. The server hosts up to four concurrent competitive arenas. No database or external account is needed.

## Verification

```sh
npm test
npm audit --omit=dev
```

Tests exercise player/bot replacement, independent simulation state, shared movement, reconnect, origin and input validation, warnings and round resets.
