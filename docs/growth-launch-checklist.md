# DexLaunchpad Growth Launch Checklist

## Scope
- Preserve token creation, liquidity, and LP management flows.
- Add a public BNB Chain new-pool discovery page.
- Improve crawlability and social previews.
- Add privacy-friendly analytics only after the owner creates a GoatCounter site.

## Important data semantics
- The Discover page reads GeckoTerminal's public `GET /networks/bsc/new_pools` endpoint, including base/quote token metadata and public pool metrics.
- These are third-party new liquidity pools, not a complete list of token deployments and not necessarily DexLaunchpad launches.
- Pool metrics are public third-party API data and may be missing or delayed. The public API is beta, cached for one minute, and limited to approximately 10 calls/minute; the page enforces a one-minute client-side refresh interval and fetches only on load or manual refresh.
- No project is labeled audited, safe, verified, or trending by DexLaunchpad based only on this feed.
- No fake volume, wallets, likes, rankings, or trading activity are generated.

## Analytics setup (free hosted option)
1. Create a free hosted site at https://www.goatcounter.com/ using a site code you choose.
2. Copy the site's count endpoint, in the form `https://YOUR-CODE.goatcounter.com/count`.
3. Add that URL to `frontend/config.js` as `goatCounterUrl` (the property is intentionally blank until the owner creates the account).
4. Verify the script loads and confirm visits in the GoatCounter dashboard.
5. Exclude your own test visits where possible; never interpret wallet connections as unique people.

GoatCounter hosted service is donation-supported/free for reasonable public usage. Review its current terms before use.

## Search engine setup
1. Open Google Search Console and add the GitHub Pages URL-prefix property.
2. Verify ownership using the HTML verification file or meta tag supplied by Search Console; do not commit a guessed verification token.
3. Submit `https://wwwyld.github.io/DexLaunchpad/sitemap.xml`.
4. Request indexing for the home and Discover pages.
5. Indexing and ranking are controlled by search engines and are not guaranteed.

## Zero-budget distribution
- Publish useful English technical posts on X with screenshots, contract addresses and links to source code.
- Join relevant BNB Chain / DeFi communities and answer questions before sharing the platform.
- Publish release notes and security explanations; disclose limitations and risks.
- Ask real users to test the site and report usability issues. Do not buy followers, fake engagement, or wash-trade.

## First-week measurement
- Reach: visits, referrers, landing pages, search queries.
- Intent: Discover views, token detail outbound clicks, create-token page visits.
- Activation: wallet-connect clicks and successful user-confirmed transactions (measure only with privacy-aware, non-sensitive event names).
- Trust: FAQ opens, source-code clicks, explorer clicks.
- Review drop-off before changing tokenomics or liquidity parameters.
