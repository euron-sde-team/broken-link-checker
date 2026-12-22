"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  extractLinks,
  checkLinks,
  scanFolder,
  resolveUrl,
} = require("../src/finder.js");

// ---- extractLinks: HTML ----------------------------------------------------

test("extractLinks: finds href from HTML anchors", () => {
  const html = '<a href="/docs/intro">Intro</a><a href="https://x.dev">X</a>';
  const links = extractLinks(html, "https://site.dev/guide");
  assert.deepStrictEqual(links.map((l) => l.href), [
    "https://site.dev/docs/intro",
    "https://x.dev/",
  ]);
});

test("extractLinks: finds src from img tags", () => {
  const html = '<img src="/assets/logo.png">';
  const links = extractLinks(html, "https://site.dev/page");
  assert.deepStrictEqual(links.map((l) => l.href), [
    "https://site.dev/assets/logo.png",
  ]);
});

test("extractLinks: skips mailto, tel, javascript, anchors and empty href", () => {
  const html =
    '<a href="mailto:a@b.c">m</a><a href="tel:123">t</a>' +
    '<a href="javascript:void(0)">j</a><a href="#section">s</a><a href="">e</a>';
  const links = extractLinks(html, "https://site.dev/");
  assert.deepStrictEqual(links, []);
});

test("extractLinks: records line numbers", () => {
  const html = "<p>hi</p>\n<a href=\"/a\">A</a>\n<a href=\"/b\">B</a>";
  const links = extractLinks(html, "https://site.dev/");
  assert.deepStrictEqual(
    links.map((l) => l.line),
    [2, 3]
  );
});

// ---- extractLinks: Markdown ------------------------------------------------

test("extractLinks: finds markdown inline links and images", () => {
  const md = "See [docs](/docs/a) and ![logo](/img/logo.png).\nRef [x](https://x.dev).";
  const links = extractLinks(md, "https://site.dev/guide");
  assert.deepStrictEqual(links.map((l) => l.href), [
    "https://site.dev/docs/a",
    "https://site.dev/img/logo.png",
    "https://x.dev/",
  ]);
});

test("extractLinks: markdown skips non-http schemes", () => {
  const md = "[m](mailto:x@y.z) [t](tel:1) [a](#top)";
  const links = extractLinks(md, "https://site.dev/");
  assert.deepStrictEqual(links, []);
});

// ---- extractLinks: no base ------------------------------------------------

test("extractLinks: without a base, relative links are kept verbatim", () => {
  const md = "[setup](./setup.md)\n\n<img src=\"img/logo.png\">";
  const links = extractLinks(md, null);
  assert.deepStrictEqual(links, [
    { href: "./setup.md", line: 1 },
    { href: "img/logo.png", line: 3 },
  ]);
});

test("extractLinks: without a base, absolute links stay absolute and ignored schemes are skipped", () => {
  const html =
    '<a href="https://x.dev">X</a><a href="mailto:a@b.c">m</a>' +
    '<a href="tel:123">t</a><a href="javascript:void(0)">j</a>' +
    '<a href="data:text/plain,hi">d</a><a href="#section">s</a>';
  const links = extractLinks(html, null);
  assert.deepStrictEqual(links, [{ href: "https://x.dev/", line: 1 }]);
});

// ---- resolveUrl ------------------------------------------------------------

test("resolveUrl: relative, absolute and protocol-relative", () => {
  assert.strictEqual(
    resolveUrl("/a/b", "https://site.dev/x/y"),
    "https://site.dev/a/b"
  );
  assert.strictEqual(
    resolveUrl("c/d", "https://site.dev/x/y"),
    "https://site.dev/x/c/d"
  );
  assert.strictEqual(
    resolveUrl("https://other.dev/z", "https://site.dev/"),
    "https://other.dev/z"
  );
  assert.strictEqual(
    resolveUrl("//cdn.dev/a", "https://site.dev/"),
    "https://cdn.dev/a"
  );
});

test("resolveUrl: without a base, relative hrefs are returned unchanged", () => {
  assert.strictEqual(resolveUrl("./setup.md", null), "./setup.md");
  assert.strictEqual(resolveUrl("img/logo.png", null), "img/logo.png");
  assert.strictEqual(resolveUrl("/docs/intro", null), "/docs/intro");
  assert.strictEqual(resolveUrl("//cdn.dev/a", null), "https://cdn.dev/a");
  assert.strictEqual(resolveUrl("https://x.dev/z", null), "https://x.dev/z");
  assert.strictEqual(resolveUrl("ftp://x.dev/z", null), null);
});

test("resolveUrl: without a base, ignored schemes still return null", () => {
  for (const href of ["mailto:a@b.c", "tel:123", "javascript:void(0)", "data:text/plain,hi", "#frag", ""]) {
    assert.strictEqual(resolveUrl(href, null), null);
  }
});

// ---- checkLinks ------------------------------------------------------------

test("checkLinks: 200 is ok, 404 and errors are broken", async () => {
  const fakeFetch = async (url) => {
    if (url.endsWith("/ok")) return { status: 200, ok: true };
    if (url.endsWith("/gone")) return { status: 404, ok: false };
    throw new Error("network down");
  };
  const links = [
    { href: "https://site.dev/ok", file: "a", line: 1 },
    { href: "https://site.dev/gone", file: "a", line: 2 },
    { href: "https://site.dev/dead", file: "a", line: 3 },
  ];
  const result = await checkLinks(links, { fetch: fakeFetch });
  assert.strictEqual(result.broken.length, 2);
  assert.strictEqual(result.ok.length, 1);
  assert.strictEqual(result.broken[0].status, 404);
  assert.strictEqual(result.broken[1].status, "error");
});

test("checkLinks: 3xx redirects followed report final status", async () => {
  const fakeFetch = async (url) => {
    if (url.endsWith("/moved")) return { status: 301, ok: false, location: "https://site.dev/new" };
    return { status: 200, ok: true };
  };
  const result = await checkLinks(
    [{ href: "https://site.dev/moved", file: "a", line: 1 }],
    { fetch: fakeFetch, maxRedirects: 3 }
  );
  assert.strictEqual(result.ok.length, 1);
});

test("checkLinks: empty input gives empty result", async () => {
  const result = await checkLinks([], { fetch: async () => ({ status: 200, ok: true }) });
  assert.deepStrictEqual(result.broken, []);
  assert.deepStrictEqual(result.ok, []);
});

// ---- scanFolder ------------------------------------------------------------

test("scanFolder: finds and reports links in a docs folder", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "blc-"));
  fs.mkdirSync(path.join(dir, "docs"));
  fs.writeFileSync(
    path.join(dir, "docs", "guide.md"),
    "# Guide\n\n[home](https://site.dev/) [gone](https://site.dev/gone)\n"
  );
  fs.writeFileSync(
    path.join(dir, "index.html"),
    '<a href="/rel">Rel</a>'
  );
  const fakeFetch = async (url) => {
    if (url.endsWith("/gone")) return { status: 404, ok: false };
    return { status: 200, ok: true };
  };
  try {
    const result = await scanFolder(dir, { fetch: fakeFetch });
    const brokenHrefs = result.broken.map((b) => b.href);
    assert.ok(brokenHrefs.includes("https://site.dev/gone"));
    // relative link in html resolved against the site root or skipped gracefully
    assert.ok(result.total >= 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("scanFolder: without a base, relative links are reported as local with file and line", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "blc-"));
  fs.writeFileSync(
    path.join(dir, "guide.md"),
    "# Guide\n\n[setup](./setup.md) [mail](mailto:a@b.c) [top](#top)\n[ext](https://site.dev/ok)\n"
  );
  fs.writeFileSync(
    path.join(dir, "index.html"),
    '<img src="img/logo.png">\n<a href="tel:123">t</a>\n'
  );
  const fetched = [];
  const fakeFetch = async (url) => {
    fetched.push(url);
    return { status: 200, ok: true };
  };
  try {
    const result = await scanFolder(dir, { fetch: fakeFetch });
    assert.strictEqual(result.total, 3);
    assert.deepStrictEqual(result.local, [
      { href: "./setup.md", line: 3, file: "guide.md" },
      { href: "img/logo.png", line: 1, file: "index.html" },
    ]);
    // Relative (local) links are never fetched.
    assert.deepStrictEqual(fetched, ["https://site.dev/ok"]);
    assert.deepStrictEqual(result.ok.map((l) => l.href), ["https://site.dev/ok"]);
    assert.deepStrictEqual(result.broken, []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("scanFolder: with a base, relative links are resolved and checked, not local", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "blc-"));
  fs.writeFileSync(
    path.join(dir, "guide.md"),
    "[setup](./setup.md) [gone](https://site.dev/gone)\n"
  );
  const fakeFetch = async (url) => {
    if (url.endsWith("/gone")) return { status: 404, ok: false };
    return { status: 200, ok: true };
  };
  try {
    const result = await scanFolder(dir, {
      fetch: fakeFetch,
      baseUrl: "https://site.dev/docs/",
    });
    assert.deepStrictEqual(result.local, []);
    assert.deepStrictEqual(result.ok.map((l) => l.href), ["https://site.dev/docs/setup.md"]);
    assert.deepStrictEqual(result.broken.map((l) => l.href), ["https://site.dev/gone"]);
    assert.strictEqual(result.total, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});