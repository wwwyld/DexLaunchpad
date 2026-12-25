import assert from "node:assert/strict";
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const server = http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    const relative = pathname === "/" ? "frontend/manage-v2-liquidity.html" : pathname.replace(/^\//, "");
    const file = path.resolve(root, relative);
    if (!file.startsWith(path.resolve(root) + path.sep)) throw new Error("invalid path");
    const body = await readFile(file);
    const ext = path.extname(file);
    res.setHeader("content-type", ext === ".html" ? "text/html" :
      ext === ".css" ? "text/css" :
      ext === ".js" || ext === ".mjs" ? "text/javascript" : "application/octet-stream");
    res.end(body);
  } catch { res.statusCode = 404; res.end("not found"); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
const browser = await chromium.launch({ headless: true });
const wallet = "0xf5490000000000000000000000000000000090dc";
const token = "0x1111111111111111111111111111111111111111";
const pairAddress = "0x9999999999999999999999999999999999999999";
const wbnb = "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c";
const router = "0x10ED43C718714eb63d5aA57B78B54704E256024E";
const factory = "0xcA143Ce32Fe78f1f7019d7d551a6402fC5350c73";

const mock = String.raw`
  const wallet = "WALLET_PLACEHOLDER", token = "TOKEN_PLACEHOLDER", pairAddress = "PAIR_PLACEHOLDER";
  const wbnb = "WBNB_PLACEHOLDER", routerAddress = "ROUTER_PLACEHOLDER", factoryAddress = "FACTORY_PLACEHOLDER";
  const scenario = new URLSearchParams(location.search).get("scenario") || "success";
  const state = { lp: scenario === "no-lp" ? 0n : 1000000000000000000n,
    reserveToken: 1000000000000000000000n, reserveWbnb: 1000000000000000000n,
    allowance: scenario === "preapproved-pool-shift" ? 1000000000000000000n : 0n,
    approved: 0n, removed: null, tokenBalance: 0n,
    nativeBalance: 1000000000000000000n, calls: [], reserveReads: 0,
    waitStarted: false, releaseWait: null };
  globalThis.__v2Mock = state;
  const format = (value, decimals) => {
    const n = BigInt(value), d = 10n ** BigInt(decimals);
    const whole = n / d, frac = (n % d).toString().padStart(decimals, "0").replace(/0+$/, "");
    return frac ? whole + "." + frac : whole.toString();
  };
  export const ethers = {
    ZeroAddress: "0x0000000000000000000000000000000000000000",
    isAddress: v => typeof v === "string" && /^0x[0-9a-fA-F]{40}$/.test(v),
    getAddress: v => v,
    parseEther: v => BigInt(Math.round(Number(v) * 1e9)) * 1000000000n,
    formatEther: v => format(v, 18),
    formatUnits: (v, d) => format(v, Number(d)),
    BrowserProvider: class {
      async getSigner() { return { getAddress: async () => wallet }; }
      async getNetwork() { return { chainId: scenario === "wrong-chain" ? 97n : 56n }; }
      async getCode() { return "0x6001"; }
      async getBalance() { return state.nativeBalance; }
      async getFeeData() { return { gasPrice: 1000000000n, maxFeePerGas: null }; }
    },
    Contract: class {
      constructor(address) {
        this.address = address;
        if (address === token) {
          this.name = async () => "Sample Token";
          this.symbol = async () => "SAMP";
          this.decimals = async () => 18;
          this.balanceOf = async () => state.tokenBalance;
        }
        if (address === factoryAddress) this.getPair = async () =>
          scenario === "no-pair" ? "0x0000000000000000000000000000000000000000" : pairAddress;
        if (address === routerAddress) {
          this.factory = async () => factoryAddress;
          this.WETH = async () => wbnb;
          this.removeLiquidityETH = async (...args) => {
            state.calls.push(args.map(v => typeof v === "bigint" ? v.toString() : v));
            state.removed = args[1];
            state.lp -= args[1];
            state.tokenBalance += 50000000000000000000n;
            state.nativeBalance += 50000000000000000n;
            return { hash: "0x" + "a".repeat(64), gasPrice: 1000000000n,
              wait: async () => {
                if (scenario === "delayed-withdraw") {
                  state.waitStarted = true;
                  await new Promise(resolve => { state.releaseWait = resolve; });
                }
                return { status: 1, gasUsed: 0n, gasPrice: 1000000000n };
              } };
          };
          this.removeLiquidityETH.estimateGas = async () => 180000n;
        }
        if (address === pairAddress) {
          this.token0 = async () => token;
          this.token1 = async () => wbnb;
          this.getReserves = async () => {
            state.reserveReads++;
            if (scenario === "preapproved-pool-shift" && state.reserveReads >= 3) {
              return [state.reserveToken * 2n, state.reserveWbnb * 2n, 0];
            }
            return [state.reserveToken, state.reserveWbnb, 0];
          };
          this.totalSupply = async () => 10000000000000000000n;
          this.balanceOf = async () => state.lp;
          this.allowance = async () => state.allowance;
          this.approve = async (_spender, amount) => {
            if (scenario === "pool-shift-during-approval") {
              state.lp = 2000000000000000000n;
              state.reserveToken = 2000000000000000000000n;
              state.reserveWbnb = 2000000000000000000n;
            }
            if (scenario === "token-change-during-approval") {
              const input = document.querySelector("#token-address");
              input.value = "0x2222222222222222222222222222222222222222";
              input.dispatchEvent(new Event("input", { bubbles: true }));
            }
            state.approved = amount;
            state.allowance = amount;
            return { wait: async () => ({ status: 1 }) };
          };
          this.approve.estimateGas = async () => 50000n;
        }
      }
    }
  };
`.replaceAll("WALLET_PLACEHOLDER", wallet).replaceAll("TOKEN_PLACEHOLDER", token)
 .replaceAll("PAIR_PLACEHOLDER", pairAddress).replaceAll("WBNB_PLACEHOLDER", wbnb)
 .replaceAll("ROUTER_PLACEHOLDER", router).replaceAll("FACTORY_PLACEHOLDER", factory);

async function setup(page, scenario = "success") {
  await page.route("https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm", route =>
    route.fulfill({ status: 200, contentType: "text/javascript", body: mock }));
  await page.addInitScript(({ walletAddress, testScenario }) => {
    const changedWallet = "0xf5490000000000000000000000000000000090dd";
    window.ethereum = {
      request: async ({ method }) => {
        if (method === "eth_requestAccounts") return [walletAddress];
        if (method === "eth_accounts") {
          return testScenario === "account-change-during-confirm" &&
            window.__v2Mock?.confirmationPassed ? [changedWallet] : [walletAddress];
        }
        if (method === "eth_chainId") {
          return testScenario === "chain-change-during-confirm" &&
            window.__v2Mock?.confirmationPassed ? "0x61" : "0x38";
        }
        return null;
      },
      on: () => {}
    };
    window.confirm = () => {
      if (window.__v2Mock) window.__v2Mock.confirmationPassed = true;
      if (testScenario === "pool-shift-during-confirm" && window.__v2Mock) {
        window.__v2Mock.reserveToken *= 2n;
        window.__v2Mock.reserveWbnb *= 2n;
      }
      return true;
    };
  }, { walletAddress: wallet, testScenario: scenario });
  await page.goto("http://127.0.0.1:" + address.port + "/frontend/manage-v2-liquidity.html?scenario=" + scenario);
  await page.locator("#token-address").fill(token);
  await page.getByRole("button", { name: "连接钱包" }).click();
}

try {
  const page = await browser.newPage();
  await setup(page);
  await page.getByRole("button", { name: "读取 V2 LP 余额" }).click();
  await page.locator("#token-metadata").waitFor();
  assert.match(await page.locator("#token-metadata").textContent(), /Sample Token（SAMP）/);
  assert.equal(await page.locator("#withdraw-button").isDisabled(), false);
  assert.match(await page.locator("#position-details").textContent(), /钱包 LP 余额：1/);
  assert.match(await page.locator("#position-details").textContent(), /当前份额：10\.00%/);
  await page.locator("#withdraw-percent").selectOption("50");
  await page.getByRole("button", { name: "授权并撤出流动性" }).click();
  await page.getByText(/撤出成功/).waitFor();
  assert.match(await page.locator("#status").textContent(), /到账估算（按交易前后钱包余额净变化，BNB 已加回本次 Gas）：50 SAMP \+ 0\.05 BNB/);
  const result = await page.evaluate(() => ({
    lp: window.__v2Mock.lp.toString(),
    approved: window.__v2Mock.approved.toString(),
    removed: window.__v2Mock.removed.toString(),
    args: window.__v2Mock.calls[0]
  }));
  assert.equal(result.lp, "500000000000000000");
  assert.equal(result.approved, "500000000000000000");
  assert.equal(result.removed, "500000000000000000");
  assert.equal(result.args[0], token);
  assert.equal(result.args[2], "49750000000000000000");
  assert.equal(result.args[3], "49750000000000000");
  assert.equal(result.args[4], wallet);
  await page.locator("#token-address").fill("0x2222222222222222222222222222222222222222");
  assert.equal(await page.locator("#withdraw-button").isDisabled(), true,
    "changing token input must invalidate the previously loaded LP position");
  assert.equal(await page.locator("#position-details").isHidden(), true);
  await page.close();

  const shiftedPool = await browser.newPage();
  await setup(shiftedPool, "pool-shift-during-approval");
  await shiftedPool.getByRole("button", { name: "读取 V2 LP 余额" }).click();
  await shiftedPool.locator("#withdraw-percent").selectOption("50");
  await shiftedPool.getByRole("button", { name: "授权并撤出流动性" }).click();
  await shiftedPool.getByText(/撤出成功/).waitFor();
  const shifted = await shiftedPool.evaluate(() => ({
    lp: window.__v2Mock.lp.toString(),
    args: window.__v2Mock.calls[0]
  }));
  assert.equal(shifted.lp, "1500000000000000000");
  assert.equal(shifted.args[1], "500000000000000000",
    "withdrawal LP amount must remain the originally selected exact LP quantity");
  assert.equal(shifted.args[2], "99500000000000000000",
    "minimum token amount must use fresh reserves and the exact selected LP amount after approval");
  assert.equal(shifted.args[3], "99500000000000000",
    "minimum BNB amount must use fresh reserves and the exact selected LP amount after approval");
  await shiftedPool.close();

  // Existing LP allowance must not bypass the final reserve refresh.
  const preapprovedShift = await browser.newPage();
  await setup(preapprovedShift, "preapproved-pool-shift");
  await preapprovedShift.getByRole("button", { name: "读取 V2 LP 余额" }).click();
  await preapprovedShift.locator("#withdraw-percent").selectOption("50");
  await preapprovedShift.getByRole("button", { name: "授权并撤出流动性" }).click();
  await preapprovedShift.getByText(/撤出成功/).waitFor();
  const preapproved = await preapprovedShift.evaluate(() => ({
    approved: window.__v2Mock.approved.toString(),
    args: window.__v2Mock.calls[0],
    reserveReads: window.__v2Mock.reserveReads
  }));
  assert.equal(preapproved.approved, "0",
    "an existing allowance should not trigger another approval transaction");
  assert.equal(preapproved.args[1], "500000000000000000");
  assert.equal(preapproved.args[2], "99500000000000000000",
    "existing allowance path must refresh reserves and calculate minToken from latest reserves");
  assert.equal(preapproved.args[3], "99500000000000000",
    "existing allowance path must refresh reserves and calculate minBnb from latest reserves");
  assert.ok(preapproved.reserveReads >= 3,
    "withdrawal must read reserves again immediately before submitting even with existing allowance");
  await preapprovedShift.close();

  // A price move while the final confirmation dialog is open must be picked
  // up by the final pre-submit refresh, not use stale minimum amounts.
  const confirmShift = await browser.newPage();
  await setup(confirmShift, "pool-shift-during-confirm");
  await confirmShift.getByRole("button", { name: "读取 V2 LP 余额" }).click();
  await confirmShift.locator("#withdraw-percent").selectOption("50");
  await confirmShift.getByRole("button", { name: "授权并撤出流动性" }).click();
  await confirmShift.getByText(/撤出成功/).waitFor();
  const confirmShifted = await confirmShift.evaluate(() => ({
    args: window.__v2Mock.calls[0],
    reserveReads: window.__v2Mock.reserveReads
  }));
  assert.equal(confirmShifted.args[2], "99500000000000000000",
    "minimum token amount must use reserves refreshed after final confirmation");
  assert.equal(confirmShifted.args[3], "99500000000000000",
    "minimum BNB amount must use reserves refreshed after final confirmation");
  assert.ok(confirmShifted.reserveReads >= 4,
    "final confirmation path must perform an additional Pair reserve read");
  await confirmShift.close();

  const accountChanged = await browser.newPage();
  await setup(accountChanged, "account-change-during-confirm");
  await accountChanged.getByRole("button", { name: "读取 V2 LP 余额" }).click();
  await accountChanged.locator("#withdraw-percent").selectOption("50");
  await accountChanged.getByRole("button", { name: "授权并撤出流动性" }).click();
  await accountChanged.getByText(/最终确认期间钱包账户发生变化/).waitFor();
  assert.equal(await accountChanged.evaluate(() => window.__v2Mock.calls.length), 0,
    "account changes during final confirmation must block withdrawal");
  await accountChanged.close();

  const chainChanged = await browser.newPage();
  await setup(chainChanged, "chain-change-during-confirm");
  await chainChanged.getByRole("button", { name: "读取 V2 LP 余额" }).click();
  await chainChanged.locator("#withdraw-percent").selectOption("50");
  await chainChanged.getByRole("button", { name: "授权并撤出流动性" }).click();
  await chainChanged.getByText(/最终确认期间钱包网络发生变化/).waitFor();
  assert.equal(await chainChanged.evaluate(() => window.__v2Mock.calls.length), 0,
    "chain changes during final confirmation must block withdrawal");
  await chainChanged.close();

  const changedToken = await browser.newPage();
  await setup(changedToken, "token-change-during-approval");
  await changedToken.getByRole("button", { name: "读取 V2 LP 余额" }).click();
  await changedToken.getByRole("button", { name: "授权并撤出流动性" }).click();
  await changedToken.getByText(/撤出期间代币地址发生变化/).waitFor();
  const changedState = await changedToken.evaluate(() => ({ calls: window.__v2Mock.calls.length }));
  assert.equal(changedState.calls, 0, "must not submit withdrawal against a different token after approval");
  assert.equal(await changedToken.locator("#withdraw-button").isDisabled(), true);
  await changedToken.close();

  const delayed = await browser.newPage();
  await setup(delayed, "delayed-withdraw");
  await delayed.getByRole("button", { name: "读取 V2 LP 余额" }).click();
  const delayedClick = delayed.getByRole("button", { name: "授权并撤出流动性" }).click();
  await delayed.waitForFunction(() => window.__v2Mock.waitStarted);
  assert.equal(await delayed.locator("#token-address").isDisabled(), true,
    "token input must be locked while withdrawal is pending");
  assert.equal(await delayed.locator("#withdraw-percent").isDisabled(), true,
    "withdraw percentage must be locked while withdrawal is pending");
  assert.equal(await delayed.locator("#load-button").isDisabled(), true,
    "position reload must be locked while withdrawal is pending");
  assert.equal(await delayed.locator("#withdraw-button").isDisabled(), true,
    "withdraw button must remain disabled to prevent duplicate submissions");
  await delayed.evaluate(() => window.__v2Mock.releaseWait?.());
  await delayedClick;
  await delayed.getByText(/撤出成功/).waitFor();
  assert.equal(await delayed.locator("#token-address").isDisabled(), false);
  await delayed.close();

  const noLp = await browser.newPage();
  await setup(noLp, "no-lp");
  await noLp.getByRole("button", { name: "读取 V2 LP 余额" }).click();
  await noLp.getByText(/当前钱包没有该交易对的 LP 代币/).waitFor();
  assert.equal(await noLp.locator("#withdraw-button").isDisabled(), true);
  await noLp.close();

  const noPair = await browser.newPage();
  await setup(noPair, "no-pair");
  await noPair.getByRole("button", { name: "读取 V2 LP 余额" }).click();
  await noPair.getByText(/尚未创建 Token\/WBNB 交易对/).waitFor();
  assert.equal(await noPair.locator("#withdraw-button").isDisabled(), true);
  await noPair.close();

  const wrongChain = await browser.newPage();
  await setup(wrongChain, "wrong-chain");
  await wrongChain.getByRole("button", { name: "读取 V2 LP 余额" }).click();
  await wrongChain.getByText(/请切换到 BNB Smart Chain 主网/).waitFor();
  assert.equal(await wrongChain.locator("#withdraw-button").isDisabled(), true);
  await wrongChain.close();
  console.log("V2 LP browser tests passed: wallet, pair lookup, LP balance/share, approval, exact withdrawal bounds, reserve changes, partial withdrawal, recipient, stale-position invalidation, withdrawal control lock, no-LP, no-pair, wrong-chain.");
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
