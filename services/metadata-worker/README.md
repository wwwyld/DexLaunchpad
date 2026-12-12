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
npm install --global wrangler@latest
# Rate Limiting API requires Wrangler 4.36.0 or later
wrangler login
wrangler secret put PINATA_JWT
wrangler deploy
```

Copy the deployed Worker URL, for example
`https://dexlaunchpad-metadata.<your-account>.workers.dev`.

## 3. Configure the frontend

Set `METADATA_API_URL` in `frontend/config.js` to the Worker origin (no trailing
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
  `address`, `creator`, `txHash`, `chainId: 56`, `logoCid`, `website`,
  `x`, `telegram`, and `discord`. The Worker verifies that the successful BNB
  Chain transaction created this exact contract and that `creator` is its
  sender before pinning metadata. Returns metadata CID and URL.

The frontend includes `token-metadata.html` for adding or refreshing metadata
for an already deployed token. It reads the token name/symbol and verifies the
original direct-deployment transaction before upload; it does not redeploy the
contract.

After publishing the frontend, each successful metadata upload returns a hosted
DexLaunchpad project profile URL (`frontend/token-profile.html?cid=...`). This
profile displays the uploaded logo, description, website/social links and BscScan
contract link, so a project can still have a public information page even if it
does not own a separate website.

The ERC-20 contract is unchanged. Logo and website metadata are off-chain and
do not automatically appear in every wallet or explorer; platform-specific
listing/review remains separate.
