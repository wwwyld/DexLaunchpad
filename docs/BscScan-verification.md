# BscScan 源码验证（GitHub Actions）

本仓库在 CI / GitHub Pages 构建时，使用 Foundry 从实际编译结果导出：

- `frontend/verification/LaunchToken.standard-input.json`：BscScan 所需的 Standard JSON 编译输入，包含实际源码和编译设置。
- `frontend/verification/manifest.json`：链 ID、Solidity 版本、优化器、EVM 版本、合约全名和许可证等参数。

验证配置固定对应当前 `LaunchToken.sol` 构建：BNB Chain 主网（56）、Solidity 0.8.26、optimizer enabled、runs 200、EVM Cancun、MIT（BscScan licenseType 3）。

## 一次性配置 API Key

在 GitHub 仓库打开 **Settings → Secrets and variables → Actions → New repository secret**：

- Name：`BSCSCAN_API_KEY`
- Secret：从 BscScan 获取的 API Key

API Key 只保存在 GitHub Actions Secret，不得写入源码、`config.js`、网页或公开文件。普通访客和发币用户都不需要填写它。

## 部署后验证

当前 GitHub Pages 是纯静态网站，不能安全持有 GitHub 写入令牌或 BscScan API Key。因此部署后不会由浏览器直接写 GitHub，也不会把密钥暴露给访客。

1. 发币成功后，在结果区域复制合约地址、部署交易哈希和“构造参数（无 0x）”。
2. 打开 **Actions → Verify deployed LaunchToken on BscScan → Run workflow**。
3. 填入：
   - Contract address：代币合约地址
   - Tx hash：部署交易哈希
   - Constructor arguments：页面显示的构造参数（不要加 `0x`）
4. 运行后查看 Actions 日志。成功时 BscScan 会显示源码已验证。

也可以由受信任的后端通过 `repository_dispatch` 事件触发同一工作流，事件类型为 `launch-token-deployed`，payload 字段为 `contract_address`、`tx_hash`、`constructor_arguments`。不要在静态前端中放 GitHub PAT。

## 重要说明

- 每次构建都从仓库源码和 Foundry build-info 重新生成 Standard JSON，避免手工拼接编译设置。
- 构造参数随每次部署变化，不能提前写死在仓库的公共编译文件中。
- GitHub Actions 的验证工作流会使用仓库中同一份编译输入，API Key 从 Secret 读取。
- 验证成功后，工作流会把部署地址、交易哈希、构造参数、验证状态和运行记录自动提交到独立的 `deployment-records` 分支，路径为 `verification/deployments/56/<合约地址小写>.json`，不污染 `main` 分支。
- 当前流程已准备好 GitHub 端验证能力；要实现“发币后完全自动提交”，还需要一个安全的、经过授权的触发端。纯静态 GitHub Pages 无法安全地直接触发私有 GitHub Actions。
