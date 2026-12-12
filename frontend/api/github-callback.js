import crypto from "node:crypto";
import {
  appConfig, callbackUrl, cookieMap, clearCookie, setCookie, seal,
  githubApi, REPO
} from "../lib/github.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end("Method Not Allowed");
  const cookies = cookieMap(req);
  const state = String(req.query?.state || "");
  const code = String(req.query?.code || "");
  const expected = cookies["__Host-dex-github-state"];
  const verifier = cookies["__Host-dex-github-verifier"];
  clearCookie(res, "__Host-dex-github-state");
  clearCookie(res, "__Host-dex-github-verifier");

  try {
    if (!state || !expected || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(expected)) || !code || !verifier) {
      throw new Error("GitHub 授权状态校验失败，请重新授权");
    }
    const { clientId, clientSecret } = appConfig();
    const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: callbackUrl(req),
        code_verifier: verifier
      })
    });
    const token = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !token.access_token || !token.refresh_token) {
      throw new Error(token.error_description || token.error || "GitHub 授权换取令牌失败");
    }

    const [repo, user] = await Promise.all([
      githubApi(`/repos/${REPO}`, token.access_token),
      githubApi("/user", token.access_token)
    ]);
    if (!repo.permissions?.push) {
      throw new Error("授权账号没有 DexLaunchpad 仓库写入权限，或 GitHub App 尚未安装到该仓库");
    }
    const session = {
      access_token: token.access_token,
      refresh_token: token.refresh_token,
      expires_at: Date.now() + Number(token.expires_in || 28800) * 1000,
      refresh_expires_at: Date.now() + Number(token.refresh_token_expires_in || 15897600) * 1000,
      login: user.login || ""
    };
    setCookie(res, "__Host-dexlaunchpad-github", seal(session), Math.floor((session.refresh_expires_at - Date.now()) / 1000));
    res.statusCode = 302;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Location", "/create-token.html?github=connected");
    res.end();
  } catch (error) {
    res.statusCode = 302;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Location", "/create-token.html?github=error");
    res.end();
  }
}
