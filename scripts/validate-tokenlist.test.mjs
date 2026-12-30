import test from "node:test";
import assert from "node:assert/strict";
import { validateTokenList } from "./validate-tokenlist.mjs";

const validToken = {
  chainId: 56,
  address: "0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  name: "Example Token",
  symbol: "EXT",
  decimals: 18,
  logoURI: "https://cdn.example.com/token.png"
};

function validList(tokens = [{ ...validToken }]) {
  return {
    name: "DexLaunchpad BNB Chain Token List",
    timestamp: "2026-12-31T00:00:00Z",
    version: { major: 1, minor: 0, patch: 0 },
    tokens
  };
}

test("accepts a valid token list", () => {
  assert.equal(validateTokenList(validList()), true);
});

test("accepts an empty initial list", () => {
  assert.equal(validateTokenList(validList([])), true);
});

test("rejects a token from another chain", () => {
  const list = validList();
  list.tokens[0].chainId = 97;
  assert.throws(() => validateTokenList(list), /only BNB Smart Chain/);
});

test("rejects malformed contract addresses", () => {
  const list = validList();
  list.tokens[0].address = "0x1234";
  assert.throws(() => validateTokenList(list), /20-byte hex address/);
});

test("rejects duplicate contract addresses case-insensitively", () => {
  const duplicate = { ...validToken, address: validToken.address.toUpperCase().replace("0X", "0x") };
  assert.throws(() => validateTokenList(validList([validToken, duplicate])), /duplicate token address/);
});

test("rejects non-HTTPS logo URLs", () => {
  const list = validList();
  list.tokens[0].logoURI = "http://cdn.example.com/token.png";
  assert.throws(() => validateTokenList(list), /must use HTTPS/);
});

test("rejects logo URLs containing embedded credentials", () => {
  const list = validList();
  list.tokens[0].logoURI = "https://user:password@cdn.example.com/token.png";
  assert.throws(() => validateTokenList(list), /embedded credentials/);
});

test("rejects invalid UTC timestamps", () => {
  const list = validList();
  list.timestamp = "yesterday";
  assert.throws(() => validateTokenList(list), /ISO-8601 UTC/);
});

test("rejects decimals outside the supported range", () => {
  const list = validList();
  list.tokens[0].decimals = 19;
  assert.throws(() => validateTokenList(list), /decimals/);
});
