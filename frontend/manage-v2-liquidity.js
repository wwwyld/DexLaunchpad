import { ethers } from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";

const ROUTER_ADDRESS = "0x10ED43C718714eb63d5aA57B78B54704E256024E";
const FACTORY_ADDRESS = "0xcA143Ce32Fe78f1f7019d7d551a6402fC5350c73";
const WBNB_ADDRESS = "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c";
const SLIPPAGE_BPS = 50;
const GAS_RESERVE = ethers.parseEther("0.0005");
const $ = id => document.getElementById(id);
const TOKEN_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function balanceOf(address) view returns (uint256)"
];
const FACTORY_ABI = ["function getPair(address,address) view returns (address)"];
const PAIR_ABI = [
  "function token0() view returns (address)",
  "function token1() view returns (address)",
  "function getReserves() view returns (uint112,uint112,uint32)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address,address) view returns (uint256)",
  "function approve(address,uint256) returns (bool)"
];
const ROUTER_ABI = [
  "function factory() view returns (address)",
  "function WETH() view returns (address)",
  "function removeLiquidityETH(address,uint256,uint256,uint256,address,uint256) returns (uint256,uint256)"
];
let provider, signer, account, position;
let withdrawing = false;

function formatDisplayAmount(rawAmount, decimals) {
  const amount = BigInt(rawAmount);
  const precision = BigInt(decimals);
  if (precision < 0n || precision > 36n) throw new Error("代币精度超出显示范围");
  const unit = 10n ** precision;
  const hundredths = (amount * 100n + unit / 2n) / unit;
  const whole = (hundredths / 100n).toLocaleString("en-US");
  const fraction = (hundredths % 100n).toString().padStart(2, "0").replace(/0+$/, "");
  return fraction ? whole + "." + fraction : whole;
}

function status(message, kind = "") {
  $("status").textContent = message;
  $("status").dataset.kind = kind;
}
function validAddress(value, label) {
  if (!ethers.isAddress(value) || value === ethers.ZeroAddress) throw new Error(label + " 地址无效");
  return ethers.getAddress(value);
}
async function connect() {
  if (!window.ethereum) throw new Error("请在 OKX Web3 钱包或兼容钱包内置浏览器打开");
  await window.ethereum.request({ method: "eth_requestAccounts" });
  provider = new ethers.BrowserProvider(window.ethereum);
  signer = await provider.getSigner();
  account = ethers.getAddress(await signer.getAddress());
  $("wallet-status").textContent = "已连接：" + account.slice(0,6) + "…" + account.slice(-4);
  $("load-button").disabled = false;
}
async function ensureBsc() {
  const network = await provider.getNetwork();
  if (network.chainId !== 56n) throw new Error("请切换到 BNB Smart Chain 主网（Chain ID 56）");
}
async function readPosition() {
  if (!signer) await connect();
  await ensureBsc();
  const tokenAddress = validAddress($("token-address").value.trim(), "代币合约");
  if (tokenAddress.toLowerCase() === WBNB_ADDRESS.toLowerCase()) throw new Error("不能把 WBNB 本身作为项目代币");
  const [tokenCode, routerCode, factoryCode] = await Promise.all([
    provider.getCode(tokenAddress), provider.getCode(ROUTER_ADDRESS), provider.getCode(FACTORY_ADDRESS)
  ]);
  if ([tokenCode,routerCode,factoryCode].some(code => code === "0x")) throw new Error("代币或 PancakeSwap V2 合约代码不存在");
  const token = new ethers.Contract(tokenAddress, TOKEN_ABI, provider);
  const factory = new ethers.Contract(FACTORY_ADDRESS, FACTORY_ABI, provider);
  const router = new ethers.Contract(ROUTER_ADDRESS, ROUTER_ABI, provider);
  const [name,symbol,decimals,pairAddress,routerFactory,routerWbnb] = await Promise.all([
    token.name(),token.symbol(),token.decimals(),factory.getPair(tokenAddress,WBNB_ADDRESS),router.factory(),router.WETH()
  ]);
  if (Number(decimals) > 36) throw new Error("暂不支持超过 36 位小数的代币");
  if (ethers.getAddress(routerFactory) !== FACTORY_ADDRESS || ethers.getAddress(routerWbnb) !== WBNB_ADDRESS) {
    throw new Error("Router 的 Factory/WBNB 与 PancakeSwap V2 配置不一致");
  }
  if (pairAddress === ethers.ZeroAddress) throw new Error("该代币尚未创建 Token/WBNB 交易对，没有可管理的 V2 LP");
  if ((await provider.getCode(pairAddress)) === "0x") throw new Error("Pair 合约地址没有代码");
  const pair = new ethers.Contract(pairAddress,PAIR_ABI,provider);
  const [token0,token1,reserves,totalSupply,lpBalance,lpAllowance] = await Promise.all([
    pair.token0(),pair.token1(),pair.getReserves(),pair.totalSupply(),pair.balanceOf(account),pair.allowance(account,ROUTER_ADDRESS)
  ]);
  const a=ethers.getAddress(token0), b=ethers.getAddress(token1);
  if (!([a,b].includes(tokenAddress) && [a,b].includes(WBNB_ADDRESS))) throw new Error("Pair 资产与目标代币/WBNB 不匹配");
  const tokenIs0=a===tokenAddress;
  const reserveToken=tokenIs0?reserves[0]:reserves[1];
  const reserveWbnb=tokenIs0?reserves[1]:reserves[0];
  if (totalSupply===0n || reserveToken===0n || reserveWbnb===0n) throw new Error("Pair 储备或 LP 总供应量为零");
  if (lpBalance===0n) throw new Error("当前钱包没有该交易对的 LP 代币");
  const decimalsN=Number(decimals);
  const amountToken=lpBalance*reserveToken/totalSupply;
  const amountBnb=lpBalance*reserveWbnb/totalSupply;
  position={tokenAddress,pairAddress,name,symbol,decimals:decimalsN,lpBalance,totalSupply,reserveToken,reserveWbnb,amountToken,amountBnb,lpAllowance};
  $("token-metadata").textContent="已识别："+name+"（"+symbol+"） · Pair "+pairAddress;
  renderPosition();
  return position;
}
function renderPosition() {
  if (!position) return;
  const p=position;
  $("position-details").replaceChildren();
  const lines=[
    ["项目代币",p.name+"（"+p.symbol+"）"],
    ["V2 Pair",p.pairAddress],
    ["钱包 LP 余额",formatDisplayAmount(p.lpBalance,18)],
    ["LP 总供应量",formatDisplayAmount(p.totalSupply,18)],
    ["当前份额",(p.lpBalance*10000n/p.totalSupply/100n).toString()+"."+((p.lpBalance*10000n/p.totalSupply)%100n).toString().padStart(2,"0")+"%"],
    ["按当前储备可赎回",formatDisplayAmount(p.amountToken,p.decimals)+" "+p.symbol+" + "+ethers.formatEther(p.amountBnb)+" BNB"],
    ["LP Router 授权",formatDisplayAmount(p.lpAllowance,18)+" LP"]
  ];
  for(const [label,value] of lines){
    const row=document.createElement("p"),strong=document.createElement("strong");
    strong.textContent=label+"："; row.append(strong,document.createTextNode(value)); $("position-details").append(row);
  }
  $("position-details").hidden=false;
  $("withdraw-button").disabled=withdrawing;
  updatePreview();
}
function updatePreview() {
  if(!position) return;
  const percent=Number($("withdraw-percent").value);
  if(!Number.isInteger(percent)||percent<1||percent>100){$("withdraw-preview").textContent="比例无效";return;}
  const lp=position.lpBalance*BigInt(percent)/100n;
  const token=lp*position.reserveToken/position.totalSupply;
  const bnb=lp*position.reserveWbnb/position.totalSupply;
  $("withdraw-preview").textContent=formatDisplayAmount(token,position.decimals)+" "+position.symbol+" + "+ethers.formatEther(bnb)+" BNB";
}
async function withdraw() {
  if (withdrawing) return;
  withdrawing = true;
  $("withdraw-button").disabled=true;
  $("load-button").disabled=true;
  $("token-address").disabled=true;
  $("withdraw-percent").disabled=true;
  try {
    if(!signer) await connect();
    await ensureBsc();
    let fresh=await readPosition();
    const selectedTokenAddress=fresh.tokenAddress;
    const percent=Number($("withdraw-percent").value);
    if(!Number.isInteger(percent)||percent<1||percent>100) throw new Error("撤出比例必须在 1% 到 100% 之间");
    const lpAmount=fresh.lpBalance*BigInt(percent)/100n;
    if(lpAmount<=0n) throw new Error("本次撤出的 LP 数量为零，请提高撤出比例");
    let minToken=lpAmount*fresh.reserveToken/fresh.totalSupply*BigInt(10000-SLIPPAGE_BPS)/10000n;
    let minBnb=lpAmount*fresh.reserveWbnb/fresh.totalSupply*BigInt(10000-SLIPPAGE_BPS)/10000n;
    if(minToken<=0n||minBnb<=0n) throw new Error("预计收回金额过小，无法建立有效滑点保护");
    const pair=new ethers.Contract(fresh.pairAddress,PAIR_ABI,signer);
    const router=new ethers.Contract(ROUTER_ADDRESS,ROUTER_ABI,signer);
    let allowance=await pair.allowance(account,ROUTER_ADDRESS);
    const feeData=await provider.getFeeData();
    let gasPrice=feeData.maxFeePerGas??feeData.gasPrice;
    if(gasPrice===null) throw new Error("无法读取 Gas 价格");
    let approveGas=0n;
    if(allowance<lpAmount) approveGas=await pair.approve.estimateGas(ROUTER_ADDRESS,lpAmount);
    const balance=await provider.getBalance(account);
    if(balance<approveGas*gasPrice*120n/100n+GAS_RESERVE) throw new Error("BNB 不足以支付 LP 授权 Gas 并保留安全余额");
    if(allowance<lpAmount){
      status("请在钱包确认 LP 代币授权。该授权只允许 Router 使用指定数量 LP。","pending");
      const approveTx=await pair.approve(ROUTER_ADDRESS,lpAmount);
      const approveReceipt=await approveTx.wait();
      if(!approveReceipt||approveReceipt.status!==1) throw new Error("LP 授权交易失败");
    }

    // Always revalidate immediately before withdrawal, including when an old
    // allowance already exists and no approval dialog was needed.
    if(validAddress($("token-address").value.trim(),"代币合约")!==selectedTokenAddress) {
      throw new Error("撤出期间代币地址发生变化，请重新读取 LP 后再撤出");
    }
    const [activeNetwork,activeAccount]=await Promise.all([
      provider.getNetwork(),signer.getAddress()
    ]);
    if(activeNetwork.chainId!==56n) throw new Error("撤出期间钱包网络发生变化，请切回 BNB Smart Chain 主网");
    if(ethers.getAddress(activeAccount)!==account) throw new Error("撤出期间钱包账户发生变化，请重新连接钱包并读取 LP");
    const originalPairAddress=fresh.pairAddress;
    fresh=await readPosition();
    if(fresh.tokenAddress!==selectedTokenAddress||fresh.pairAddress!==originalPairAddress) {
      throw new Error("撤出期间交易对目标发生变化，请重新读取 LP 后再试");
    }
    if(fresh.lpBalance<lpAmount) throw new Error("撤出期间 LP 余额发生变化，请重新读取后再撤出");
    allowance=await pair.allowance(account,ROUTER_ADDRESS);
    if(allowance<lpAmount) throw new Error("LP 授权额度不足，请重新读取并授权");
    minToken=lpAmount*fresh.reserveToken/fresh.totalSupply*BigInt(10000-SLIPPAGE_BPS)/10000n;
    minBnb=lpAmount*fresh.reserveWbnb/fresh.totalSupply*BigInt(10000-SLIPPAGE_BPS)/10000n;
    if(minToken<=0n||minBnb<=0n) throw new Error("刷新后预计收回金额过小，无法建立有效滑点保护");

    const deadline=Math.floor(Date.now()/1000)+10*60;
    const gas=await router.removeLiquidityETH.estimateGas(
      fresh.tokenAddress,lpAmount,minToken,minBnb,account,deadline
    );
    const [latestBalance,latestFee]=await Promise.all([provider.getBalance(account),provider.getFeeData()]);
    gasPrice=latestFee.maxFeePerGas??latestFee.gasPrice;
    if(gasPrice===null||latestBalance<gas*gasPrice*120n/100n+GAS_RESERVE) {
      throw new Error("LP 授权已完成，但剩余 BNB 不足以安全提交撤出交易。不要重复授权。");
    }
    if(!window.confirm("确认撤出 "+percent+"% 流动性？LP 将被销毁，Token 和 BNB 返回当前钱包。")) return;

    // The confirmation dialog is another user-controlled pause. Revalidate
    // wallet, network, selected Pair, LP balance, reserves and allowance again
    // after it closes, immediately before preparing the withdrawal transaction.
    if(validAddress($("token-address").value.trim(),"代币合约")!==selectedTokenAddress) {
      throw new Error("最终确认期间代币地址发生变化，请重新读取 LP 后再撤出");
    }
    const [postConfirmNetwork,postConfirmAccount,activeChainHex,activeAccounts]=await Promise.all([
      provider.getNetwork(),signer.getAddress(),
      window.ethereum.request({method:"eth_chainId"}),
      window.ethereum.request({method:"eth_accounts"})
    ]);
    if(postConfirmNetwork.chainId!==56n||String(activeChainHex).toLowerCase()!=="0x38") {
      throw new Error("最终确认期间钱包网络发生变化，请切回 BNB Smart Chain 主网");
    }
    if(ethers.getAddress(postConfirmAccount)!==account||
       !Array.isArray(activeAccounts)||!activeAccounts[0]||
       ethers.getAddress(activeAccounts[0])!==account) {
      throw new Error("最终确认期间钱包账户发生变化，请重新连接钱包并读取 LP");
    }
    fresh=await readPosition();
    if(fresh.tokenAddress!==selectedTokenAddress||fresh.pairAddress!==originalPairAddress) {
      throw new Error("最终确认期间交易对发生变化，请重新读取 LP 后再试");
    }
    if(fresh.lpBalance<lpAmount) {
      throw new Error("最终确认期间 LP 余额发生变化，请重新读取后再撤出");
    }
    const finalPairReader=new ethers.Contract(fresh.pairAddress,PAIR_ABI,provider);
    const finalAllowance=await finalPairReader.allowance(account,ROUTER_ADDRESS);
    if(finalAllowance<lpAmount) {
      throw new Error("最终确认后 LP 授权额度不足，请重新授权");
    }
    minToken=lpAmount*fresh.reserveToken/fresh.totalSupply*BigInt(10000-SLIPPAGE_BPS)/10000n;
    minBnb=lpAmount*fresh.reserveWbnb/fresh.totalSupply*BigInt(10000-SLIPPAGE_BPS)/10000n;
    if(minToken<=0n||minBnb<=0n) {
      throw new Error("最终确认后预计收回金额过小，无法建立有效滑点保护");
    }
    const finalRouter=new ethers.Contract(ROUTER_ADDRESS,ROUTER_ABI,signer);
    const finalDeadline=Math.floor(Date.now()/1000)+10*60;
    const finalGas=await finalRouter.removeLiquidityETH.estimateGas(
      fresh.tokenAddress,lpAmount,minToken,minBnb,account,finalDeadline
    );
    const [finalBalance,finalFeeData]=await Promise.all([
      provider.getBalance(account),provider.getFeeData()
    ]);
    const finalGasPrice=finalFeeData.maxFeePerGas??finalFeeData.gasPrice;
    if(finalGasPrice===null||finalBalance<finalGas*finalGasPrice*120n/100n+GAS_RESERVE) {
      throw new Error("最终确认后 BNB 余额不足以安全提交撤出交易");
    }
    const tokenReader=new ethers.Contract(fresh.tokenAddress,TOKEN_ABI,provider);
    const [tokenBalanceBefore,bnbBalanceBefore]=await Promise.all([
      tokenReader.balanceOf(account),provider.getBalance(account)
    ]);
    status("请在钱包确认撤出交易。","pending");
    const tx=await finalRouter.removeLiquidityETH(
      fresh.tokenAddress,lpAmount,minToken,minBnb,account,finalDeadline
    );
    status("撤出交易已提交："+tx.hash+"，等待链上确认。","pending");
    const receipt=await tx.wait();
    if(!receipt||receipt.status!==1) throw new Error("撤出交易未成功确认");
    const [tokenBalanceAfter,bnbBalanceAfter]=await Promise.all([
      tokenReader.balanceOf(account),provider.getBalance(account)
    ]);
    const effectiveGasPrice=receipt.gasPrice??tx.gasPrice??gasPrice;
    const gasCost=receipt.gasUsed*effectiveGasPrice;
    const receivedToken=tokenBalanceAfter>=tokenBalanceBefore?tokenBalanceAfter-tokenBalanceBefore:null;
    const nativeDelta=bnbBalanceAfter-bnbBalanceBefore+gasCost;
    const receivedBnb=nativeDelta>=0n?nativeDelta:null;
    await readPositionAfterWithdraw(fresh.tokenAddress);
    const receivedText=receivedToken===null||receivedBnb===null
      ?"交易已成功，但钱包余额同时发生其他变化，无法准确拆分本次到账金额。"
      :"到账估算（按交易前后钱包余额净变化，BNB 已加回本次 Gas）："+formatDisplayAmount(receivedToken,fresh.decimals)+" "+fresh.symbol+" + "+ethers.formatEther(receivedBnb)+" BNB。注意：若交易前后有其他转账、重基准或反射分红，这个余额差额不等于本笔交易的精确事件金额。";
    status("撤出成功！"+receivedText+" 交易："+tx.hash,"success");
  } catch(e) {
    status(e?.shortMessage||e?.reason||e?.message||"撤出失败","error");
  } finally {
    withdrawing = false;
    $("token-address").disabled=false;
    $("withdraw-percent").disabled=false;
    $("load-button").disabled=!signer;
    $("withdraw-button").disabled=!position;
  }
}
async function readPositionAfterWithdraw(tokenAddress){
  $("token-address").value=tokenAddress;
  try{await readPosition();}catch(e){
    position=null;
    $("position-details").hidden=true;
    $("withdraw-button").disabled=true;
    $("token-metadata").textContent=e.message;
  }
}
function invalidatePosition(){
  position=null;
  $("position-details").hidden=true;
  $("withdraw-button").disabled=true;
  $("withdraw-preview").textContent="读取 LP 后计算";
}
let metadataSeq=0;
async function loadMetadata(){
  const seq=++metadataSeq, value=$("token-address").value.trim();
  if(!ethers.isAddress(value)){ $("token-metadata").textContent="请输入有效的 BSC 代币合约地址。";return; }
  try{
    const readProvider=provider||new ethers.JsonRpcProvider("https://bsc-dataseed.bnbchain.org");
    const code=await readProvider.getCode(value); if(code==="0x") throw new Error("该地址不是合约");
    const token=new ethers.Contract(value,TOKEN_ABI,readProvider);
    const [name,symbol]=await Promise.all([token.name(),token.symbol()]);
    if(seq===metadataSeq)$("token-metadata").textContent="已识别："+name+"（"+symbol+"），连接钱包后读取 LP。";
  }catch(e){if(seq===metadataSeq)$("token-metadata").textContent="读取失败："+(e.shortMessage||e.message);}
}
$("connect-button").addEventListener("click",async()=>{try{await connect();status("钱包连接成功。","success");}catch(e){status(e.message,"error");}});
$("load-button").addEventListener("click",async()=>{try{$("load-button").disabled=true;invalidatePosition();await readPosition();status("已读取 V2 LP 资产。","success");}catch(e){status(e.shortMessage||e.message,"error");}finally{$("load-button").disabled=!signer;}});
$("withdraw-button").addEventListener("click",withdraw);
$("withdraw-percent").addEventListener("change",updatePreview);
$("token-address").addEventListener("input",invalidatePosition);
$("token-address").addEventListener("change",loadMetadata);
$("token-address").addEventListener("blur",loadMetadata);
if(window.ethereum){window.ethereum.on?.("accountsChanged",()=>window.location.reload());window.ethereum.on?.("chainChanged",()=>window.location.reload());}
