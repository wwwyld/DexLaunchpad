// Mainnet-only configuration. Never silently fall back to BSC testnet.
const MAINNET_CONFIG_KEY = "DEX_LAUNCHPAD_MAINNET_CONFIG";
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
// Set this to the deployed Cloudflare Worker origin before publishing.
const METADATA_API_URL = ""; // 填入部署后生成的 Cloudflare Worker 地址

let savedMainnetConfig = null;
try {
  const parsed = JSON.parse(localStorage.getItem(MAINNET_CONFIG_KEY) || "null");
  if (parsed && parsed.chainId === 56 &&
      /^0x[0-9a-fA-F]{40}$/.test(parsed.factoryAddress || "") &&
      parsed.factoryAddress.toLowerCase() !== ZERO_ADDRESS) {
    savedMainnetConfig = parsed;
  }
} catch {
  savedMainnetConfig = null;
}

const baseConfig = savedMainnetConfig || {
  chainId: 56,
  chainName: "BNB Smart Chain Mainnet",
  rpcUrl: "https://bsc-dataseed.bnbchain.org",
  explorerUrl: "https://bscscan.com",
  // Deliberately unset until a TokenFactory V2 is deployed and verified on BSC mainnet.
  factoryAddress: ZERO_ADDRESS
};
window.DEX_LAUNCHPAD_CONFIG = Object.freeze({
  ...baseConfig,
  metadataApiUrl: METADATA_API_URL
});
