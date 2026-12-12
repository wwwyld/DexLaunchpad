# DexLaunchpad 项目资料服务（Cloudflare 一套搞定）

Logo 和代币 JSON 直接保存到 Cloudflare R2。不需要 Pinata、JWT 或第二个平台账号。

## 第一次部署：只运行一个命令

电脑安装 Node.js 后，在项目目录打开终端：

```bash
cd services/metadata-worker
npm run setup
```

脚本会自动安装依赖、检查 Cloudflare 登录、在需要时打开一次浏览器授权、创建 R2 存储桶、部署 Worker，并把生成的 Worker 地址写入 `frontend/config.js`。

之后只需把 `frontend/config.js` 的修改提交并推送到 GitHub。Cloudflare 登录只做第一次，之后更新 Worker 运行 `npm run deploy` 即可。

## 用户发币时

上传 Logo、填写官网和简介。系统自动把 Logo 和资料存入 R2，验证 BNB 主网部署交易，并让部署钱包签署一次资料授权（不消耗 Gas），最后生成公开项目主页。

已有代币可继续通过 `token-metadata.html` 补充资料。

## 说明

- 不需要 Pinata、Pinata JWT 或任何密钥放进前端。
- 钱包私钥始终留在钱包中；签名只是授权消息，不发送交易。
- R2 中的 Logo 和项目资料是公开内容，不要上传隐私信息。
- Worker 只允许 BNB Smart Chain 主网（Chain ID 56），并验证部署交易、签名和一次性 nonce。
- Cloudflare R2 是公开 HTTP 存储，不是 IPFS；生成的资料链接由 Worker 提供。
- Logo/官网资料发布成功，不代表 OKX、BscScan 或其他钱包会自动收录；平台仍可能要求单独提交和审核。
