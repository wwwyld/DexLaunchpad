import { ethers } from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";
const $ = (id) => document.getElementById(id);
const MAINNET_ID = 56n, MAINNET_HEX = "0x38";
const RPC = "https://bsc-dataseed.bnbchain.org";
const UINT256_MAX = (1n << 256n) - 1n;
let wallet, provider, signer, account, artifact, githubAccessToken = null;
document.querySelector(".network").textContent = "BNB Smart Chain 主网";
function status(message, kind = "") { const n = $("status"); n.textContent = message; n.dataset.kind = kind; }
function shortAddress(a) { return a ? a.slice(0,6)+"..."+a.slice(-4) : ""; }
function addLink(parent,label,url) { const a=document.createElement("a"); a.href=url; a.target="_blank"; a.rel="noopener noreferrer"; a.textContent=label; parent.append(a); }
const GITHUB_CLIENT_ID = window.DEX_LAUNCHPAD_CONFIG?.githubClientId || "";
const GITHUB_REPOSITORY = "yuanlongdong/DexLaunchpad";
const GITHUB_BRANCH = "main";
const githubHeaders = (token) => ({
  Accept:"application/vnd.github+json",
  Authorization:"Bearer "+token,
  "X-GitHub-Api-Version":"2022-11-28"
});
async function githubApi(path, token, options={}) {
  const response=await fetch("https://api.github.com"+path,{
    ...options,
    headers:{...githubHeaders(token),...(options.headers||{})}
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.message||("GitHub API 错误 "+response.status));
  return data;
}
async function refreshGitHubStatus() {
  $("github-status").textContent=githubAccessToken ? "GitHub 已授权（当前页面会话）" : "尚未连接 GitHub";
  $("github-connect-button").textContent=githubAccessToken ? "重新连接 GitHub" : "连接 GitHub 自动发布";
}
async function connectGitHub() {
  if(!GITHUB_CLIENT_ID) throw new Error("尚未配置 GitHub App Client ID。请先按仓库 GITHUB_APP_SETUP.md 创建 GitHub App 并填写 frontend/config.js。");
  const form=new URLSearchParams({client_id:GITHUB_CLIENT_ID,scope:""});
  const deviceResponse=await fetch("https://github.com/login/device/code",{
    method:"POST",
    headers:{"Accept":"application/json","Content-Type":"application/x-www-form-urlencoded"},
    body:form.toString()
  });
  const device=await deviceResponse.json();
  if(!deviceResponse.ok||device.error) throw new Error(device.error_description||device.error||"无法启动 GitHub 授权");
  const codeWindow=window.open(device.verification_uri,"_blank","noopener");
  $("github-status").textContent="请在 GitHub 输入设备码："+device.user_code;
  status("请在新打开的 GitHub 页面输入设备码 "+device.user_code+"，授权 DexLaunchpad。","pending");
  if(!codeWindow) window.prompt("请打开 "+device.verification_uri+" 并输入此设备码：",device.user_code);
  let interval=Math.max(Number(device.interval)||5,5);
  const deadline=Date.now()+Number(device.expires_in||900)*1000;
  while(Date.now()<deadline) {
    await new Promise(resolve=>setTimeout(resolve,interval*1000));
    const poll=await fetch("https://github.com/login/oauth/access_token",{
      method:"POST",
      headers:{"Accept":"application/json","Content-Type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams({
        client_id:GITHUB_CLIENT_ID,
        device_code:device.device_code,
        grant_type:"urn:ietf:params:oauth:grant-type:device_code"
      }).toString()
    });
    const auth=await poll.json();
    if(auth.access_token) {
      githubAccessToken=auth.access_token;
      try {
        const repo=await githubApi("/repos/"+GITHUB_REPOSITORY,githubAccessToken);
        if(repo.full_name.toLowerCase()!==GITHUB_REPOSITORY.toLowerCase()) throw new Error("GitHub 仓库身份不匹配");
      } catch(error) {
        githubAccessToken=null;
        throw new Error("授权成功但无法访问目标仓库。请确认 GitHub App 已安装到 "+GITHUB_REPOSITORY+"，且 Contents 权限为 Read and write。"+error.message);
      }
      $("github-status").textContent="已授权 GitHub："+GITHUB_REPOSITORY;
      $("github-connect-button").textContent="重新连接 GitHub";
      status("GitHub 授权成功。发币成功后将直接提交 Logo 和项目资料。","success");
      return;
    }
    if(auth.error==="authorization_pending") continue;
    if(auth.error==="slow_down") { interval+=5; continue; }
    throw new Error(auth.error_description||auth.error||"GitHub 授权失败");
  }
  throw new Error("设备码已过期，请重新连接 GitHub");
}
async function putGitHubFile(path, contentBase64, message) {
  let sha;
  try { sha=(await githubApi("/repos/"+GITHUB_REPOSITORY+"/contents/"+path+"?ref="+encodeURIComponent(GITHUB_BRANCH),githubAccessToken)).sha; }
  catch(error) { if(!String(error.message).includes("Not Found")) throw error; }
  const body={message,content:contentBase64,branch:GITHUB_BRANCH};
  if(sha) body.sha=sha;
  return githubApi("/repos/"+GITHUB_REPOSITORY+"/contents/"+path,githubAccessToken,{
    method:"PUT",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify(body)
  });
}
async function publishMetadata(address,metadata,logoFile) {
  if(!githubAccessToken) throw new Error("请先连接 GitHub 自动发布");
  const bytes=new Uint8Array(await logoFile.arrayBuffer());
  let binary="";
  for(let i=0;i<bytes.length;i+=0x8000) binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
  const base64=btoa(binary);
  const logoUrl="https://yuanlongdong.github.io/DexLaunchpad/tokens/56/"+address.toLowerCase()+"/token-logo-64.png";
  metadata.image=logoUrl; metadata.logoURI=logoUrl;
  const folder="frontend/tokens/56/"+address.toLowerCase()+"/";
  const logoResult=await putGitHubFile(folder+"token-logo-64.png",base64,"Publish token logo "+address);
  const metadataBytes=new TextEncoder().encode(JSON.stringify(metadata,null,2)+"\\n");
  let metadataBinary="";
  for(let i=0;i<metadataBytes.length;i+=0x8000) metadataBinary+=String.fromCharCode(...metadataBytes.subarray(i,i+0x8000));
  const metadataResult=await putGitHubFile(folder+"token-metadata.json",btoa(metadataBinary),"Publish token metadata "+address);
  return {commit:metadataResult.commit.sha,logoCommit:logoResult.commit.sha,logoUrl};
}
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
function addDownload(parent,label,blob,filename) {
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url; a.download=filename; a.textContent=label;
  a.addEventListener("click",()=>setTimeout(()=>URL.revokeObjectURL(url),60000),{once:true});
  parent.append(a);
}
function buildMetadata(v,address,txHash,creator) {
  const website=validateProjectUrl($("project-website").value,"官网");
  const x=validateProjectUrl($("project-x").value,"X 链接");
  const telegram=validateProjectUrl($("project-telegram").value,"Telegram 链接");
  const discord=validateProjectUrl($("project-discord").value,"Discord");
  const publicLogoUrl="https://yuanlongdong.github.io/DexLaunchpad/tokens/56/"+address.toLowerCase()+"/token-logo-64.png";
  return {
    name:v.name,
    symbol:v.symbol,
    description:v.description,
    image:publicLogoUrl,
    logoURI:publicLogoUrl,
    external_url:website,
    website,
    socials:{x,telegram,discord},
    chainId:56,
    address,
    creator,
    deploymentTx:txHash
  };
}
async function deploy(event) {
  event.preventDefault();
  $("create-button").disabled=true;
  $("result").hidden=true;
  let deployedAddress="";
  try {
    if(!signer) await connectWallet();
    await ensureMainnet();

    // Validate token and project fields locally. Metadata hosting must never block on-chain deployment.
    const v=validate();
    const normalizedLogo=await normalizeLogoFile($("token-logo").files?.[0]);
    validateProjectUrl($("project-discord").value,"Discord");
    $("logo-preview-status").textContent="Logo 已处理为 64×64 PNG；部署成功后可下载资料包。";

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
      const metadata=buildMetadata(v,address,tx.hash,account);
      const metadataBlob=new Blob([JSON.stringify(metadata,null,2)+"\n"],{type:"application/json;charset=utf-8"});
      const logoBlob=new Blob([normalizedLogo],{type:"image/png"});
      let published=null;
      try { published=await publishMetadata(address,metadata,normalizedLogo); }
      catch(publishError) {
        const warning=document.createElement("p");
        warning.textContent="自动发布未完成："+(publishError?.message||"未知错误")+"。资料文件仍可下载，稍后可重新授权并发布。";
        result.append(warning);
      }
      const message=document.createElement("p");
      message.textContent=published
        ? "项目资料已自动提交到 DexLaunchpad GitHub 仓库。GitHub Pages 更新需要等待发布流程完成。"
        : "项目资料已整理完成。下载下面两个文件，手动上传到仓库 frontend/tokens/56/"+address.toLowerCase()+"/ 目录即可；自动发布需要先部署 Vercel 服务并连接 GitHub。";
      result.append(message);
      addDownload(result,"下载代币资料 JSON",metadataBlob,"token-metadata.json");
      result.append(document.createTextNode(" · "));
      addDownload(result,"下载 64×64 Logo",logoBlob,"token-logo-64.png");
      const note=document.createElement("p");
      note.textContent=published
        ? "GitHub 提交："+published.commit+"。Logo 地址："+published.logoUrl+"。公开页面可访问时间取决于 GitHub Pages 发布。平台收录仍需各平台独立索引。"
        : "目标公开 Logo 地址："+ "https://yuanlongdong.github.io/DexLaunchpad/tokens/56/"+address.toLowerCase()+"/token-logo-64.png。部署成功不代表资料已公开或已被 OKX 等平台收录。";
      result.append(note);
      status(published ? "代币部署成功；项目资料已提交 GitHub，等待 Pages 发布。" : "代币部署成功；资料包已生成，尚未自动公开托管。","success");
    } catch(metadataError) {
      const warning=document.createElement("p");
      warning.textContent="代币已部署，但资料包生成失败："+(metadataError?.message||"未知错误")+"。合约地址和交易哈希已保留。";
      result.append(warning);
      status("代币已部署；资料包生成失败。","error");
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
$("github-connect-button").addEventListener("click",async()=>{ $("github-connect-button").disabled=true; try { await connectGitHub(); } catch(e) { $("github-status").textContent=e.message; status(e.message,"error"); } finally { $("github-connect-button").disabled=false; }});
$("create-form").addEventListener("submit",deploy);
refreshGitHubStatus();
try { wallet=getWallet(); wallet.on?.("accountsChanged",()=>location.reload()); wallet.on?.("chainChanged",()=>location.reload()); } catch {}
$("creation-fee").textContent="0 BNB（直接部署，无 Factory 服务费）";
$("create-button").disabled=true; $("create-button").textContent="连接钱包后直接部署";
status("填写代币和项目资料后即可直接部署；无需配置 Cloudflare。资料文件会在部署成功后生成下载。");
