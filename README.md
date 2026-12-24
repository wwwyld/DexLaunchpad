# DexLaunchpad

BNB Smart Chain token launchpad with fixed-supply BEP-20 creation and PancakeSwap V2 liquidity tools.

## Current payment model

The launchpad uses the legacy **native BNB fee Factory (TokenFactory V2)**, not the USDT-payment Factory.

- Network: BNB Smart Chain mainnet, chain ID 56.
- Service fee: read from the existing Factory's on-chain `creationFee()`; paid in native BNB.
- Gas: paid separately in BNB.
- The BNB fee and token deployment occur in one transaction. If token deployment fails, the fee transfer reverts with the transaction.
- The Factory's on-chain maximum fee is 1 BNB (`MAX_CREATION_FEE = 1 ether`).
- The frontend passes the fee it just read as `maxFee`; if the owner raises the fee before execution, the contract rejects the transaction.
- No ERC-20 approval is required for the BNB fee flow.

**Do not deploy a new Factory just to change the payment asset.** Reuse the existing BNB Factory if its BSC mainnet address, bytecode, version, owner, treasury and fee have been independently verified. The checked-in frontend configuration intentionally remains fail-closed until that exact address is confirmed and configured. A testnet address must never be used on mainnet.

The BNB Factory contract does not accept an expected-treasury parameter in `createToken`. The frontend rechecks the Treasury immediately before submission, but an authorized owner could still change Treasury between the check and transaction execution. Users must verify the displayed Treasury and transaction simulation before signing.

## Contracts

- `src/token/LaunchToken.sol`: fixed supply, configurable decimals (0–18), minted once to the creator. No mint authority, transfer tax, blacklist or pause switch.
- `src/factory/TokenFactory.sol`: native-BNB fee Factory V2. It validates token parameters, enforces the 1 BNB maximum fee, deploys LaunchToken, records it and forwards the exact BNB fee to Treasury.
- `src/factory/TokenFactoryUSDT.sol`: experimental USDT-payment variant retained in the PR for reference; it is not the selected payment path and must not be configured in the live frontend.
- `script/DeployTokenFactory.s.sol`: legacy BNB Factory deployment script. Do not run it if the existing mainnet Factory is being reused.
- `frontend/config.js`: BSC mainnet configuration and fail-closed Factory address.
- `frontend/create-token.js`: wallet connection, BNB fee validation, transaction submission and on-chain token result verification.
- `frontend/manage-v2-liquidity.js`: PancakeSwap V2 LP position lookup and withdrawal.

## Reusing the existing BNB Factory

Before setting `factoryAddress` in `frontend/config.js`, verify the existing deployment on BscScan or directly through a trusted BSC RPC:

1. Chain ID is 56 and the address has contract bytecode.
2. `FACTORY_VERSION()` returns 2.
3. `MAX_CREATION_FEE()` returns `1000000000000000000` (1 BNB).
4. `creationFee()` is the intended non-zero BNB fee and does not exceed the maximum.
5. `owner()` and `treasury()` are the intended distinct addresses.
6. The verified source/bytecode matches `src/factory/TokenFactory.sol` at the deployed version.
7. A read-only call or simulation of `createToken` confirms the expected fee and token parameters.

Only after all checks pass should the exact existing Factory address be committed to `frontend/config.js`. Do not copy the old BSC testnet Factory address into mainnet config.

## Build and test

Requires Foundry, Node.js and npm.

```bash
forge install OpenZeppelin/openzeppelin-contracts@v5.2.0 --no-commit
forge install foundry-rs/forge-std@v1.9.6 --no-commit
forge build
forge test -vvv
```

Frontend CI runs JavaScript syntax checks, page/link validation and Playwright browser safety tests.

## Liquidity status

PancakeSwap V2 LP tokens are ERC-20 tokens. They are not Uniswap V4 position NFTs. The V2 management page reads the pair, reserves, LP balance and estimates withdrawal amounts. It revalidates wallet, network, pair, LP balance, allowance and reserves before submission. The displayed post-withdrawal wallet balance delta is an estimate and can be affected by concurrent transfers, rebasing or reflection tokens.

Fee-on-transfer, rebasing, blacklist-restricted or otherwise non-standard tokens are not guaranteed to work with the standard V2 remove-liquidity flow.

## Release status

- Pull request #9 remains Open + Draft and is not merged.
- No Factory address is currently enabled in the checked-in frontend config.
- No mainnet transaction is triggered by CI.
- No new Factory deployment, PR merge or real-funds operation is authorized by this change.
- CI success is not a substitute for verifying the existing mainnet deployment and completing a real-wallet end-to-end test.
