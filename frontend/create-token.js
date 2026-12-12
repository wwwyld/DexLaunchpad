import { ethers } from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";
const $ = (id) => document.getElementById(id);
const MAINNET_ID = 56n, MAINNET_HEX = "0x38";
const RPC = "https://bsc-dataseed.bnbchain.org";
const UINT256_MAX = (1n << 256n) - 1n;
const METADATA_API = window.DEX_LAUNCHPAD_CONFIG?.metadataApiUrl || "";
let wallet, provider, signer, account, artifact;
document.querySelector(".network").textContent = "BNB Smart Chain 主网";
function status(message, kind = "") { const n = $("status"); n.textContent = message; n.dataset.kind = kind; }
function shortAddress(a) { return a ? a.slice(0,6)+"..."+a.slice(-4) : ""; }
function addLink(parent,label,url) { const a=document.createElement("a"); a.href=url; a.target="_blank"; a.rel="noopener noreferrer"; a.textContent=label; parent.append(a); }
function getWallet() { const p=window.okxwallet||window.ethereum; if(!p?.request) throw new Error("未检测到 OKX 钱包，请从 OKX App Web3 钱包的 DApp 浏览器打开"); return p; }
async function ensureMainnet() {
  let id=await wallet.request({method:"eth_chainId"});
  if(String(id).toLowerCase()!==MAINNET_HEX) {
    try { await wallet.request({method:"wallet_switchEthereumChain",params:[{chainId:MAINNET_HEX}]}); }
    catch(e) {
      if(e.code!==4902) throw e;
      await wallet.request({method:"wallet_addEthereumChain",params:[{chainId:MAINNET_HEX,chainName:"BNB Smart Chain Mainnet",nativeCurrency:{name:"BNB",symbol:"BNB",decimals:18},rpcUrls:[RPC],blockExplorerUrls:["https://bscscan.com"]}]});
    }
  }
  id=await wallet.request({method:"eth_chainId"});
  if(String(id).toLowerCase()!==MAINNET_HEX || (await provider.getNetwork()).chainId!==MAINNET_ID) throw new Error("钱包网络不是 BNB 主网 Chain ID 56，已阻止部署");
}
async function readMainnetBalance(address) {
  const rpc=new ethers.JsonRpcProvider(RPC);
  if((await rpc.getNetwork()).chainId!==MAINNET_ID) throw new Error("余额 RPC 网络校验失败");
  return rpc.getBalance(address);
}
async function loadArtifact() {
  if(artifact) return artifact;
  const r=await fetch("./LaunchToken.json?v=direct-token-v1",{cache:"no-store"});
  if(!r.ok) throw new Error("LaunchToken 编译产物尚未发布，请稍后刷新");
  const a=await r.json();
  if(!Array.isArray(a.abi)||typeof a.bytecode?.object!=="string"||!a.bytecode.object.startsWith("0x")) throw new Error("LaunchToken 编译产物无效");
  artifact=a; return a;
}
function validate() {
  const name=$("token-name").value.trim(), symbol=$("token-symbol").value.trim(), raw=$("token-supply").value.trim(), decimals=Number($("token-decimals").value);
  if(!name||name.length>64||!symbol||symbol.length>16) throw new Error("请检查代币名称和符号长度");
  if(!/^[1-9][0-9]*$/.test(raw)) throw new Error("发行总量必须为正整数");
  if(!Number.isInteger(decimals)||decimals<0||decimals>18) throw new Error("小数位数必须为 0–18");
  const supply=BigInt(raw);
  if(supply*10n**BigInt(decimals)>UINT256_MAX) throw new Error("发行总量超过 uint256 上限");
  const description=$("project-description").value.trim();
  if(!description || description.length>500) throw new Error("请填写项目简介（最多 500 字）");
  const website=validateProjectUrl($("project-website").value,"官网");
  const x=validateProjectUrl($("project-x").value,"X 链接");
  const telegram=validateProjectUrl($("project-telegram").value,"Telegram 链接");
  if(!website||!x||!telegram) throw new Error("请填写官网、X 和 Telegram 链接");
  return {name,symbol,supply,decimals,description,website,x,telegram};
}
async function connectWallet() {
  wallet=getWallet(); await wallet.request({method:"eth_requestAccounts"});
  provider=new ethers.BrowserProvider(wallet); await ensureMainnet();
  signer=await provider.getSigner(); account=ethers.getAddress(await signer.getAddress());
  window.DEX_LAUNCHPAD_WALLET={provider,signer,account};
  $("wallet-status").textContent="已连接："+shortAddress(account);
  $("connect-button").textContent="钱包已连接";
  $("create-button").disabled=false; $("create-button").textContent="直接部署代币";
  status("已连接 BNB 主网。当前钱包可以直接部署自定义代币。","success");
}
function validateProjectUrl(value, label) {
  const raw=value.trim(); if(!raw) return "";
  let u; try { u=new URL(raw); } catch { throw new Error(label+"必须是有效网址"); }
  if(u.protocol!=="https:" || u.username || u.password) throw new Error(label+"必须使用 HTTPS");
  return u.toString();
}
function validateLogoFile(file) {
  if(!file) throw new Error("请先上传代币 Logo");
  if(file.size<1 || file.size>1024*1024) throw new Error("Logo 必须小于或等于 1 MB");
  if(!["image/png","image/jpeg","image/webp"].includes(file.type)) throw new Error("Logo 仅支持 PNG、JPG、WebP");
}
async function normalizeLogoFile(file) {
  validateLogoFile(file);
  const bitmap=await createImageBitmap(file);
  try {
    const canvas=document.createElement("canvas"); canvas.width=64; canvas.height=64;
    const ctx=canvas.getContext("2d");
    if(!ctx) throw new Error("当前浏览器无法处理 Logo 图片");
    const scale=Math.min(64/bitmap.width,64/bitmap.height);
    const width=Math.max(1,Math.round(bitmap.width*scale));
    const height=Math.max(1,Math.round(bitmap.height*scale));
    ctx.clearRect(0,0,64,64);
    ctx.drawImage(bitmap,Math.round((64-width)/2),Math.round((64-height)/2),width,height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
    if(!blob) throw new Error("Logo 图片转换失败");
    return new File([blob],"token-logo-64.png",{type:"image/png"});
  } finally { bitmap.close?.(); }
}
async function uploadLogo(file) {
  if(!METADATA_API || !/^https:\/\//.test(METADATA_API)) throw new Error("项目资料服务尚未配置，请先配置 Cloudflare Worker 地址。");
  validateLogoFile(file);
  const form=new FormData(); form.append("logo",file);
  const r=await fetch(METADATA_API.replace(/\/$/,"")+"/api/logo",{method:"POST",body:form});
  const data=await r.json().catch(()=>({}));
  if(!r.ok || !data.ok || !data.cid) throw new Error(data.error||"Logo 上传失败");
  return data;
}
function metadataAuthorizationMessage(input) {
  return [
    "DexLaunchpad Token Metadata Authorization",
    "Version: 1",
    "Chain ID: 56",
    "Contract: " + input.address.toLowerCase(),
    "Creator: " + input.creator.toLowerCase(),
    "Deployment Transaction: " + input.txHash.toLowerCase(),
    "Logo CID: " + input.logoCid,
    "Name: " + input.name,
    "Symbol: " + input.symbol,
    "Description: " + input.description,
    "Website: " + input.website,
    "X: " + input.x,
    "Telegram: " + input.telegram,
    "Discord: " + input.discord,
    "Nonce: " + input.nonce,
    "Issued At: " + input.issuedAt
  ].join("\n");
}
async function publishMetadata(v,address,logo,txHash,creator) {
  const payload={
    name:v.name,symbol:v.symbol,description:v.description,
    address,creator,txHash,chainId:56,logoCid:logo.cid,
    website:validateProjectUrl($("project-website").value,"官网"),
    x:validateProjectUrl($("project-x").value,"X 链接"),
    telegram:validateProjectUrl($("project-telegram").value,"Telegram 链接"),
    discord:validateProjectUrl($("project-discord").value,"Discord 链接")
  };
  const api=METADATA_API.replace(/\/$/,"");
  status("请在钱包中签署代币资料授权（不消耗 Gas）…","pending");
  const nonceResponse=await fetch(api+"/api/nonce",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({address,creator,txHash})
  });
  const nonceData=await nonceResponse.json().catch(()=>({}));
  if(!nonceResponse.ok||!nonceData.ok||!nonceData.nonce) throw new Error(nonceData.error||"获取钱包授权挑战失败");
  const issuedAt=Date.now();
  const auth={...payload,nonce:nonceData.nonce,issuedAt};
  const signature=await signer.signMessage(metadataAuthorizationMessage(auth));
  const r=await fetch(api+"/api/metadata",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({...payload,nonce:auth.nonce,issuedAt,signature})
  });
  const data=await r.json().catch(()=>({}));
  if(!r.ok||!data.ok||!data.gatewayUrl) throw new Error(data.error||"项目资料发布失败");
  return data;
}
async function deploy(event) {
  event.preventDefault();
  $("create-button").disabled=true;
  $("result").hidden=true;
  let deployedAddress="";
  try {
    if(!signer) await connectWallet();
    await ensureMainnet();

    // Validate every required field and the metadata service before any on-chain action.
    const v=validate();
    const normalizedLogo=await normalizeLogoFile($("token-logo").files?.[0]);
    validateProjectUrl($("project-discord").value,"Discord");
    if(!METADATA_API || !/^https:\/\//.test(METADATA_API)) {
      throw new Error("项目资料服务尚未配置，暂不能发币。请先完成 Cloudflare Worker 部署。");
    }
    const api=METADATA_API.replace(/\/$/,"");
    const healthResponse=await fetch(api+"/health",{cache:"no-store"});
    const health=await healthResponse.json().catch(()=>({}));
    if(!healthResponse.ok || !health.ok || !health.storageReady || !health.authorizationReady) {
      throw new Error("项目资料服务、R2 存储或授权存储未就绪，已阻止部署。");
    }

    const a=await loadArtifact();
    status("正在检查部署 Gas…","pending");
    const factory=new ethers.ContractFactory(a.abi,a.bytecode.object,signer);
    const request=await factory.getDeployTransaction(v.name,v.symbol,v.supply,v.decimals,account);
    const estimate=await provider.estimateGas({...request,from:account});
    const gasLimit=estimate*125n/100n;
    const fee=await provider.getFeeData();
    const price=fee.gasPrice??fee.maxFeePerGas;
    if(price==null) throw new Error("无法读取主网 Gas 价格");
    const required=gasLimit*price;
    const [walletBalance,mainBalance]=await Promise.all([provider.getBalance(account),readMainnetBalance(account)]);
    $("wallet-status").textContent="已连接："+shortAddress(account)+" · BSC 主网 "+ethers.formatEther(mainBalance)+" BNB";
    if(walletBalance!==mainBalance) status("钱包 RPC 与主网独立 RPC 余额不一致，按主网独立 RPC 核验值计算。","pending");
    if(mainBalance<required) throw new Error("BNB 主网余额不足：预估 Gas "+ethers.formatEther(required)+" BNB，当前 "+ethers.formatEther(mainBalance)+" BNB");

    status("正在上传 Logo 到项目资料库…","pending");
    const uploadedLogo=await uploadLogo(normalizedLogo);
    $("logo-preview-status").textContent="Logo 已上传："+uploadedLogo.cid;

    status("部署交易已准备，请在 OKX 弹窗核对网络、合约创建和 Gas 后确认。","pending");
    const tx=await signer.sendTransaction({...request,gasLimit});
    status("交易已提交，等待 BNB 主网确认…","pending");
    const receipt=await tx.wait();
    if(!receipt||receipt.status!==1||!receipt.contractAddress) throw new Error("部署交易失败或回执缺少合约地址");
    const address=ethers.getAddress(receipt.contractAddress);
    deployedAddress=address;
    const code=await provider.getCode(address);
    if(!code||code==="0x") throw new Error("合约已部署，但链上没有读取到合约代码");
    const token=new ethers.Contract(address,a.abi,provider);
    const [name,symbol,decimals,total]=await Promise.all([token.name(),token.symbol(),token.decimals(),token.totalSupply()]);
    const expected=v.supply*10n**BigInt(v.decimals);
    if(name!==v.name||symbol!==v.symbol||BigInt(decimals)!==BigInt(v.decimals)||total!==expected) {
      throw new Error("合约已部署，但链上参数核验不一致；请保留交易哈希："+tx.hash);
    }

    const result=$("result");
    result.replaceChildren();
    const heading=document.createElement("strong");
    heading.textContent="代币部署成功，链上参数核验通过";
    const contract=document.createElement("p");
    contract.textContent="合约地址："+address;
    const transaction=document.createElement("p");
    transaction.textContent="交易哈希："+tx.hash;
    result.append(heading,contract,transaction);
    addLink(result,"查看合约 ↗","https://bscscan.com/address/"+address);
    result.append(document.createTextNode(" · "));
    addLink(result,"查看交易 ↗","https://bscscan.com/tx/"+tx.hash);
    result.append(document.createElement("br"));

    try {
      status("代币已部署，正在签署并发布 Logo、简介和官网资料…","pending");
      const metadata=await publishMetadata(v,address,uploadedLogo,tx.hash,account);
      const profileUrl=new URL("./token-profile.html?cid="+encodeURIComponent(metadata.cid),window.location.href).href;
      const message=document.createElement("p");
      message.textContent="Logo、简介、官网、X 和 Telegram 已成功发布到项目资料库：";
      result.append(message);
      addLink(result,"打开项目主页 ↗",profileUrl);
      result.append(document.createTextNode(" · "));
      addLink(result,"查看项目 JSON ↗",metadata.gatewayUrl);
      result.append(document.createTextNode(" · "));
      addLink(result,"查看 Logo ↗",uploadedLogo.gatewayUrl);
      status("发币成功：链上代币已部署，Logo 和全部项目资料已发布。钱包平台收录仍需独立审核。","success");
    } catch(metadataError) {
      const warning=document.createElement("p");
      warning.textContent="代币已部署，但项目资料发布失败："+(metadataError?.message||"未知错误")+"。合约地址和交易哈希已保留，可到“完善已有代币资料”页面重试。";
      result.append(warning);
      status("代币已部署；项目资料发布失败，请使用补录页面重试。","error");
    }
    result.hidden=false;
  } catch(e) {
    const message=e?.shortMessage||e?.message||"部署失败";
    status(deployedAddress ? message+"；已部署合约："+deployedAddress : message,"error");
  } finally {
    $("create-button").disabled=!signer;
  }
}
$("connect-button").addEventListener("click",async()=>{try{await connectWallet();}catch(e){status(e?.shortMessage||e?.message||"连接失败","error");}});
$("create-form").addEventListener("submit",deploy);
try { wallet=getWallet(); wallet.on?.("accountsChanged",()=>location.reload()); wallet.on?.("chainChanged",()=>location.reload()); } catch {}
$("creation-fee").textContent="0 BNB（直接部署，无 Factory 服务费）";
$("create-button").disabled=true; $("create-button").textContent="连接钱包后直接部署";
status(METADATA_API ? "本页面直接部署 LaunchToken，并在部署后发布项目资料。请连接 OKX 钱包。" : "项目资料服务尚未配置。请先完成 Cloudflare Worker 部署并设置 metadataApiUrl。");
