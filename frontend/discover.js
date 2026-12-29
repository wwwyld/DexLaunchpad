(() => {
  const API = "https://api.geckoterminal.com/api/v2";
  const WBNB = "0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c";
  const $ = (id) => document.getElementById(id);
  const state = { pools: [], tokens: new Map(), lang: "zh", lastFetch: 0 };
  const text = (zh,en) => state.lang === "zh" ? zh : en;
  const fmt = (value) => {
    if(value===null||value===undefined||value==="") return "—";
    const n=Number(value);
    if(!Number.isFinite(n)) return "—";
    return n>=1e6 ? "$"+(n/1e6).toFixed(2)+"M" : n>=1e3 ? "$"+(n/1e3).toFixed(2)+"K" : "$"+n.toFixed(n<1?4:2);
  };
  const short = (s) => s ? s.slice(0,6)+"…"+s.slice(-4) : "—";
  const isAddress = (value) => /^0x[a-fA-F0-9]{40}$/.test(String(value||""));
  const make = (tag,cls,value) => { const el=document.createElement(tag); if(cls) el.className=cls; if(value!==undefined) el.textContent=value; return el; };
  const status = (message) => { $("status").textContent=message; };
  function setLanguage(lang){
    state.lang=lang;
    document.documentElement.lang=lang==="zh"?"zh-CN":"en";
    document.querySelectorAll("[data-zh][data-en]").forEach(el=>{el.textContent=el.dataset[lang];});
    $("language-toggle").textContent=lang==="zh"?"EN":"中文";
    $("search").placeholder=text("搜索交易对、代币名称、符号或合约地址","Search pool, token name, symbol or contract address");
    $("sort").options[0].textContent=text("最新池子","Newest pools");
    $("sort").options[1].textContent=text("流动性最高","Highest liquidity");
    $("sort").options[2].textContent=text("24h 成交量最高","Highest 24h volume");
    try{localStorage.setItem("dexlaunchpad-language",lang);}catch{}
    render();
  }
  function render(){
    const query=$("search").value.trim().toLowerCase();
    const sort=$("sort").value;
    let rows=state.pools.map((pool,index)=>{
      const a=pool.attributes||{};
      const baseId=pool.relationships?.base_token?.data?.id;
      const quoteId=pool.relationships?.quote_token?.data?.id;
      return {pool,index,a,baseId,quoteId,base:state.tokens.get(baseId),quote:state.tokens.get(quoteId)};
    });
    rows=rows.filter(row=>{
      const values=[row.a.name,row.base?.attributes?.name,row.base?.attributes?.symbol,row.base?.attributes?.address,row.quote?.attributes?.name,row.quote?.attributes?.symbol,row.quote?.attributes?.address];
      return !query||values.some(v=>String(v||"").toLowerCase().includes(query));
    });
    if(sort==="liquidity") rows.sort((a,b)=>Number(b.a.reserve_in_usd||0)-Number(a.a.reserve_in_usd||0));
    if(sort==="volume") rows.sort((a,b)=>Number(b.a.volume_usd?.h24||0)-Number(a.a.volume_usd?.h24||0));
    const root=$("tokens"); root.replaceChildren();
    if(!rows.length){status(text("当前没有匹配的新池子。可清空搜索或稍后刷新。","No matching pools. Clear the search or refresh later."));return;}
    status(text("显示 "+rows.length+" 个 BNB Chain 新池子","Showing "+rows.length+" new BNB Chain pools"));
    rows.forEach(row=>{
      const card=make("article","token");
      const main=make("div","token-main");
      const placeholder=make("div","placeholder","LP");
      main.append(placeholder);
      const info=make("div","token-name");
      const name=row.a.name||[row.base?.attributes?.symbol,row.quote?.attributes?.symbol].filter(Boolean).join(" / ")||text("未知交易对","Unknown pool");
      info.append(make("b","",name));
      const created=row.a.pool_created_at?new Date(row.a.pool_created_at).toLocaleString(state.lang==="zh"?"zh-CN":"en-US"):"—";
      info.append(make("small","",text("创建时间：","Created: ")+created));
      const baseAddress=row.base?.attributes?.address||(row.baseId?.startsWith("bsc_")?row.baseId.slice(4):"");
      const quoteAddress=row.quote?.attributes?.address||(row.quoteId?.startsWith("bsc_")?row.quoteId.slice(4):"");
      info.append(make("div","token-address",short(baseAddress)+" / "+short(quoteAddress)));
      main.append(info);card.append(main);
      const liq=make("div","metric");liq.append(make("b","",fmt(row.a.reserve_in_usd)),make("small","",text("池子储备","Pool reserve")));card.append(liq);
      const vol=make("div","metric");vol.append(make("b","",fmt(row.a.volume_usd?.h24)),make("small","",text("24h 成交量","24h volume")));card.append(vol);
      const tx=row.a.transactions?.h24||{};
      const buys=Number(tx.buys||0),sells=Number(tx.sells||0);
      const trades=make("div","metric");trades.append(make("b","",buys+" / "+sells),make("small","",text("24h 买入 / 卖出","24h buys / sells")));card.append(trades);
      const actions=make("div","token-actions");
      const poolAddress=row.a.address||"";
      if(isAddress(baseAddress)){const scan=make("a","","BscScan ↗");scan.href="https://bscscan.com/token/"+baseAddress;scan.target="_blank";scan.rel="noopener noreferrer";actions.append(scan);}
      if(isAddress(poolAddress)){const gecko=make("a","","GeckoTerminal ↗");gecko.href="https://www.geckoterminal.com/bsc/pools/"+poolAddress;gecko.target="_blank";gecko.rel="noopener noreferrer";actions.append(gecko);}
      const tradeToken=isAddress(baseAddress)&&baseAddress.toLowerCase()!==WBNB?baseAddress:isAddress(quoteAddress)&&quoteAddress.toLowerCase()!==WBNB?quoteAddress:"";
      if(isAddress(tradeToken)){
        const params=new URLSearchParams({chain:"bsc",inputCurrency:"BNB",outputCurrency:tradeToken});
        const trade=make("a","trade-link",text("在 PancakeSwap 交易 ↗","Trade on PancakeSwap ↗"));
        trade.href="https://pancakeswap.finance/swap?"+params.toString();
        trade.target="_blank";trade.rel="noopener noreferrer";trade.dataset.track="discover-pancakeswap-trade";
        trade.setAttribute("aria-label",text("在 PancakeSwap 打开代币交易页面，签名前请核对代币地址","Open token on PancakeSwap; verify the token address before signing"));
        actions.append(trade);
      }
      if(isAddress(baseAddress)){const copy=make("button","",text("复制代币地址","Copy token address"));copy.type="button";copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(baseAddress);copy.textContent=text("已复制","Copied");}catch{copy.textContent=short(baseAddress);}});actions.append(copy);}
      card.append(actions);root.append(card);
    });
  }
  async function load(){
    if(Date.now()-state.lastFetch<60000){status(text("数据一分钟内已刷新，请稍后再试。","Data was refreshed within the last minute. Please try again shortly."));return;}
    state.lastFetch=Date.now();
    $("refresh").disabled=true;status(text("正在读取 GeckoTerminal BNB Chain 新池子…","Loading new BNB Chain pools from GeckoTerminal…"));
    try{
      const response=await fetch(API+"/networks/bsc/new_pools?include=base_token,quote_token,dex",{headers:{accept:"application/json;version=20230203"}});
      if(!response.ok)throw new Error("HTTP "+response.status);
      const payload=await response.json();
      state.pools=Array.isArray(payload.data)?payload.data:[];
      state.tokens.clear();
      (Array.isArray(payload.included)?payload.included:[]).filter(item=>item.type==="token").forEach(token=>state.tokens.set(token.id,token));
      $("updated").textContent=text("数据来源：GeckoTerminal · 最近读取 ","Source: GeckoTerminal · Updated ")+new Date().toLocaleString(state.lang==="zh"?"zh-CN":"en-US");
      render();
    }catch(error){
      status(text("暂时无法读取新池子数据。请稍后重试；发币和流动性工具不受影响。","Could not load new-pool data. Please retry later; token creation and liquidity tools are unaffected."));
      $("updated").textContent="";
    }finally{$("refresh").disabled=false;}
  }
  $("refresh").addEventListener("click",load);
  $("search").addEventListener("input",render);
  $("sort").addEventListener("change",render);
  $("language-toggle").addEventListener("click",()=>setLanguage(state.lang==="zh"?"en":"zh"));
  try{state.lang=localStorage.getItem("dexlaunchpad-language")==="en"?"en":"zh";}catch{}
  setLanguage(state.lang);
  load();
})();
