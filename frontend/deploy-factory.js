// Browser-based deployment is intentionally disabled.
// The selected release path reuses the existing native-BNB TokenFactory V2.
// Do not deploy another Factory from a public browser page.
const status = document.getElementById("deploy-status");
const deployButton = document.getElementById("deploy-button");
const connectButton = document.getElementById("connect-button");
if (deployButton) {
  deployButton.disabled = true;
  deployButton.textContent = "已停用：复用现有 BNB Factory";
}
if (connectButton) connectButton.disabled = true;
if (status) {
  status.dataset.kind = "pending";
  status.textContent = "本项目选择复用原有 BNB 收费 Factory，不重新部署。请先核对主网地址、版本、Owner、Treasury 和链上费率；未配置已核验地址前，发币入口保持关闭。";
}
