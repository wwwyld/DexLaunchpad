const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const cid = params.get("cid") || "";
function validCid(value) { return /^bafy[a-zA-Z0-9]{20,}$/.test(value) || /^Qm[a-zA-Z0-9]{44}$/.test(value); }
function safeHttpsUrl(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return "";
    return url.href;
  } catch {
    return "";
  }
}
function addLink(parent,label,url) {
  const safeUrl = safeHttpsUrl(url);
  if (!safeUrl) return;
  const a=document.createElement("a"); a.href=safeUrl; a.target="_blank"; a.rel="noopener noreferrer"; a.textContent=label; parent.append(a);
}
function showError(message) { $("loading").hidden=true; $("error").hidden=false; $("error").textContent=message; }
function buildSubmissionText(m, logoUrl) {
  const socials = m.socials || {};
  return [
    "DexLaunchpad / BscScan Token Update 资料摘要",
    "网络：BNB Smart Chain Mainnet（Chain ID 56）",
    "代币名称："+m.name,
    "代币符号："+m.symbol,
    "合约地址："+m.address,
    "项目简介："+(m.description || "未填写"),
    "官方网站："+(m.website || "未填写"),
    "Logo 图片公开链接："+logoUrl,
    "X / Twitter："+(socials.x || "未填写"),
    "Telegram："+(socials.telegram || "未填写"),
    "Discord："+(socials.discord || "未填写"),
    "IPFS 元数据："+("https://gateway.pinata.cloud/ipfs/"+cid),
    "",
    "提交前检查：",
    "1. 在 BscScan 发布并验证合约源码。",
    "2. 使用原始部署钱包完成合约地址所有权验证。",
    "3. 通过 https://bscscan.com/tokenupdate 官方页面提交资料。",
    "",
    "注意：BscScan 可能要求补充项目官方邮箱、团队和其他资料；请确保所有链接公开可访问。"
  ].join("\n");
}
async function copySubmission() {
  const text=$("submission-text").value;
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
    else {
      $("submission-text").focus(); $("submission-text").select();
      if (!document.execCommand("copy")) throw new Error("copy unavailable");
    }
    $("copy-status").textContent="已复制资料摘要。打开 BscScan 官方页面后，请自行核对并提交。";
  } catch {
    $("submission-text").focus(); $("submission-text").select();
    $("copy-status").textContent="自动复制不可用，资料已选中，请长按或使用系统复制功能。";
  }
}
async function main() {
  if(!validCid(cid)) return showError("项目资料链接无效或缺少 CID。请从代币部署成功页面打开完整的项目主页链接。");
  try {
    const r=await fetch("https://gateway.pinata.cloud/ipfs/"+encodeURIComponent(cid),{cache:"no-store"});
    if(!r.ok) throw new Error("IPFS 网关暂时无法读取资料，请稍后重试。");
    const m=await r.json();
    if(!m || typeof m.name!=="string" || typeof m.symbol!=="string" || !/^0x[0-9a-fA-F]{40}$/.test(m.address||"") || Number(m.chainId)!==56) throw new Error("元数据缺少必要的代币信息。");
    if(typeof m.image!=="string" || !/^ipfs:\/\/(bafy[a-zA-Z0-9]{20,}|Qm[a-zA-Z0-9]{44})$/.test(m.image)) throw new Error("元数据中的 Logo 地址无效。");
    const logoCid=m.image.slice(7);
    const logoUrl="https://gateway.pinata.cloud/ipfs/"+encodeURIComponent(logoCid);
    $("logo").src=logoUrl;
    $("name").textContent=m.name; $("symbol").textContent=m.symbol; $("description").textContent=m.description||"项目方尚未填写简介。";
    $("address").textContent=m.address; $("explorer").href="https://bscscan.com/token/"+m.address;
    if(m.website) addLink($("links"),"官方网站 ↗",m.website);
    if(m.socials?.x) addLink($("links"),"X / Twitter ↗",m.socials.x);
    if(m.socials?.telegram) addLink($("links"),"Telegram ↗",m.socials.telegram);
    if(m.socials?.discord) addLink($("links"),"Discord ↗",m.socials.discord);
    $("submission-text").value=buildSubmissionText(m,logoUrl);
    $("copy-submission").addEventListener("click",copySubmission);
    $("loading").hidden=true; $("profile").hidden=false; $("submission").hidden=false;
    document.title=m.name+" ("+m.symbol+") · DexLaunchpad";
  } catch(e) { showError(e?.message||"项目资料加载失败。"); }
}
main();
