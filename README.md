# DexLaunchpad

BNB Smart Chain token launchpad with fixed-supply BEP-20 creation and PancakeSwap liquidity tools.

## Payment model

- Network: BNB Smart Chain mainnet (chain ID 56).
- Launch fee: exactly **2 USDT** per token creation.
- Payment token: Binance-Peg BSC USDT, address `0x55d398326f99059ff775485246999027b3197955`, 18 decimals.
- Gas: paid separately in native BNB.
- First use requires an ERC-20 allowance transaction. The subsequent `createToken` call transfers the exact fee to Treasury and deploys the token in the same transaction. If deployment fails, the USDT transfer reverts too.
- The fee is fixed in the factory at 2 USDT. The factory rejects fee-on-transfer payment tokens and checks that Treasury receives the exact amount.
- Factory V1 also checks the Treasury address confirmed by the caller, preventing a Treasury change between the UI check and execution.

The frontend configuration intentionally keeps `factoryAddress` at the zero address until the new mainnet Factory is deployed and independently verified. This prevents accidental payments to an unknown contract.

## Contracts and deployment

- `src/token/LaunchToken.sol`: fixed supply, configurable decimals (0–18), minted once to the creator. No mint authority, transfer tax, blacklist or pause switch.
- `src/factory/TokenFactoryUSDT.sol`: USDT-fee Factory V1. Immutable payment-token address, exact 2 USDT fee, SafeERC20 transfer, reentrancy guard, exact-received check, Owner/Treasury separation and two-step ownership.
- `script/DeployTokenFactoryUSDT.s.sol`: BNB-mainnet-only deployment script. Requires an Owner contract compatible with Safe's `getThreshold()` and `getOwners()`, with a threshold of at least 2.
- `frontend/config.js`: BSC mainnet and payment-token settings. Factory address remains fail-closed until deployment.
- `frontend/create-token.js`: wallet/network validation, USDT balance/allowance checks, exact fee confirmation, Treasury revalidation and on-chain token verification.

## Mainnet deployment gate

Do not deploy until all of the following are ready:

1. A Safe-compatible multisig Owner with threshold >= 2.
2. A Treasury address distinct from the Owner.
3. A dedicated deployer wallet funded with enough BNB for deployment gas.
4. The official BSC USDT address and 18-decimal check pass in the deployment script.
5. The exact deployment command and environment variables are reviewed by the operator.

Example environment (never commit the real private key):

```bash
OWNER=0x... 
TREASURY=0x...
USDT_TOKEN=0x55d398326f99059ff775485246999027b3197955
CREATION_FEE_WEI=2000000000000000000
DEPLOYER_PRIVATE_KEY=0x...
```

The script reads `OWNER`, `TREASURY`, and `DEPLOYER_PRIVATE_KEY`; the payment token is a source constant and the fee defaults to 2 ether (2 USDT). The `USDT_TOKEN` line above is informational only.

Install dependencies and run tests:

```bash
forge install OpenZeppelin/openzeppelin-contracts@v5.2.0 --no-commit
forge install foundry-rs/forge-std@v1.9.6 --no-commit
forge build
forge test -vvv
```

After deployment, verify on BscScan: chain ID 56, bytecode, verified source, `FACTORY_VERSION() == 1`, `MAX_CREATION_FEE() == 2e18`, `creationFee() == 2e18`, `paymentToken()`, `treasury()`, and `owner()`. Only then place the returned Factory address in `frontend/config.js`.

## Token and liquidity behavior

New tokens have a fixed supply and no privileged mint, transfer tax, blacklist or pause functions. Deployment does not create a trading pool. Users must separately create a PancakeSwap pool and add initial liquidity.

## Release status

- PR #9 remains Open + Draft and is not merged.
- This USDT implementation is on a separate draft branch.
- No Factory address is enabled in the frontend config.
- No mainnet deployment, PR merge or real-funds operation has been triggered.
- CI success is not a substitute for mainnet contract verification and a real-wallet end-to-end test.
