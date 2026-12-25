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
- `script/DeployTokenFactoryUSDT.s.sol`: BNB mainnet deployment script. Requires `OWNER`, `TREASURY`, and `DEPLOYER_PRIVATE_KEY`; the GitHub manual deployment workflow also requires an explicit `DEPLOY` confirmation.
- `frontend/config.js`: chain configuration and fail-closed Factory address.
- `frontend/create-token.js`: wallet connection, USDT balance/allowance checks, fee/Treasury verification and post-deployment token verification.

The repository also contains legacy and experimental Factory implementations. Only the new dual-payment Factory described above is intended for the live frontend. Do not configure an old Factory address.

## Deployment checklist

1. Confirm the BSC USDT token address and its 18 decimals on BNB Chain mainnet.
2. Set `OWNER` to your regular BNB Chain wallet (EOA), including a valid EIP-7702 delegated EOA. The deployment script accepts a plain EOA or an EIP-7702 delegated EOA, and rejects ordinary contract-wallet owners; confirm any delegation is intentional and protect the signing key carefully because it controls Factory administration.
3. Set `TREASURY` to a separate receiving address. Do not use the deployer key as the Factory owner.
4. Use a dedicated deployment key with only enough BNB for deployment gas. Never commit private keys or .env files.
5. Install dependencies and run the complete build/test suite.
6. Simulate the deployment, inspect constructor arguments, then deploy to chain ID 56.
7. Verify the deployed source on BscScan and independently read `FACTORY_VERSION`, `MAX_CREATION_FEE`, `BNB_CREATION_FEE`, `paymentToken`, `creationFee`, `treasury`, and `owner`.
8. Update `frontend/config.js` with the verified Factory address only after the checks pass.
9. Test with a small wallet: test both payment paths; approve exactly 2 USDT for the USDT path, and verify the exact 0.00431 BNB payment for the BNB path. Verify the event, token supply, creator balance and Treasury's exact receipt in the selected asset.

Example (use a local, untracked .env file; never paste secrets into GitHub):

```bash
forge install OpenZeppelin/openzeppelin-contracts@v5.2.0 --no-commit
forge install foundry-rs/forge-std@v1.9.6 --no-commit
forge build
forge test -vvv
source .env
forge script script/DeployTokenFactoryUSDT.s.sol:DeployTokenFactoryUSDT --rpc-url "$BSC_MAINNET_RPC_URL" --broadcast
```

Required environment variables:
- `OWNER`: regular BNB Chain wallet address (EOA), including a valid EIP-7702 delegated EOA; not an ordinary contract wallet.
- `TREASURY`: separate USDT receiving address.
- `DEPLOYER_PRIVATE_KEY`: deployment-only private key, stored locally and never committed.
- `BSC_MAINNET_RPC_URL`: trusted BNB Chain mainnet RPC endpoint.

## Security and release gates

- Never enable the frontend with a zero, testnet, or unverified Factory address.
- The frontend verifies chain ID, bytecode, version, both fixed fees, payment-token address, Treasury and confirms Owner is a regular EOA or EIP-7702 delegated EOA before enabling the create button.
- The Factory rechecks fee and expected Treasury on-chain in the creation transaction.
- The deployment script is mainnet-only and checks that Owner is a regular EOA or EIP-7702 delegated EOA. The manual GitHub deployment workflow additionally requires the operator to type `DEPLOY` before broadcasting.
- CI success is not a substitute for independent contract review, verified source, an Owner EOA check and a real-wallet end-to-end test.
- No mainnet deployment or real-funds operation is performed by CI.
- Pull request changes remain isolated until reviewed and explicitly merged.

## Liquidity

PancakeSwap V2 LP tokens are ERC-20 tokens, not Uniswap V4 position NFTs. The V2 management page reads the pair, reserves, LP balance and estimates withdrawal amounts. Fee-on-transfer, rebasing, blacklist-restricted or otherwise non-standard tokens are not guaranteed to work with standard V2 liquidity removal.
