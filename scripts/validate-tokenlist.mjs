import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const list = JSON.parse(await readFile(new URL("../frontend/tokenlist.json", import.meta.url), "utf8"));
assert.equal(typeof list.name, "string");
assert.ok(list.name.length > 0);
assert.ok(Number.isFinite(Date.parse(list.timestamp)));
assert.deepEqual(Object.keys(list.version).sort(), ["major", "minor", "patch"]);
for (const key of ["major", "minor", "patch"]) {
  assert.ok(Number.isInteger(list.version[key]) && list.version[key] >= 0, `invalid version.${key}`);
}
assert.ok(Array.isArray(list.tokens));
const seen = new Set();
for (const token of list.tokens) {
  assert.equal(token.chainId, 56, "only BNB Smart Chain tokens are allowed");
  assert.match(token.address, /^0x[0-9a-fA-F]{40}$/);
  assert.ok(/^https:\/\//.test(token.logoURI), "logoURI must use HTTPS");
  assert.ok(token.name?.trim() && token.symbol?.trim());
  assert.ok(Number.isInteger(token.decimals) && token.decimals >= 0 && token.decimals <= 18);
  const address = token.address.toLowerCase();
  assert.ok(!seen.has(address), `duplicate token address: ${token.address}`);
  seen.add(address);
}
console.log(`Token List validation passed (${list.tokens.length} tokens).`);
