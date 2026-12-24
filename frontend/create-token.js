import { ethers } from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";

const $ = (id) => document.getElementById(id);
const cfg = window.DEX_LAUNCHPAD_CONFIG || {};
const ZERO_ADDRESS = ethers.ZeroAddress;
const FACTORY_ABI = [
  "function FACTORY_VERSION() view returns (uint256)",
  "function MAX_CREATION_FEE() view returns (uint256)",
  "function creationFee() view returns (uint256)",
  "function treasury() view returns (address)",
  "function paymentToken() view returns (address)",
  "function createToken(string name,string symbol,uint256 wholeTokenSupply,uint8 decimals,uint256 maxFee,address expectedTreasury) returns (address)",
  "function isLaunchToken(address token) view returns (bool)",
  "event TokenCreated(address indexed token,address indexed creator,address indexed paymentToken,uint256 creationFee)"
];
const ERC20_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address,address) view returns (uint256)",
  "function approve(address,uint256) returns (bool)"
];
const UINT256_MAX = (1n << 256n) - 1n;
let wallet, provider, signer, account, factory, paymentToken;

document.querySelector(".network").textContent = cfg.chainName || "BNB Smart Chain";

function status(message, kind = "") {
  $("status").textContent = message;
  $("status").dataset.kind = kind;
}
function shortAddress(address) {
  return address ? address.slice(0, 6) + "..." + address.slice(-4) : "";
}
function addLink(parent, label, url) {
  const a = document.createElement("a");
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.textContent = label;
  parent.append(a);
}
function getWallet() {
  const p = window.okxwallet || window.ethereum;
  if (!p?.request) throw new Error("未检测到 OKX 或兼容 EVM 钱包，请从钱包 DApp 浏览器打开");
  return p;
}
function configuredFactoryAddress() {
  const address = cfg.factoryAddress;
  if (!ethers.isAddress(address || "") || address.toLowerCase() === ZERO_ADDRESS.toLowerCase()) {
    throw new Error("发币服务正在完成主网部署，Factory 尚未配置，暂不能收取 5 USDT 或创建代币");
  }
  return ethers.getAddress(address);
}
async function ensureBsc() {
  let chainId = await wallet.request({ method: "eth_chainId" });
  if (String(chainId).toLowerCase() !== String(cfg.chainHex || "0x38").toLowerCase()) {
    try {
      await wallet.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: cfg.chainHex || "0x38" }]
      });
    } catch (error) {
      if (error?.code !== 4902) throw error;
      await wallet.request({
        method: "wallet_addEthereumChain",
        params: [{
          chainId: cfg.chainHex || "0x38",
          chainName: cfg.chainName || "BNB Smart Chain",
          nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
          rpcUrls: [cfg.rpcUrl],
          blockExplorerUrls: [cfg.explorerUrl]
        }]
      });
    }
  }
  provider = new ethers.BrowserProvider(wallet);
  const network = await provider.getNetwork();
  if (network.chainId !== BigInt(cfg.chainId || 56)) {
    throw new Error("钱包网络不是 BNB Smart Chain 主网（Chain ID 56），已阻止操作");
  }
  signer = await provider.getSigner();
  account = ethers.getAddress(await signer.getAddress());
}
async function validateFactory() {
  const address = configuredFactoryAddress();
  const [factoryCode, usdtCode] = await Promise.all([
    provider.getCode(address),
    provider.getCode(cfg.usdtAddress)
  ]);
  if (factoryCode === "0x") throw new Error("Factory 地址没有合约代码，拒绝收款");
  if (usdtCode === "0x") throw new Error("配置的 BSC USDT 地址没有合约代码，拒绝收款");
  factory = new ethers.Contract(address, FACTORY_ABI, signer);
  paymentToken = new ethers.Contract(cfg.usdtAddress, ERC20_ABI, signer);
  const [version, maxCreationFee, onchainPaymentToken, onchainDecimals, symbol, liveFee, treasury] = await Promise.all([
    factory.FACTORY_VERSION(),
    factory.MAX_CREATION_FEE(),
    factory.paymentToken(),
    paymentToken.decimals(),
    paymentToken.symbol(),
    factory.creationFee(),
    factory.treasury()
  ]);
  $("creation-fee").textContent = ethers.formatUnits(liveFee, cfg.usdtDecimals) + " USDT（BNB Gas 另计）";
  const confirmedTreasury = ethers.getAddress(treasury);
  if (confirmedTreasury === ZERO_ADDRESS || confirmedTreasury === address) {
    throw new Error("Factory 收款金库地址无效，已阻止付款");
  }
  $("treasury-address").textContent = confirmedTreasury;
  if (BigInt(version) !== 1n) throw new Error("Factory 版本不兼容，已阻止发币");
  if (BigInt(maxCreationFee) !== 5n * 10n ** 18n || liveFee > maxCreationFee) {
    throw new Error("Factory 服务费上限与官网公布的 5 USDT 不一致，已阻止付款");
  }
  if (onchainPaymentToken.toLowerCase() !== cfg.usdtAddress.toLowerCase()) {
    throw new Error("Factory 收款币种与官网配置不一致，已阻止付款");
  }
  if (Number(onchainDecimals) !== Number(cfg.usdtDecimals) || symbol !== "USDT") {
    throw new Error("BSC USDT 精度或符号校验失败，已阻止付款");
  }
  return { address, treasury: confirmedTreasury };
}
function rebindContractsToCurrentSigner() {
  const address = configuredFactoryAddress();
  factory = new ethers.Contract(address, FACTORY_ABI, signer);
  paymentToken = new ethers.Contract(cfg.usdtAddress, ERC20_ABI, signer);
}
function validateForm() {
  const name = $("token-name").value.trim();
  const symbol = $("token-symbol").value.trim();
  const rawSupply = $("token-supply").value.trim();
  const decimals = Number($("token-decimals").value);
  if (!name || name.length > 64 || !symbol || symbol.length > 16) {
    throw new Error("请检查代币名称和符号长度");
  }
  if (!/^[1-9][0-9]*$/.test(rawSupply)) throw new Error("发行总量必须为正整数");
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new Error("小数位数必须为 0–18");
  }
  const supply = BigInt(rawSupply);
  if (supply * 10n ** BigInt(decimals) > UINT256_MAX) throw new Error("发行总量超过 uint256 上限");
  return { name, symbol, supply, decimals };
}
async function connectWallet() {
  wallet = getWallet();
  await wallet.request({ method: "eth_requestAccounts" });
  await ensureBsc();
  $("wallet-status").textContent = "已连接：" + shortAddress(account) + " · BSC 主网";
  $("connect-button").textContent = "钱包已连接";
  $("create-button").disabled = !cfg.factoryAddress || cfg.factoryAddress === ZERO_ADDRESS;
  status("钱包已连接。发币服务费为 5 USDT（BSC），BNB Gas 由你自行承担。", "success");
}
async function createToken(event) {
  event.preventDefault();
  $("create-button").disabled = true;
  $("result").hidden = true;
  try {
    if (!signer) {
      await connectWallet();
    } else {
      await ensureBsc();
    }
    const values = validateForm();
    const creatorAccount = account;
    const assertFormUnchanged = () => {
      if (
        $("token-name").value.trim() !== values.name ||
        $("token-symbol").value.trim() !== values.symbol ||
        $("token-supply").value.trim() !== values.supply.toString() ||
        Number($("token-decimals").value) !== values.decimals
      ) {
        throw new Error("等待 USDT 授权期间，代币参数发生变化；已取消发币，请重新确认");
      }
    };
    const assertWalletUnchanged = async () => {
      const [activeNetwork, activeAccount] = await Promise.all([
        provider.getNetwork(), signer.getAddress()
      ]);
      if (activeNetwork.chainId !== 56n || ethers.getAddress(activeAccount) !== creatorAccount ||
          account !== creatorAccount) {
        throw new Error("等待授权期间钱包网络或账户发生变化；已取消发币，请重新连接并确认");
      }
    };
    const factoryInfo = await validateFactory();
    const factoryAddress = factoryInfo.address;
    const expectedTreasury = factoryInfo.treasury;
    const fee = await factory.creationFee();
    if (fee <= 0n) throw new Error("Factory 当前服务费配置无效");
    const feeText = ethers.formatUnits(fee, cfg.usdtDecimals);
    $("creation-fee").textContent = feeText + " USDT（BNB Gas 另计）";

    const balance = await paymentToken.balanceOf(account);
    if (balance < fee) {
      throw new Error("BSC USDT 余额不足：需要 " + feeText + " USDT，当前 " +
        ethers.formatUnits(balance, cfg.usdtDecimals) + " USDT");
    }
    const allowance = await paymentToken.allowance(account, factoryAddress);
    if (allowance < fee) {
      // Some USDT implementations require allowance to be reset to zero before
      // changing a non-zero allowance to a different non-zero amount.
      if (allowance > 0n) {
        status("USDT 当前存在不足额授权，先将授权额度清零。此操作不会转走 USDT。", "pending");
        const resetTx = await paymentToken.approve(factoryAddress, 0n);
        const resetReceipt = await resetTx.wait();
        if (!resetReceipt || resetReceipt.status !== 1) throw new Error("USDT 授权清零未成功确认");
      }
      status("需要授权 Factory 使用本次发币服务费。授权本身不转走 USDT。", "pending");
      const approveTx = await paymentToken.approve(factoryAddress, fee);
      status("USDT 授权交易已提交，等待 BSC 确认…", "pending");
      const approveReceipt = await approveTx.wait();
      if (!approveReceipt || approveReceipt.status !== 1) throw new Error("USDT 授权未成功确认");
    }

    await ensureBsc();
    await assertWalletUnchanged();
    rebindContractsToCurrentSigner();
    assertFormUnchanged();
    const currentFee = await factory.creationFee();
    if (currentFee <= 0n) throw new Error("Factory 当前服务费配置无效");
    if (currentFee > fee) throw new Error("平台服务费刚刚上调，已取消交易；请刷新后重新确认");
    const [latestBalance, latestAllowance, latestTreasury] = await Promise.all([
      paymentToken.balanceOf(creatorAccount),
      paymentToken.allowance(creatorAccount, factoryAddress),
      factory.treasury()
    ]);
    if (ethers.getAddress(latestTreasury) !== expectedTreasury) {
      throw new Error("授权期间平台收款金库发生变化，已取消发币；请重新核对收款地址");
    }
    if (latestBalance < currentFee) throw new Error("USDT 余额在授权期间发生变化，当前余额不足");
    if (latestAllowance < currentFee) throw new Error("USDT 授权额度不足，请重新授权后再试");
    await assertWalletUnchanged();
    assertFormUnchanged();
    status("请在钱包弹窗核对：向平台金库支付 " +
      ethers.formatUnits(currentFee, cfg.usdtDecimals) +
      " USDT，并在同一笔交易中创建代币。", "pending");

    await assertWalletUnchanged();
    assertFormUnchanged();
    const finalTreasury = ethers.getAddress(await factory.treasury());
    if (finalTreasury !== expectedTreasury) {
      throw new Error("提交前平台收款金库发生变化，已取消发币；请重新核对收款地址");
    }
    const confirmed = window.confirm(
      "请最后核对发币信息：\n" +
      "代币名称：" + values.name + "\n" +
      "代币符号：" + values.symbol + "\n" +
      "发行总量：" + values.supply.toString() + "\n" +
      "小数位数：" + values.decimals + "\n" +
      "服务费：" + ethers.formatUnits(currentFee, cfg.usdtDecimals) + " USDT\n" +
      "收款金库：" + expectedTreasury + "\n" +
      "另需支付 BNB Gas。确认后将支付服务费并部署代币。"
    );
    if (!confirmed) {
      status("你已取消发币。本次不会提交付款和部署交易。", "pending");
      return;
    }

    // The confirmation dialog is the last user-controlled pause before the
    // wallet transaction. Revalidate every mutable input and on-chain value
    // after it closes, not only before displaying it.
    await ensureBsc();
    await assertWalletUnchanged();
    rebindContractsToCurrentSigner();
    assertFormUnchanged();
    const [postConfirmFee, postConfirmTreasury, postConfirmBalance, postConfirmAllowance] =
      await Promise.all([
        factory.creationFee(),
        factory.treasury(),
        paymentToken.balanceOf(creatorAccount),
        paymentToken.allowance(creatorAccount, factoryAddress)
      ]);
    if (postConfirmFee <= 0n || postConfirmFee > fee) {
      throw new Error("最终确认后服务费发生变化，已取消交易；请重新核对费用");
    }
    if (ethers.getAddress(postConfirmTreasury) !== expectedTreasury) {
      throw new Error("最终确认后平台收款金库发生变化，已取消交易；请重新核对收款地址");
    }
    if (postConfirmBalance < postConfirmFee) {
      throw new Error("最终确认后 USDT 余额不足，已取消交易");
    }
    if (postConfirmAllowance < postConfirmFee) {
      throw new Error("最终确认后 USDT 授权额度不足，已取消交易");
    }
    await assertWalletUnchanged();
    assertFormUnchanged();

    const tx = await factory.createToken(
      values.name, values.symbol, values.supply, values.decimals, fee, expectedTreasury
    );
    status("发币交易已提交。USDT 收款与代币部署在同一笔交易中，等待链上确认…", "pending");
    const receipt = await tx.wait();
    if (!receipt || receipt.status !== 1) throw new Error("发币交易未成功确认");

    let createdAddress = "";
    for (const log of receipt.logs) {
      try {
        const parsed = factory.interface.parseLog(log);
        if (parsed?.name === "TokenCreated" &&
            parsed.args.creator.toLowerCase() === account.toLowerCase()) {
          createdAddress = ethers.getAddress(parsed.args.token);
          break;
        }
      } catch {}
    }
    if (!createdAddress) throw new Error("交易已确认，但没有找到 TokenCreated 事件；请通过交易哈希联系支持");
    const code = await provider.getCode(createdAddress);
    if (code === "0x") throw new Error("事件中的代币地址没有合约代码");
    const token = new ethers.Contract(createdAddress, [
      "function name() view returns (string)",
      "function symbol() view returns (string)",
      "function decimals() view returns (uint8)",
      "function totalSupply() view returns (uint256)",
      "function balanceOf(address) view returns (uint256)"
    ], provider);
    const [name, symbol, decimals, totalSupply, creatorBalance] = await Promise.all([
      token.name(), token.symbol(), token.decimals(), token.totalSupply(), token.balanceOf(account)
    ]);
    const expected = values.supply * 10n ** BigInt(values.decimals);
    if (name !== values.name || symbol !== values.symbol ||
        BigInt(decimals) !== BigInt(values.decimals) || totalSupply !== expected ||
        creatorBalance !== expected) {
      throw new Error("代币已部署，但链上参数核验不一致；请保留交易哈希");
    }

    const result = $("result");
    result.replaceChildren();
    const heading = document.createElement("strong");
    heading.textContent = "代币创建成功，链上参数核验通过";
    const addressLine = document.createElement("p");
    addressLine.textContent = "代币合约：" + createdAddress;
    const txLine = document.createElement("p");
    txLine.textContent = "交易哈希：" + tx.hash;
    const feeLine = document.createElement("p");
    feeLine.textContent = "服务费：" + ethers.formatUnits(currentFee, cfg.usdtDecimals) + " USDT";
    result.append(heading, addressLine, txLine, feeLine);
    addLink(result, "查看代币合约 ↗", cfg.explorerUrl + "/address/" + createdAddress);
    result.append(document.createTextNode(" · "));
    addLink(result, "查看发币交易 ↗", cfg.explorerUrl + "/tx/" + tx.hash);
    result.hidden = false;
    status("创建成功！服务费已支付，固定供应量已全部铸造至你的钱包。", "success");
  } catch (error) {
    status(error?.shortMessage || error?.reason || error?.message || "创建失败", "error");
  } finally {
    $("create-button").disabled = !signer || !cfg.factoryAddress || cfg.factoryAddress === ZERO_ADDRESS;
  }
}

$("connect-button").addEventListener("click", async () => {
  try {
    await connectWallet();
    if (cfg.factoryAddress && cfg.factoryAddress !== ZERO_ADDRESS) await validateFactory();
  } catch (error) {
    status(error?.shortMessage || error?.message || "连接钱包失败", "error");
  }
});
$("create-form").addEventListener("submit", createToken);
$("creation-fee").textContent = "5 USDT（BSC）+ BNB Gas";
$("create-button").disabled = true;
$("create-button").textContent = "连接钱包后创建并支付 5 USDT";
if (!cfg.factoryAddress || cfg.factoryAddress === ZERO_ADDRESS) {
  status("收费 Factory 尚未部署/配置。当前页面不会收取任何款项；完成主网部署并核验后才开放发币。", "pending");
} else {
  status("连接 BNB Smart Chain 钱包开始发币。服务费 5 USDT，Gas 由客户承担。");
}
try {
  wallet = getWallet();
  wallet.on?.("accountsChanged", () => location.reload());
  wallet.on?.("chainChanged", () => location.reload());
} catch {}
