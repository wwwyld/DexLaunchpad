import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [createToken, recovery, deploy, deploymentScript] = await Promise.all([
  read("./create-token.js"),
  read("./factory-recovery.js"),
  read("./deploy-factory.js"),
  read("../script/DeployTokenFactoryUSDT.s.sol")
]);

assert.match(createToken, /ownerCode === "0x" \|\| \/\^0xef0100\[0-9a-f\]\{40\}\$\/i\.test\(ownerCode\)/);
assert.match(recovery, /ownerCode === "0x" \|\| \/\^0xef0100\[0-9a-f\]\{40\}\$\/i\.test\(ownerCode\)/);
assert.match(deploymentScript, /ownerCode\.length == 23 && ownerCode\[0\] == 0xef && ownerCode\[1\] == 0x01 && ownerCode\[2\] == 0x00/);
assert.match(deploy, /account !== expectedOwner/);
assert.match(deploy, /ownerCode === "0x" \|\| \/\^0xef0100\[0-9a-f\]\{40\}\$\/i\.test\(ownerCode\)/);
assert.match(deploy, /FACTORY_VERSION\(\)/);
assert.match(deploy, /BNB_CREATION_FEE\(\)/);
assert.match(deploy, /parseUnits\("2", 18\)/);
assert.match(deploy, /parseEther\("0\.00431"\)/);
assert.match(deploy, /ContractFactory\(artifact\.abi, artifact\.bytecode\.object, signer\)/);
assert.doesNotMatch(deploy, /DEPLOYER_PRIVATE_KEY|localStorage|sessionStorage/);

for (const [label, source] of [["create-token.js", createToken], ["factory-recovery.js", recovery], ["deployment script", deploymentScript]]) {
  assert.doesNotMatch(source, /getThreshold\(|ISafeMultisigOwner|threshold\s*>=\s*2/i, label + " must not require Safe multisig threshold");
}
console.log("Factory Owner EOA and wallet deployment regression checks passed.");
