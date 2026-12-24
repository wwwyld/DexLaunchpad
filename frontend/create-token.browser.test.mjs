import assert from "node:assert/strict";
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const server = http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    const relative = pathname.replace(/^\\//, "");
    const file = path.resolve(root, relative);
    if (!file.startsWith(path.resolve(root) + path.sep)) throw new Error("invalid path");
    const body = await readFile(file);
    const ext = path.extname(file);
    res.setHeader("content-type", ext === ".html" ? "text/html" : ext === ".css" ? "text/css" : "text/javascript");
    res.end(body);
  } catch { res.statusCode = 404; res.end("not found"); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ headless: true });
const configSource = (await readFile(path.join(root, "frontend/config.js"), "utf8"))
  .replace("factoryAddress: ZERO_ADDRESS", 'factoryAddress: "0x477200000000000000000000000000000000c18c"');
const mock = `
const state = window.__launchState = { createCalls: 0 };
const factory = "0x477200000000000000000000000000000000c18c";
const treasury = "0x2222222222222222222222222222222222222222";
const usdt = "0x55d398326f99059fF775485246999027B3197955";
const fee = 5000000000000000000n;
export const ethers = {
  ZeroAddress: "0x0000000000000000000000000000000000000000",
  isAddress: v => typeof v === "string" && /^0x[0-9a-fA-F]{40}$/.test(v),
  getAddress: v => v,
  formatUnits: (v,d) => (Number(v)/10**d).toString(),
  BrowserProvider: class {
    async getNetwork(){return {chainId:56n};}
    async getSigner(){return {getAddress:async()=>window.__wallet};}
    async getCode(){return "0x6001";}
  },
  Contract: class {
    constructor(address) {
      if(address.toLowerCase()===factory.toLowerCase()) {
        this.FACTORY_VERSION=async()=>1n; this.MAX_CREATION_FEE=async()=>fee;
        this.creationFee=async()=>fee; this.treasury=async()=>treasury; this.paymentToken=async()=>usdt;
        this.createToken=async()=>{state.createCalls++;return {hash:"0x"+"ab".repeat(32),wait:async()=>({status:1,logs:[]})};};
        this.interface={parseLog:()=>null};
      } else {
        this.decimals=async()=>18n; this.symbol=async()=>"USDT";
        this.balanceOf=async()=>100n*10n**18n; this.allowance=async()=>fee;
      }
    }
  }
};
`;
async function pageFor(mode) {
  const page=await browser.newPage();
  await page.route("**/config.js*",r=>r.fulfill({status:200,contentType:"text/javascript",body:configSource}));
  await page.route("https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm",r=>r.fulfill({status:200,contentType:"text/javascript",body:mock}));
  await page.addInitScript(mode=>{
    window.__wallet="0xf5490000000000000000000000000000000090dc";
    window.ethereum={request:async({method})=>method==="eth_chainId"?"0x38":method==="eth_requestAccounts"?[window.__wallet]:null,on:()=>{}};
    window.confirm=()=>{if(mode==="mutate"){document.querySelector("#token-symbol").value="CHANGED";return true;}return false;};
  },mode);
  await page.goto("http://127.0.0.1:"+server.address().port+"/frontend/create-token.html");
  await page.locator("#token-name").fill("Sample Token");
  await page.locator("#token-symbol").fill("SAMP");
  await page.locator("#token-supply").fill("1000000");
  await page.locator("#connect-button").click();
  return page;
}
try {
  const changed=await pageFor("mutate");
  await changed.locator("#create-form").evaluate(f=>f.requestSubmit());
  await changed.waitForFunction(()=>document.querySelector("#status").dataset.kind==="error");
  assert.match(await changed.locator("#status").textContent(),/代币参数发生变化/);
  assert.equal(await changed.evaluate(()=>window.__launchState.createCalls),0);
  await changed.close();

  const cancelled=await pageFor("cancel");
  await cancelled.locator("#create-form").evaluate(f=>f.requestSubmit());
  await cancelled.waitForFunction(()=>document.querySelector("#status").textContent.includes("已取消发币"));
  assert.equal(await cancelled.evaluate(()=>window.__launchState.createCalls),0);
  await cancelled.close();

  console.log("Token launch browser safety tests passed: confirmation cancellation and post-confirmation form mutation rejection.");
} finally {
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
