const { STATE_COOKIE, COOKIE, parseCookies, setCookie, clearCookie, encryptSession, installationToken, github, origin } = require("./_github");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end("Method not allowed");
  try {
    const url = new URL(req.url, origin(req));
    const state = url.searchParams.get("state") || "";
    const cookies = parseCookies(req);
    if (!state || !cookies[STATE_COOKIE] || state !== cookies[STATE_COOKIE]) throw new Error("GitHub 授权状态校验失败，请重新连接");
    const installationId = url.searchParams.get("installation_id") || "";
    if (url.searchParams.get("setup_action") !== "install" || !/^\d+$/.test(installationId)) throw new Error("GitHub App 尚未成功安装到仓库");
    const token = await installationToken(installationId);
    const repos = await github("/installation/repositories?per_page=100", token);
    const target = process.env.GITHUB_REPOSITORY || "yuanlongdong/DexLaunchpad";
    if (!(repos.repositories || []).some(repo => repo.full_name.toLowerCase() === target.toLowerCase())) {
      throw new Error("GitHub App 尚未获得目标仓库权限：" + target);
    }
    setCookie(res, COOKIE, encryptSession({ installationId, createdAt: Date.now() }), 60 * 60 * 24 * 30);
    clearCookie(res, STATE_COOKIE);
    res.writeHead(302, { Location: origin(req) + "/?github=connected", "Cache-Control": "no-store" });
    res.end();
  } catch (error) {
    clearCookie(res, STATE_COOKIE);
    res.statusCode = 400;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("GitHub 连接失败：" + error.message);
  }
};
