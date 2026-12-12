import { clearCookie, originAllowed, send } from "../lib/github.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method Not Allowed" });
  if (!originAllowed(req)) return send(res, 403, { error: "Invalid request origin" });
  clearCookie(res, "__Host-dexlaunchpad-github");
  return send(res, 200, { ok: true });
}
