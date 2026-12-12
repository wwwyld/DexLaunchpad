import { ethers } from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";
const $=id=>document.getElementById(id);
const API=window.DEX_LAUNCHPAD_CONFIG?.metadataApiUrl||"";
const RPC="https://bsc-dataseed.bnbchain.org";
const ABI=["function name() view returns (string)","function symbol() view returns (string)"];
let tokenInfo=null;
function status(message,error=false){$("status").textContent=message;$("status").dataset.error=String(error);}
function validUrl(value,label){if(!value.trim())return "";let u;try{u=new URL(value.trim())}catch{throw Error(label+"网址无效")}if(u.protocol!=="https:"||u.username||u.password)throw Error(label+"必须使用 HTTPS");return u.toString();}
async function readToken(){
 const address=ethers.getAddress($("address").value.trim()),hash=$("tx-hash").value.trim();
 if(!/^0x[0-9a-fA-F]{64}$/.test(hash))throw Error("部署交易哈希格式不正确");
 const provider=new ethers.JsonRpcProvider(RPC);
 if((await provider.getNetwork()).chainId!==56n)throw Error("RPC 网络不是 BNB 主网");
 const [tx,receipt]=await Promise.all([provider.getTransaction(hash),provider.getTransactionReceipt(hash)]);
 if(!tx||!receipt||receipt.status!==1||!receipt.contractAddress||receipt.contractAddress.toLowerCase()!==address.toLowerCase())throw Error("该交易不是此代币合约的成功部署交易");
 const token=new ethers.Contract(address,ABI,provider);
 const [name,symbol]=await Promise.all([token.name(),token.symbol()]);
 tokenInfo={address,hash,creator:ethers.getAddress(tx.from),name,symbol};
 $("name").value=name;$("symbol").value=symbol;
 status("链上验证通过。部署者："+tokenInfo.creator+"；现在补充 Logo 和项目资料。");
}
async function upload(file){
 if(!API||!/^https:\/\//.test(API))throw Error("Cloudflare Worker 尚未配置");
 if(!file||file.size<1||file.size>1048576)throw Error("请上传 1 MB 以内的 Logo");
 if(!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("仅支持 PNG/JPG/WebP");
 const form=new FormData();form.append("logo",file);
 const r=await fetch(API.replace(/\/$/,"")+"/api/logo",{method:"POST",body:form});
 const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok)throw Error(d.error||"Logo 上传失败");return d;
}
async function publish(e){
 e.preventDefault();$("publish").disabled=true;$("result").hidden=true;
 try{
  if(!API)throw Error("资料服务尚未配置");
  if(!tokenInfo||tokenInfo.address.toLowerCase()!==$("address").value.trim().toLowerCase()||tokenInfo.hash.toLowerCase()!==$("tx-hash").value.trim().toLowerCase())await readToken();
  const name=$("name").value.trim(),symbol=$("symbol").value.trim();
  if(name!==tokenInfo.name||symbol!==tokenInfo.symbol)throw Error("名称或符号与链上数据不一致");
  const logo=await upload($("logo").files?.[0]);status("Logo 已上传，正在发布项目元数据…");
  const payload={name,symbol,address:tokenInfo.address,creator:tokenInfo.creator,txHash:tokenInfo.hash,chainId:56,logoCid:logo.cid,description:$("description").value.trim(),website:validUrl($("website").value,"官网"),x:validUrl($("x").value,"X"),telegram:validUrl($("telegram").value,"Telegram"),discord:validUrl($("discord").value,"Discord")};
  const r=await fetch(API.replace(/\/$/,"")+"/api/metadata",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
  const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok)throw Error(d.error||"元数据发布失败");
  const result=$("result");result.replaceChildren();const profile=new URL("./token-profile.html?cid="+encodeURIComponent(d.cid),location.href).href;
  const p=document.createElement("p");p.textContent="项目资料已发布。";result.append(p);
  for(const [label,url] of [["打开 DexLaunchpad 项目主页",profile],["查看 IPFS 元数据",d.gatewayUrl],["查看 Logo",logo.gatewayUrl]]){const a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.textContent=label+" ↗";result.append(a);}
  result.hidden=false;status("项目资料发布成功。钱包和行情平台可能仍需单独提交收录申请。");
 }catch(err){status(err?.message||"发布失败",true)}finally{$("publish").disabled=false;}
}
$("read-token").addEventListener("click",async()=>{try{status("正在读取 BNB 主网…");await readToken()}catch(e){status(e.message,true)}});
$("metadata-form").addEventListener("submit",publish);

if ($("address").value && $("tx-hash").value) {
  readToken().catch(error => status(error?.message || "读取预填代币失败", true));
}
