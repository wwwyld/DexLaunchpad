// Legacy browser deployment page intentionally disabled.
// The old page deploys the native-BNB TokenFactory V2 and is incompatible with
// the new USDT-denominated TokenFactoryUSDT. Production deployment is operator-only
// through script/DeployTokenFactoryUSDT.s.sol and a secured local Foundry environment.
const status = document.getElementById("deploy-status");
const deployButton = document.getElementById("deploy-button");
const connectButton = document.getElementById("connect-button");
if (deployButton) {
  deployButton.disabled = true;
  deployButton.textContent = "已停用：请使用 USDT Factory 部署流程";
}
if (connectButton) connectButton.disabled = true;
if (status) {
  status.dataset.kind = "pending";
  status.textContent = "旧版浏览器部署页会部署收取 BNB 的旧 Factory，已停用以避免错误部署。新版 1 USDT Factory 仅允许管理员使用 Foundry 部署；完成链上核验后，再将 Factory 地址写入 frontend/config.js。";
}
