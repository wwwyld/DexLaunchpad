import { ethers } from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";
const $=id=>document.getElementById(id);
const API=window.DEX_LAUNCHPAD_CONFIG?.metadataApiUrl||"";
const RPC="https://bsc-dataseed.bnbchain.org";
const ABI=["function name() view returns (string)","function symbol() view returns (string)"];
let tokenInfo=null;
function status(message,error=false){$("status").textContent=message;$("status").dataset.error=String(error);}
function validUrl(value,label){if(!value.trim())return "";let u;try{u=new URL(value.trim())}catch{throw Error(label+"网址无效")}if(u.protocol!=="https:"||u.username||u.password)throw Error(label+"必须使用 HTTPS");return u.toString();}
function metadataAuthorizationMessage(input){
 return [
  "DexLaunchpad Token Metadata Authorization","Version: 1","Chain ID: 56",
  "Contract: "+input.address.toLowerCase(),"Creator: "+input.creator.toLowerCase(),
  "Deployment Transaction: "+input.txHash.toLowerCase(),"Logo CID: "+input.logoCid,
  "Name: "+input.name,"Symbol: "+input.symbol,"Description: "+input.description,
  "Website: "+input.website,"X: "+input.x,"Telegram: "+input.telegram,
  "Discord: "+input.discord,"Nonce: "+input.nonce,"Issued At: "+input.issuedAt
 ].join("\n");
}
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
async function normalizeLogoFile(file){
 if(!file||file.size<1||file.size>1048576)throw Error("请上传 1 MB 以内的 Logo");
 if(!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("仅支持 PNG/JPG/WebP");
 const bitmap=await createImageBitmap(file);
 try{
  const canvas=document.createElement("canvas");canvas.width=64;canvas.height=64;
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("当前浏览器无法处理 Logo 图片");
  const scale=Math.min(64/bitmap.width,64/bitmap.height);
  const width=Math.max(1,Math.round(bitmap.width*scale)),height=Math.max(1,Math.round(bitmap.height*scale));
  ctx.clearRect(0,0,64,64);ctx.drawImage(bitmap,Math.round((64-width)/2),Math.round((64-height)/2),width,height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
  if(!blob)throw Error("Logo 图片转换失败");
  return new File([blob],"token-logo-64.png",{type:"image/png"});
 }finally{bitmap.close?.();}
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
  const wallet=window.okxwallet||window.ethereum;
  if(!wallet?.request)throw Error("未检测到 OKX 钱包，请使用部署代币的钱包连接");
  const browserProvider=new ethers.BrowserProvider(wallet);
  await browserProvider.send("eth_requestAccounts",[]);
  const signer=await browserProvider.getSigner();
  const connected=ethers.getAddress(await signer.getAddress());
  if(connected.toLowerCase()!==tokenInfo.creator.toLowerCase())throw Error("请切换到原始部署钱包："+tokenInfo.creator);
  const normalizedLogo=await normalizeLogoFile($("logo").files?.[0]);
  const logo=await upload(normalizedLogo);
  const payload={name,symbol,address:tokenInfo.address,creator:tokenInfo.creator,txHash:tokenInfo.hash,chainId:56,logoCid:logo.cid,description:$("description").value.trim(),website:validUrl($("website").value,"官网"),x:validUrl($("x").value,"X"),telegram:validUrl($("telegram").value,"Telegram"),discord:validUrl($("discord").value,"Discord")};
  status("Logo 已上传。请在钱包中签署资料授权（不消耗 Gas）…");
  const api=API.replace(/\/$/,"");
  const nr=await fetch(api+"/api/nonce",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({address:tokenInfo.address,creator:tokenInfo.creator,txHash:tokenInfo.hash})});
  const nd=await nr.json().catch(()=>({}));if(!nr.ok||!nd.ok||!nd.nonce)throw Error(nd.error||"获取钱包授权挑战失败");
  const issuedAt=Date.now(),auth={...payload,nonce:nd.nonce,issuedAt};
  const signature=await signer.signMessage(metadataAuthorizationMessage(auth));
  const r=await fetch(api+"/api/metadata",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...payload,nonce:nd.nonce,issuedAt,signature})});
  const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok||!d.gatewayUrl)throw Error(d.error||"元数据发布失败");
  const result=$("result");result.replaceChildren();const profile=new URL("./token-profile.html?cid="+encodeURIComponent(d.cid),location.href).href;
  const p=document.createElement("p");p.textContent="项目资料已发布。";result.append(p);
  for(const [label,url] of [["打开 DexLaunchpad 项目主页",profile],["查看项目资料",d.gatewayUrl],["查看 Logo",logo.gatewayUrl]]){const a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.textContent=label+" ↗";result.append(a);}
  result.hidden=false;status("项目资料发布成功。钱包和行情平台可能仍需单独提交收录申请。");
 }catch(err){status(err?.message||"发布失败",true)}finally{$("publish").disabled=false;}
}
$("read-token").addEventListener("click",async()=>{try{status("正在读取 BNB 主网…");await readToken()}catch(e){status(e.message,true)}});
$("metadata-form").addEventListener("submit",publish);
if ($("address").value && $("tx-hash").value) readToken().catch(error => status(error?.message || "读取预填代币失败", true));
