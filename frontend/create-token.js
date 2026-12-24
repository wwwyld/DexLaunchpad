import { ethers } from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";

const $ = (id) => document.getElementById(id);
const cfg = window.DEX_LAUNCHPAD_CONFIG || {};
const ZERO = ethers.ZeroAddress;
const FACTORY_ABI = [
  "function FACTORY_VERSION() view returns (uint256)",
  "function MAX_CREATION_FEE() view returns (uint256)",
  "function creationFee() view returns (uint256)",
  "function paymentToken() view returns (address)",
  "function paymentTokenDecimals() view returns (uint8)",
  "function treasury() view returns (address)",
  "function owner() view returns (address)",
  "function createToken(string name,string symbol,uint256 wholeTokenSupply,uint8 decimals,uint256 maxFee,address expectedTreasury) returns (address)",
  "event TokenCreated(address indexed token,address indexed creator,address indexed paymentToken,uint256 creationFee)"
];
const USDT_ABI = [
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address,address) view returns (uint256)",
  "function approve(address,uint256) returns (bool)"
];
const TOKEN_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)"
];
let wallet, provider, signer, account, factory, usdt;

document.querySelector(".network").textContent = cfg.chainName || "BNB Smart Chain";
function status(message, kind = "") {
  $("status").textContent = message;
  $("status").dataset.kind = kind;
}
function shortAddress(a) { return a ? a.slice(0, 6) + "..." + a.slice(-4) : ""; }
function getWallet() {
  const p = window.okxwallet || window.ethereum;
  if (!p?.request) throw new Error("未检测到 OKX 或兼容 EVM 钱包，请从钱包 DApp 浏览器打开");
  return p;
}
async function ensureBsc() {
  const chain = await wallet.request({ method: "eth_chainId" });
  if (String(chain).toLowerCase() !== "0x38") {
    await wallet.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x38" }] });
  }
  provider = new ethers.BrowserProvider(wallet);
  if ((await provider.getNetwork()).chainId !== 56n) throw new Error("请切换到 BNB Chain 主网（Chain ID 56）");
  signer = await provider.getSigner();
  account = ethers.getAddress(await signer.getAddress());
}
function configuredFactory() {
  if (!ethers.isAddress(cfg.factoryAddress || "") || ethers.getAddress(cfg.factoryAddress) === ZERO) {
    throw new Error("新版 USDT Factory 尚未部署并配置，当前不会发起收费交易");
  }
  return ethers.getAddress(cfg.factoryAddress);
}
async function validateFactory() {
  const address = configuredFactory();
  if (await provider.getCode(address) === "0x") throw new Error("Factory 地址没有合约代码");
  factory = new ethers.Contract(address, FACTORY_ABI, signer);
  const [version, maxFee, fee, paymentToken, paymentDecimals, treasury, owner] = await Promise.all([
    factory.FACTORY_VERSION(), factory.MAX_CREATION_FEE(), factory.creationFee(),
    factory.paymentToken(), factory.paymentTokenDecimals(), factory.treasury(), factory.owner()
  ]);
  if (version !== BigInt(cfg.factoryVersion || 1)) throw new Error("Factory 版本不匹配");
  const expectedFee = ethers.parseUnits("2", 18);
  if (maxFee !== expectedFee || fee !== expectedFee) throw new Error("Factory 收费不是固定 2 USDT，已阻止交易");
  if (ethers.getAddress(paymentToken) !== ethers.getAddress(cfg.feeTokenAddress)) {
    throw new Error("Factory 绑定的 USDT 合约与官网配置不一致");
  }
  if (paymentDecimals !== 18n) throw new Error("Factory 支付代币小数位不是 18");
  const treasuryAddress = ethers.getAddress(treasury);
  const ownerAddress = ethers.getAddress(owner);
  if (treasuryAddress === ZERO || treasuryAddress === address || ownerAddress === ZERO ||
      ownerAddress === treasuryAddress) throw new Error("Factory Owner 或 Treasury 配置无效");
  usdt = new ethers.Contract(paymentToken, USDT_ABI, signer);
  const [symbol, decimals] = await Promise.all([usdt.symbol(), usdt.decimals()]);
  if (decimals !== 18n || symbol !== "USDT") throw new Error("支付代币不是预期的 18 位 USDT");
  $("creation-fee").textContent = "2 USDT（另需 BNB Gas）";
  $("treasury-address").textContent = treasuryAddress;
  return { address, treasury: treasuryAddress, fee };
}
function validateForm() {
  const name = $("token-name").value.trim();
  const symbol = $("token-symbol").value.trim();
  const rawSupply = $("token-supply").value.trim();
  const decimals = Number($("token-decimals").value);
  if (!name || name.length > 64 || !symbol || symbol.length > 16) throw new Error("请检查代币名称和符号长度");
  if (!/^[1-9][0-9]*$/.test(rawSupply)) throw new Error("发行总量必须为正整数");
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) throw new Error("小数位数必须为 0–18");
  return { name, symbol, supply: BigInt(rawSupply), decimals };
}
function assertFormUnchanged(v) {
  if ($("token-name").value.trim() !== v.name || $("token-symbol").value.trim() !== v.symbol ||
      $("token-supply").value.trim() !== v.supply.toString() ||
      Number($("token-decimals").value) !== v.decimals) {
    throw new Error("确认期间代币参数发生变化，已取消发币");
  }
}
async function assertWalletUnchanged(expected) {
  const [chain, accounts] = await Promise.all([
    wallet.request({ method: "eth_chainId" }), wallet.request({ method: "eth_accounts" })
  ]);
  if (String(chain).toLowerCase() !== "0x38" || !accounts?.length ||
      ethers.getAddress(accounts[0]) !== expected) throw new Error("钱包网络或账户已变化，已取消发币");
}
async function connectWallet() {
  wallet = getWallet();
  await wallet.request({ method: "eth_requestAccounts" });
  await ensureBsc();
  $("wallet-status").textContent = "已连接：" + shortAddress(account) + " · BNB Chain 主网";
  $("connect-button").textContent = "钱包已连接";
  try {
    await validateFactory();
    $("create-button").disabled = false;
    $("create-button").textContent = "创建代币并支付 2 USDT";
    status("链、Factory、USDT 合约及固定收费检查通过。", "success");
  } catch (e) {
    $("create-button").disabled = true;
    $("create-button").textContent = "发币服务暂不可用";
    status(e?.shortMessage || e?.message || "Factory 校验失败", "error");
  }
}
async function createToken(event) {
  event.preventDefault();
  $("create-button").disabled = true;
  $("result").hidden = true;
  try {
    if (!signer) await connectWallet();
    if (!factory || !usdt) throw new Error("新版 USDT Factory 尚未部署或校验失败");
    await ensureBsc();
    const values = validateForm();
    const creator = account;
    const info = await validateFactory();
    const fee = ethers.parseUnits("2", 18);
    const [balance, allowance] = await Promise.all([
      usdt.balanceOf(creator), usdt.allowance(creator, info.address)
    ]);
    if (balance < fee) throw new Error("USDT 余额不足，需要至少 2 USDT");
    const confirmed = window.confirm(
      "请确认发币信息：\n代币名称：" + values.name +
      "\n代币符号：" + values.symbol + "\n发行总量：" + values.supply +
      "\n小数位数：" + values.decimals + "\n服务费：2 USDT" +
      "\n收款金库：" + info.treasury +
      (allowance < fee ? "\n需要先授权 2 USDT，再提交发币交易。" : "") +
      "\n另需 BNB 支付 Gas。"
    );
    if (!confirmed) { status("已取消发币，本次不会提交交易。", "pending"); return; }
    assertFormUnchanged(values);
    await assertWalletUnchanged(creator);
    if (allowance < fee) {
      status("请在钱包中确认 2 USDT 授权交易…", "pending");
      const approveTx = await usdt.approve(info.address, fee);
      const approveReceipt = await approveTx.wait();
      if (!approveReceipt || approveReceipt.status !== 1) throw new Error("USDT 授权交易失败");
    }
    assertFormUnchanged(values);
    await assertWalletUnchanged(creator);
    const latestInfo = await validateFactory();
    if (latestInfo.treasury !== info.treasury) throw new Error("收款金库已变化，请重新核对");
    if (await usdt.balanceOf(creator) < fee || await usdt.allowance(creator, info.address) < fee) {
      throw new Error("USDT 余额或授权额度不足");
    }
    status("请在钱包中确认发币交易（收取 2 USDT）…", "pending");
    const tx = await factory.createToken(values.name, values.symbol, values.supply, values.decimals, fee, info.treasury);
    const receipt = await tx.wait();
    if (!receipt || receipt.status !== 1) throw new Error("发币交易未成功确认");
    let tokenAddress = "";
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== info.address.toLowerCase()) continue;
      try {
        const parsed = factory.interface.parseLog(log);
        if (parsed?.name === "TokenCreated" && parsed.args.creator.toLowerCase() === creator.toLowerCase()) {
          tokenAddress = ethers.getAddress(parsed.args.token); break;
        }
      } catch {}
    }
    if (!tokenAddress || await provider.getCode(tokenAddress) === "0x") throw new Error("交易成功但未能核验代币地址，请保留交易哈希");
    const token = new ethers.Contract(tokenAddress, TOKEN_ABI, provider);
    const [name, symbol, decimals, totalSupply, creatorBalance] = await Promise.all([
      token.name(), token.symbol(), token.decimals(), token.totalSupply(), token.balanceOf(creator)
    ]);
    const expected = values.supply * 10n ** BigInt(values.decimals);
    if (name !== values.name || symbol !== values.symbol || decimals !== BigInt(values.decimals) ||
        totalSupply !== expected || creatorBalance !== expected) throw new Error("代币已部署，但链上参数核验不一致；请保留交易哈希");
    const result = $("result");
    result.replaceChildren();
    const heading = document.createElement("strong"); heading.textContent = "代币创建成功，链上参数核验通过";
    const addressLine = document.createElement("p"); addressLine.textContent = "代币合约：" + tokenAddress;
    const txLine = document.createElement("p"); txLine.textContent = "交易哈希：" + tx.hash;
    const feeLine = document.createElement("p"); feeLine.textContent = "服务费：2 USDT";
    const link = document.createElement("a"); link.href = cfg.explorerUrl + "/address/" + tokenAddress;
    link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = "查看代币合约 ↗";
    result.append(heading, addressLine, txLine, feeLine, link); result.hidden = false;
    status("创建成功！固定供应量已全部铸造至你的钱包。", "success");
  } catch (e) {
    status(e?.shortMessage || e?.reason || e?.message || "创建失败", "error");
  } finally {
    $("create-button").disabled = !signer || !factory || !usdt;
  }
}
$("connect-button").addEventListener("click", async () => {
  try { await connectWallet(); } catch (e) { status(e?.message || "连接钱包失败", "error"); }
});
$("create-form").addEventListener("submit", createToken);
$("creation-fee").textContent = "固定 2 USDT（另需 BNB Gas）";
$("create-button").disabled = true;
$("create-button").textContent = "连接钱包后创建";
try {
  wallet = getWallet();
  wallet.on?.("accountsChanged", () => location.reload());
  wallet.on?.("chainChanged", () => location.reload());
} catch {}
if (!cfg.factoryAddress || cfg.factoryAddress === ZERO) {
  status("新版 USDT Factory 尚未部署，当前不会发起收费交易。", "pending");
}
