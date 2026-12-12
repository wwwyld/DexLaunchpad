import crypto from "node:crypto";
import { appConfig, callbackUrl, setCookie } from "../lib/github.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end("Method Not Allowed");
  try {
    const { clientId } = appConfig();
    const state = crypto.randomBytes(32).toString("base64url");
    const verifier = crypto.randomBytes(32).toString("base64url");
    const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
    setCookie(res, "__Host-dex-github-state", state, 600);
    setCookie(res, "__Host-dex-github-verifier", verifier, 600);
    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", callbackUrl(req));
    url.searchParams.set("state", state);
    url.searchParams.set("scope", "offline_access");
    url.searchParams.set("code_challenge", challenge);
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("allow_signup", "false");
    res.statusCode = 302;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Location", url.toString());
    res.end();
  } catch (error) {
    res.status(500).setHeader("Content-Type", "text/plain; charset=utf-8").end(error.message);
  }
}
