import { verifyMessage } from "ethers";

const MAX_LOGO_BYTES = 1024 * 1024;
const AUTH_TTL_SECONDS = 5 * 60;
const ALLOWED_ORIGINS = new Set([
  "https://yuanlongdong.github.io",
  "http://localhost:8000",
  "http://127.0.0.1:8000"
]);
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };

function response(data, status = 200, origin = "") {
  const headers = new Headers(JSON_HEADERS);
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers.set("access-control-allow-origin", origin);
    headers.set("vary", "Origin");
    headers.set("access-control-allow-methods", "GET, POST, OPTIONS");
    headers.set("access-control-allow-headers", "Content-Type");
  }
  headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(data), { status, headers });
}
function cleanText(value, max, field) {
  if (typeof value !== "string") throw new Error(field + " must be a string");
  const v = value.trim();
  if (v.length > max) throw new Error(field + " is too long");
  if (/[\u0000-\u001F\u007F]/.test(v)) throw new Error(field + " contains unsupported control characters");
  return v;
}
function httpsUrl(value, field, optional = true) {
  const raw = cleanText(value || "", 500, field);
  if (!raw && optional) return "";
  let u;
  try { u = new URL(raw); } catch { throw new Error(field + " must be a valid HTTPS URL"); }
  if (u.protocol !== "https:" || u.username || u.password) throw new Error(field + " must use HTTPS");
  return u.toString();
}
function isValidLogo(bytes, type) {
  if (type === "image/png") return bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
  if (type === "image/jpeg") return bytes.length >= 3 && bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
  if (type === "image/webp") return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4))==="RIFF" && String.fromCharCode(...bytes.slice(8,12))==="WEBP";
  return false;
}
async function bscRpc(env, method, params) {
  const r = await fetch(env.BSC_RPC_URL || "https://bsc-dataseed.bnbchain.org", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params })
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.error || !data.result) throw new Error("Unable to verify deployment transaction on BNB Chain");
  return data.result;
}
async function verifyDeployment(env, address, creator, txHash) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) throw new Error("Invalid token contract address");
  if (!/^0x[0-9a-fA-F]{40}$/.test(creator)) throw new Error("Invalid creator wallet address");
  if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) throw new Error("Invalid deployment transaction hash");
  const [chainId, receipt, tx] = await Promise.all([
    bscRpc(env, "eth_chainId", []),
    bscRpc(env, "eth_getTransactionReceipt", [txHash]),
    bscRpc(env, "eth_getTransactionByHash", [txHash])
  ]);
  if (chainId !== "0x38" || !receipt || !tx || receipt.status !== "0x1") throw new Error("Deployment transaction is not a successful BNB Chain mainnet transaction");
  if (!receipt.contractAddress || receipt.contractAddress.toLowerCase() !== address.toLowerCase()) throw new Error("Deployment transaction does not create the supplied token contract");
  if (!tx.from || tx.from.toLowerCase() !== creator.toLowerCase()) throw new Error("Creator wallet does not match the on-chain deployer");
}
function metadataAuthorizationMessage(input) {
  return [
    "DexLaunchpad Token Metadata Authorization",
    "Version: 1",
    "Chain ID: 56",
    "Contract: " + input.address.toLowerCase(),
    "Creator: " + input.creator.toLowerCase(),
    "Deployment Transaction: " + input.txHash.toLowerCase(),
    "Logo CID: " + input.logoCid,
    "Name: " + input.name,
    "Symbol: " + input.symbol,
    "Description: " + input.description,
    "Website: " + input.website,
    "X: " + input.x,
    "Telegram: " + input.telegram,
    "Discord: " + input.discord,
    "Nonce: " + input.nonce,
    "Issued At: " + input.issuedAt
  ].join("\n");
}
function nonceStore(env, key) {
  if (!env.AUTH_NONCES) throw new Error("Wallet authorization storage is not configured");
  return env.AUTH_NONCES.get(env.AUTH_NONCES.idFromName(key));
}
function publicAssetUrl(request, key) {
  return new URL("/public/" + key.split("/").map(encodeURIComponent).join("/"), request.url).toString();
}
async function getPublicAsset(env, key, origin) {
  if (!/^(logos\/[a-f0-9-]+\.png|metadata\/[a-f0-9-]+\.json)$/.test(key)) {
    return response({ error: "Not found" }, 404, origin);
  }
  const object = await env.TOKEN_ASSETS.get(key);
  if (!object) return response({ error: "Not found" }, 404, origin);
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("cache-control", "public, max-age=31536000, immutable");
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers.set("access-control-allow-origin", origin);
    headers.set("vary", "Origin");
  }
  return new Response(object.body, { headers });
}

export class TokenAuthNonceStore {
  constructor(ctx) { this.ctx = ctx; }
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
    const input = await request.json().catch(() => ({}));
    if (url.pathname === "/issue") {
      const challenge = await this.ctx.storage.transaction(async txn => {
        const current = await txn.get("challenge");
        if (current && current.expiresAt > Date.now()) return current;
        const next = { nonce: crypto.randomUUID(), expiresAt: Date.now() + AUTH_TTL_SECONDS * 1000 };
        await txn.put("challenge", next);
        return next;
      });
      return Response.json({ ok: true, ...challenge });
    }
    if (url.pathname === "/consume") {
      const consumed = await this.ctx.storage.transaction(async txn => {
        const current = await txn.get("challenge");
        if (!current || current.expiresAt <= Date.now() || current.nonce !== input.nonce) return false;
        await txn.delete("challenge");
        return true;
      });
      return Response.json({ ok: consumed }, { status: consumed ? 200 : 409 });
    }
    return new Response("Not found", { status: 404 });
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      if (origin && !ALLOWED_ORIGINS.has(origin)) return new Response(null, { status: 403 });
      const headers = new Headers();
      if (origin) headers.set("access-control-allow-origin", origin);
      headers.set("access-control-allow-methods", "GET, POST, OPTIONS");
      headers.set("access-control-allow-headers", "Content-Type");
      headers.set("access-control-max-age", "86400");
      headers.set("vary", "Origin");
      return new Response(null, { status: 204, headers });
    }
    if (origin && !ALLOWED_ORIGINS.has(origin)) return response({ error: "Origin not allowed" }, 403, origin);
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      const storageReady = Boolean(env.TOKEN_ASSETS);
      const authorizationReady = Boolean(env.AUTH_NONCES);
      const ready = storageReady && authorizationReady;
      return response({
        ok: ready,
        service: "DexLaunchpad metadata API",
        storage: "Cloudflare R2",
        storageReady,
        authorizationReady
      }, ready ? 200 : 503, origin);
    }
    if (request.method === "GET" && url.pathname.startsWith("/public/")) {
      if (!env.TOKEN_ASSETS) return response({ error: "Cloudflare R2 storage is not configured" }, 503, origin);
      return getPublicAsset(env, url.pathname.slice("/public/".length), origin);
    }
    if (request.method !== "POST") return response({ error: "Method not allowed" }, 405, origin);
    const contentLength = Number(request.headers.get("Content-Length") || 0);
    const maxBody = url.pathname === "/api/logo" ? MAX_LOGO_BYTES + 64 * 1024 : 16 * 1024;
    if (contentLength > maxBody) return response({ error: "Request body is too large" }, 413, origin);
    const rate = await env.UPLOAD_LIMITER?.limit({ key: request.headers.get("CF-Connecting-IP") || "unknown" });
    if (rate && !rate.success) return response({ error: "Upload rate limit exceeded; try again later" }, 429, origin);
    if (!env.TOKEN_ASSETS) return response({ error: "Cloudflare R2 storage is not configured" }, 503, origin);
    try {
      if (url.pathname === "/api/logo") {
        const form = await request.formData();
        const file = form.get("logo");
        if (!(file instanceof File)) throw new Error("Logo file is required");
        if (file.size < 1 || file.size > MAX_LOGO_BYTES) throw new Error("Logo must be between 1 byte and 1 MB");
        if (file.type !== "image/png") throw new Error("Logo must be normalized to PNG before upload");
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (!isValidLogo(bytes, file.type)) throw new Error("Logo file content does not match its image type");
        const key = "logos/" + crypto.randomUUID() + ".png";
        await env.TOKEN_ASSETS.put(key, bytes, { httpMetadata: { contentType: "image/png", cacheControl: "public, max-age=31536000, immutable" } });
        const gatewayUrl = publicAssetUrl(request, key);
        return response({ ok: true, cid: key, key, gatewayUrl }, 200, origin);
      }
      if (url.pathname === "/api/nonce") {
        if (!request.headers.get("content-type")?.includes("application/json")) throw new Error("Content-Type must be application/json");
        const input = await request.json();
        const address = cleanText(input.address, 42, "address");
        const creator = cleanText(input.creator, 42, "creator");
        const txHash = cleanText(input.txHash, 66, "txHash");
        await verifyDeployment(env, address, creator, txHash);
        const key = "56:" + txHash.toLowerCase() + ":" + creator.toLowerCase();
        const stub = nonceStore(env, key);
        const r = await stub.fetch("https://nonce-store/issue", { method: "POST", body: "{}" });
        const challenge = await r.json();
        if (!r.ok || !challenge.ok) throw new Error("Unable to issue wallet authorization challenge");
        return response({ ok: true, nonce: challenge.nonce, expiresAt: challenge.expiresAt }, 200, origin);
      }
      if (url.pathname === "/api/metadata") {
        if (!request.headers.get("content-type")?.includes("application/json")) throw new Error("Content-Type must be application/json");
        const input = await request.json();
        const name = cleanText(input.name, 64, "name");
        const symbol = cleanText(input.symbol, 16, "symbol");
        const description = cleanText(input.description || "", 500, "description");
        if (!name || !symbol) throw new Error("Token name and symbol are required");
        const address = cleanText(input.address, 42, "address");
        const creator = cleanText(input.creator, 42, "creator");
        const txHash = cleanText(input.txHash, 66, "txHash");
        if (Number(input.chainId) !== 56) throw new Error("Only BNB Smart Chain mainnet (56) is supported");
        await verifyDeployment(env, address, creator, txHash);
        const logoCid = cleanText(input.logoCid, 100, "logoCid");
        if (!/^logos\/[a-f0-9-]+\.png$/.test(logoCid)) throw new Error("Invalid logo storage key");
        if (!await env.TOKEN_ASSETS.head(logoCid)) throw new Error("Uploaded logo was not found in Cloudflare R2");
        const website = httpsUrl(input.website, "website");
        const x = httpsUrl(input.x, "x");
        const telegram = httpsUrl(input.telegram, "telegram");
        const discord = httpsUrl(input.discord, "discord");
        const nonce = cleanText(input.nonce, 64, "nonce");
        const issuedAt = Number(input.issuedAt);
        if (!Number.isSafeInteger(issuedAt) || Math.abs(Date.now() - issuedAt) > AUTH_TTL_SECONDS * 1000) throw new Error("Wallet authorization has expired; please sign again");
        const authInput = { address, creator, txHash, logoCid, name, symbol, description, website, x, telegram, discord, nonce, issuedAt };
        const message = metadataAuthorizationMessage(authInput);
        if (typeof input.signature !== "string" || !/^0x[0-9a-fA-F]{130}$/.test(input.signature)) throw new Error("A valid wallet signature is required");
        let recovered;
        try { recovered = verifyMessage(message, input.signature); } catch { throw new Error("Wallet signature is invalid"); }
        if (recovered.toLowerCase() !== creator.toLowerCase()) throw new Error("Wallet signature does not match the token creator");
        const nonceKey = "56:" + txHash.toLowerCase() + ":" + creator.toLowerCase();
        const stub = nonceStore(env, nonceKey);
        const consumedResponse = await stub.fetch("https://nonce-store/consume", {
          method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ nonce })
        });
        const consumed = await consumedResponse.json().catch(() => ({}));
        if (!consumedResponse.ok || !consumed.ok) throw new Error("Authorization nonce is invalid, expired, or already used; request a new signature");
        const logoUrl = publicAssetUrl(request, logoCid);
        const metadata = {
          name, symbol, description, image: logoUrl,
          logoURI: logoUrl,
          chainId: 56, address, creator, deploymentTx: txHash,
          website, socials: { x, telegram, discord },
          external_url: website || undefined
        };
        const key = "metadata/" + crypto.randomUUID() + ".json";
        await env.TOKEN_ASSETS.put(key, JSON.stringify(metadata), {
          httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "public, max-age=31536000, immutable" }
        });
        const gatewayUrl = publicAssetUrl(request, key);
        return response({ ok: true, cid: key, key, gatewayUrl, metadata }, 200, origin);
      }
      return response({ error: "Not found" }, 404, origin);
    } catch (error) {
      return response({ error: error?.message || "Request failed" }, 400, origin);
    }
  }
};
