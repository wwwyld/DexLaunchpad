// BNB Smart Chain mainnet configuration.
// Keep the factory fail-closed until the existing BNB-fee Factory address is verified on-chain.
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

window.DEX_LAUNCHPAD_CONFIG = Object.freeze({
  chainId: 56,
  chainHex: "0x38",
  chainName: "BNB Smart Chain",
  rpcUrl: "https://bsc-dataseed.bnbchain.org",
  explorerUrl: "https://bscscan.com",
  feeAsset: "BNB",
  factoryVersion: 2,
  factoryAddress: ZERO_ADDRESS
});
