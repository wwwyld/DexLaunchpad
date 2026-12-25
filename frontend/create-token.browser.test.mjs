import assert from "node:assert/strict";
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const server = http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    const file = path.resolve(root, pathname.replace(/^\//, ""));
    if (!file.startsWith(path.resolve(root) + path.sep)) throw new Error("invalid path");
    const body = await readFile(file);
    const ext = path.extname(file);
    res.setHeader("content-type", ext === ".html" ? "text/html" : ext === ".css" ? "text/css" : "text/javascript");
    res.end(body);
  } catch { res.statusCode = 404; res.end("not found"); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ headless: true });
const configSource = (await readFile(path.join(root, "frontend/config.js"), "utf8")).replace(/0x98Df00eeA2F3443F0Ff13b2716570D7751b4e37F/i, "0x0000000000000000000000000000000000000000");
const mock = `
export const ethers = {
  ZeroAddress: "0x0000000000000000000000000000000000000000",
  isAddress: v => typeof v === "string" && /^0x[0-9a-fA-F]{40}$/.test(v),
  getAddress: v => v,
  BrowserProvider: class {
    async getNetwork(){ return {chainId:56n}; }
    async getSigner(){ return {getAddress:async()=>window.__wallet}; }
  }
};
`;
try {
  const page = await browser.newPage();
  await page.route("**/config.js*", r => r.fulfill({status:200,contentType:"text/javascript",body:configSource}));
  await page.route("https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm", r => r.fulfill({status:200,contentType:"text/javascript",body:mock}));
  await page.addInitScript(() => {
    window.__wallet = "0xf5490000000000000000000000000000000090dc";
    window.ethereum = {
      request: async ({method}) => {
        if (method === "eth_chainId") return "0x38";
        if (method === "eth_requestAccounts" || method === "eth_accounts") return [window.__wallet];
        if (method === "wallet_switchEthereumChain") return null;
        return null;
      },
      on: () => {}
    };
  });
  await page.goto("http://127.0.0.1:" + server.address().port + "/frontend/create-token.html");
  assert.equal(await page.locator("[data-payment]").count(), 2);
  assert.match(await page.locator('[data-payment="USDT"]').textContent(), /2 USDT/);
  assert.match(await page.locator('[data-payment="BNB"]').textContent(), /0\\.00431 BNB/);
  await page.locator('[data-payment="BNB"]').click();
  assert.equal(await page.locator('[data-payment="BNB"]').getAttribute("aria-pressed"), "true");
  assert.match(await page.locator("#payment-hint").textContent(), /无需 USDT 授权/);
  await page.locator('[data-payment="USDT"]').click();
  assert.equal(await page.locator('[data-payment="USDT"]').getAttribute("aria-pressed"), "true");
  assert.match(await page.locator("#payment-hint").textContent(), /授权 2 USDT/);
  assert.equal(await page.locator("#create-button").isDisabled(), true);
  await page.locator("#connect-button").click();
  await page.waitForFunction(() => document.querySelector("#status").textContent.includes("尚未部署或配置"));
  assert.equal(await page.locator("#create-button").isDisabled(), true);
  console.log("Token launch browser safety test passed: zero Factory address remains fail-closed.");
  await page.close();
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
