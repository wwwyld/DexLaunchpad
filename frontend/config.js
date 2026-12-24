// BNB Smart Chain mainnet configuration for fixed USDT and native BNB launch fees.
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

window.DEX_LAUNCHPAD_CONFIG = Object.freeze({
  chainId: 56,
  chainHex: "0x38",
  chainName: "BNB Smart Chain",
  rpcUrl: "https://bsc-dataseed.bnbchain.org",
  explorerUrl: "https://bscscan.com",
  feeAssets: ["USDT", "BNB"],
  usdtFeeAmount: "2",
  bnbFeeAmount: "0.00431",
  feeTokenAddress: "0x55d398326f99059ff775485246999027b3197955",
  factoryVersion: 1,
  factoryAddress: ZERO_ADDRESS
});
