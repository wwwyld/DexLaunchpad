// Mainnet Factory deployment is performed through the reviewed Foundry script,
// not from a public browser page. This page provides operator instructions only.
const status = document.getElementById("deploy-status");
const deployButton = document.getElementById("deploy-button");
const connectButton = document.getElementById("connect-button");
if (deployButton) {
  deployButton.disabled = true;
  deployButton.textContent = "请使用 Foundry 安全部署脚本";
}
if (connectButton) connectButton.disabled = true;
if (status) {
  status.dataset.kind = "pending";
  status.textContent = "新版双币支付 Factory V2 支持固定 2 USDT 或 0.00431 BNB 收费。请先准备 Safe 兼容多签 Owner、独立 Treasury 和部署钱包；部署后完成链上核验，再配置官网 Factory 地址。";
}
