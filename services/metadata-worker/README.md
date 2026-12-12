# DexLaunchpad metadata upload Worker

This Worker uploads token logos and JSON metadata to IPFS through Pinata. The
Pinata JWT is stored as a Cloudflare Worker secret and is never sent to GitHub
Pages or the browser. Metadata publishing additionally requires a signature
from the wallet that deployed the token.

## 1. Configure dependencies

From this directory:

```bash
npm install
npx wrangler login
```

## 2. Configure Pinata and deploy

Create a Pinata JWT with permission to upload files and JSON to IPFS. Do not
commit the JWT or paste it into frontend JavaScript.

```bash
npx wrangler secret put PINATA_JWT
npm run deploy
```

The first deployment creates the Durable Object SQLite migration used for
single-use authorization nonces. Keep the migration in `wrangler.toml`; do not
remove or rename the existing class after deployment.

Copy the deployed Worker URL, for example
`https://dexlaunchpad-metadata.<your-account>.workers.dev`.

## 3. Configure the frontend

Set `METADATA_API_URL` in `frontend/config.js` to the Worker origin (no trailing
slash), then publish GitHub Pages. The Worker allow-list currently includes
`https://yuanlongdong.github.io`; if the site uses a custom domain, add that
exact origin to `ALLOWED_ORIGINS` in `src/index.js` and redeploy.

## 4. Wallet authorization

After deployment, the frontend requests a short-lived authorization nonce from
`POST /api/nonce`. The creator wallet signs a human-readable EIP-191 message
containing the chain ID, token contract, creator, deployment transaction,
logo CID, all metadata fields, nonce, and issue timestamp.

The Worker:
- verifies the deployment transaction on BNB Smart Chain mainnet (chain ID 56);
- recovers the EOA signer from the EIP-191 signature and requires it to match
  the on-chain deployer;
- consumes the nonce through a Durable Object transaction, so the same
  authorization cannot be replayed;
- rejects expired challenges (5-minute lifetime) and signatures that do not
  bind the exact metadata being published.

The wallet signs a message only. It does not send a transaction and does not
spend BNB. The private key never leaves the wallet.

## 5. Security

- Keep `PINATA_JWT` in Worker Secrets only.
- The frontend converts uploaded artwork into a centered 64×64 PNG (the BscScan recommended token-logo size); the original upload must be PNG/JPEG/WebP and at most 1 MiB.
- The Worker accepts PNG/JPEG/WebP only, maximum 1 MiB, and checks image signatures.
- Metadata accepts BNB Smart Chain mainnet only.
- CORS is an origin control, not authentication; wallet signature verification
  is the authorization boundary.
- Cloudflare rate limiting applies to POST routes.
- Do not add an upload key, private key, or JWT to frontend files or Git.
- IPFS uploads are public and content-addressed. Never upload private information.
- Failed metadata publication can leave an unreferenced pinned logo or consume
  a one-time nonce; request a fresh nonce and sign again when retrying.

## API

- `GET /health`
- `POST /api/logo`: multipart form field `logo`; returns CID and gateway URL.
- `POST /api/nonce`: JSON `{ address, creator, txHash }`; verifies the original
  deployment and returns a 5-minute single-use nonce.
- `POST /api/metadata`: JSON containing `name`, `symbol`, `description`,
  `address`, `creator`, `txHash`, `chainId: 56`, `logoCid`, `website`,
  `x`, `telegram`, `discord`, `nonce`, `issuedAt`, and `signature`.
  The Worker verifies the deployment, signature, and single-use nonce before
  pinning metadata. Returns metadata CID and URL.

The frontend includes `token-metadata.html` for adding or refreshing metadata
for an already deployed token. It reads the token name/symbol, verifies the
original direct-deployment transaction, connects the original creator wallet,
and requires a fresh wallet signature before publishing; it does not redeploy
the contract.

After publishing the frontend, each successful metadata upload returns a hosted
DexLaunchpad project profile URL (`frontend/token-profile.html?cid=...`). This
profile displays the uploaded logo, description, website/social links and BscScan
contract link, so a project can still have a public information page even if it
does not own a separate website.

The ERC-20 contract is unchanged. Logo and website metadata are off-chain and
do not automatically appear in every wallet or explorer; platform-specific
listing/review remains separate.
