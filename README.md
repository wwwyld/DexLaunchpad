# DexLaunchpad

BNB Smart Chain (BSC) token launchpad with fixed-supply BEP-20 token creation and PancakeSwap V2 liquidity tools.

- Official website: https://wwwyld.github.io/DexLaunchpad/
- GitHub repository: https://github.com/wwwyld/DexLaunchpad
- Token creation: https://wwwyld.github.io/DexLaunchpad/create-token.html
- Network: BNB Smart Chain mainnet (chain ID 56)

## Features

- Create fixed-supply BEP-20 tokens with configurable decimals (0–18).
- Add liquidity through PancakeSwap V2.
- Manage PancakeSwap V2 LP ERC-20 balances and liquidity positions.
- Wallet-controlled transactions; the website does not request or store private keys.

## Creation service fees

The live frontend uses the deployed Factory V2 and supports two fixed fee options:

- **2 USDT** (BEP-20, 18 decimals), paid using Binance-Peg BSC-USD: `0x55d398326f99059fF775485246999027B3197955`.
- **0.00431 BNB**, fixed in the contract and not automatically adjusted to market prices.
- Network Gas is separate and paid in native BNB.
- USDT payment may require an ERC-20 approval before creation. BNB payment does not require USDT approval.

Factory V2 address configured in `frontend/config.js`:
`0x98Df00eeA2F3443F0Ff13b2716570D7751b4e37F`.

The Factory address, fee amounts, and payment token are checked by the frontend before creation. Do not replace them with an unverified address or deploy another Factory as part of normal website use.

## Token behavior

`src/token/LaunchToken.sol` creates fixed-supply tokens and mints the configured supply once to the creator. The token has no mint authority, transfer tax, blacklist, or pause switch. The displayed token quantity is human-readable; the on-chain base-unit supply is scaled by the selected decimals.

## Using the website

1. Open the official website in a supported wallet DApp browser, such as OKX Wallet or MetaMask.
2. Connect your wallet to BNB Smart Chain (chain ID 56).
3. Enter the token name, symbol, total supply, and decimals.
4. Select USDT or BNB and review the service fee and network Gas.
5. Confirm the transaction in your wallet and wait for on-chain confirmation.
6. To enable trading, create a PancakeSwap V2 liquidity pool and add initial liquidity separately.
7. Use the V2 LP management page to inspect or manage your LP position.

The public Factory deployment interface has been retired. Factory V2 is already configured for the live frontend; ordinary users do not need to deploy a Factory.

## Development and release checks

- Frontend source: `frontend/`
- Solidity contracts: `src/`
- Contract tests: `test/`
- GitHub Actions runs frontend CI, Solidity CI, and GitHub Pages deployment.
- CI does not deploy contracts or submit mainnet transactions.
- A passing CI run does not replace independent contract review or a real-wallet end-to-end test.

## Liquidity notes

PancakeSwap V2 LP tokens are ERC-20 tokens, not Uniswap V4 position NFTs. Fee-on-transfer, rebasing, blacklist-restricted, or other non-standard tokens may not work with standard V2 liquidity removal.
