(() => {
  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = "DEX_LAUNCHPAD_MAINNET_CONFIG";
  const HISTORICAL_DEFAULT_OWNER = "0x464f877774dcf08ae03bab059979519fc77d5491";
  const HISTORICAL_DEFAULT_TREASURY = "0x5f225752674dc8e90460e36a2bfdb3a8c69ea563";
  const RPC = "https://bsc-dataseed.bnbchain.org";
  const EXPLORER = "https://bscscan.com";
  const ABI = [
    "function FACTORY_VERSION() view returns(uint256)",
    "function MAX_CREATION_FEE() view returns(uint256)",
    "function creationFee() view returns(uint256)",
    "function treasury() view returns(address)",
    "function owner() view returns(address)"
  ];
  let savedAddress = "";
  let verifiedConfig = "";

  function show(el, message, kind = "") {
    el.textContent = message;
    el.className = "status" + (kind ? " " + kind : "");
  }
  function loadSavedRecord() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        show($("saved-record"), "当前网站来源下没有找到旧版部署记录。可以从 BscScan 手动找候选地址。", "bad");
        return;
      }
      const parsed = JSON.parse(raw);
      if (parsed?.chainId !== 56 || !ethers.isAddress(parsed.factoryAddress || "") ||
          parsed.factoryAddress.toLowerCase() === ethers.ZeroAddress.toLowerCase()) {
        show($("saved-record"), "找到了同名记录，但 Chain ID 或 Factory 地址格式不符合 BSC 主网要求；不会采用。", "bad");
        return;
      }
      savedAddress = ethers.getAddress(parsed.factoryAddress);
      $("factory-address").value = savedAddress;
      show($("saved-record"), "找到旧版主网部署记录：\n" + savedAddress + "\n注意：本地记录只是候选地址，仍必须通过下方链上核验。", "ok");
    } catch (error) {
      show($("saved-record"), "读取旧记录失败：" + (error?.message || String(error)), "bad");
    }
  }

  async function verify() {
    const button = $("verify-button");
    const addressInput = $("factory-address").value.trim();
    $("result-panel").hidden = true;
    verifiedConfig = "";
    button.disabled = true;
    try {
      if (!ethers.isAddress(addressInput) || addressInput.toLowerCase() === ethers.ZeroAddress.toLowerCase()) {
        throw new Error("请输入有效的非零 Factory 地址。");
      }
      const address = ethers.getAddress(addressInput);
      $("explorer-link").href = EXPLORER + "/address/" + address;
      $("explorer-link").hidden = false;
      show($("verify-status"), "正在连接 BSC 主网并读取合约…");
      const provider = new ethers.JsonRpcProvider(RPC, 56, { staticNetwork: true });
      const network = await provider.getNetwork();
      if (network.chainId !== 56n) throw new Error("RPC 返回的网络不是 BSC 主网（Chain ID 56）。");
      const code = await provider.getCode(address);
      if (code === "0x") throw new Error("该地址在 BSC 主网上没有合约代码。");
      const factory = new ethers.Contract(address, ABI, provider);
      const [version, maxFee, fee, owner, treasury] = await Promise.all([
        factory.FACTORY_VERSION(), factory.MAX_CREATION_FEE(), factory.creationFee(),
        factory.owner(), factory.treasury()
      ]);
      const ownerAddress = ethers.getAddress(owner);
      const treasuryAddress = ethers.getAddress(treasury);
      const checks = [
        ["BSC 主网 Chain ID", network.chainId === 56n, "56"],
        ["存在合约代码", code !== "0x", "bytecode 已部署"],
        ["Factory 版本", version === 2n, version.toString()],
        ["最大服务费上限", maxFee === 10n ** 18n, ethers.formatEther(maxFee) + " BNB"],
        ["当前服务费不超过上限", fee <= maxFee, ethers.formatEther(fee) + " BNB"],
        ["Owner 非零", ownerAddress.toLowerCase() !== ethers.ZeroAddress.toLowerCase(), ownerAddress],
        ["Treasury 非零", treasuryAddress.toLowerCase() !== ethers.ZeroAddress.toLowerCase(), treasuryAddress],
        ["Owner 与 Treasury 不同", ownerAddress.toLowerCase() !== treasuryAddress.toLowerCase(), "地址不相同"]
      ];
      const failed = checks.filter(item => !item[1]);
      const detail = document.createElement("ul");
      for (const [label, passed, value] of checks) {
        const li = document.createElement("li");
        li.textContent = (passed ? "✓ " : "✕ ") + label + "：" + value;
        detail.append(li);
      }
      const historicalNote = document.createElement("p");
      historicalNote.className = "small muted";
      historicalNote.textContent = "历史部署页面的默认 Owner：" + HISTORICAL_DEFAULT_OWNER + "；默认 Treasury：" + HISTORICAL_DEFAULT_TREASURY + "。旧版页面允许填写不同 Treasury，因此这两个默认值仅供比对，不作为硬性拒绝条件。";
      $("verified-details").replaceChildren(detail, historicalNote);
      if (failed.length) {
        show($("verify-status"), "核验未通过（" + failed.length + " 项）。该地址不能作为当前官网 Factory 使用。\n失败项：" + failed.map(x => x[0]).join("、"), "bad");
        return;
      }
      verifiedConfig = `// BNB Smart Chain mainnet · verified Factory V2
window.DEX_LAUNCHPAD_CONFIG = Object.freeze({
  chainId: 56,
  chainHex: "0x38",
  chainName: "BNB Smart Chain",
  rpcUrl: "${RPC}",
  explorerUrl: "${EXPLORER}",
  feeAsset: "BNB",
  factoryVersion: 2,
  factoryAddress: "${address}"
});`;
      $("config-output").textContent = verifiedConfig;
      $("result-panel").hidden = false;
      show($("verify-status"), "全部链上核验通过。注意：这只证明地址符合当前 Factory V2 配置，不代表已经完成真实钱包端到端发币测试。", "ok");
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
  loadSavedRecord();
})();