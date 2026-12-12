const MAX_LOGO_BYTES = 1024 * 1024;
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
async function pinataUploadFile(env, file, bytes) {
  const body = new FormData();
  body.append("file", new Blob([bytes], { type: file.type }), file.name || "token-logo");
  body.append("pinataMetadata", JSON.stringify({ name: "DexLaunchpad token logo" }));
  const r = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
    method: "POST", headers: { authorization: "Bearer " + env.PINATA_JWT }, body
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.IpfsHash) throw new Error("IPFS logo upload failed: " + (data.error?.details || data.message || r.status));
  return data.IpfsHash;
}
async function pinataUploadJson(env, metadata) {
  const r = await fetch("https://api.pinata.cloud/pinning/pinJSONToIPFS", {
    method: "POST",
    headers: { authorization: "Bearer " + env.PINATA_JWT, "content-type": "application/json" },
    body: JSON.stringify({ pinataContent: metadata, pinataMetadata: { name: metadata.name + " token metadata" } })
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.IpfsHash) throw new Error("IPFS metadata upload failed: " + (data.error?.details || data.message || r.status));
  return data.IpfsHash;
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
    if (origin && !ALLOWED_ORIGINS.has(origin)) return response({ error: "Origin not allowed" }, 403);
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") return response({ ok: true, service: "DexLaunchpad metadata API" }, 200, origin);
    if (request.method !== "POST") return response({ error: "Method not allowed" }, 405, origin);
    const contentLength = Number(request.headers.get("Content-Length") || 0);
    const maxBody = url.pathname === "/api/logo" ? MAX_LOGO_BYTES + 64 * 1024 : 16 * 1024;
    if (contentLength > maxBody) return response({ error: "Request body is too large" }, 413, origin);
    const rate = await env.UPLOAD_LIMITER?.limit({ key: request.headers.get("CF-Connecting-IP") || "unknown" });
    if (rate && !rate.success) return response({ error: "Upload rate limit exceeded; try again later" }, 429, origin);
    if (!env.PINATA_JWT) return response({ error: "Server storage is not configured" }, 503, origin);
    try {
      if (url.pathname === "/api/logo") {
        const form = await request.formData();
        const file = form.get("logo");
        if (!(file instanceof File)) throw new Error("Logo file is required");
        if (file.size < 1 || file.size > MAX_LOGO_BYTES) throw new Error("Logo must be between 1 byte and 1 MB");
        if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new Error("Only PNG, JPEG and WebP logos are supported");
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (!isValidLogo(bytes, file.type)) throw new Error("Logo file content does not match its image type");
        const cid = await pinataUploadFile(env, file, bytes);
        return response({ ok: true, cid, ipfsUri: "ipfs://" + cid, gatewayUrl: "https://gateway.pinata.cloud/ipfs/" + cid }, 200, origin);
      }
      if (url.pathname === "/api/metadata") {
        if (!request.headers.get("content-type")?.includes("application/json")) throw new Error("Content-Type must be application/json");
        const input = await request.json();
        const name = cleanText(input.name, 64, "name");
        const symbol = cleanText(input.symbol, 16, "symbol");
        const description = cleanText(input.description || "", 500, "description");
        const address = cleanText(input.address, 42, "address");
        if (!/^0x[0-9a-fA-F]{40}$/.test(address)) throw new Error("Invalid token contract address");
        if (Number(input.chainId) !== 56) throw new Error("Only BNB Smart Chain mainnet (56) is supported");
        const creator = cleanText(input.creator, 42, "creator");
        const txHash = cleanText(input.txHash, 66, "txHash");
        await verifyDeployment(env, address, creator, txHash);
        const logoCid = cleanText(input.logoCid, 100, "logoCid");
        if (!/^bafy[a-zA-Z0-9]+$/.test(logoCid) && !/^Qm[a-zA-Z0-9]{44}$/.test(logoCid)) throw new Error("Invalid IPFS logo CID");
        const website = httpsUrl(input.website, "website");
        const x = httpsUrl(input.x, "x");
        const telegram = httpsUrl(input.telegram, "telegram");
        const discord = httpsUrl(input.discord, "discord");
        const metadata = {
          name, symbol, description, image: "ipfs://" + logoCid,
          logoURI: "ipfs://" + logoCid,
          chainId: 56, address, creator, deploymentTx: txHash,
          website,
          socials: { x, telegram, discord },
          external_url: website || undefined
        };
        const cid = await pinataUploadJson(env, metadata);
        return response({ ok: true, cid, ipfsUri: "ipfs://" + cid, gatewayUrl: "https://gateway.pinata.cloud/ipfs/" + cid, metadata }, 200, origin);
      }
      return response({ error: "Not found" }, 404, origin);
    } catch (error) {
      return response({ error: error?.message || "Request failed" }, 400, origin);
    }
  }
};
