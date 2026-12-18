# Architecture

**broken-link-checker** is a zero-dependency Node.js CLI that walks a folder of
Markdown/HTML files, extracts every link with its file and line number, checks
the absolute ones over HTTP (following redirects), and exits non-zero when
anything is broken — designed to drop straight into CI.

## Overview

```mermaid
flowchart LR
    CLI["bin/cli.js<br/>args, report, exit code"] --> SCAN["scanFolder"]
    SCAN --> WALK["findFiles<br/>(skip node_modules, dist…)"]
    WALK --> EX["extractLinks<br/>(HTML + Markdown, line numbers)"]
    EX --> RES["resolveUrl<br/>(skip mailto:, #frag, data:)"]
    SCAN --> CHK["checkLinks<br/>(fetch, ≤5 redirect hops, timeout)"]
    CHK --> NET[("HTTP<br/>GET each link")]
    CHK --> OUT["{ ok, broken, local, total }"]
    OUT --> CLI
```

## Module map

| File | Responsibility |
|------|----------------|
| `bin/cli.js` | Argument parsing (`--base`, `--timeout`, `--help`), human-readable report, exit codes (`0` clean / `1` broken or bad usage) |
| `src/finder.js` | The whole engine: `resolveUrl` (scheme filtering, protocol-relative fix-up), `extractLinks` (HTML `href`/`src`, Markdown inline + reference-style, per-line so line numbers are exact, dedupe via a `Set`), `findFiles` (recursive walk with a skip list), `checkLinks` (parallel fetches with `AbortController` timeouts, manual redirect following up to 5 hops), `scanFolder` (ties it together, splits checkable absolute links from relative "local" ones) |
| `test/*.test.js` | `node:test` suite — 11 tests, no network |

## Design decisions

- **Zero dependencies.** Only `node:fs`, `node:path` and the built-in `fetch` (Node 18+). `npm install` is not even needed.
- **Line-accurate extraction.** Files are scanned line by line with per-line regexes (`lastIndex` reset each line) so every finding reports its exact `file:line`.
- **Injectable fetch.** `checkLinks` accepts `{ fetch }`, so tests inject a fake and never touch the network.
- **Scheme allow-list.** Only `http:`/`https:` URLs are checked; `mailto:`, `tel:`, `javascript:`, `data:` and `#fragment` links are skipped at resolve time.
- **Bounded redirects.** `redirect: "manual"` with an explicit hop loop (max 5, then `too-many-redirects`) instead of trusting the runtime.
- **Exit-code contract.** CI integration is the point: broken links ⇒ exit `1`, clean ⇒ `0`.

## Testing strategy

```bash
npm test    # node --test test/*.test.js — 11 tests, offline
```

Covering link extraction from HTML and Markdown (line numbers, scheme-skipping),
URL resolution (relative, absolute, protocol-relative), the checker with an
injected fake fetch (200/404/error/redirect paths) and a full folder scan. The
suite must stay green and network-free for every PR.

## License

MIT — see [LICENSE](../LICENSE).