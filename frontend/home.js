(() => {
  const config = window.DEX_LAUNCHPAD_CONFIG || {};
  const address = typeof config.factoryAddress === "string" ? config.factoryAddress.trim() : "";
  const isConfigured = config.chainId === 56 && config.factoryVersion === 2 &&
    /^0x[0-9a-fA-F]{40}$/.test(address) && !/^0x0{40}$/i.test(address);
  const copy = isConfigured
    ? {
        title: "发币服务已开放",
        description: "Factory V2 已配置。连接 BNB Chain 钱包即可创建固定供应量代币。",
        badge: "已验证 · 可用",
        stage: "发币服务已开放"
      }
    : {
        title: "发币服务暂不可用",
        description: "当前未检测到有效的 BNB Chain Factory V2 配置。",
        badge: "配置待检查",
        stage: "发币服务暂不可用"
      };
  document.querySelectorAll("[data-launch-title]").forEach(node => node.textContent = copy.title);
  document.querySelectorAll("[data-launch-description]").forEach(node => node.textContent = copy.description);
  document.querySelectorAll("[data-launch-badge]").forEach(node => node.textContent = copy.badge);
  document.querySelectorAll("[data-launch-stage]").forEach(node => node.textContent = copy.stage);
})();