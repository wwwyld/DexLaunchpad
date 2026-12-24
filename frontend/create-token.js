import { ethers } from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";

const $ = (id) => document.getElementById(id);
const cfg = window.DEX_LAUNCHPAD_CONFIG || {};
const ZERO_ADDRESS = ethers.ZeroAddress;
const FACTORY_ABI = [
  "function FACTORY_VERSION() view returns (uint256)",
  "function MAX_CREATION_FEE() view returns (uint256)",
  "function creationFee() view returns (uint256)",
  "function treasury() view returns (address)",
  "function owner() view returns (address)",
  "function createToken(string name,string symbol,uint256 wholeTokenSupply,uint8 decimals,uint256 maxFee) payable returns (address)",
  "function isLaunchToken(address token) view returns (bool)",
  "event TokenCreated(address indexed token,address indexed creator,string name,string symbol,uint256 wholeTokenSupply,uint8 decimals)"
];
const TOKEN_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)"
];
const UINT256_MAX = (1n << 256n) - 1n;
let wallet, provider, signer, account, factory;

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
function configuredFactoryAddress() {
  const address = cfg.factoryAddress;
  if (!ethers.isAddress(address || "") || address.toLowerCase() === ZERO_ADDRESS.toLowerCase()) {
    throw new Error("BNB 收费 Factory 地址尚未核验配置，当前不会收取费用，也不能创建代币");
  }
  return ethers.getAddress(address);
}
function getWallet() {
  const p = window.okxwallet || window.ethereum;
  if (!p?.request) throw new Error("未检测到 OKX 或兼容 EVM 钱包，请从钱包 DApp 浏览器打开");
  return p;
}
async function ensureBsc() {
  const chainHex = cfg.chainHex || "0x38";
  let current = await wallet.request({ method: "eth_chainId" });
  if (String(current).toLowerCase() !== chainHex.toLowerCase()) {
    await wallet.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: chainHex }]
    });
  }
  provider = new ethers.BrowserProvider(wallet);
  const network = await provider.getNetwork();
  if (network.chainId !== 56n) throw new Error("钱包网络不是 BNB Smart Chain 主网（Chain ID 56）");
  signer = await provider.getSigner();
  account = ethers.getAddress(await signer.getAddress());
}
async function validateFactory() {
  const address = configuredFactoryAddress();
  const code = await provider.getCode(address);
  if (code === "0x") throw new Error("配置的 Factory 地址没有合约代码，已阻止交易");
  factory = new ethers.Contract(address, FACTORY_ABI, signer);
  const [version, maxFee, fee, treasury, owner] = await Promise.all([
    factory.FACTORY_VERSION(), factory.MAX_CREATION_FEE(),
    factory.creationFee(), factory.treasury(), factory.owner()
  ]);
  if (BigInt(version) !== BigInt(cfg.factoryVersion || 2)) {
    throw new Error("Factory 版本不兼容，已阻止发币");
  }
  if (BigInt(maxFee) !== 10n ** 18n) {
    throw new Error("Factory BNB 服务费上限与当前前端支持的 V2 合约不一致");
  }
  if (BigInt(fee) > BigInt(maxFee)) throw new Error("Factory 当前服务费超过合约上限");
  const treasuryAddress = ethers.getAddress(treasury);
  const ownerAddress = ethers.getAddress(owner);
  if (treasuryAddress === ZERO_ADDRESS || treasuryAddress === address ||
      ownerAddress === ZERO_ADDRESS || ownerAddress === treasuryAddress) {
    throw new Error("Factory Owner 或 Treasury 配置无效，已阻止交易");
  }
  $("creation-fee").textContent = ethers.formatEther(fee) + " BNB（另需 Gas）";
  $("treasury-address").textContent = treasuryAddress;
  return { address, fee: BigInt(fee), maxFee: BigInt(maxFee), treasury: treasuryAddress, owner: ownerAddress };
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
  if (supply * 10n ** BigInt(decimals) > UINT256_MAX) {
    throw new Error("发行总量超过 uint256 上限");
  }
  return { name, symbol, supply, decimals };
}
function assertFormUnchanged(values) {
  if ($("token-name").value.trim() !== values.name ||
      $("token-symbol").value.trim() !== values.symbol ||
      $("token-supply").value.trim() !== values.supply.toString() ||
      Number($("token-decimals").value) !== values.decimals) {
    throw new Error("确认期间代币参数发生变化，已取消发币，请重新确认");
  }
}
async function assertWalletUnchanged(expectedAccount) {
  const [chainId, accounts] = await Promise.all([
    wallet.request({ method: "eth_chainId" }),
    wallet.request({ method: "eth_accounts" })
  ]);
  if (String(chainId).toLowerCase() !== (cfg.chainHex || "0x38").toLowerCase() ||
      !accounts?.length || ethers.getAddress(accounts[0]) !== expectedAccount) {
    throw new Error("确认期间钱包网络或账户发生变化，已取消发币");
  }
}
async function connectWallet() {
  wallet = getWallet();
  await wallet.request({ method: "eth_requestAccounts" });
  await ensureBsc();
  $("wallet-status").textContent = "已连接：" + shortAddress(account) + " · BNB Chain 主网";
  $("connect-button").textContent = "钱包已连接";
  try {
    const info = await validateFactory();
    $("create-button").disabled = false;
    $("create-button").textContent = "创建代币并支付 " + ethers.formatEther(info.fee) + " BNB";
    status("Factory 版本、链上代码和收费配置检查通过。", "success");
  } catch (error) {
    $("create-button").disabled = true;
    $("create-button").textContent = "发币服务暂不可用";
    status(error?.shortMessage || error?.message || "Factory 校验失败", "error");
  }
}
async function createToken(event) {
  event.preventDefault();
  $("create-button").disabled = true;
  $("result").hidden = true;
  try {
    if (!signer) await connectWallet();
    if (!factory) throw new Error("BNB 收费 Factory 尚未配置或校验失败");
    await ensureBsc();
    const values = validateForm();
    const creator = account;
    const factoryInfo = await validateFactory();
    const acceptedFee = factoryInfo.fee;
    if (acceptedFee === 0n) throw new Error("Factory 当前收费为 0 BNB，暂不接受零费用配置");
    const txRequest = await factory.createToken.populateTransaction(
      values.name, values.symbol, values.supply, values.decimals, acceptedFee,
      { value: acceptedFee }
    );
    const gasEstimate = await provider.estimateGas({ ...txRequest, from: creator });
    const feeData = await provider.getFeeData();
    const gasPrice = feeData.maxFeePerGas || feeData.gasPrice;
    if (!gasPrice) throw new Error("无法读取当前 Gas 价格，请稍后重试");
    const balance = await provider.getBalance(creator);
    const required = acceptedFee + gasEstimate * gasPrice;
    if (balance < required) {
      throw new Error("BNB 余额不足：服务费 " + ethers.formatEther(acceptedFee) +
        " BNB，预计 Gas " + ethers.formatEther(gasEstimate * gasPrice) + " BNB");
    }

    assertFormUnchanged(values);
    await assertWalletUnchanged(creator);
    const latestInfo = await validateFactory();
    if (latestInfo.fee > acceptedFee) {
      throw new Error("服务费已上调，已取消交易，请重新确认");
    }
    if (latestInfo.treasury !== factoryInfo.treasury) {
      throw new Error("收款金库发生变化，已取消交易，请重新核对地址");
    }
    const finalFee = latestInfo.fee;
    const finalTxRequest = await factory.createToken.populateTransaction(
      values.name, values.symbol, values.supply, values.decimals, acceptedFee,
      { value: finalFee }
    );
    const finalGas = await provider.estimateGas({ ...finalTxRequest, from: creator });
    const finalFeeData = await provider.getFeeData();
    const finalGasPrice = finalFeeData.maxFeePerGas || finalFeeData.gasPrice;
    if (!finalGasPrice || await provider.getBalance(creator) < finalFee + finalGas * finalGasPrice) {
      throw new Error("最终检查发现 BNB 余额不足以覆盖服务费和 Gas");
    }

    const confirmed = window.confirm(
      "请最后核对发币信息：\n" +
      "代币名称：" + values.name + "\n" +
      "代币符号：" + values.symbol + "\n" +
      "发行总量：" + values.supply.toString() + "\n" +
      "小数位数：" + values.decimals + "\n" +
      "服务费：" + ethers.formatEther(finalFee) + " BNB\n" +
      "收款金库：" + latestInfo.treasury + "\n" +
      "另需支付 BNB Gas。确认后将提交创建交易。"
    );
    if (!confirmed) {
      status("你已取消发币，本次不会提交交易。", "pending");
      return;
    }

    await ensureBsc();
    await assertWalletUnchanged(creator);
    assertFormUnchanged(values);
    const postConfirmInfo = await validateFactory();
    if (postConfirmInfo.fee > acceptedFee) throw new Error("最终确认后服务费上调，已取消交易");
    if (postConfirmInfo.treasury !== latestInfo.treasury) {
      throw new Error("最终确认后收款金库发生变化，已取消交易");
    }
    const postConfirmFee = postConfirmInfo.fee;
    const tx = await factory.createToken(
      values.name, values.symbol, values.supply, values.decimals, acceptedFee,
      { value: postConfirmFee }
    );
    status("交易已提交，正在等待 BNB Chain 确认…", "pending");
    const receipt = await tx.wait();
    if (!receipt || receipt.status !== 1) throw new Error("发币交易未成功确认");

    let tokenAddress = "";
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== factoryInfo.address.toLowerCase()) continue;
      try {
        const parsed = factory.interface.parseLog(log);
        if (parsed?.name === "TokenCreated" && parsed.args.creator.toLowerCase() === creator.toLowerCase()) {
          tokenAddress = ethers.getAddress(parsed.args.token);
          break;
        }
      } catch {}
    }
    if (!tokenAddress) throw new Error("交易已确认，但没有找到 TokenCreated 事件，请保留交易哈希");
    if (await provider.getCode(tokenAddress) === "0x") throw new Error("事件中的代币地址没有合约代码");
    const token = new ethers.Contract(tokenAddress, TOKEN_ABI, provider);
    const [name, symbol, decimals, totalSupply, creatorBalance] = await Promise.all([
      token.name(), token.symbol(), token.decimals(), token.totalSupply(), token.balanceOf(creator)
    ]);
    const expectedSupply = values.supply * 10n ** BigInt(values.decimals);
    if (name !== values.name || symbol !== values.symbol || BigInt(decimals) !== BigInt(values.decimals) ||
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
    feeLine.textContent = "服务费：" + ethers.formatEther(postConfirmFee) + " BNB";
    result.append(heading, addressLine, txLine, feeLine);
    addLink(result, "查看代币合约 ↗", cfg.explorerUrl + "/address/" + tokenAddress);
    result.append(document.createTextNode(" · "));
    addLink(result, "查看发币交易 ↗", cfg.explorerUrl + "/tx/" + tx.hash);
    result.hidden = false;
    status("创建成功！固定供应量已全部铸造至你的钱包。", "success");
  } catch (error) {
    status(error?.shortMessage || error?.reason || error?.message || "创建失败", "error");
  } finally {
    $("create-button").disabled = !signer || !factory;
  }
}

$("connect-button").addEventListener("click", async () => {
  try { await connectWallet(); }
  catch (error) { status(error?.shortMessage || error?.message || "连接钱包失败", "error"); }
});
$("create-form").addEventListener("submit", createToken);
$("creation-fee").textContent = "读取链上 BNB 服务费";
$("create-button").disabled = true;
$("create-button").textContent = "连接钱包后创建";
try {
  wallet = getWallet();
  wallet.on?.("accountsChanged", () => location.reload());
  wallet.on?.("chainChanged", () => location.reload());
} catch {}
if (!cfg.factoryAddress || cfg.factoryAddress === ZERO_ADDRESS) {
  status("当前未配置已核验的 BNB 收费 Factory 地址，不会收取费用。", "pending");
}
