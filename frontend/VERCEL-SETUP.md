# Vercel + GitHub App 自动发布配置

DexLaunchpad 的代币创建页可在部署成功后，把 `token-metadata.json` 和 `token-logo-64.png` 作为同一个 Git commit 写入本仓库的 `main` 分支。

## 重要架构说明

- Vercel 项目 **Root Directory 必须设置为 `frontend`**。这样静态页面与 `/api/*` Serverless Functions 位于同一个源站，HttpOnly 会话 Cookie 不会变成跨站第三方 Cookie。
- GitHub Pages 继续托管代币公开资料，地址格式为 `https://yuanlongdong.github.io/DexLaunchpad/tokens/56/<address>/...`。
- 自动上传 API 由 Vercel 提供。GitHub Pages 本身不能运行后端 API。
- API 只写入固定仓库 `yuanlongdong/DexLaunchpad` 的 `frontend/tokens/56/<contract-address>/` 目录。
- 任何 GitHub Token、App Client Secret 和会话加密密钥都不得写进前端代码或提交到 Git。

## 1. 创建 Vercel 项目

1. 登录 Vercel，并导入 GitHub 仓库 `yuanlongdong/DexLaunchpad`。
2. Root Directory 选择 `frontend`。
3. Framework Preset 选择 Other；Build Command 留空；Output Directory 留空（由 Vercel 提供静态文件和 Functions）。
4. 部署后记录 Vercel Production Domain，例如 `https://your-project.vercel.app`。

## 2. 创建 GitHub App

在 GitHub：Settings → Developer settings → GitHub Apps → New GitHub App。

建议设置：

- GitHub App name：`DexLaunchpad Metadata Publisher`
- Homepage URL：Vercel Production Domain
- Callback URL：`https://<你的 Vercel 域名>/api/github-callback`
- Webhook：不启用
- Repository permissions：
  - Contents：Read and write
  - Metadata：Read-only
- 只把 App 安装到 `yuanlongdong/DexLaunchpad` 这一个仓库。
- 启用用户授权（User authorization），授权回调 URL 必须与上面的 Callback URL 完全一致。
- 保持用户访问令牌过期功能开启。

创建后记录 Client ID，并生成 Client Secret。不要把 Client Secret 发到聊天或提交进仓库。

## 3. 配置 Vercel 环境变量

在 Vercel Project → Settings → Environment Variables 中，为 Production（建议 Preview 也单独配置）添加：

| Name | Value |
|---|---|
| `GITHUB_APP_CLIENT_ID` | GitHub App 的 Client ID |
| `GITHUB_APP_CLIENT_SECRET` | GitHub App 的 Client Secret |
| `APP_SESSION_SECRET` | 至少 32 个随机字符，建议 64 位随机十六进制字符串 |
| `GITHUB_CALLBACK_URL` | `https://<你的 Vercel 域名>/api/github-callback` |

保存后重新部署，让新环境变量生效。

## 4. 授权并测试

1. 打开 Vercel Production Domain 下的 `/create-token.html`。
2. 点击“连接 GitHub 自动发布”。
3. 在 GitHub 授权页确认授权；如果 App 尚未安装，先将它安装到 `yuanlongdong/DexLaunchpad`。
4. 回到页面，确认显示“已连接 GitHub”。
5. 测试时先用低价值测试代币；发币确认后，后端会一次提交两个文件到 `main`。
6. 等待 GitHub Pages 发布，再检查 JSON 和 PNG 的公开 HTTPS 地址。

## 安全设计

- OAuth 使用 state 校验和 PKCE。
- GitHub Access Token 与 Refresh Token 只保存在 AES-256-GCM 加密的 Secure、HttpOnly、SameSite Cookie 中，前端 JavaScript 不能读取。
- Access Token 过期后由后端使用 Refresh Token 轮换。
- 后端固定仓库、分支和文件目录，校验链 ID、合约地址、Logo PNG 签名和文件大小。
- Logo 与 JSON 通过 Git Data API 在一个 commit 中原子提交。
- 不请求钱包私钥或助记词。
- 用户可在 GitHub Settings → Applications 撤销授权。

## 限制

- GitHub App 必须安装在目标仓库，并拥有 Contents Read and write 权限；用户本人也必须有仓库写权限。
- 仓库若启用了禁止直接推送的分支保护规则，自动提交到 `main` 会失败，需要调整为允许该 App 写入，或另行改成 PR 审核流程。
- 提交成功不等于 GitHub Pages 已完成部署，也不保证 OKX、钱包或行情平台收录。
- 自动发布服务未配置时，页面仍提供 JSON 和 PNG 下载，不会影响已经成功部署的代币。
