# DexLaunchpad 项目资料服务（Cloudflare 一套搞定）

Logo 和代币 JSON 直接保存到 Cloudflare R2，不再使用 Pinata，不需要 JWT 或第二个平台账号。

## 第一次部署

在电脑安装 Node.js，然后打开项目目录：

```bash
cd services/metadata-worker
npm install
npx wrangler login
npx wrangler r2 bucket create dexlaunchpad-token-assets
npm run deploy
```

Cloudflare 登录只需做一次。R2 bucket 只需创建一次；Worker 首次部署会应用钱包授权 nonce 所需的 Durable Object migration。

部署成功后会得到一个地址，例如：

```
https://dexlaunchpad-metadata.<你的Cloudflare账号>.workers.dev
```

把这个地址填入 `frontend/config.js` 的 `METADATA_API_URL`，然后发布 GitHub Pages。

## 平时用户怎么用

发币时上传 Logo、填写官网和简介。系统自动：
1. 将 Logo 转成 64×64 PNG 并上传到 R2。
2. 验证 BNB 主网部署交易和原始部署钱包。
3. 让部署钱包签署一次资料授权（不消耗 Gas）。
4. 将项目 JSON 保存到 R2，生成公开项目主页链接。

已有代币可继续通过 `token-metadata.html` 补充资料。

## 安全与说明

- 不需要 Pinata、Pinata JWT 或任何密钥放进前端。
- 钱包私钥始终留在钱包中；签名只是授权消息，不发送交易。
- R2 中的 Logo 和项目资料是公开内容，不要上传隐私信息。
- Worker 只允许 BNB Smart Chain 主网（Chain ID 56），并验证部署交易、签名和一次性 nonce。
- Cloudflare R2 是公开 HTTP 存储，不是 IPFS；生成的资料链接由 Worker 提供。
- Logo/官网资料发布成功，不代表 OKX、BscScan 或其他钱包会自动收录；平台仍可能要求单独提交和审核。
