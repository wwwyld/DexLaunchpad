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
  } catch {
    res.statusCode = 404;
    res.end("not found");
  }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ headless: true });
const mock = `
const addr = "0x1234000000000000000000000000000000005678";
export const ethers = {
  getAddress: value => value,
  BrowserProvider: class {
    async getNetwork(){ return { chainId: 56n }; }
    async getSigner(){ return { getAddress: async () => window.__wallet }; }
    async getCode(){ return "0x6000"; }
  },
  ContractFactory: class {
    constructor(abi, bytecode, signer) {
      if (!Array.isArray(abi) || !bytecode.startsWith("0x") || !signer) throw new Error("bad artifact");
      this.interface = { encodeDeploy: () => "0x" + "00".repeat(160) };
    }
    async deploy(name, symbol, supply, decimals, holder) {
      window.__deployArgs = { name, symbol, supply: String(supply), decimals, holder };
      return {
        deploymentTransaction: () => ({
          hash: "0x" + "ab".repeat(32),
          wait: async () => ({ status: 1 })
        }),
        waitForDeployment: async () => {},
        getAddress: async () => addr
      };
    }
  },
  Contract: class {
    constructor(address, abi, provider) {}
    async name(){ return window.__deployArgs.name; }
    async symbol(){ return window.__deployArgs.symbol; }
    async decimals(){ return BigInt(window.__deployArgs.decimals); }
    async totalSupply(){ return BigInt(window.__deployArgs.supply) * 10n ** BigInt(window.__deployArgs.decimals); }
    async balanceOf(){ return BigInt(window.__deployArgs.supply) * 10n ** BigInt(window.__deployArgs.decimals); }
  }
};
`;
try {
  const page = await browser.newPage();
  await page.route("https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm", route =>
    route.fulfill({ status: 200, contentType: "text/javascript", body: mock })
  );
  await page.route("**/LaunchToken.json", route =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ abi: [], bytecode: { object: "0x" + "60".repeat(1000) } })
    })
  );
  await page.addInitScript(() => {
    window.__wallet = "0xf5490000000000000000000000000000000090dc";
    window.ethereum = {
      request: async ({ method }) => {
        if (method === "eth_chainId") return "0x38";
        if (method === "eth_requestAccounts" || method === "eth_accounts") return [window.__wallet];
        if (method === "wallet_switchEthereumChain") return null;
        return null;
      },
      on: () => {}
    };
    window.confirm = () => true;
  });
  await page.goto("http://127.0.0.1:" + server.address().port + "/frontend/create-token.html");
  assert.equal(await page.locator("#creation-fee").textContent(), "0");
  assert.equal(await page.locator("[data-payment]").count(), 0);
  await page.locator("#connect-button").click();
  await page.waitForFunction(() => document.querySelector("#create-button").disabled === false);
  await page.locator("#token-name").fill("Test Token");
  await page.locator("#token-symbol").fill("TEST");
  await page.locator("#token-supply").fill("2400000");
  await page.locator("#token-decimals").selectOption("18");
  await page.locator("#token-description").fill("A transparent community project.");
  await page.locator("#token-website").fill("https://example.org");

  await page.locator("#create-form").evaluate(form => form.requestSubmit());
  await page.waitForFunction(() => document.querySelector("#status").textContent.includes("创建成功"));
  assert.equal(await page.locator("#result").isVisible(), true);
  assert.match(await page.locator("#result").textContent(), /平台服务费：0/);
  const profileHref = await page.locator("#result a").filter({ hasText: "打开项目资料页" }).getAttribute("href");
  assert.ok(profileHref.includes("/token/"));
  assert.ok(profileHref.includes("address=0x1234"));
  assert.ok(profileHref.includes("#data="));
  const profilePage = await browser.newPage();
  await profilePage.goto(profileHref);
  await profilePage.waitForSelector(".token-header");
  assert.equal(await profilePage.locator("h1").textContent(), "Test Token");
  assert.equal(await profilePage.locator(".description").textContent(), "A transparent community project.");
  assert.equal(await profilePage.locator(".social-links a").count(), 1);
  await profilePage.close();
  console.log("Direct token deployment and public profile browser tests passed.");
  await page.close();
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
