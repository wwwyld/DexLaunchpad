const crypto = require("node:crypto");
const { STATE_COOKIE, setCookie, origin } = require("./_github");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end("Method not allowed");
  try {
    const slug = process.env.GITHUB_APP_SLUG;
    if (!slug) throw new Error("GITHUB_APP_SLUG is not configured");
    const state = crypto.randomBytes(24).toString("hex");
    setCookie(res, STATE_COOKIE, state, 600);
    const url = new URL(`https://github.com/apps/${slug}/installations/new`);
    url.searchParams.set("state", state);
    url.searchParams.set("redirect_uri", origin(req) + "/api/github-callback");
    res.writeHead(302, { Location: url.toString(), "Cache-Control": "no-store" });
    res.end();
  } catch (error) {
    res.statusCode = 500;
    res.end(error.message);
  }
};
