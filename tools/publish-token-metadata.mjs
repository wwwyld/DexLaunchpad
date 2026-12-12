#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const [addressArg, metadataArg, logoArg] = process.argv.slice(2);
const address = String(addressArg || "");
if (!/^0x[0-9a-fA-F]{40}$/.test(address) || !metadataArg || !logoArg) {
  console.error("用法：node tools/publish-token-metadata.mjs <合约地址> <token-metadata.json> <token-logo-64.png>");
  process.exit(2);
}
const repo = process.env.GITHUB_REPOSITORY || "yuanlongdong/DexLaunchpad";
const branch = process.env.GITHUB_BRANCH || "main";
const configText = await readFile(resolve("frontend/config.js"), "utf8").catch(() => "");
const clientId = process.env.GITHUB_APP_CLIENT_ID ||
  configText.match(/GITHUB_APP_CLIENT_ID\\s*=\\s*["']([^"']+)["']/)?.[1] || "";
if (!clientId) {
  console.error("缺少 GitHub App Client ID。请按 GITHUB_PUBLISHER.md 配置 frontend/config.js。");
  process.exit(2);
}
const metadata = JSON.parse(await readFile(resolve(metadataArg), "utf8"));
const logo = await readFile(resolve(logoArg));
if (metadata.chainId !== 56 || String(metadata.address || "").toLowerCase() !== address.toLowerCase()) {
  throw new Error("metadata 的 chainId/address 与命令行参数不匹配");
}
if (logo.length < 8 || logo.length > 1_000_000 || logo.subarray(0,8).toString("hex") !== "89504e470d0a1a0a") {
  throw new Error("Logo 必须是 PNG，且不能超过 1 MB");
}
const logoUrl = "https://yuanlongdong.github.io/DexLaunchpad/tokens/56/" + address.toLowerCase() + "/token-logo-64.png";
metadata.image = logoUrl;
metadata.logoURI = logoUrl;

async function oauth(path, params) {
  const response = await fetch("https://github.com" + path, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params)
  });
  const data = await response.json();
  if (!response.ok || (data.error && path !== "/login/oauth/access_token")) throw new Error(data.error_description || data.error || "GitHub OAuth failed");
  return data;
}
console.log("正在向 GitHub 申请设备授权码…");
const device = await oauth("/login/device/code", { client_id: clientId });
console.log("\\n请在浏览器打开：" + device.verification_uri);
console.log("输入设备码：" + device.user_code + "\n");
let token = null;
let interval = Math.max(Number(device.interval) || 5, 5);
const deadline = Date.now() + Number(device.expires_in || 900) * 1000;
while (Date.now() < deadline) {
  await delay(interval * 1000);
  const result = await oauth("/login/oauth/access_token", {
    client_id: clientId,
    device_code: device.device_code,
    grant_type: "urn:ietf:params:oauth:grant-type:device_code"
  });
  if (result.access_token) { token = result.access_token; break; }
  if (result.error === "authorization_pending") continue;
  if (result.error === "slow_down") { interval += 5; continue; }
  throw new Error(result.error_description || result.error || "GitHub authorization failed");
}
if (!token) throw new Error("设备码已过期，请重新运行命令。");

async function api(path, options = {}) {
  const response = await fetch("https://api.github.com" + path, {
    ...options,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + token,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "GitHub API HTTP " + response.status);
  return data;
}
const repoInfo = await api("/repos/" + repo);
if (repoInfo.full_name.toLowerCase() !== repo.toLowerCase()) throw new Error("GitHub repository mismatch");
async function putFile(path, bytes, message) {
  let sha;
  try { sha = (await api("/repos/" + repo + "/contents/" + path + "?ref=" + encodeURIComponent(branch))).sha; }
  catch (error) { if (!String(error.message).includes("Not Found")) throw error; }
  const body = { message, content: Buffer.from(bytes).toString("base64"), branch };
  if (sha) body.sha = sha;
  return api("/repos/" + repo + "/contents/" + path, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}
const folder = "frontend/tokens/56/" + address.toLowerCase() + "/";
console.log("正在上传 Logo…");
const logoResult = await putFile(folder + "token-logo-64.png", logo, "Publish token logo " + address);
console.log("正在上传 metadata…");
const metadataResult = await putFile(folder + "token-metadata.json", Buffer.from(JSON.stringify(metadata, null, 2) + "\n"), "Publish token metadata " + address);
console.log("\\n上传成功。");
console.log("Logo: " + logoUrl);
console.log("Metadata: https://yuanlongdong.github.io/DexLaunchpad/tokens/56/" + address.toLowerCase() + "/token-metadata.json");
console.log("Commit: " + metadataResult.commit.sha);
console.log("GitHub Pages 仍需等待发布工作流完成；OKX 等平台收录需要单独提交/审核。");
