import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [createToken, recovery, deploy, workflow] = await Promise.all([
  read("./create-token.js"),
  read("./factory-recovery.js"),
  read("../script/DeployTokenFactoryUSDT.s.sol"),
  read("../.github/workflows/deploy-bsc-mainnet-factory.yml")
]);

assert.match(createToken, /provider\.getCode\(ownerAddress\) !== "0x"/);
assert.match(recovery, /provider\.getCode\(ownerAddress\) === "0x"/);
assert.match(deploy, /require\(owner\.code\.length == 0, "OWNER_MUST_BE_EOA"\)/);
assert.match(workflow, /cast code "\$OWNER"/);
assert.match(workflow, /OWNER must be a regular EOA wallet/);

for (const [label, source] of [["create-token.js", createToken], ["factory-recovery.js", recovery], ["deployment script", deploy]]) {
  assert.doesNotMatch(source, /getThreshold\(|ISafeMultisigOwner|threshold\s*>=\s*2/i, label + " must not require Safe multisig threshold");
}
console.log("Factory Owner EOA regression checks passed.");
