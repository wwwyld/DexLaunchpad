import { ethers } from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";

const $ = (id) => document.getElementById(id);
const BSC_USDT = "0x55d398326f99059ff775485246999027b3197955";
const RPC = "https://bsc-dataseed.bnbchain.org";
const OWNER_DEFAULT = "0xf5496b6977a91ba8848b8730c48b1245dce090dc";
const TREASURY_DEFAULT = "0x54c894f7eb85e374cbee785e5afa2df148eb35fa";
const VERIFY_ABI = [
  "function FACTORY_VERSION() view returns(uint256)",
  "function MAX_CREATION_FEE() view returns(uint256)",
  "function BNB_CREATION_FEE() view returns(uint256)",
  "function creationFee() view returns(uint256)",
  "function paymentToken() view returns(address)",
  "function paymentTokenDecimals() view returns(uint8)",
  "function treasury() view returns(address)",
  "function owner() view returns(address)"
];
const TOKEN_ABI = ["function symbol() view returns(string)", "function decimals() view returns(uint8)"];
let wallet, provider, signer, account;

function show(id, message, kind = "") {
  const el = $(id); el.textContent = message; el.dataset.kind = kind;
}
function getWallet() {
  const p = window.okxwallet || window.ethereum;
  if (!p?.request) throw new Error("未检测到钱包，请从 OKX Wallet 或 MetaMask 的 DApp 浏览器打开");
  return p;
}
async function connectWallet() {
  wallet = getWallet();
  await wallet.request({ method: "eth_requestAccounts" });
  const chainId = await wallet.request({ method: "eth_chainId" });
  if (String(chainId).toLowerCase() !== "0x38") {
    try { await wallet.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x38" }] }); }
    catch { throw new Error("请在钱包中切换到 BNB Smart Chain 主网（Chain ID 56）"); }
  }
  provider = new ethers.BrowserProvider(wallet);
  const network = await provider.getNetwork();
  if (network.chainId !== 56n) throw new Error("当前不是 BNB Smart Chain 主网");
  signer = await provider.getSigner();
  account = ethers.getAddress(await signer.getAddress());
  const expectedOwner = ethers.getAddress($("owner-address").value.trim());
  if (account !== expectedOwner) throw new Error("当前连接钱包与 Factory Owner 不一致，请切换到 " + expectedOwner);
  show("wallet-status", "已连接 Owner 钱包：" + account + " · BNB Chain 主网", "success");
  $("deploy-button").disabled = false;
  $("deploy-button").textContent = "部署 Factory V2（钱包签名）";
}
async function validateInputs() {
  const owner = ethers.getAddress($("owner-address").value.trim());
  const treasury = ethers.getAddress($("treasury-address").value.trim());
  if (owner === ethers.ZeroAddress || treasury === ethers.ZeroAddress) throw new Error("Owner 和 Treasury 不能为零地址");
  if (owner === treasury) throw new Error("Owner 与 Treasury 必须是不同地址");
  if (!account || account !== owner) throw new Error("请连接 Owner 对应的钱包");
  const ownerCode = await provider.getCode(owner);
  const ownerIsEoa = ownerCode === "0x" || /^0xef0100[0-9a-f]{40}$/i.test(ownerCode);
  if (!ownerIsEoa) throw new Error("Owner 必须是普通 EOA 或 EIP-7702 委托 EOA，不能是普通合约钱包");
  const usdt = new ethers.Contract(BSC_USDT, TOKEN_ABI, provider);
  const [symbol, decimals, usdtCode] = await Promise.all([usdt.symbol(), usdt.decimals(), provider.getCode(BSC_USDT)]);
  if (usdtCode === "0x" || symbol !== "USDT" || decimals !== 18n) throw new Error("BSC USDT 地址、代码、符号或精度校验失败");
  return { owner, treasury };
}
async function loadArtifact() {
  const response = await fetch("./TokenFactoryUSDT.json", { cache: "no-store" });
  if (!response.ok) throw new Error("Factory 构建产物尚未发布，请稍后刷新页面");
  const artifact = await response.json();
  const bytecode = artifact.bytecode?.object;
  if (!Array.isArray(artifact.abi) || typeof bytecode !== "string" || !bytecode.startsWith("0x") || bytecode.length < 1000) {
    throw new Error("Factory ABI 或部署字节码无效");
  }
  if (artifact.bytecode.linkReferences && Object.keys(artifact.bytecode.linkReferences).length) {
    throw new Error("Factory 字节码包含未解析外部库，已阻止部署");
  }
  return artifact;
}
async function deploy(event) {
  event.preventDefault();
  $("deploy-button").disabled = true;
  $("deploy-result").hidden = true;
  try {
    if (!signer) await connectWallet();
    const network = await provider.getNetwork();
    if (network.chainId !== 56n) throw new Error("网络已变化，请重新连接 BNB Chain 主网");
    const { owner, treasury } = await validateInputs();
    const artifact = await loadArtifact();
    const confirmText = [
      "即将部署真实 BNB Chain 主网 Factory V2。",
      "Owner: " + owner,
      "Treasury: " + treasury,
      "USDT 服务费: 2 USDT",
      "BNB 服务费: 0.00431 BNB",
      "部署 Gas: 由当前钱包另行支付",
      "",
      "确认后请在钱包中再次核对并签名。"
    ].join("\n");
    if (!window.confirm(confirmText)) { show("deploy-status", "已取消，没有提交部署交易。"); return; }
    show("deploy-status", "正在请求钱包签名部署交易…", "pending");
    const factoryFactory = new ethers.ContractFactory(artifact.abi, artifact.bytecode.object, signer);
    const deployed = await factoryFactory.deploy(owner, treasury, BSC_USDT, ethers.parseUnits("2", 18));
    show("deploy-status", "交易已提交：" + deployed.deploymentTransaction().hash + "。等待 BNB Chain 确认…", "pending");
    await deployed.waitForDeployment();
    const address = ethers.getAddress(await deployed.getAddress());
    const read = new ethers.Contract(address, VERIFY_ABI, provider);
    const [version, maxFee, fee, bnbFee, paymentToken, paymentDecimals, actualOwner, actualTreasury, code] =
      await Promise.all([
        read.FACTORY_VERSION(), read.MAX_CREATION_FEE(), read.creationFee(), read.BNB_CREATION_FEE(),
        read.paymentToken(), read.paymentTokenDecimals(), read.owner(), read.treasury(), provider.getCode(address)
      ]);
    const checks = [
      version === 2n, maxFee === ethers.parseUnits("2", 18), fee === ethers.parseUnits("2", 18),
      bnbFee === ethers.parseEther("0.00431"),
      ethers.getAddress(paymentToken) === ethers.getAddress(BSC_USDT), paymentDecimals === 18n,
      ethers.getAddress(actualOwner) === owner, ethers.getAddress(actualTreasury) === treasury, code !== "0x"
    ];
    if (checks.some(ok => !ok)) throw new Error("Factory 已部署，但链上参数核验未全部通过。请勿启用发币入口，保留交易哈希并联系维护者。");
    const txHash = deployed.deploymentTransaction().hash;
    const result = $("deploy-result");
    const heading = document.createElement("strong"); heading.textContent = "Factory V2 部署成功，链上参数核验全部通过";
    const addressLine = document.createElement("p"); addressLine.textContent = "Factory 地址：" + address;
    const txLine = document.createElement("p"); txLine.textContent = "部署交易：" + txHash;
    const ownerLine = document.createElement("p"); ownerLine.textContent = "Owner：" + owner;
    const treasuryLine = document.createElement("p"); treasuryLine.textContent = "Treasury：" + treasury;
    const link = document.createElement("a"); link.href = "https://bscscan.com/address/" + address;
    link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = "在 BscScan 查看 Factory ↗";
    result.replaceChildren(heading, addressLine, txLine, ownerLine, treasuryLine, link);
    result.hidden = false;
    show("deploy-status", "部署完成。Factory 地址已核验，但官网发币入口仍保持关闭，直到维护者更新前端配置并重新发布。", "success");
    $("deploy-button").textContent = "已完成部署";
  } catch (error) {
    show("deploy-status", error?.shortMessage || error?.reason || error?.message || "部署失败", "error");
    $("deploy-button").disabled = false;
  }
}
$("connect-button").addEventListener("click", async () => {
  try { await connectWallet(); }
  catch (error) { show("wallet-status", error?.shortMessage || error?.message || "连接钱包失败", "error"); }
});
$("deploy-form").addEventListener("submit", deploy);
$("owner-address").addEventListener("change", () => { signer = undefined; account = undefined; $("deploy-button").disabled = true; show("wallet-status", "Owner 地址已更改，请重新连接对应钱包。"); });
try {
  wallet = getWallet();
  wallet.on?.("accountsChanged", () => location.reload());
  wallet.on?.("chainChanged", () => location.reload());
} catch {}
