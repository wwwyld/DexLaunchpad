import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function validateTokenList(list) {
  assert.equal(typeof list?.name, "string");
  assert.ok(list.name.trim().length > 0);
  assert.match(
    list.timestamp,
    /^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{3})?Z$/,
    "timestamp must be an ISO-8601 UTC timestamp"
  );
  assert.ok(Number.isFinite(Date.parse(list.timestamp)), "timestamp must be a valid date");
  assert.deepEqual(Object.keys(list.version ?? {}).sort(), ["major", "minor", "patch"]);
  for (const key of ["major", "minor", "patch"]) {
    assert.ok(Number.isInteger(list.version[key]) && list.version[key] >= 0, `invalid version.${key}`);
  }
  assert.ok(Array.isArray(list.tokens));
  const seen = new Set();
  for (const token of list.tokens) {
    assert.equal(token.chainId, 56, "only BNB Smart Chain tokens are allowed");
    assert.match(token.address, /^0x[0-9a-fA-F]{40}$/, "address must be a 20-byte hex address");
    let logo;
    try {
      logo = new URL(token.logoURI);
    } catch {
      assert.fail("logoURI must be an absolute HTTPS URL");
    }
    assert.equal(logo.protocol, "https:", "logoURI must use HTTPS");
    assert.ok(logo.hostname, "logoURI must include a hostname");
    assert.ok(!logo.username && !logo.password, "logoURI must not contain embedded credentials");
    assert.ok(token.name?.trim() && token.symbol?.trim());
    assert.ok(Number.isInteger(token.decimals) && token.decimals >= 0 && token.decimals <= 18);
    const address = token.address.toLowerCase();
    assert.ok(!seen.has(address), `duplicate token address: ${token.address}`);
    seen.add(address);
  }
  return true;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const list = JSON.parse(await readFile(new URL("../frontend/tokenlist.json", import.meta.url), "utf8"));
  validateTokenList(list);
  console.log(`Token List validation passed (${list.tokens.length} tokens).`);
}
