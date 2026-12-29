import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const buildInfoDir = path.resolve("out/build-info");
const outputDir = path.resolve("frontend/verification");
const entries = await readdir(buildInfoDir).catch(() => []);
const candidates = [];

for (const entry of entries.filter(name => name.endsWith(".json"))) {
  const fullPath = path.join(buildInfoDir, entry);
  try {
    const build = JSON.parse(await readFile(fullPath, "utf8"));
    const input = build.input;
    if (input?.language === "Solidity" && input.sources?.["contracts/LaunchToken.sol"]) {
      candidates.push({ input, solcLongVersion: build.solcLongVersion, solcVersion: build.solcVersion });
    }
  } catch {
    // Ignore unrelated or incomplete build-info files.
  }
}

if (candidates.length === 0) {
  throw new Error("No Foundry build-info containing contracts/LaunchToken.sol was found. Run forge build --build-info first.");
}

const selected = candidates.find(item => item.solcLongVersion === "0.8.26+commit.8a97fa7a") ?? candidates[0];
const reportedVersion = selected.solcLongVersion || selected.solcVersion;
if (reportedVersion !== "0.8.26" && reportedVersion !== "0.8.26+commit.8a97fa7a") {
  throw new Error(`Unexpected solc version: ${reportedVersion}`);
}
const longVersion = "0.8.26+commit.8a97fa7a";
const verificationInput = structuredClone(selected.input);
const settings = verificationInput.settings || {};
if (settings.optimizer?.enabled !== true || settings.optimizer?.runs !== 200 || settings.evmVersion !== "cancun") {
  throw new Error("LaunchToken compiler settings differ from the pinned production settings.");
}

// Foundry build-info may place filesystem-only options at the input root or
// under settings. They are CLI options, not valid Solidity Standard JSON keys.
const unsupportedKeys = new Set(["allowPaths", "basePath", "includePaths", "version"]);
function stripFoundryOnlyKeys(value) {
  if (Array.isArray(value)) {
    for (const item of value) stripFoundryOnlyKeys(item);
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const key of Object.keys(value)) {
    if (unsupportedKeys.has(key)) {
      delete value[key];
    } else {
      stripFoundryOnlyKeys(value[key]);
    }
  }
}
stripFoundryOnlyKeys(verificationInput);

function assertNoUnsupportedKeys(value, location = "input") {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoUnsupportedKeys(item, `${location}[${index}]`));
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (unsupportedKeys.has(key)) {
      throw new Error(`Unsupported Foundry-only compiler input key remains at ${location}.${key}`);
    }
    assertNoUnsupportedKeys(child, `${location}.${key}`);
  }
}
assertNoUnsupportedKeys(verificationInput);

await mkdir(outputDir, { recursive: true });
await writeFile(path.join(outputDir, "LaunchToken.standard-input.json"), JSON.stringify(verificationInput));
await writeFile(path.join(outputDir, "manifest.json"), JSON.stringify({
  schemaVersion: 1,
  chainId: 56,
  contractName: "contracts/LaunchToken.sol:LaunchToken",
  compilerVersion: `v${longVersion}`,
  licenseType: 3,
  license: "MIT",
  codeFormat: "solidity-standard-json-input",
  optimizerEnabled: true,
  optimizerRuns: 200,
  evmVersion: "cancun",
  sourceFile: "contracts/LaunchToken.sol"
}, null, 2) + "\n");
console.log("Exported exact LaunchToken Standard JSON compiler input; removed Foundry-only and non-Standard-JSON version keys.");
