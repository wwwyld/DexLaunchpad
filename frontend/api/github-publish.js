import {
  REPO, getSession, githubApi, originAllowed, send
} from "../lib/github.js";

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const MAX_LOGO_BYTES = 1024 * 1024;

async function createBlob(token, content) {
  return githubApi(`/repos/${REPO}/git/blobs`, token, {
    method: "POST",
    body: JSON.stringify({ content, encoding: "base64" })
  });
}

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method Not Allowed" });
  if (!originAllowed(req)) return send(res, 403, { error: "Invalid request origin" });

  try {
    const session = await getSession(req, res);
    if (!session) return send(res, 401, { error: "GitHub 授权已过期，请重新连接" });

    const body = req.body || {};
    const address = String(body.address || "");
    const metadata = body.metadata;
    const logoBase64 = String(body.logoBase64 || "");
    if (!ADDRESS.test(address)) return send(res, 400, { error: "Invalid token contract address" });
    if (!metadata || metadata.chainId !== 56 || String(metadata.address || "").toLowerCase() !== address.toLowerCase()) {
      return send(res, 400, { error: "Metadata chain or contract address mismatch" });
    }
    if (typeof metadata.name !== "string" || !metadata.name.trim() || metadata.name.length > 64 ||
        typeof metadata.symbol !== "string" || !metadata.symbol.trim() || metadata.symbol.length > 16 ||
        /[\\u0000-\\u001f]/.test(metadata.name + metadata.symbol)) {
      return send(res, 400, { error: "Invalid token name or symbol" });
    }
    if (typeof metadata.description !== "string" || !metadata.description.trim() || metadata.description.length > 500) {
      return send(res, 400, { error: "Invalid token description" });
    }
    const isHttpsUrl = value => {
      if (typeof value !== "string" || !value) return false;
      try {
        const url = new URL(value);
        return url.protocol === "https:" && !url.username && !url.password;
      } catch { return false; }
    };
    if (!isHttpsUrl(metadata.website) || !isHttpsUrl(metadata.external_url) ||
        !metadata.socials || !isHttpsUrl(metadata.socials.x) || !isHttpsUrl(metadata.socials.telegram) ||
        (metadata.socials.discord && !isHttpsUrl(metadata.socials.discord))) {
      return send(res, 400, { error: "Project links must be valid HTTPS URLs" });
    }
    if (!/^0x[0-9a-fA-F]{40}$/.test(String(metadata.creator || "")) ||
        !/^0x[0-9a-fA-F]{64}$/.test(String(metadata.deploymentTx || ""))) {
      return send(res, 400, { error: "Missing or invalid deployment proof fields" });
    }
    const expectedLogo = `https://yuanlongdong.github.io/DexLaunchpad/tokens/56/${address.toLowerCase()}/token-logo-64.png`;
    if (metadata.image !== expectedLogo || metadata.logoURI !== expectedLogo) {
      return send(res, 400, { error: "Metadata Logo URL does not match this contract path" });
    }
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(logoBase64)) return send(res, 400, { error: "Invalid Logo encoding" });
    const logoBytes = Buffer.from(logoBase64, "base64");
    if (!logoBytes.length || logoBytes.length > MAX_LOGO_BYTES || logoBytes.toString("base64") !== logoBase64) {
      return send(res, 400, { error: "Logo must be a valid PNG no larger than 1 MB" });
    }
    if (logoBytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
        logoBytes.length < 24 || logoBytes.readUInt32BE(16) !== 64 || logoBytes.readUInt32BE(20) !== 64) {
      return send(res, 400, { error: "Logo must be a valid 64×64 PNG image" });
    }

    const token = session.access_token;
    const ref = await githubApi(`/repos/${REPO}/git/ref/heads/main`, token);
    const parentSha = ref.object.sha;
    const parentCommit = await githubApi(`/repos/${REPO}/git/commits/${parentSha}`, token);
    const directory = `frontend/tokens/56/${address.toLowerCase()}`;
    const logoPath = `${directory}/token-logo-64.png`;
    const metadataPath = `${directory}/token-metadata.json`;

    const logoBlob = await createBlob(token, logoBytes.toString("base64"));
    const metadataBytes = Buffer.from(JSON.stringify(metadata, null, 2) + "\n", "utf8");
    const metadataBlob = await createBlob(token, metadataBytes.toString("base64"));

    const tree = await githubApi(`/repos/${REPO}/git/trees`, token, {
      method: "POST",
      body: JSON.stringify({
        base_tree: parentCommit.tree.sha,
        tree: [
          { path: logoPath, mode: "100644", type: "blob", sha: logoBlob.sha },
          { path: metadataPath, mode: "100644", type: "blob", sha: metadataBlob.sha }
        ]
      })
    });
    const commit = await githubApi(`/repos/${REPO}/git/commits`, token, {
      method: "POST",
      body: JSON.stringify({
        message: `Publish token metadata for ${address}`,
        tree: tree.sha,
        parents: [parentSha]
      })
    });
    await githubApi(`/repos/${REPO}/git/refs/heads/main`, token, {
      method: "PATCH",
      body: JSON.stringify({ sha: commit.sha, force: false })
    });

    return send(res, 200, {
      published: true,
      commit: commit.sha,
      metadataUrl: `https://yuanlongdong.github.io/DexLaunchpad/tokens/56/${address.toLowerCase()}/token-metadata.json`,
      logoUrl: expectedLogo
    });
  } catch (error) {
    const status = error.status === 409 ? 409 : error.status === 403 ? 403 : 500;
    return send(res, status, { error: error.message || "Token metadata publishing failed" });
  }
}
