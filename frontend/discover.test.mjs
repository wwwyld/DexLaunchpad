import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const html = read("./discover.html");
const js = read("./discover.js");
const config = read("./config.js");
const sitemap = read("./sitemap.xml");
const robots = read("./robots.txt");

test("Discover page contains every control used by its client script", () => {
  for (const id of ["language-toggle", "search", "sort", "refresh", "updated", "status", "tokens"]) {
    assert.match(html, new RegExp('id="' + id + '"'), "missing DOM id: " + id);
    assert.match(js, new RegExp('\\$\\("' + id + '"\\)'), "script references missing id: " + id);
  }
});

test("Discover feed is scoped to BNB Chain and uses GeckoTerminal's documented API", () => {
  assert.match(js, /const API = "https:\/\/api\.geckoterminal\.com\/api\/v2"/);
  assert.match(js, /\/networks\/bsc\/new_pools\?include=/);
  assert.match(js, /include=base_token,quote_token,dex/);
  assert.doesNotMatch(js, /api\.dexscreener\.com/);
});

test("Discovery page labels third-party data and avoids audit or safety guarantees", () => {
  assert.match(html, /GeckoTerminal/);
  assert.match(html, /第三方新池子/);
  assert.match(html, /not necessarily launched or audited/i);
  assert.match(html, /不构成投资建议/);
});

test("SEO sitemap and robots file point to the deployed GitHub Pages site", () => {
  assert.match(robots, /Sitemap: https:\/\/wwwyld\.github\.io\/DexLaunchpad\/sitemap\.xml/);
  assert.match(sitemap, /<urlset/);
  for (const path of ["/", "/discover.html", "/create-token.html", "/create-liquidity.html", "/manage-v2-liquidity.html"]) {
    assert.ok(sitemap.includes("https://wwwyld.github.io/DexLaunchpad" + path), "missing sitemap URL " + path);
  }
});


test("external explorer links and clipboard action require valid EVM addresses", () => {
  assert.match(js, /const isAddress = \(value\) => \/\^0x\[a-fA-F0-9\]\{40\}\$\//);
  assert.match(js, /if\(isAddress\(baseAddress\)\)/);
  assert.match(js, /if\(isAddress\(poolAddress\)\)/);
});

test("all local assets referenced by Discover exist", () => {
  for (const path of ["./discover.css", "./config.js", "./analytics.js", "./discover.js"]) {
    assert.ok(existsSync(new URL(path, import.meta.url)), "missing local asset: " + path);
  }
});

test("analytics remains opt-in and existing free token creation config is retained", () => {
  assert.match(config, /platformCreationFee:\s*"0"/);
  assert.match(config, /goatCounterUrl:\s*""/);
  assert.match(html, /href="\.\/create-token\.html"/);
});

test("discovered token trade links use PancakeSwap BSC deep links and validated token addresses", () => {
  assert.match(js, /const WBNB = "0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c"/);
  assert.match(js, /const tradeToken=isAddress\(baseAddress\).*isAddress\(quoteAddress\)/);
  assert.match(js, /new URLSearchParams\(\{chain:"bsc",inputCurrency:"BNB",outputCurrency:tradeToken\}\)/);
  assert.match(js, /https:\/\/pancakeswap\.finance\/swap\?/);
  assert.match(js, /discover-pancakeswap-trade/);
});
