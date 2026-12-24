import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [createToken, recovery, deploy, workflow] = await Promise.all([
  read("./create-token.js"),
  read("./factory-recovery.js"),
  read("../script/DeployTokenFactoryUSDT.s.sol"),
  read("../.github/workflows/deploy-bsc-mainnet-factory.yml")
]);

assert.match(createToken, /ownerCode === "0x" \|\| \/\^0xef0100\[0-9a-f\]\{40\}\$\/i\.test\(ownerCode\)/);
assert.match(recovery, /ownerCode === "0x" \|\| \/\^0xef0100\[0-9a-f\]\{40\}\$\/i\.test\(ownerCode\)/);
assert.match(deploy, /ownerCode\.length == 23 && ownerCode\[0\] == 0xef && ownerCode\[1\] == 0x01 && ownerCode\[2\] == 0x00/);
assert.match(workflow, /OWNER_CODE.*0xef0100/);
assert.match(workflow, /OWNER must be a regular EOA or EIP-7702 delegated EOA/);

for (const [label, source] of [["create-token.js", createToken], ["factory-recovery.js", recovery], ["deployment script", deploy]]) {
  assert.doesNotMatch(source, /getThreshold\(|ISafeMultisigOwner|threshold\s*>=\s*2/i, label + " must not require Safe multisig threshold");
}
console.log("Factory Owner EOA regression checks passed.");
