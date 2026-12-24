(() => {
  const config = window.DEX_LAUNCHPAD_CONFIG || {};
  const address = typeof config.factoryAddress === "string" ? config.factoryAddress.trim() : "";
  const isConfigured = config.chainId === 56 && config.factoryVersion === 2 &&
    /^0x[0-9a-fA-F]{40}$/.test(address) &&
    !/^0x0{40}$/i.test(address);

  const copy = isConfigured
    ? {
        title: "Factory 地址已配置，等待钱包核验",
        description: "连接钱包后会再次读取链上代码、版本、费率和收款金库。",
        badge: "地址已配置 · 待链上核验",
        stage: "Factory 地址已配置 · 待链上核验"
      }
    : {
        title: "发币服务暂未开放",
        description: "Factory 主网地址尚未配置，当前不能创建代币。",
        badge: "暂未开放",
        stage: "发币服务暂未开放"
      };

  document.querySelectorAll("[data-launch-title]").forEach((node) => {
    node.textContent = copy.title;
  });
  document.querySelectorAll("[data-launch-description]").forEach((node) => {
    node.textContent = copy.description;
  });
  document.querySelectorAll("[data-launch-badge]").forEach((node) => {
    node.textContent = copy.badge;
  });
  document.querySelectorAll("[data-launch-stage]").forEach((node) => {
    node.textContent = copy.stage;
  });
})();
