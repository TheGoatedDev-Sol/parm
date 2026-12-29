import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { centsPerKg, formatEuros } from "../site/js/rules.js";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const page = read("index.html");

test("the page shows the same prices as the game", () => {
  const prices = page.match(/€[\d,.]*\d/g);
  assert.deepEqual(prices, [formatEuros(centsPerKg(12)), formatEuros(centsPerKg(24))]);
});

test("the prices match the sources", () => {
  const sources = read("docs/SOURCES.md");
  for (const month of [12, 24]) assert.ok(sources.includes(`${formatEuros(centsPerKg(month))}/kg at ${month} months`));
});

test("the page says there is nothing to buy, and that prices can fall", () => {
  assert.match(page, /There is no PARM token to buy\./);
  assert.match(page, /prices can fall/i);
});

test("every file the page uses exists and has a relative path", () => {
  const paths = [...page.matchAll(/(?:src|href|poster)="([^"]+)"/g)].map((match) => match[1]);
  const local = paths.filter((path) => !/^(https:\/\/|#)/.test(path));
  assert.ok(local.length > 0);
  for (const path of local) {
    assert.doesNotMatch(path, /^(\/|[a-z]+:)/i, `${path} would break once the site is in a subfolder`);
    assert.ok(existsSync(new URL(path, root)), `${path} is missing`);
  }
});

test("a shared link shows a picture that exists, at the size the page says", () => {
  const tag = (name) => page.match(new RegExp(`(?:property|name)="${name}" content="([^"]+)"`))[1];
  assert.equal(tag("twitter:card"), "summary_large_image");
  const site = tag("og:url");
  assert.match(site, /^https:\/\/.+\/$/);
  assert.ok(tag("og:image").startsWith(site));
  const picture = readFileSync(new URL(tag("og:image").slice(site.length), root));
  assert.deepEqual([picture.readUInt32BE(16), picture.readUInt32BE(20)], [Number(tag("og:image:width")), Number(tag("og:image:height"))]);
  assert.match(tag("og:description"), /no token to buy/);
});

test("every link within the page leads somewhere", () => {
  const targets = [...page.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]);
  assert.ok(targets.length > 0);
  for (const target of targets) assert.ok(page.includes(` id="${target}"`), `#${target} is missing`);
});

test("every script the page needs is loaded up front", () => {
  const listed = [...page.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map((match) => match[1]);
  const needed = new Set();
  const follow = (path) => {
    for (const [, name] of read(path).matchAll(/from "\.\/([^"]+)"/g)) {
      const file = `site/js/${name}`;
      if (!needed.has(file)) {
        needed.add(file);
        follow(file);
      }
    }
  };
  follow("site/js/main.js");
  assert.deepEqual(listed.sort(), [...needed].sort());
});

test("the page can only load its own files, and has no inline code", () => {
  const policy = page.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(policy, /default-src 'none'/);
  assert.doesNotMatch(policy, /unsafe|\*|https?:|data:|blob:/);
  assert.doesNotMatch(page, /\sstyle=|\son[a-z]+=|<style|<script(?![^>]*\ssrc=)/i);
});
