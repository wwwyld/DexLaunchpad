const { requireSameOrigin, sendJson, readBody, requireInstallation, putRepoFiles } = require("./_github");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  try {
    requireSameOrigin(req);
    const body = await readBody(req);
    const address = String(body.address || "");
    if (!/^0x[0-9a-fA-F]{40}$/.test(address)) throw Object.assign(new Error("Invalid BNB Chain token address"), { status: 400 });
    const metadata = body.metadata;
    if (!metadata || metadata.chainId !== 56 || String(metadata.address || "").toLowerCase() !== address.toLowerCase()) {
      throw Object.assign(new Error("Metadata chain/address mismatch"), { status: 400 });
    }
    const logoBase64 = String(body.logoBase64 || "");
    if (!/^[A-Za-z0-9+/]+=*$/.test(logoBase64) || logoBase64.length > 1_500_000) throw Object.assign(new Error("Invalid or oversized logo"), { status: 400 });
    const logo = Buffer.from(logoBase64, "base64");
    if (logo.length < 24 || logo.length > 1_000_000 || logo.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" || logo.readUInt32BE(16) !== 64 || logo.readUInt32BE(20) !== 64) {
      throw Object.assign(new Error("Logo must be a PNG no larger than 1 MB"), { status: 400 });
    }
    const repo = process.env.GITHUB_REPOSITORY || "yuanlongdong/DexLaunchpad";
    const branch = process.env.GITHUB_BRANCH || "main";
    const base = `frontend/tokens/56/${address.toLowerCase()}/`;
    const { token } = await requireInstallation(req);
    const logoUrl = `https://yuanlongdong.github.io/DexLaunchpad/tokens/56/${address.toLowerCase()}/token-logo-64.png`;
    metadata.image = logoUrl;
    metadata.logoURI = logoUrl;
    const metadataText = JSON.stringify(metadata, null, 2) + "\n";
    const commitResult = await putRepoFiles(token, [
      { path: base + "token-logo-64.png", content: logo.toString("base64"), encoding: "base64" },
      { path: base + "token-metadata.json", content: metadataText, encoding: "utf-8" }
    ], "Publish token metadata and logo " + address);
    return sendJson(res, 200, {
      ok: true,
      repository: repo,
      branch,
      commit: metadataResult.commit.sha,
      logoCommit: logoResult.commit.sha,
      logoUrl,
      metadataUrl: `https://yuanlongdong.github.io/DexLaunchpad/tokens/56/${address.toLowerCase()}/token-metadata.json`
    });
  } catch (error) {
    return sendJson(res, error.status || 500, { error: error.message || "Publish failed" });
  }
};
