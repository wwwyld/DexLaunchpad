(() => {
  const $ = id => document.getElementById(id);
  const RPC = "https://bsc-dataseed.bnbchain.org";
  const EXPLORER = "https://bscscan.com";
  const BSC_USDT = "0x55d398326f99059ff775485246999027b3197955";
  const ABI = [
    "function FACTORY_VERSION() view returns(uint256)",
    "function MAX_CREATION_FEE() view returns(uint256)",
    "function BNB_CREATION_FEE() view returns(uint256)",
    "function creationFee() view returns(uint256)",
    "function paymentToken() view returns(address)",
    "function paymentTokenDecimals() view returns(uint8)",
    "function treasury() view returns(address)",
    "function owner() view returns(address)"
  ];
  const SAFE_ABI = [
    "function getThreshold() view returns(uint256)",
    "function getOwners() view returns(address[])"
  ];
  const TOKEN_ABI = ["function symbol() view returns(string)", "function decimals() view returns(uint8)"];
  let verifiedConfig = "";
  function show(el, message, kind = "") {
    el.textContent = message;
    el.className = "status" + (kind ? " " + kind : "");
  }
  async function verify() {
    const button = $("verify-button");
    $("result-panel").hidden = true;
    verifiedConfig = "";
    button.disabled = true;
    try {
      const raw = $("factory-address").value.trim();
      if (!ethers.isAddress(raw) || raw.toLowerCase() === ethers.ZeroAddress.toLowerCase()) {
        throw new Error("请输入有效的非零 Factory 地址。");
      }
      const address = ethers.getAddress(raw);
      $("explorer-link").href = EXPLORER + "/address/" + address;
      $("explorer-link").hidden = false;
      show($("verify-status"), "正在连接 BNB Chain 主网并读取合约…");
      const provider = new ethers.JsonRpcProvider(RPC, 56, { staticNetwork: true });
      const network = await provider.getNetwork();
      if (network.chainId !== 56n) throw new Error("RPC 返回的网络不是 BNB Chain 主网（Chain ID 56）。");
      const code = await provider.getCode(address);
      if (code === "0x") throw new Error("该地址没有合约代码。");
      const factory = new ethers.Contract(address, ABI, provider);
      const [version, maxFee, fee, bnbFee, paymentToken, paymentDecimals, owner, treasury] = await Promise.all([
        factory.FACTORY_VERSION(), factory.MAX_CREATION_FEE(), factory.creationFee(), factory.BNB_CREATION_FEE(),
        factory.paymentToken(), factory.paymentTokenDecimals(), factory.owner(), factory.treasury()
      ]);
      const tokenAddress = ethers.getAddress(paymentToken);
      const tokenCode = await provider.getCode(tokenAddress);
      if (tokenCode === "0x") throw new Error("Factory 绑定的支付代币没有合约代码。");
      const token = new ethers.Contract(tokenAddress, TOKEN_ABI, provider);
      const [symbol, decimals] = await Promise.all([token.symbol(), token.decimals()]);
      const ownerAddress = ethers.getAddress(owner);
      const treasuryAddress = ethers.getAddress(treasury);
      let safeThreshold = 0n;
      let safeOwnerCount = 0;
      let safeCompatible = false;
      if (await provider.getCode(ownerAddress) !== "0x") {
        try {
          const safe = new ethers.Contract(ownerAddress, SAFE_ABI, provider);
          const [threshold, owners] = await Promise.all([safe.getThreshold(), safe.getOwners()]);
          safeThreshold = threshold;
          safeOwnerCount = owners.length;
          safeCompatible = threshold >= 2n && threshold <= BigInt(owners.length);
        } catch {}
      }
      const checks = [
        ["BNB Chain 主网 Chain ID", network.chainId === 56n, "56"],
        ["Factory 合约代码", code !== "0x", "已部署"],
        ["Factory 版本", version === 2n, version.toString()],
        ["支付代币地址", tokenAddress.toLowerCase() === BSC_USDT.toLowerCase(), tokenAddress],
        ["支付代币符号", symbol === "USDT", symbol],
        ["支付代币小数位", decimals === 18n && paymentDecimals === 18n, decimals.toString()],
        ["最大服务费", maxFee === 2n * 10n ** 18n, ethers.formatUnits(maxFee, 18) + " USDT"],
        ["当前 USDT 服务费", fee === 2n * 10n ** 18n, ethers.formatUnits(fee, 18) + " USDT"],
        ["固定 BNB 服务费", bnbFee === ethers.parseEther("0.00431"), ethers.formatEther(bnbFee) + " BNB"],
        ["Owner 非零", ownerAddress !== ethers.ZeroAddress, ownerAddress],
        ["Owner 为 Safe 多签且阈值至少 2", safeCompatible,
          safeCompatible ? safeThreshold.toString() + " / " + safeOwnerCount + " owners" : "多签核验失败"],
        ["Treasury 非零", treasuryAddress !== ethers.ZeroAddress, treasuryAddress],
        ["Owner 与 Treasury 不同", ownerAddress !== treasuryAddress, "地址不相同"]
      ];
      const list = document.createElement("ul");
      for (const [label, passed, value] of checks) {
        const li = document.createElement("li");
        li.textContent = (passed ? "✓ " : "✕ ") + label + "：" + value;
        list.append(li);
      }
      $("verified-details").replaceChildren(list);
      const failed = checks.filter(item => !item[1]);
      if (failed.length) {
        show($("verify-status"), "核验未通过（" + failed.length + " 项）： " + failed.map(x => x[0]).join("、"), "bad");
        return;
      }
      verifiedConfig = `// BNB Smart Chain mainnet · verified dual-payment Factory V2
window.DEX_LAUNCHPAD_CONFIG = Object.freeze({
  chainId: 56,
  chainHex: "0x38",
  chainName: "BNB Smart Chain",
  rpcUrl: "${RPC}",
  explorerUrl: "${EXPLORER}",
  feeAssets: ["USDT", "BNB"],
  usdtFeeAmount: "2",
  bnbFeeAmount: "0.00431",
  feeTokenAddress: "${BSC_USDT}",
  factoryVersion: 2,
  factoryAddress: "${address}"
});`;
      $("config-output").textContent = verifiedConfig;
      $("result-panel").hidden = false;
      show($("verify-status"), "全部核验通过。下一步将配置提交到仓库并重新运行前端 CI。", "ok");
    } catch (error) {
      show($("verify-status"), "核验失败：" + (error?.shortMessage || error?.message || String(error)), "bad");
    } finally {
      button.disabled = false;
    }
  }
  $("verify-button").addEventListener("click", verify);
  $("copy-config").addEventListener("click", async () => {
    if (!verifiedConfig) return;
    try {
      await navigator.clipboard.writeText(verifiedConfig);
      $("copy-config").textContent = "已复制";
    } catch {
      show($("verify-status"), "复制失败，请手动复制上方配置文本。", "bad");
    }
  });
})();
