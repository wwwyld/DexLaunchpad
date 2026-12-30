# Token metadata distribution

## Goal

Publish creator-supplied BNB Smart Chain token metadata in a standard, public Token List format so wallets and applications that choose to consume the list can discover token names, symbols, decimals, and logo URLs. This is a distribution channel, not a promise that every wallet will display every token.

## Current platform facts (checked 2026-12-31)

| Platform | Publicly documented path | What DexLaunchpad can automate | Limitation |
| --- | --- | --- | --- |
| MetaMask | Enhanced token detection aggregates community token lists and supports BNB Smart Chain. | Publish a valid public list and make it available to applications that choose to consume it; MetaMask controls which community lists it aggregates. | MetaMask does not promise to consume any particular new list; users may need manual import or address search. |
| Trust Wallet | Community-maintained `trustwallet/assets` repository; each asset has off-chain logo/info. | Generate a correctly structured contribution and validate its files. | Brand-new tokens are not accepted; project quality and non-minimal circulation are required. |
| PancakeSwap | Its documentation says token icons are sourced from Trust Wallet Assets; default-list additions are not application-based. | Prepare Trust Wallet contribution. | A DexLaunchpad Token List alone does not force PancakeSwap to show an icon or enter its default list. |
| DEX Screener | Pools are indexed after liquidity and at least one transaction. Token info is sourced from external token lists; Enhanced Token Info is paid. | Publish metadata in a list that DEX Screener may use as an external source; verify result. | No public guarantee that it consumes this list. Paid Enhanced Token Info is out of zero-budget scope. |
| GeckoTerminal | Public API exposes token/pool data and token-info endpoints. Its update flow currently advertises a paid Fast Pass. | Check indexed token/pool data and prepare a submission. | Do not describe the update process as a free guaranteed upload. |
| CoinGecko | Free listing application; token must be actively tradable on an exchange tracked by CoinGecko. | Generate an accurate application pack and check listing status. | Listing is reviewed; a new token with no qualifying market is not eligible. |
| OKX Wallet | OKX exposes token search/market data APIs. | Query by chain and contract and report returned metadata. | Search APIs are read/query interfaces, not a public logo-upload API. |

## Data model

The public list source is `frontend/tokenlist.json` and, after deployment, will be available at `https://wwwyld.github.io/DexLaunchpad/tokenlist.json`. It follows the common Token Lists envelope:

- `name`, `timestamp`, `version`, `tokens`
- Each token has `chainId: 56`, 20-byte hexadecimal `address` (checksum casing is recommended), `name`, `symbol`, `decimals`, and an absolute HTTPS `logoURI`.
- Optional `extensions` contains creator-provided website, description, X, and Telegram links.
- Contract address is the unique identity. Never identify a token by symbol alone.
- Do not add an entry until the deployment receipt and contract fields have been checked and the creator has proven control of the creator wallet.
- Do not list tokens with missing, broken, misleading, or copied logos. Validate image type, size, dimensions, and HTTPS availability before publication.

## Trust and abuse controls

The first static list is deliberately empty. Do not automatically publish arbitrary user submissions into a trusted public list. Before enabling self-service publishing, implement:
1. Wallet-signature proof tied to chain ID, contract address, and metadata digest.
2. On-chain deployment verification (successful receipt, contract address, creator, name, symbol, decimals, total supply).
3. Logo validation and content moderation (copyright, impersonation, malware/phishing URLs).
4. Duplicate-address prevention and an update/revocation history.
5. Rate limits and a transparent review state.

A static GitHub Pages site cannot safely hold a GitHub write token or private image-pinning key in browser JavaScript. Never put such secrets in `frontend/config.js`, HTML, or a public repository.

## Status semantics

Use distinct states: `prepared`, `submitted`, `accepted`, `indexed`, `visible`, `rejected`, and `unknown`. A successful GitHub commit or API response is not proof of wallet display. Only mark `visible` after querying or visually checking the target platform for that exact chain/address.

## Zero-budget implementation order

1. Maintain a standards-valid public Token List and automated schema validation.
2. Add metadata form fields and a safe image-upload/publishing path; do not store credentials in the browser.
3. Verify deployment and creator ownership before adding a list entry.
4. Add per-platform read-only detection (OKX, GeckoTerminal, DEX Screener, etc.).
5. Prepare Trust Wallet contribution files; submit only when its eligibility requirements are met.
6. Measure actual display on real wallet apps. Never claim universal wallet coverage.

## Official references

- MetaMask token display and enhanced token detection: https://support.metamask.com/manage-crypto/tokens/how-to-display-tokens-in-metamask/
- Trust Wallet assets: https://github.com/trustwallet/assets
- Trust Wallet listing requirements: https://developer.trustwallet.com/listing-new-assets/requirements
- PancakeSwap token list and logo FAQ: https://docs.pancakeswap.finance/contact-us/business-partnerships/commonly-asked-business-partnerships-questions
- DEX Screener token listing: https://docs.dexscreener.com/token-listing
- GeckoTerminal API: https://api.geckoterminal.com/docs/
- GeckoTerminal token info update: https://www.geckoterminal.com/update-token-info
- CoinGecko listing requirements: https://www.coingecko.com/en/methodology
- OKX token search API: https://web3.okx.com/build/docs/waas/dex-market-token-search
