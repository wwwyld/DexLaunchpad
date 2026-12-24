# DexLaunchpad

A BNB Smart Chain token launchpad. The current client milestone focuses on transparent fixed-supply token creation with a 5 BSC-USDT service fee.

## Current launch-fee implementation

- Network: BNB Smart Chain mainnet, chain ID 56.
- Payment asset: BEP-20 Binance-Peg USDT at `0x55d398326f99059fF775485246999027B3197955`.
- Payment-token decimals: 18 on this BSC contract. One USDT is `1000000000000000000` base units.
- Service fee: 5 USDT by default; the owner may lower it, but the on-chain maximum is fixed at 5 USDT.
- BNB Gas: paid separately by the customer.
- First use requires an ERC-20 approval transaction. Approval does not transfer USDT.
- The subsequent factory call transfers the exact current fee to Treasury and deploys the fixed-supply token in the same transaction. If token deployment fails, the entire transaction including the USDT transfer reverts.
- The frontend checks chain ID, factory bytecode/version, configured payment-token address, USDT symbol/decimals, balance and allowance. It displays the fee and transaction links.
- No factory address is currently configured in the checked-in frontend config. The page intentionally blocks paid creation until a new TokenFactoryUSDT is deployed, verified, and its address is committed to `frontend/config.js`.

The address above is Binance-Peg BSC USDT (commonly labelled BSC-USD by explorers), not native BNB and not USDT on Ethereum or Tron. Always verify the full token address and chain before approving.

## Contracts

- `src/token/LaunchToken.sol`: fixed supply, configurable decimals (0–18), minted once to the creator. No mint authority, transfer tax, blacklist or pause switch.
- `src/factory/TokenFactoryUSDT.sol`: USDT-denominated fee factory. The payment token is immutable, requires 18 decimals, and fee-on-transfer payment tokens are rejected by exact-received-amount validation. Owner and Treasury must differ. Ownership transfer uses Ownable2Step.
- `src/factory/TokenFactory.sol`: legacy native-BNB fee factory retained for compatibility; the current frontend does not call it.
- `script/DeployTokenFactoryUSDT.s.sol`: BSC-mainnet-only deployment script for the USDT fee factory.
- `frontend/config.js`: single source of truth for BSC mainnet, USDT, fee display and factory address.
- `frontend/create-token.js`: customer wallet connection, USDT approval, payment, deployment and on-chain result verification.

## Deployment (BSC mainnet)

Use a dedicated deployer key and a Safe-compatible owner multisig with threshold at least 2. Treasury must be a different address. Never commit private keys or put them in GitHub Pages. The deployment script rejects an EOA owner; the workflow also requires the deployer key to be different from the Safe owner.

For local deployment, set:
- `OWNER`: Safe owner contract address (must expose `getThreshold()` and `getOwners()`, with threshold >= 2).
- `TREASURY`: fee receiving address; must differ from owner.
- `CREATION_FEE_WEI`: defaults to `5000000000000000000` (5 BSC USDT); the contract hard cap is 5 USDT.
- `DEPLOYER_PRIVATE_KEY`: dedicated deployer key, stored only in a local untracked environment.
- `BSC_RPC_URL`: trusted BNB Smart Chain mainnet RPC.

The GitHub Actions deployment workflow uses repository variables `FACTORY_OWNER_SAFE` and `FACTORY_TREASURY`, plus secrets `DEPLOYER_PRIVATE_KEY` and `BSC_MAINNET_RPC_URL`. Its manual trigger defaults to `NO`; a real deployment requires explicitly selecting `YES`. It deploys `TokenFactoryUSDT` at a fixed 5 USDT fee and verifies the deployed payment token, decimals, fee cap, owner, treasury and version. Do not configure these variables/secrets until the Safe and treasury addresses have been independently verified.

Install dependencies and test:
```bash
forge install OpenZeppelin/openzeppelin-contracts@v5.2.0 --no-commit
forge install foundry-rs/forge-std@v1.9.6 --no-commit
forge build
forge test -vvv
```

Deploy:
```bash
forge script script/DeployTokenFactoryUSDT.s.sol:DeployTokenFactoryUSDT --rpc-url "$BSC_RPC_URL" --broadcast
```

After deployment, independently verify on BscScan:
1. Factory source and constructor parameters.
2. `paymentToken()` equals the BSC USDT address above.
3. `paymentTokenDecimals()` equals 18.
4. `creationFee()` equals `5e18`.
5. `treasury()` and `owner()` are the intended distinct addresses.
6. `FACTORY_VERSION()` equals 1.

Only after those checks, replace `factoryAddress` in `frontend/config.js` with the deployed address and publish the Pages build. Do not enable the frontend with a placeholder or an unverified address.

## Liquidity architecture status

The repository currently contains both PancakeSwap V2 pool creation and a V4 LP-NFT management page. These are different liquidity systems and their LP assets are not interchangeable. The V4 management page remains gated until a verified V4 deployment is configured. Do not advertise V2 LP tokens as V4 NFTs or enable V4 management without matching deployment addresses and end-to-end tests.

## CI

GitHub Actions runs Foundry build/format/tests and frontend syntax/browser safety checks. A green CI run validates code in the repository; it does not replace mainnet deployment verification, wallet testing, or an independent smart-contract audit.
