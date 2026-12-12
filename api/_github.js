const crypto = require("node:crypto");

const COOKIE = "dexlaunchpad_github";
const STATE_COOKIE = "dexlaunchpad_github_state";
const b64u = (value) => Buffer.from(value).toString("base64url");
const secret = () => {
  const value = process.env.SESSION_SECRET || "";
  if (Buffer.byteLength(value) < 32) throw new Error("SESSION_SECRET must contain at least 32 bytes");
  return value;
};
function cookieOptions(maxAge) {
  return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
function setCookie(res, name, value, maxAge) {
  res.setHeader("Set-Cookie", `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`);
}
function clearCookie(res, name) {
  res.setHeader("Set-Cookie", `${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
}
function encryptSession(data) {
  const key = crypto.createHash("sha256").update(secret()).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(data)), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map(b64u).join(".");
}
function decryptSession(value) {
  if (!value || typeof value !== "string") return null;
  try {
    const [iv, tag, body] = value.split(".").map(v => Buffer.from(v, "base64url"));
    if (!iv || !tag || !body) return null;
    const key = crypto.createHash("sha256").update(secret()).digest();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8"));
  } catch { return null; }
}
function parseCookies(req) {
  return Object.fromEntries((req.headers.cookie || "").split(";").map(part => {
    const i = part.indexOf("=");
    return i < 0 ? ["", ""] : [part.slice(0, i).trim(), decodeURIComponent(part.slice(i + 1).trim())];
  }).filter(([k]) => k));
}
function origin(req) {
  return process.env.APP_ORIGIN || `https://${req.headers.host}`;
}
function requireSameOrigin(req) {
  const expected = new URL(origin(req)).origin;
  if (req.headers.origin !== expected) throw Object.assign(new Error("Origin rejected"), { status: 403 });
}
function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
}
function readBody(req, maxBytes = 2_000_000) {
  return new Promise((resolve, reject) => {
    let size = 0, chunks = [];
    req.on("data", chunk => {
      size += chunk.length;
      if (size > maxBytes) { reject(Object.assign(new Error("Request too large"), { status: 413 })); req.destroy(); }
      else chunks.push(chunk);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch { reject(Object.assign(new Error("Invalid JSON body"), { status: 400 })); }
    });
    req.on("error", reject);
  });
}
function appJwt() {
  const appId = process.env.GITHUB_APP_ID;
  const pem = (process.env.GITHUB_APP_PRIVATE_KEY || "").replace(/\\n/g, "\n");
  if (!appId || !pem) throw new Error("GitHub App credentials are not configured in Vercel");
  const now = Math.floor(Date.now() / 1000);
  const header = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = b64u(JSON.stringify({ iat: now - 30, exp: now + 540, iss: appId }));
  const input = header + "." + payload;
  const signature = crypto.sign("RSA-SHA256", Buffer.from(input), pem);
  return input + "." + b64u(signature);
}
async function github(path, token, options = {}) {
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
  if (!response.ok) throw Object.assign(new Error(data.message || "GitHub API request failed"), { status: response.status });
  return data;
}
async function installationToken(installationId) {
  const jwt = appJwt();
  const result = await github(`/app/installations/${encodeURIComponent(installationId)}/access_tokens`, jwt, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
  return result.token;
}
function sessionFromRequest(req) {
  return decryptSession(parseCookies(req)[COOKIE]);
}
async function requireInstallation(req) {
  const session = sessionFromRequest(req);
  if (!session || !/^\d+$/.test(String(session.installationId || ""))) throw Object.assign(new Error("请先连接 GitHub 仓库"), { status: 401 });
  const token = await installationToken(session.installationId);
  return { token, session };
}
async function putRepoFiles(token, files, message) {
  const ownerRepo = process.env.GITHUB_REPOSITORY || "yuanlongdong/DexLaunchpad";
  const branch = process.env.GITHUB_BRANCH || "main";
  const ref = await github(`/repos/${ownerRepo}/git/ref/heads/${encodeURIComponent(branch)}`, token);
  const parentSha = ref.object.sha;
  const parent = await github(`/repos/${ownerRepo}/git/commits/${parentSha}`, token);
  const entries = [];
  for (const file of files) {
    const blob = await github(`/repos/${ownerRepo}/git/blobs`, token, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: file.content, encoding: file.encoding || "utf-8" })
    });
    entries.push({ path: file.path, mode: "100644", type: "blob", sha: blob.sha });
  }
  const tree = await github(`/repos/${ownerRepo}/git/trees`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ base_tree: parent.tree.sha, tree: entries })
  });
  const commit = await github(`/repos/${ownerRepo}/git/commits`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, tree: tree.sha, parents: [parentSha] })
  });
  await github(`/repos/${ownerRepo}/git/refs/heads/${encodeURIComponent(branch)}`, token, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sha: commit.sha, force: false })
  });
  return { commit, branch };
}
module.exports = { COOKIE, STATE_COOKIE, setCookie, clearCookie, encryptSession, decryptSession, parseCookies, origin, requireSameOrigin, sendJson, readBody, appJwt, github, installationToken, sessionFromRequest, requireInstallation, putRepoFiles };
