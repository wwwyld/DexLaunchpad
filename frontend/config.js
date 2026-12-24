// Single source of truth for BNB Smart Chain mainnet client configuration.
// Do not store deployment addresses in localStorage: browser storage is user-controlled.
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

window.DEX_LAUNCHPAD_CONFIG = Object.freeze({
  chainId: 56,
  chainHex: "0x38",
  chainName: "BNB Smart Chain",
  rpcUrl: "https://bsc-dataseed.bnbchain.org",
  explorerUrl: "https://bscscan.com",
  // Binance-Peg BSC USDT (BEP-20), 18 decimals. Verify on-chain before deployment.
  usdtAddress: "0x55d398326f99059fF775485246999027B3197955",
  usdtDecimals: 18,
  creationFee: "5000000000000000000",
  // Set only after TokenFactoryUSDT is deployed and independently verified on BSC mainnet.
  factoryAddress: ZERO_ADDRESS
});
