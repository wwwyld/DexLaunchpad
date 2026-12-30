(() => {
  const root = document.getElementById("profile");
  const address = new URLSearchParams(location.search).get("address") || "";
  const explorer = "https://bscscan.com/address/";
  const escapeText = value => String(value ?? "");
  function safeUrl(value) {
    if (!value) return "";
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : "";
    } catch { return ""; }
  }
  function decodePayload() {
    const match = location.hash.match(/(?:^#|&)data=([A-Za-z0-9_-]+)/);
    if (!match) return null;
    const base64 = match[1].replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function externalLink(label, value) {
    const href = safeUrl(value);
    if (!href) return null;
    const link = el("a", "social-link", label);
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer nofollow";
    return link;
  }
  try {
    const data = decodePayload();
    if (!data || data.version !== 1 || data.chainId !== 56 ||
        !/^0x[0-9a-fA-F]{40}$/.test(data.address || "") ||
        data.address.toLowerCase() !== address.toLowerCase()) {
      throw new Error("项目资料链接无效或不完整。请使用创建成功后生成的完整链接。");
    }
    document.title = escapeText(data.name || data.symbol || "Token");
    root.replaceChildren();
    const header = el("header", "token-header");
    if (safeUrl(data.logo)) {
      const logo = el("img", "token-logo");
      logo.src = safeUrl(data.logo);
      logo.alt = escapeText(data.name) + " logo";
      logo.referrerPolicy = "no-referrer";
      logo.onerror = () => logo.remove();
      header.append(logo);
    }
    const identity = el("div", "identity");
    identity.append(el("h1", "", escapeText(data.name || "Unnamed Token")));
    identity.append(el("p", "symbol", escapeText(data.symbol || "")));
    header.append(identity);
    root.append(header);
    if (data.description) root.append(el("p", "description", escapeText(data.description)));
    const details = el("dl", "details");
    const rows = [
      ["网络", "BNB Smart Chain"],
      ["合约地址", data.address],
      ["发行总量", data.supply ? escapeText(data.supply) : "—"],
      ["小数位数", Number.isInteger(data.decimals) ? String(data.decimals) : "—"],
      ["创建者", data.creator || "—"]
    ];
    rows.forEach(([label, value]) => {
      const wrap = el("div", "detail-row");
      wrap.append(el("dt", "", label), el("dd", "", value));
      details.append(wrap);
    });
    root.append(details);
    const links = el("nav", "social-links");
    [["官网", data.website], ["X", data.x], ["Telegram", data.telegram]].forEach(([label, value]) => {
      const link = externalLink(label, value);
      if (link) links.append(link);
    });
    if (links.childElementCount) root.append(links);
    const actions = el("div", "actions");
    const scan = el("a", "action primary", "查看链上合约");
    scan.href = explorer + encodeURIComponent(data.address);
    scan.target = "_blank";
    scan.rel = "noopener noreferrer";
    actions.append(scan);
    const trade = el("a", "action", "打开 PancakeSwap");
    trade.href = "https://pancakeswap.finance/swap?chain=bsc&outputCurrency=" + encodeURIComponent(data.address);
    trade.target = "_blank";
    trade.rel = "noopener noreferrer";
    actions.append(trade);
    root.append(actions);
    root.append(el("p", "disclaimer", "项目资料由创建者提供，未经独立审核。请自行核对合约地址和外部链接。"));
  } catch (error) {
    root.replaceChildren(el("p", "error", error.message || "无法读取项目资料。"));
  }
})();