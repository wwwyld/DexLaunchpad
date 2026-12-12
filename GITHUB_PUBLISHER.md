# DexLaunchpad 本地自动发布器（免费方案）

本方案不使用 Vercel、Cloudflare、Pinata 或其他付费托管服务。GitHub Pages 负责静态页面，电脑上的 Node.js 发布器负责安全授权并把代币资料写入 GitHub。

## 一次性准备

1. 安装 Node.js 20 或更新版本。
2. 在 GitHub → Settings → Developer settings → GitHub Apps → New GitHub App 创建应用。
3. App 名称可用 `DexLaunchpad Publisher`；Homepage URL 填 `https://yuanlongdong.github.io/DexLaunchpad/`。
4. Webhook 不启用。
5. Repository permissions：Contents = Read and write；Metadata = Read-only；其他权限均不授权。
6. 在 Identifying and authorizing users 中启用 **Device Flow**。
7. 创建 App 后复制 **Client ID**（不是 App ID）。
8. 将 App 安装到 `yuanlongdong/DexLaunchpad`，只选择这一个仓库。
9. 将 Client ID 填入 `frontend/config.js` 的 `GITHUB_APP_CLIENT_ID`，提交并部署页面。

## 每次发布

发币页面部署成功后，先下载：
- `token-metadata.json`
- `token-logo-64.png`

在电脑上打开 DexLaunchpad 仓库目录，执行：

```bash
node tools/publish-token-metadata.mjs 0x你的合约地址 ./token-metadata.json ./token-logo-64.png
```

脚本会：
1. 申请 GitHub 设备授权码；
2. 提示你打开 GitHub 并输入设备码；
3. 通过 GitHub App 的短时用户令牌验证目标仓库；
4. 自动提交 Logo 和 JSON 到 `frontend/tokens/56/<合约地址>/`。

无需安装 npm 依赖，无需输入 PAT，不需要 GitHub App 私钥或 Client Secret。授权令牌只在 Node 进程内存中使用，不写入文件。脚本结束后令牌随进程退出释放。

## 注意

- 此方式需要在有 Node.js 的电脑上运行脚本；网页本身不能直接安全写 GitHub。
- App 必须安装在目标仓库，且 Contents 权限为 Read and write。
- 上传提交成功后，仍要等待 GitHub Pages 发布完成，公开 Logo URL 才可访问。
- 部署代币、创建流动性池、上传 Logo、OKX 收录互相独立。
