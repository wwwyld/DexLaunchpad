const { sendJson, requireInstallation, github } = require("./_github");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed" });
  try {
    const { token } = await requireInstallation(req);
    const data = await github("/installation/repositories?per_page=100", token);
    const repo = process.env.GITHUB_REPOSITORY || "yuanlongdong/DexLaunchpad";
    const connected = (data.repositories || []).some(item => item.full_name.toLowerCase() === repo.toLowerCase());
    return sendJson(res, 200, { connected, account: repo, repository: repo });
  } catch (error) {
    return sendJson(res, error.status === 401 ? 200 : (error.status || 500), { connected: false, error: error.status === 401 ? undefined : error.message });
  }
};
