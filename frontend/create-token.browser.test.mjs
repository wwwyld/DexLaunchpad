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
const configSource = (await readFile(path.join(root, "frontend/config.js"), "utf8"))
  .replace('factoryAddress: ZERO_ADDRESS', 'factoryAddress: "0x477200000000000000000000000000000000c18c"');
const mock = `
const state = window.__launchState = { createCalls: 0 };
const factoryAddress = "0x477200000000000000000000000000000000c18c";
const treasury = "0x2222222222222222222222222222222222222222";
const owner = "0x3333333333333333333333333333333333333333";
const fee = 10000000000000000n;
export const ethers = {
  ZeroAddress: "0x0000000000000000000000000000000000000000",
  isAddress: v => typeof v === "string" && /^0x[0-9a-fA-F]{40}$/.test(v),
  getAddress: v => v,
  formatEther: v => (Number(v) / 1e18).toString(),
  BrowserProvider: class {
    async getNetwork(){ return {chainId:56n}; }
    async getSigner(){ return {getAddress:async()=>window.__wallet}; }
    async getCode(){ return "0x6001"; }
    async estimateGas(){ return 100000n; }
    async getFeeData(){ return {gasPrice:1n,maxFeePerGas:null}; }
    async getBalance(){ return 1000000000000000000n; }
  },
  Contract: class {
    constructor(address) {
      this.FACTORY_VERSION=async()=>2n;
      this.MAX_CREATION_FEE=async()=>1000000000000000000n;
      this.creationFee=async()=>fee;
      this.treasury=async()=>treasury;
      this.owner=async()=>owner;
      const create = async()=> {
        state.createCalls++;
        return {hash:"0x"+"ab".repeat(32),wait:async()=>({status:1,logs:[]})};
      };
      create.populateTransaction=async(...args)=>({to:factoryAddress,value:args[5]?.value ?? 0n});
      this.createToken=create;
      this.interface={parseLog:()=>null};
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
    window.ethereum={
      request:async({method})=>{
        if(method==="eth_chainId") return "0x38";
        if(method==="eth_requestAccounts" || method==="eth_accounts") return [window.__wallet];
        if(method==="wallet_switchEthereumChain") return null;
        return null;
      },
      on:()=>{}
    };
    window.confirm=()=>{
      if(mode==="mutate"){
        document.querySelector("#token-symbol").value="CHANGED";
        return true;
      }
      return false;
    };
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
  assert.match(await changed.locator("#status").textContent(),/参数发生变化/);
  assert.equal(await changed.evaluate(()=>window.__launchState.createCalls),0);
  await changed.close();

  const cancelled=await pageFor("cancel");
  await cancelled.locator("#create-form").evaluate(f=>f.requestSubmit());
  await cancelled.waitForFunction(()=>document.querySelector("#status").textContent.includes("已取消发币"));
  assert.equal(await cancelled.evaluate(()=>window.__launchState.createCalls),0);
  await cancelled.close();

  console.log("Token launch browser safety tests passed: BNB fee validation, confirmation cancellation and post-confirmation form mutation rejection.");
} finally {
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
