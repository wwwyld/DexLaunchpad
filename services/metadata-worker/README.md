# DexLaunchpad metadata upload Worker

This Worker uploads token logos and JSON metadata to IPFS through Pinata. The
Pinata JWT is stored as a Cloudflare Worker secret and is never sent to GitHub
Pages or the browser.

## 1. Create Pinata API key

Create a Pinata JWT with permission to upload files and JSON to IPFS. Do not
commit the JWT or paste it into frontend JavaScript.

## 2. Deploy the Worker

Install Wrangler and run from this directory:

```bash
npm install --global wrangler@latest\n# Rate Limiting API requires Wrangler 4.36.0 or later
wrangler login
wrangler secret put PINATA_JWT
wrangler deploy
```

Copy the deployed Worker URL, for example
`https://dexlaunchpad-metadata.<your-account>.workers.dev`.

## 3. Configure the frontend

Set `metadataApiUrl` in `frontend/config.js` to the Worker origin (no trailing
slash), then publish GitHub Pages. The Worker allow-list currently includes
`https://yuanlongdong.github.io`; if the site uses a custom domain, add that
exact origin to `ALLOWED_ORIGINS` in `src/index.js` and redeploy.

## 4. Security

- Keep `PINATA_JWT` in Worker Secrets only.
- Upload accepts PNG/JPEG/WebP only, maximum 1 MiB, and checks image signatures.
- Metadata accepts BNB Smart Chain mainnet only.
- CORS is an origin control, not authentication. Add Cloudflare rate limiting
  (recommended: 10 requests/minute per IP for POST routes) before public launch.
- Do not add an upload key, private key, or JWT to frontend files or Git.
- IPFS uploads are public and content-addressed. Never upload private information.
- Failed deployment after logo upload can leave an unreferenced pinned image.

## API

- `GET /health`
- `POST /api/logo`: multipart form field `logo`; returns CID and gateway URL.
- `POST /api/metadata`: JSON containing `name`, `symbol`, `description`,
  `address`, `chainId: 56`, `logoCid`, `website`, `x`, `telegram`,
  and `discord`. Returns metadata CID and URL.

The frontend includes `token-metadata.html` for adding or refreshing metadata\nfor an already deployed token. It reads the token name/symbol and verifies the\noriginal direct-deployment transaction before upload; it does not redeploy the\ncontract.\n\nAfter publishing the frontend, each successful metadata upload returns a hosted\nDexLaunchpad project profile URL (`frontend/token-profile.html?cid=...`). This\nprofile displays the uploaded logo, description, website/social links and BscScan\ncontract link, so a project can still have a public information page even if it\ndoes not own a separate website.\n\nThe ERC-20 contract is unchanged. Logo and website metadata are off-chain and
do not automatically appear in every wallet or explorer; platform-specific
listing/review remains separate.
