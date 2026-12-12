import { getSession, send } from "../lib/github.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "Method Not Allowed" });
  try {
    const session = await getSession(req, res);
    return send(res, 200, { connected: Boolean(session), account: session?.login || null });
  } catch {
    return send(res, 200, { connected: false, account: null });
  }
}
