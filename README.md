# DexLaunchpad

BNB Smart Chain token launchpad with fixed-supply BEP-20 creation and PancakeSwap V2 liquidity tools.

## Selected payment model

The launchpad uses a newly deployed **dual-payment Factory** with USDT and native BNB fee options.

- Network: BNB Smart Chain mainnet, chain ID 56.
- USDT service fee: exactly **2 USDT** (BEP-20, 18 decimals).
- Native BNB service fee: exactly **0.00431 BNB**, fixed in the contract using an approximate 2 USDT quote at the time selected. It does not automatically track the market price.
- Payment token: Binance-Peg BSC-USD at `0x55d398326f99059fF775485246999027B3197955`.
- Gas: paid separately in native BNB, including when the service fee itself is paid in BNB.
- USDT payment requires an ERC-20 approval when allowance is insufficient; the subsequent USDT fee transfer and token deployment occur atomically in one transaction.
- BNB payment requires no USDT approval. The exact native BNB fee is forwarded to Treasury and token deployment occurs in the same atomic transaction.
- The Factory pins the payment token and fixed fee. It checks the actual amount received by Treasury, rejecting fee-on-transfer behavior.
- The Factory snapshots and checks the expected Treasury in both payment functions, protecting users against a Treasury change between display and execution.
- Factory ownership and Treasury are separate. Production ownership is a regular EOA wallet, including an EIP-7702 delegated EOA; ordinary contract-wallet owners are rejected. Confirm any delegation is intentional and protect the signing key.

## Contracts

- `src/token/LaunchToken.sol`: fixed supply, configurable decimals (0–18), minted once to the creator. No mint authority, transfer tax, blacklist or pause switch.
- `src/factory/TokenFactoryUSDT.sol`: dual-payment Factory. `FACTORY_VERSION() = 2`, `MAX_CREATION_FEE() = 2e18`, immutable USDT payment token, fixed 2 USDT and 0.00431 BNB payment paths, owner-controlled Treasury.
- `frontend/deploy-factory.html` / `frontend/deploy-factory.js`: deploy Factory V2 directly from the connected Owner wallet in a wallet DApp browser. The Pages build publishes the compiled Factory ABI and bytecode; the wallet signs the deployment transaction. No private key is uploaded or stored by the website or GitHub Actions.
- `frontend/config.js`: chain configuration and fail-closed Factory address.
- `frontend/create-token.js`: wallet connection, USDT balance/allowance checks, fee/Treasury verification and post-deployment token verification.

The repository also contains legacy and experimental Factory implementations. Only the new dual-payment Factory described above is intended for the live frontend. Do not configure an old Factory address.

## Deployment checklist

1. Open the Factory deployment page from the official website in the Owner wallet's DApp browser (OKX Wallet or MetaMask).
2. Connect the exact Owner wallet. The page requires the connected account to match the configured Owner and accepts a plain EOA or an EIP-7702 delegated EOA; ordinary contract-wallet owners are rejected.
3. Confirm the separate Treasury address and the fixed fee parameters: 2 USDT or 0.00431 BNB.
4. The page checks BNB Chain mainnet (chain ID 56), Owner wallet type, BSC USDT contract code/symbol/18 decimals, and the published Factory deployment artifact.
5. Review the deployment details in the page, then confirm the contract-creation transaction in your wallet. The connected wallet pays deployment Gas. The website never requests, reads, uploads, or stores your private key.
6. Wait for confirmation. The page reads the deployed Factory and verifies version 2, Owner, Treasury, payment token, 2 USDT fee and 0.00431 BNB fee.
7. Only after all checks pass, update `frontend/config.js` with the deployed Factory address and publish the site.
8. Test with a small wallet: test both payment paths; approve exactly 2 USDT for the USDT path, and verify the exact 0.00431 BNB payment for the BNB path. Verify the event, token supply, creator balance and Treasury's exact receipt in the selected asset.

## Security and release gates

- Never enable the frontend with a zero, testnet, or unverified Factory address.
- The frontend verifies chain ID, bytecode, version, both fixed fees, payment-token address, Treasury and confirms Owner is a regular EOA or EIP-7702 delegated EOA before enabling the create button.
- The Factory rechecks fee and expected Treasury on-chain in the creation transaction.
- The browser deployment page requires the connected signer to be the selected Owner and asks the wallet to sign the mainnet contract-creation transaction. No deployment private key is stored in GitHub Secrets.
- CI success is not a substitute for independent contract review, verified source, an Owner EOA check and a real-wallet end-to-end test.
- No mainnet deployment or real-funds operation is performed by CI.
- Pull request changes remain isolated until reviewed and explicitly merged.

## Liquidity

PancakeSwap V2 LP tokens are ERC-20 tokens, not Uniswap V4 position NFTs. The V2 management page reads the pair, reserves, LP balance and estimates withdrawal amounts. Fee-on-transfer, rebasing, blacklist-restricted or otherwise non-standard tokens are not guaranteed to work with standard V2 liquidity removal.
