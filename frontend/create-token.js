import { ethers } from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";

const $ = (id) => document.getElementById(id);
const cfg = window.DEX_LAUNCHPAD_CONFIG || {};
const TOKEN_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)"
];
let wallet, provider, signer, account;
let launchArtifactPromise;
let artifactReady = false;
let deploymentCompleted = false;

document.querySelector(".network").textContent = cfg.chainName || "BNB Smart Chain";

function status(message, kind = "") {
  $("status").textContent = message;
  $("status").dataset.kind = kind;
}
function shortAddress(address) {
  return address ? address.slice(0, 6) + "..." + address.slice(-4) : "";
}
let walletOptions = [];
const listenedWallets = new WeakSet();
function discoverWallets() {
  const candidates = [];
  const add = (provider) => {
    if (provider?.request && !candidates.some((item) => item.provider === provider)) {
      candidates.push({ provider, name:
        provider.isOkxWallet ? "OKX Wallet" :
        provider.isMetaMask ? "MetaMask" :
        provider.isBitKeep ? "Bitget Wallet" :
        provider.isTrust ? "Trust Wallet" : "EVM 钱包"
      });
    }
  };
  add(window.okxwallet);
  if (Array.isArray(window.ethereum?.providers)) {
    window.ethereum.providers.forEach(add);
  } else {
    add(window.ethereum);
  }
  walletOptions = candidates;
  const select = $("wallet-provider");
  if (select) {
    select.replaceChildren();
    walletOptions.forEach((item, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = item.name;
      select.append(option);
    });
    if (walletOptions.length > 1) {
      const preferred = walletOptions.findIndex((item) => item.provider.isOkxWallet);
      select.value = String(preferred >= 0 ? preferred : 0);
      select.hidden = false;
    } else {
      select.hidden = true;
    }
  }
  return walletOptions;
}
function getWallet() {
  const select = $("wallet-provider");
  const previousProvider = walletOptions[
    select && !select.hidden ? Number(select.value) : 0
  ]?.provider;
  discoverWallets();
  const retainedIndex = walletOptions.findIndex((item) => item.provider === previousProvider);
  if (retainedIndex >= 0 && select && !select.hidden) {
    select.value = String(retainedIndex);
  }
  const index = select && !select.hidden ? Number(select.value) : 0;
  const selected = walletOptions[index]?.provider;
  if (!selected?.request) {
    throw new Error("未检测到可用 EVM 钱包，请从 OKX 或兼容钱包 DApp 浏览器打开");
  }
  if (!listenedWallets.has(selected)) {
    selected.on?.("accountsChanged", () => location.reload());
    selected.on?.("chainChanged", () => location.reload());
    listenedWallets.add(selected);
  }
  return selected;
}
async function ensureBsc() {
  const chain = await wallet.request({ method: "eth_chainId" });
  if (String(chain).toLowerCase() !== "0x38") {
    await wallet.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: "0x38" }]
    });
  }
  provider = new ethers.BrowserProvider(wallet);
  const network = await provider.getNetwork();
  if (network.chainId !== 56n) {
    throw new Error("请切换到 BNB Chain 主网（Chain ID 56）");
  }
  signer = await provider.getSigner();
  account = ethers.getAddress(await signer.getAddress());
}
async function loadLaunchArtifact() {
  if (!launchArtifactPromise) {
    launchArtifactPromise = fetch("./LaunchToken.json", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("代币合约部署文件加载失败，请稍后重试");
        const artifact = await response.json();
        const bytecode = artifact?.bytecode?.object;
        if (!Array.isArray(artifact?.abi) || typeof bytecode !== "string" ||
            !bytecode.startsWith("0x") || bytecode.length < 1000) {
          throw new Error("代币合约部署文件不完整，已停止交易");
        }
        artifactReady = true;
        return artifact;
      })
      .catch((error) => {
        artifactReady = false;
        launchArtifactPromise = null;
        throw error;
      });
  }
  return launchArtifactPromise;
}
function validateForm() {
  const name = $("token-name").value.trim();
  const symbol = $("token-symbol").value.trim();
  const rawSupply = $("token-supply").value.trim();
  const decimals = Number($("token-decimals").value);
  if (!name || name.length > 64 || !symbol || symbol.length > 16) {
    throw new Error("请检查代币名称和符号长度");
  }
  if (!/^[1-9][0-9]*$/.test(rawSupply)) {
    throw new Error("发行总量必须为正整数");
  }
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new Error("小数位数必须为 0–18");
  }
  const readHttpsUrl = (id, label) => {
    const raw = $(id).value.trim();
    if (!raw) return "";
    let parsed;
    try { parsed = new URL(raw); } catch { throw new Error(label + "地址格式不正确"); }
    if (parsed.protocol !== "https:") throw new Error(label + "必须使用 HTTPS 地址");
    return parsed.href;
  };
  const description = $("token-description").value.trim();
  if (description.length > 1200) throw new Error("项目介绍不能超过 1200 个字符");
  const metadata = {
    logo: readHttpsUrl("token-logo", "Logo"),
    description,
    website: readHttpsUrl("token-website", "官网"),
    x: readHttpsUrl("token-x", "X"),
    telegram: readHttpsUrl("token-telegram", "Telegram")
  };
  return { name, symbol, supply: BigInt(rawSupply), decimals, metadata };
}
function encodeBase64Url(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/g, "");
}
function buildProfileUrl(tokenAddress, values) {
  const payload = {
    version: 1,
    chainId: 56,
    address: tokenAddress,
    name: values.name,
    symbol: values.symbol,
    supply: values.supply.toString(),
    decimals: values.decimals,
    creator: account,
    createdAt: new Date().toISOString(),
    ...values.metadata
  };
  const url = new URL("./token/", window.location.href);
  url.searchParams.set("address", tokenAddress);
  url.hash = "data=" + encodeBase64Url(JSON.stringify(payload));
  return url.href;
}
async function connectWallet() {
  if (deploymentCompleted) {
    $("create-button").disabled = true;
    $("create-button").textContent = "部署已完成，请勿重复创建";
    status("本次部署已经完成。如需创建另一个代币，请重新打开创建页面并核对信息。", "error");
    return;
  }
  wallet = getWallet();
  await wallet.request({ method: "eth_requestAccounts" });
  await ensureBsc();
  $("wallet-status").textContent = "已连接：" + shortAddress(account) + " · BNB Chain 主网";
  $("connect-button").textContent = "钱包已连接";
  try {
    await loadLaunchArtifact();
    $("create-button").disabled = false;
    $("create-button").textContent = "免费创建代币";
    status("钱包和代币合约部署文件检查通过。平台服务费为 0，仅需支付 BNB 网络 Gas。", "success");
  } catch (error) {
    $("create-button").disabled = true;
    $("create-button").textContent = "发币服务暂不可用";
    status(error?.shortMessage || error?.message || "部署文件检查失败", "error");
  }
}
async function createToken(event) {
  event.preventDefault();
  if (deploymentCompleted) {
    $("create-button").disabled = true;
    status("本次部署已经完成，已阻止重复部署。", "error");
    return;
  }
  $("create-button").disabled = true;
  $("result").hidden = true;
  let submittedTxHash = "";
  let deployedTokenAddress = "";
  let deploymentReceipt = null;
  try {
    if (!signer) await connectWallet();
    if (!signer) throw new Error("钱包连接失败");
    await ensureBsc();
    const values = validateForm();
    const artifact = await loadLaunchArtifact();
    const expectedCreator = account;
    const humanSupply = values.supply.toLocaleString("en-US");
    const confirmed = window.confirm(
      "请确认发币信息：\n代币名称：" + values.name +
      "\n代币符号：" + values.symbol +
      "\n发行总量：" + humanSupply + " 枚" +
      "\n代币精度：" + values.decimals + " 位小数" +
      "\n平台服务费：0" +
      "\n网络费用：由钱包按 BNB Chain 实时 Gas 估算并显示" +
      "\n\n本次由你的钱包直接部署代币合约，不调用 Factory，也不向平台金库转账。"
    );
    if (!confirmed) {
      status("已取消创建，没有提交交易。", "pending");
      return;
    }
    await ensureBsc();
    if (account !== expectedCreator) throw new Error("钱包账户已变化，请重新连接后创建");
    status("正在准备代币合约部署交易…", "pending");
    const contractFactory = new ethers.ContractFactory(artifact.abi, artifact.bytecode.object, signer);
    const constructorArgs = contractFactory.interface.encodeDeploy([
      values.name,
      values.symbol,
      values.supply,
      values.decimals,
      account
    ]).slice(2);
    const token = await contractFactory.deploy(
      values.name,
      values.symbol,
      values.supply,
      values.decimals,
      account
    );
    const tx = token.deploymentTransaction();
    if (!tx) throw new Error("钱包未返回部署交易，请检查钱包状态");
    submittedTxHash = tx.hash;
    status("交易已提交，等待 BNB Chain 确认…", "pending");
    const receipt = await tx.wait();
    if (!receipt || receipt.status !== 1) throw new Error("代币部署交易未成功确认");
    deploymentReceipt = receipt;
    deploymentCompleted = true;
    deployedTokenAddress = receipt.contractAddress
      ? ethers.getAddress(receipt.contractAddress)
      : ethers.getAddress(await token.getAddress());
    await token.waitForDeployment();
    const tokenAddress = deployedTokenAddress;
    if (await provider.getCode(tokenAddress) === "0x") {
      throw new Error("交易成功但未检测到代币合约代码，请保留交易哈希");
    }
    const verifiedToken = new ethers.Contract(tokenAddress, TOKEN_ABI, provider);
    const [chainName, chainSymbol, chainDecimals, totalSupply, creatorBalance] = await Promise.all([
      verifiedToken.name(),
      verifiedToken.symbol(),
      verifiedToken.decimals(),
      verifiedToken.totalSupply(),
      verifiedToken.balanceOf(expectedCreator)
    ]);
    const expectedSupply = values.supply * 10n ** BigInt(values.decimals);
    if (chainName !== values.name || chainSymbol !== values.symbol ||
        chainDecimals !== BigInt(values.decimals) ||
        totalSupply !== expectedSupply || creatorBalance !== expectedSupply) {
      throw new Error("代币已部署，但链上参数核验不一致；请保留交易哈希");
    }
    const result = $("result");
    result.replaceChildren();
    const heading = document.createElement("strong");
    heading.textContent = "代币创建成功，链上参数核验通过";
    const addressLine = document.createElement("p");
    addressLine.textContent = "代币合约：" + tokenAddress;
    const txLine = document.createElement("p");
    txLine.textContent = "交易哈希：" + tx.hash;
    const feeLine = document.createElement("p");
    feeLine.textContent = "平台服务费：0（仅支付网络 Gas）";
    const argsLine = document.createElement("p");
    argsLine.textContent = "构造参数（无 0x）： " + constructorArgs;
    argsLine.style.overflowWrap = "anywhere";
    const verifyLink = document.createElement("a");
    verifyLink.href = "https://github.com/wwwyld/DexLaunchpad/actions/workflows/verify-contract.yml";
    verifyLink.target = "_blank";
    verifyLink.rel = "noopener noreferrer";
    verifyLink.textContent = "前往 GitHub Actions 提交源码验证 ↗";
    const link = document.createElement("a");
    link.href = cfg.explorerUrl + "/address/" + tokenAddress;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "查看代币合约 ↗";
    const profileLink = document.createElement("a");
    profileLink.href = buildProfileUrl(tokenAddress, values);
    profileLink.target = "_blank";
    profileLink.rel = "noopener noreferrer";
    profileLink.textContent = "打开项目资料页 ↗";
    const copyProfile = document.createElement("button");
    copyProfile.type = "button";
    copyProfile.className = "result-copy";
    copyProfile.textContent = "复制项目页面链接";
    copyProfile.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(profileLink.href);
        copyProfile.textContent = "已复制链接";
      } catch {
        copyProfile.textContent = "请长按上方链接复制";
      }
    });
    result.append(heading, addressLine, txLine, feeLine, argsLine, link, verifyLink, profileLink, copyProfile);
    result.hidden = false;
    status("创建成功！固定供应量已全部铸造至你的钱包。", "success");
  } catch (error) {
    if (deploymentCompleted) {
      const result = $("result");
      result.replaceChildren();
      const heading = document.createElement("strong");
      heading.textContent = "部署交易已确认，但后续链上核验未完成";
      const addressLine = document.createElement("p");
      addressLine.textContent = deployedTokenAddress
        ? "代币合约：" + deployedTokenAddress
        : "部署交易已确认，请通过交易哈希查看合约地址。";
      const txLine = document.createElement("p");
      txLine.textContent = "交易哈希：" + submittedTxHash;
      const warning = document.createElement("p");
      warning.textContent = "请勿重复点击发币。错误：" + (error?.shortMessage || error?.reason || error?.message || "链上读取失败");
      result.append(heading, addressLine, txLine, warning);
      if (deployedTokenAddress) {
        const link = document.createElement("a");
        link.href = cfg.explorerUrl + "/address/" + deployedTokenAddress;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "查看代币合约 ↗";
        result.append(link);
      }
      result.hidden = false;
      $("create-button").textContent = "部署已完成，请勿重复创建";
      status("部署交易已经成功上链，但后续核验失败。请保留交易哈希并检查链上结果，不要重新发币。", "error");
    } else {
      status(error?.shortMessage || error?.reason || error?.message || "创建失败", "error");
    }
  } finally {
    $("create-button").disabled = deploymentCompleted || !signer || !artifactReady;
  }
}
$("connect-button").addEventListener("click", async () => {
  try {
    await connectWallet();
  } catch (error) {
    status(error?.message || "连接钱包失败", "error");
  }
});
$("create-form").addEventListener("submit", createToken);
$("create-button").disabled = true;
$("create-button").textContent = "连接钱包后创建";
discoverWallets();
$("wallet-provider").addEventListener("change", () => {
  wallet = undefined;
  provider = undefined;
  signer = undefined;
  account = undefined;
  $("create-button").disabled = true;
  $("create-button").textContent = "连接钱包后创建";
  $("wallet-status").textContent = "已更换钱包，请重新连接";
  status("钱包选择已更改，请重新连接并确认当前账户。", "pending");
});
$("wallet-provider").addEventListener("click", (event) => event.stopPropagation());
