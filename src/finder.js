"use strict";

const fs = require("node:fs");
const path = require("node:path");

/**
 * Resolve a possibly-relative href against a base URL.
 * Returns null when the href should be skipped (fragment, empty, bad base,
 * non-http(s) scheme). Without a base, absolute http(s) URLs are returned
 * as-is and relative hrefs are returned unchanged, so callers can report
 * them (e.g. as "local") instead of dropping them.
 * @param {string} href
 * @param {string} base
 * @returns {string|null}
 */
function resolveUrl(href, base) {
  if (!href) return null;
  const h = href.trim();
  if (h === "" || h.startsWith("#")) return null;
  if (/^(mailto:|tel:|javascript:|data:|#)/i.test(h)) return null;

  let candidate = h;
  if (candidate.startsWith("//")) candidate = "https:" + candidate;

  if (base) {
    try {
      const u = new URL(candidate, new URL(base));
      if (u.protocol !== "http:" && u.protocol !== "https:") return null;
      return u.href;
    } catch {
      return null;
    }
  }

  // No base: only absolute URLs parse here. Relative hrefs throw, and are
  // kept verbatim for the caller to report rather than fetched or dropped.
  try {
    const u = new URL(candidate);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.href;
  } catch {
    return h;
  }
}

/**
 * Extract links from HTML or Markdown content.
 * @param {string} content - file content
 * @param {string|null} baseUrl - base URL for resolving relative links (null for folder scans without a site)
 * @returns {{href: string, line: number}[]}
 */
function extractLinks(content, baseUrl) {
  const out = [];
  const seen = new Set();
  const push = (raw, line) => {
    const resolved = resolveUrl(raw, baseUrl);
    if (!resolved || seen.has(resolved)) return;
    seen.add(resolved);
    out.push({ href: resolved, line });
  };

  const lines = content.split(/\r?\n/);

  // HTML: href="..." and src="..." (single or double quotes)
  const htmlRe = /(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  // Markdown: [text](url) and ![alt](url), plus reference-style [text]: url
  const mdRe = /!?\[[^\]\n]*\]\(\s*([^)\s]+)[^)]*\)/g;
  const mdRefRe = /^\s*\[[^\]]+\]:\s*(\S+)/gm;

  // Track line numbers by scanning line by line for both syntaxes.
  lines.forEach((line, idx) => {
    let m;
    htmlRe.lastIndex = 0;
    while ((m = htmlRe.exec(line)) !== null) push(m[1] ?? m[2], idx + 1);
    mdRe.lastIndex = 0;
    while ((m = mdRe.exec(line)) !== null) push(m[1], idx + 1);
    mdRefRe.lastIndex = 0;
    while ((m = mdRefRe.exec(line)) !== null) push(m[1], idx + 1);
  });

  return out;
}

/**
 * Check a list of links. Accepts an injectable fetch for tests.
 * @param {{href: string, file?: string, line?: number}[]} links
 * @param {{fetch?: Function, maxRedirects?: number, timeoutMs?: number}} [opts]
 * @returns {Promise<{ok: object[], broken: object[], total: number}>}
 */
async function checkLinks(links, opts = {}) {
  const doFetch = opts.fetch || globalThis.fetch;
  const maxRedirects = opts.maxRedirects ?? 5;
  const timeoutMs = opts.timeoutMs ?? 10000;
  const ok = [];
  const broken = [];

  await Promise.all(
    links.map(async (link) => {
      let url = link.href;
      for (let hop = 0; hop <= maxRedirects; hop++) {
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), timeoutMs);
          const res = await doFetch(url, {
            method: "GET",
            redirect: "manual",
            signal: ctrl.signal,
            headers: { "User-Agent": "broken-link-checker/1.0" },
          });
          clearTimeout(timer);

          const status = res.status;
          const location = res.headers && (res.headers.get ? res.headers.get("location") : res.headers.location);

          if (status >= 300 && status < 400 && location) {
            url = new URL(location, url).href;
            continue;
          }
          if (status >= 200 && status < 400) {
            ok.push({ ...link, status });
          } else {
            broken.push({ ...link, status });
          }
          return;
        } catch (err) {
          broken.push({ ...link, status: "error", error: String(err && err.message ? err.message : err) });
          return;
        }
      }
      broken.push({ ...link, status: "too-many-redirects" });
    })
  );

  return { ok, broken, total: links.length };
}

/**
 * Recursively find markdown/html/text files in a folder.
 * @param {string} dir
 * @returns {string[]}
 */
function findFiles(dir) {
  const out = [];
  const skip = new Set(["node_modules", ".git", "dist", "build", "vendor", ".next"]);
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) {
        if (!skip.has(entry.name)) walk(full);
      } else if (/\.(md|markdown|html?|txt)$/i.test(entry.name)) {
        out.push(full);
      }
    }
  };
  walk(dir);
  return out;
}

/**
 * Scan a folder for broken links. Relative links are reported as
 * "local" and checked only if a baseUrl is provided.
 * @param {string} dir
 * @param {{fetch?: Function, baseUrl?: string}} [opts]
 * @returns {Promise<{ok: object[], broken: object[], total: number, local: object[]}>}
 */
async function scanFolder(dir, opts = {}) {
  const files = findFiles(dir);
  const links = [];
  const local = [];

  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    const rel = path.relative(dir, file);
    const found = extractLinks(content, opts.baseUrl || null);
    for (const l of found) {
      links.push({ ...l, file: rel });
    }
  }

  // Split absolute (checkable) from relative-local (reported, not fetched).
  const absolute = links.filter((l) => /^https?:\/\//i.test(l.href));
  const relative = links.filter((l) => !/^https?:\/\//i.test(l.href));

  const result = await checkLinks(absolute, opts);
  return {
    ok: result.ok,
    broken: result.broken,
    total: links.length,
    local: relative,
  };
}

module.exports = { extractLinks, checkLinks, scanFolder, resolveUrl, findFiles };