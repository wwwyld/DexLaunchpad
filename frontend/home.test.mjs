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
const disabled = render({ chainId: 56, factoryVersion: 1, factoryAddress: "0x0000000000000000000000000000000000000000" });
assert.equal(disabled["[data-launch-title]"], "发币服务暂未开放");
assert.equal(disabled["[data-launch-badge]"], "暂未开放");
const configured = render({ chainId: 56, factoryVersion: 1, factoryAddress: "0x1234567890123456789012345678901234567890" });
assert.equal(configured["[data-launch-title]"], "USDT Factory 地址已配置，等待钱包核验");
assert.equal(configured["[data-launch-badge]"], "地址已配置 · 待链上核验");
const wrongNetwork = render({ chainId: 97, factoryVersion: 2, factoryAddress: "0x1234567890123456789012345678901234567890" });
assert.equal(wrongNetwork["[data-launch-title]"], "发币服务暂未开放");
console.log("Homepage Factory status tests passed.");
