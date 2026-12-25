// BNB Smart Chain mainnet configuration for fixed USDT and native BNB launch fees.
const FACTORY_V2_ADDRESS = "0x98Df00eeA2F3443F0Ff13b2716570D7751b4e37F";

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
  factoryVersion: 2,
  factoryAddress: FACTORY_V2_ADDRESS
});
