<p align="center">
  <img src="docs/assets/banner.svg" alt="broken-link-checker: scans a website or docs folder for links that no longer work" width="100%">
</p>

<p align="center">
  <img alt="Open source" src="https://img.shields.io/badge/open_source-%E2%9D%A4-0891b2?style=flat">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-0e7490?style=flat"></a>
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-18+-339933?style=flat&logo=nodedotjs&logoColor=white">
  <img alt="Zero dependencies" src="https://img.shields.io/badge/dependencies-zero-2ea44f?style=flat">
  <img alt="Tests" src="https://img.shields.io/badge/tests-11_passing-34d399?style=flat">
  <br>
  <a href="https://github.com/euron-sde-team/broken-link-checker/stargazers"><img alt="Star this repo" src="https://img.shields.io/github/stars/euron-sde-team/broken-link-checker?style=social&label=Star%20this%20repo"></a>
  <a href="https://github.com/euron-sde-team/broken-link-checker/issues"><img alt="Open issues" src="https://img.shields.io/github/issues/euron-sde-team/broken-link-checker?style=flat&color=0891b2"></a>
  <a href="https://github.com/euron-sde-team/broken-link-checker/pulls"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-34d399?style=flat"></a>
  <a href="https://euron.one/code-agent"><img alt="Built with Euron Code" src="https://img.shields.io/badge/built_with-Euron_Code-6d28d9?style=flat"></a>
</p>

<p align="center">
  <b><a href="#-quickstart">Quickstart</a></b> ·
  <b><a href="#-what-it-scans">What it scans</a></b> ·
  <b><a href="#%EF%B8%8F-screenshots">Screenshots</a></b> ·
  <b><a href="#-exit-codes">Exit codes</a></b> ·
  <b><a href="#-tests">Tests</a></b>
</p>

**broken-link-checker** is a zero-dependency developer tool that scans a
documentation folder (or any set of HTML/Markdown files) for links that no longer
work — 404s, gone pages, and unresolvable hosts. It follows redirects, reports the
exact file and line of every broken link, and exits non-zero so it drops straight
into CI.

## ⚡ Quickstart

```bash
git clone https://github.com/euron-sde-team/broken-link-checker.git
cd broken-link-checker
npm link                                    # puts `broken-link-checker` on your PATH
broken-link-checker ./docs            # scan a docs folder
broken-link-checker ./docs --base https://docs.example.com   # also resolve relative links
```

No `npm install` needed: the tool has zero dependencies and runs on Node.js 18+
(it uses the built-in `fetch`).

## 🔍 What it scans

| Source | Links found |
|--------|-------------|
| Markdown | inline `[text](url)`, images `![alt](url)`, reference-style `[text]: url` |
| HTML | `href="..."` and `src="..."` on anchors and media |

- **Absolute links** (`http(s)://...`) are fetched and checked; 2xx/3xx is OK,
  4xx/5xx and network errors are broken.
- **Relative links** are reported separately; pass `--base <url>` to resolve and
  check them against a site.
- `mailto:`, `tel:`, `javascript:`, `data:` and `#fragment` links are skipped.
- Redirects are followed (up to 5 hops) and the final status is reported.

## 🖼️ Screenshots

<table>
  <tr>
    <td width="100%"><img src="docs/assets/screenshots/01-cli-demo.png" alt="CLI demo"><br><sub><b>CLI demo.</b> Real output: 5 links scanned, 2 OK, 3 broken (a 404, a 410 Gone, and an unresolvable host), each with its file:line, exit code 1.</sub></td>
  </tr>
</table>

## 🚦 Exit codes

| Code | Meaning |
|------|---------|
| `0` | No broken links found |
| `1` | Broken links found, folder unreadable, or bad usage |

Wire it into CI or a pre-commit hook to catch dead links before they ship.

## 🧪 Tests

```bash
npm test    # 11 tests, node:test, no dependencies, no network
```

Covering link extraction from HTML and Markdown (including line numbers and
scheme-skipping), URL resolution (relative, absolute, protocol-relative), the
checker with an injected fake fetch (200/404/error/redirect), and a full folder
scan.

## 🏗️ Architecture

Zero dependencies by design: the CLI is a small pipeline — an argument parser,
a file walker, an extractor for HTML and Markdown links (with line numbers),
and a checker built on Node's `fetch`. The checker takes an injectable fetch,
so every test runs offline against fake responses.

Full architecture document → [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

### Design decisions

- **Zero dependencies** — Node's built-in `fetch` API, no external HTTP client library. The CLI is a small pipeline: argument parser → file walker → link extractor → checker.
- **Injectable fetch** — the checker takes an injectable fetch function, so every test runs offline against fake responses. No network in tests; no mocking library needed.
- **Line-number extraction** — links are extracted with line numbers (HTML and Markdown), so the report tells you exactly where each broken link is. No guessing, no full-file parsing.
- **Configurable via CLI flags** — concurrency limit, timeout, ignore patterns, and output format (table/JSON) are all CLI flags. No config file; the CLI is self-contained.

<h3 align="center">Built with Euron Code</h3>

<p align="center">This repository was built with <b><a href="https://euron.one/code-agent">Euron Code</a></b>, the terminal coding agent for Euron students — from the people who build these platforms. If you like how this repository is built, come and see what we build with it.</p>

<p align="center">
  <a href="https://euron.one"><img src="https://img.shields.io/badge/Euron-learn_with_industry_experts-6d28d9?style=flat" alt="Euron"></a>
  <a href="https://www.instagram.com/euron_official"><img src="https://img.shields.io/badge/Instagram-E4405F?style=flat-square&logo=instagram&logoColor=white" alt="Instagram"></a>
  <a href="https://www.linkedin.com/company/euronone/posts/"><img src="https://img.shields.io/badge/LinkedIn-0A66C2?style=flat-square&logo=linkedin&logoColor=white" alt="LinkedIn"></a>
  <a href="https://x.com/euron712"><img src="https://img.shields.io/badge/X-000000?style=flat-square&logo=x&logoColor=white" alt="X"></a>
  <a href="https://www.youtube.com/@Euron-official"><img src="https://img.shields.io/badge/YouTube-FF0000?style=flat-square&logo=youtube&logoColor=white" alt="YouTube"></a>
</p>

---

## 📚 Table of contents

- [Why broken-link-checker](#-why-broken-link-checker)
- [Quickstart](#-quickstart)
- [What it scans](#-what-it-scans)
- [Screenshots](#️-screenshots)
- [Exit codes](#-exit-codes)
- [Tests](#-tests)
- [Architecture](docs/ARCHITECTURE.md)
- [Contributing](#-contributing)
- [License](#-license)

## 🤝 Contributing

Issues and pull requests are welcome. Please run `npm test` before opening a PR —
the suite must stay green and must not require network access.

## 📄 License

[MIT](LICENSE) © ENGAGESPHERE TECHNOLOGY PRIVATE LIMITED