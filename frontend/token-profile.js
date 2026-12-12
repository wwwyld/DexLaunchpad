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
async function main() {
  if(!validCid(cid)) return showError("项目资料链接无效或缺少 CID。请从代币部署成功页面打开完整的项目主页链接。");
  try {
    const r=await fetch("https://gateway.pinata.cloud/ipfs/"+encodeURIComponent(cid),{cache:"no-store"});
    if(!r.ok) throw new Error("IPFS 网关暂时无法读取资料，请稍后重试。");
    const m=await r.json();
    if(!m || typeof m.name!=="string" || typeof m.symbol!=="string" || !/^0x[0-9a-fA-F]{40}$/.test(m.address||"") || Number(m.chainId)!==56) throw new Error("元数据缺少必要的代币信息。");
    if(typeof m.image!=="string" || !/^ipfs:\/\/(bafy[a-zA-Z0-9]{20,}|Qm[a-zA-Z0-9]{44})$/.test(m.image)) throw new Error("元数据中的 Logo 地址无效。");
    $("logo").src="https://gateway.pinata.cloud/ipfs/"+encodeURIComponent(m.image.slice(7));
    $("name").textContent=m.name; $("symbol").textContent=m.symbol; $("description").textContent=m.description||"项目方尚未填写简介。";
    $("address").textContent=m.address; $("explorer").href="https://bscscan.com/token/"+m.address;
    if(m.website) addLink($("links"),"官方网站 ↗",m.website);
    if(m.socials?.x) addLink($("links"),"X / Twitter ↗",m.socials.x);
    if(m.socials?.telegram) addLink($("links"),"Telegram ↗",m.socials.telegram);
    if(m.socials?.discord) addLink($("links"),"Discord ↗",m.socials.discord);
    $("loading").hidden=true; $("profile").hidden=false;
    document.title=m.name+" ("+m.symbol+") · DexLaunchpad";
  } catch(e) { showError(e?.message||"项目资料加载失败。"); }
}
main();
