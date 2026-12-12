# Vercel + GitHub App 自动发布配置

DexLaunchpad 前端和 API 必须部署在同一个 Vercel 域名下（不要从 GitHub Pages 页面调用 API），以便浏览器正确携带 HttpOnly 会话 Cookie。

## 1. 创建 GitHub App

在 GitHub → Settings → Developer settings → GitHub Apps → New GitHub App 创建应用：

- GitHub App name：DexLaunchpad Publisher（名称可自定义）
- Homepage URL：你的 Vercel 项目域名
- Callback URL：`https://你的-Vercel-域名/api/github-callback`
- Setup URL（可选）：同一个 Callback URL
- Webhook：取消 Active（本流程不需要 Webhook）
- Repository permissions：Contents = Read and write；Metadata = Read-only
- Where can this GitHub App be installed：Only on this account

创建后记录 App ID、App slug，并生成 Private Key。安装应用时只选择 `yuanlongdong/DexLaunchpad` 仓库。

## 2. Vercel 环境变量

在 Vercel 项目 Settings → Environment Variables 设置：

- `GITHUB_APP_ID`：GitHub App 的 App ID
- `GITHUB_APP_SLUG`：GitHub App slug
- `GITHUB_APP_PRIVATE_KEY`：下载的 PEM 私钥完整内容（仅存 Vercel Secret，不要提交到 GitHub 或发给任何人）
- `GITHUB_REPOSITORY`：`yuanlongdong/DexLaunchpad`
- `GITHUB_BRANCH`：`main`
- `SESSION_SECRET`：至少 32 字节的随机高强度字符串
- `APP_ORIGIN`：Vercel 项目实际 HTTPS 域名，例如 `https://dexlaunchpad-xxxx.vercel.app`

保存后重新部署。

## 3. 使用

打开 Vercel 部署域名，进入创建代币页面，点击“连接 GitHub 自动发布”，将 GitHub App 安装到 DexLaunchpad 仓库。授权状态显示已连接后，后续发币成功会自动提交：

- `frontend/tokens/56/<合约地址>/token-logo-64.png`
- `frontend/tokens/56/<合约地址>/token-metadata.json`

GitHub Pages 发布需要等待仓库 Pages workflow 完成。部署代币、提交资料、Pages 发布、OKX 等平台收录是四件独立的事。

## 安全说明

- 不需要也不要提供钱包私钥或助记词。
- GitHub App 私钥只放在 Vercel 环境变量中。
- App 只授予目标仓库 Contents 写权限。
- 连接会话使用 HttpOnly、Secure、SameSite=Lax 加密 Cookie。
- 若 Vercel 域名或仓库分支改变，必须同步更新环境变量并重新部署。
