#!/usr/bin/env node
"use strict";

const path = require("node:path");
const { scanFolder } = require("../src/finder.js");

function printHelp() {
  console.log(`euron-broken-link-checker - scan a website or docs folder for broken links

Usage:
  euron-broken-link-checker <folder>          Scan .md/.html/.txt files in a folder
  euron-broken-link-checker <folder> --base <url>   Also resolve+check relative links against <url>

Options:
  --base <url>   Base URL for resolving relative links (folder scans)
  --timeout <ms> Per-request timeout (default 10000)
  --help         Show this help

Exit codes:
  0  no broken links found
  1  broken links found (or bad usage)

Examples:
  euron-broken-link-checker ./docs
  euron-broken-link-checker ./docs --base https://docs.example.com
`);
}

async function main(argv) {
  if (argv.includes("--help") || argv.length === 0) {
    printHelp();
    return argv.includes("--help") ? 0 : 1;
  }

  const dir = path.resolve(argv[0]);
  let baseUrl = null;
  let timeoutMs = 10000;

  for (let i = 1; i < argv.length; i++) {
    if (argv[i] === "--base") baseUrl = argv[++i];
    else if (argv[i] === "--timeout") timeoutMs = Number(argv[++i]);
  }

  let result;
  try {
    result = await scanFolder(dir, { baseUrl, timeoutMs });
  } catch (err) {
    console.error(`broken-link-checker: ${err.message}`);
    return 1;
  }

  const { ok, broken, local, total } = result;

  console.log(`Scanned ${total} link(s) in ${dir}`);
  if (ok.length > 0) console.log(`  OK:       ${ok.length}`);
  if (local.length > 0)
    console.log(`  local:    ${local.length} (relative, not checked; use --base to resolve)`);
  if (broken.length > 0) {
    console.log(`  BROKEN:   ${broken.length}`);
    for (const b of broken) {
      const loc = b.file ? `${b.file}:${b.line}` : `line ${b.line}`;
      const reason = b.status === "error" ? b.error : `HTTP ${b.status}`;
      console.log(`    ✗ ${b.href}  (${loc}, ${reason})`);
    }
    return 1;
  }

  console.log("No broken links found.");
  return 0;
}

main(process.argv.slice(2)).then((code) => {
  process.exitCode = code;
});