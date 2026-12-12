import crypto from "node:crypto";

export const REPO = "yuanlongdong/DexLaunchpad";
export const API_VERSION = "2022-11-28";

export function send(res, status, payload) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

export function cookieMap(req) {
  return Object.fromEntries((req.headers.cookie || "").split(";").map(v => {
    const i = v.indexOf("=");
    return i < 0 ? ["", ""] : [v.slice(0, i).trim(), decodeURIComponent(v.slice(i + 1).trim())];
  }).filter(([k]) => k));
}

export function setCookie(res, name, value, maxAge, path = "/") {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${path}`, "HttpOnly", "Secure", "SameSite=Lax"];
  if (Number.isFinite(maxAge)) parts.push(`Max-Age=${Math.max(0, Math.floor(maxAge))}`);
  const old = res.getHeader("Set-Cookie");
  res.setHeader("Set-Cookie", [...(Array.isArray(old) ? old : old ? [old] : []), parts.join("; ")]);
}

export function clearCookie(res, name, path = "/") {
  setCookie(res, name, "", 0, path);
}

function sessionKey() {
  const secret = process.env.APP_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("APP_SESSION_SECRET must contain at least 32 characters");
  return crypto.createHash("sha256").update(secret, "utf8").digest();
}

export function seal(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", sessionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

export function unseal(value) {
  try {
    const raw = Buffer.from(value, "base64url");
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const data = raw.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", sessionKey(), iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8"));
  } catch {
    return null;
  }
}

export function appConfig() {
  const clientId = process.env.GITHUB_APP_CLIENT_ID;
  const clientSecret = process.env.GITHUB_APP_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("GitHub App environment variables are not configured");
  return { clientId, clientSecret };
}

export function callbackUrl(req) {
  if (process.env.GITHUB_CALLBACK_URL) return process.env.GITHUB_CALLBACK_URL;
  const proto = req.headers["x-forwarded-proto"] || "https";
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  if (!host) throw new Error("Cannot determine Vercel deployment host");
  return `${proto}://${host}/api/github-callback`;
}

export async function githubApi(path, token, options = {}) {
  const response = await fetch(`https://api.github.com${path}`, {
    ...options,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": API_VERSION,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || `GitHub API returned ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function getSession(req, res) {
  const cookies = cookieMap(req);
  const session = unseal(cookies["__Host-dexlaunchpad-github"]);
  if (!session?.access_token || !session?.refresh_token) return null;

  if (Date.now() >= (session.expires_at || 0) - 120000) {
    const { clientId, clientSecret } = appConfig();
    const response = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "refresh_token",
        refresh_token: session.refresh_token
      })
    });
    const refreshed = await response.json().catch(() => ({}));
    if (!response.ok || !refreshed.access_token || !refreshed.refresh_token) {
      clearCookie(res, "__Host-dexlaunchpad-github");
      return null;
    }
    session.access_token = refreshed.access_token;
    session.refresh_token = refreshed.refresh_token;
    session.expires_at = Date.now() + Number(refreshed.expires_in || 28800) * 1000;
    session.refresh_expires_at = Date.now() + Number(refreshed.refresh_token_expires_in || 15897600) * 1000;
    setCookie(res, "__Host-dexlaunchpad-github", seal(session), Math.floor((session.refresh_expires_at - Date.now()) / 1000));
  }
  return session;
}

export function originAllowed(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const origin = req.headers.origin;
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}
