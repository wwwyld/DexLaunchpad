import { ethers } from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";

const $ = (id) => document.getElementById(id);
const cfg = window.DEX_LAUNCHPAD_CONFIG || {};
const ZERO = ethers.ZeroAddress;
const FACTORY_ABI = [
  "function FACTORY_VERSION() view returns (uint256)",
  "function MAX_CREATION_FEE() view returns (uint256)",
  "function creationFee() view returns (uint256)",
  "function paymentToken() view returns (address)",
  "function treasury() view returns (address)",
  "function owner() view returns (address)",
  "function createToken(string name,string symbol,uint256 wholeTokenSupply,uint8 decimals,uint256 maxFee,address expectedTreasury) returns (address)",
  "function BNB_CREATION_FEE() view returns (uint256)",
  "function createTokenWithBNB(string name,string symbol,uint256 wholeTokenSupply,uint8 decimals,address expectedTreasury) payable returns (address)",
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
let selectedPaymentMethod = "USDT";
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
  const network = await provider.getNetwork();
  if (network.chainId !== 56n) throw new Error("请切换到 BNB Chain 主网（Chain ID 56）");
  signer = await provider.getSigner();
  account = ethers.getAddress(await signer.getAddress());
}
function configuredFactory() {
  if (!ethers.isAddress(cfg.factoryAddress || "") || cfg.factoryAddress === ZERO) {
    throw new Error("新版双币支付 Factory 尚未部署并配置，当前不会发起收费交易");
  }
  return ethers.getAddress(cfg.factoryAddress);
}
async function validateFactory() {
  const address = configuredFactory();
  if (await provider.getCode(address) === "0x") throw new Error("Factory 地址没有合约代码");
  factory = new ethers.Contract(address, FACTORY_ABI, signer);
  const [version, maxFee, fee, bnbFee, paymentToken, treasury, owner] = await Promise.all([
    factory.FACTORY_VERSION(), factory.MAX_CREATION_FEE(), factory.creationFee(), factory.BNB_CREATION_FEE(),
    factory.paymentToken(), factory.treasury(), factory.owner()
  ]);
  if (version !== 2n) throw new Error("Factory 版本不匹配");
  if (maxFee !== ethers.parseUnits("2", 18) || fee !== maxFee) {
    throw new Error("Factory 收费不是固定 2 USDT，已阻止交易");
  }
  if (ethers.getAddress(paymentToken) !== ethers.getAddress(cfg.feeTokenAddress)) {
    throw new Error("Factory 绑定的 USDT 合约与官网配置不一致");
  }
  const ownerAddress = ethers.getAddress(owner);
  if (ethers.getAddress(treasury) === ZERO || ownerAddress === ZERO ||
      ownerAddress === ethers.getAddress(treasury)) {
    throw new Error("Factory Owner 或 Treasury 配置无效");
  }
  const ownerCode = await provider.getCode(ownerAddress);
  const ownerIsEoa = ownerCode === "0x" || /^0xef0100[0-9a-f]{40}$/i.test(ownerCode);
  if (!ownerIsEoa) {
    throw new Error("Factory Owner 必须是普通钱包或 EIP-7702 委托钱包，不能是普通合约钱包");
  }
  usdt = new ethers.Contract(paymentToken, USDT_ABI, signer);
  const [symbol, decimals] = await Promise.all([usdt.symbol(), usdt.decimals()]);
  if (symbol !== "USDT" || decimals !== 18n) throw new Error("收费代币不是预期的 18 位 USDT");
  if (bnbFee !== ethers.parseEther("0.00431")) throw new Error("Factory 的固定 BNB 服务费不匹配");
  $("creation-fee").textContent = "USDT：2 USDT；BNB：0.00431 BNB（另需 Gas）";
  $("treasury-address").textContent = ethers.getAddress(treasury);
  return { address, treasury: ethers.getAddress(treasury), fee, maxFee, bnbFee };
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
async function connectWallet() {
  wallet = getWallet();
  await wallet.request({ method: "eth_requestAccounts" });
  await ensureBsc();
  $("wallet-status").textContent = "已连接：" + shortAddress(account) + " · BNB Chain 主网";
  $("connect-button").textContent = "钱包已连接";
  try {
    await validateFactory();
    $("create-button").disabled = false;
    $("create-button").textContent = selectedPaymentMethod === "USDT" ? "创建代币并支付 2 USDT" : "创建代币并支付 0.00431 BNB";
    status("链、Factory V2、USDT 地址及两种收费金额检查通过。", "success");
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
    if (!factory || !usdt) throw new Error("新版 Factory 尚未部署或校验失败");
    await ensureBsc();
    const values = validateForm();
    const info = await validateFactory();
    const paymentMethod = selectedPaymentMethod;

    if (paymentMethod === "USDT") {
      const balance = await usdt.balanceOf(account);
      if (balance < info.fee) throw new Error("USDT 余额不足，需要至少 2 USDT");
      let allowance = await usdt.allowance(account, info.address);
      if (allowance < info.fee) {
        status("请在钱包中确认 2 USDT 授权…", "pending");
        if (allowance > 0n) {
          const resetTx = await usdt.approve(info.address, 0n);
          await resetTx.wait();
        }
        const approveTx = await usdt.approve(info.address, info.fee);
        await approveTx.wait();
        allowance = await usdt.allowance(account, info.address);
        if (allowance < info.fee) throw new Error("USDT 授权未生效");
      }
    }

    await ensureBsc();
    const fresh = await validateFactory();
    if (fresh.treasury !== info.treasury || fresh.fee !== info.fee || fresh.bnbFee !== info.bnbFee) {
      throw new Error("Factory 收费或 Treasury 已变化，请重新核对");
    }
    if (paymentMethod === "USDT") {
      if (await usdt.balanceOf(account) < fresh.fee) throw new Error("USDT 余额不足");
      if (await usdt.allowance(account, fresh.address) < fresh.fee) throw new Error("USDT 授权额度不足");
    }
    const feeText = paymentMethod === "USDT" ? "2 USDT" : "0.00431 BNB（固定报价）";
    const expectedBaseUnits = values.supply * 10n ** BigInt(values.decimals);
    const humanSupply = values.supply.toLocaleString("en-US");
    const confirmed = window.confirm(
      "请确认发币信息：\\n代币名称：" + values.name +
      "\\n代币符号：" + values.symbol + "\\n实际发行量：" + humanSupply + " 枚" +
      "\\n小数位数：" + values.decimals +
      "\\n链上最小单位总量：" + expectedBaseUnits.toString() +
      "\\n支付方式：" + paymentMethod +
      "\\n服务费：" + feeText + "\\n收款金库：" + fresh.treasury +
      "\\n\\n重要提示：新代币在本笔交易执行前尚不存在，OKX 交易模拟可能将铸币记录显示为 Unknown，并显示未按 decimals 换算的原始整数。这不代表额外收到这些枚币。交易成功后请以页面读取的链上名称、符号、decimals 和余额为准。" +
      "\\n另需 BNB Gas。"
    );
    if (!confirmed) { status("已取消发币；如刚才已授权，授权仍保留在链上。", "pending"); return; }
    status("正在提交发币交易…", "pending");
    const tx = paymentMethod === "USDT"
      ? await factory.createToken(values.name, values.symbol, values.supply, values.decimals, fresh.maxFee, fresh.treasury)
      : await factory.createTokenWithBNB(values.name, values.symbol, values.supply, values.decimals, fresh.treasury, { value: fresh.bnbFee });
    const receipt = await tx.wait();
    if (!receipt || receipt.status !== 1) throw new Error("发币交易未成功确认");
    let tokenAddress = "";
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== fresh.address.toLowerCase()) continue;
      try {
        const parsed = factory.interface.parseLog(log);
        if (parsed?.name === "TokenCreated" && parsed.args.creator.toLowerCase() === account.toLowerCase()) {
          tokenAddress = ethers.getAddress(parsed.args.token); break;
        }
      } catch {}
    }
    if (!tokenAddress || await provider.getCode(tokenAddress) === "0x") {
      throw new Error("交易成功但未能核验代币地址，请保留交易哈希");
    }
    const token = new ethers.Contract(tokenAddress, TOKEN_ABI, provider);
    const [chainName, chainSymbol, chainDecimals, totalSupply, creatorBalance] = await Promise.all([
      token.name(), token.symbol(), token.decimals(), token.totalSupply(), token.balanceOf(account)
    ]);
    const expected = values.supply * 10n ** BigInt(values.decimals);
    if (chainName !== values.name || chainSymbol !== values.symbol || chainDecimals !== BigInt(values.decimals) ||
        totalSupply !== expected || creatorBalance !== expected) throw new Error("代币已部署，但链上参数核验不一致；请保留交易哈希");
    const result = $("result");
    result.replaceChildren();
    const heading = document.createElement("strong"); heading.textContent = "代币创建成功，链上参数核验通过";
    const addressLine = document.createElement("p"); addressLine.textContent = "代币合约：" + tokenAddress;
    const txLine = document.createElement("p"); txLine.textContent = "交易哈希：" + tx.hash;
    const feeLine = document.createElement("p"); feeLine.textContent = "服务费：" + feeText;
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
$("creation-fee").textContent = "USDT：2 USDT；BNB：0.00431 BNB（另需 Gas）";
document.querySelectorAll("[data-payment]").forEach((button) => {
  button.addEventListener("click", () => {
    selectedPaymentMethod = button.dataset.payment;
    document.querySelectorAll("[data-payment]").forEach((option) => {
      const active = option === button;
      option.classList.toggle("is-active", active);
      option.setAttribute("aria-pressed", String(active));
    });
    $("payment-hint").textContent = selectedPaymentMethod === "USDT"
      ? "使用 USDT 支付，需要授权 2 USDT。"
      : "使用 BNB 支付，直接扣除固定 0.00431 BNB，无需 USDT 授权；Gas 另计。";
    $("create-button").textContent = selectedPaymentMethod === "USDT"
      ? "创建代币并支付 2 USDT"
      : "创建代币并支付 0.00431 BNB";
  });
});
$("create-button").disabled = true;
$("create-button").textContent = "连接钱包后创建";
try {
  wallet = getWallet();
  wallet.on?.("accountsChanged", () => location.reload());
  wallet.on?.("chainChanged", () => location.reload());
} catch {}
if (!cfg.factoryAddress || cfg.factoryAddress === ZERO) {
  status("新版双币支付 Factory 尚未部署，当前不会发起收费交易。", "pending");
}
