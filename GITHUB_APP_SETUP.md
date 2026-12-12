# GitHub App 自动发布配置（无 Vercel / 无 Cloudflare）

DexLaunchpad 直接在浏览器中通过 GitHub App Device Flow 获取短时用户授权，再调用 GitHub Contents API 写入项目资料。无需自建后端、Vercel、Cloudflare 或第三方存储。

## 一次性创建 GitHub App

1. 打开 GitHub → Settings → Developer settings → GitHub Apps → New GitHub App。
2. 名称：DexLaunchpad Publisher。
3. Homepage URL：`https://yuanlongdong.github.io/DexLaunchpad/`。
4. Webhook：取消 Active（不需要 Webhook）。
5. Repository permissions：Contents = Read and write；Metadata = Read-only（默认）。其他权限全部保持 No access。
6. 在 Identifying and authorizing users 区域启用 **Device Flow**。
7. 创建 App 后，复制 **Client ID**（不是 App ID）。
8. 在 Install App 页面将 App 安装到 `yuanlongdong/DexLaunchpad` 这一个仓库。
9. 将 Client ID 填入 `frontend/config.js` 的 `GITHUB_APP_CLIENT_ID`，提交代码并部署 GitHub Pages。

## 使用

1. 打开 DexLaunchpad 创建代币页面。
2. 点击“连接 GitHub 自动发布”。
3. 页面打开 GitHub 设备授权页面，输入显示的设备码并批准。
4. 授权成功后，发币成功会自动提交：
   - `frontend/tokens/56/<合约地址>/token-logo-64.png`
   - `frontend/tokens/56/<合约地址>/token-metadata.json`

用户访问令牌只保存在当前页面内存中；关闭或刷新页面后需要重新授权。令牌过期后重新连接即可。页面不保存 GitHub token，不需要 GitHub App 私钥、Client Secret、PAT、钱包私钥或助记词。

## 重要边界

- GitHub App 权限只给 Contents Read and write，且只安装到 DexLaunchpad 仓库。
- GitHub API 写入成功代表文件已提交到仓库；GitHub Pages 还需要完成构建/发布后，公开 URL 才能访问。
- 代币部署、资料提交、Pages 发布、OKX 等平台收录是独立步骤。
