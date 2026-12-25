import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("./home.js", import.meta.url), "utf8");
function render(config) {
  const selectors = [
    "[data-launch-title]", "[data-launch-description]",
    "[data-launch-badge]", "[data-launch-stage]"
  ];
  const nodes = Object.fromEntries(selectors.map((selector) => [selector, [{ textContent: "" }]]));
  const context = {
    window: { DEX_LAUNCHPAD_CONFIG: config },
    document: { querySelectorAll: (selector) => nodes[selector] || [] }
  };
  vm.runInNewContext(source, context);
  return Object.fromEntries(selectors.map((selector) => [selector, nodes[selector][0].textContent]));
}

const disabled = render({
  chainId: 56,
  factoryVersion: 2,
  factoryAddress: "0x0000000000000000000000000000000000000000"
});
assert.equal(disabled["[data-launch-title]"], "发币服务暂不可用");
assert.equal(disabled["[data-launch-badge]"], "配置待检查");
assert.equal(disabled["[data-launch-stage]"], "发币服务暂不可用");

const configured = render({
  chainId: 56,
  factoryVersion: 2,
  factoryAddress: "0x1234567890123456789012345678901234567890"
});
assert.equal(configured["[data-launch-title]"], "发币服务已开放");
assert.equal(configured["[data-launch-badge]"], "已验证 · 可用");
assert.equal(configured["[data-launch-stage]"], "发币服务已开放");

const wrongNetwork = render({
  chainId: 97,
  factoryVersion: 2,
  factoryAddress: "0x1234567890123456789012345678901234567890"
});
assert.equal(wrongNetwork["[data-launch-title]"], "发币服务暂不可用");
assert.equal(wrongNetwork["[data-launch-badge]"], "配置待检查");

console.log("Homepage Factory status tests passed.");
