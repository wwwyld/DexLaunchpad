(() => {
  const API = "https://api.dexscreener.com";
  const $ = (id) => document.getElementById(id);
  const state = { profiles: [], pairs: new Map(), lang: "zh" };
  const fmt = (value) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    return n >= 1e6 ? "$" + (n/1e6).toFixed(2) + "M" : n >= 1e3 ? "$" + (n/1e3).toFixed(2) + "K" : "$" + n.toFixed(n < 1 ? 6 : 2);
  };
  const short = (s) => s ? s.slice(0,6) + "…" + s.slice(-4) : "—";
  const text = (zh,en) => state.lang === "zh" ? zh : en;
  const setStatus = (message) => { $("status").textContent = message; };
  function setLanguage(lang) {
    state.lang = lang;
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
    document.querySelectorAll("[data-zh][data-en]").forEach(el => { el.textContent = el.dataset[lang]; });
    $("language-toggle").textContent = lang === "zh" ? "EN" : "中文";
    $("search").placeholder = text("搜索名称、符号或合约地址","Search name, symbol or contract address");
    $("sort").options[0].textContent = text("最近更新","Recently updated");
    $("sort").options[1].textContent = text("流动性最高","Highest liquidity");
    $("sort").options[2].textContent = text("24h 成交量最高","Highest 24h volume");
    try { localStorage.setItem("dexlaunchpad-language", lang); } catch {}
    render();
  }
  function make(tag, className, value) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (value !== undefined) el.textContent = value;
    return el;
  }
  function render() {
    const query = $("search").value.trim().toLowerCase();
    const sort = $("sort").value;
    let rows = state.profiles.map((p,index) => ({...p,index,pair:state.pairs.get(p.tokenAddress.toLowerCase()) || null}));
    rows = rows.filter(row => {
      const pair = row.pair;
      const name = pair ? (pair.baseToken.address.toLowerCase() === row.tokenAddress.toLowerCase() ? pair.baseToken.name : pair.quoteToken.name) : "";
      const symbol = pair ? (pair.baseToken.address.toLowerCase() === row.tokenAddress.toLowerCase() ? pair.baseToken.symbol : pair.quoteToken.symbol) : "";
      return !query || [name,symbol,row.tokenAddress,row.description].some(v => String(v || "").toLowerCase().includes(query));
    });
    if (sort === "liquidity") rows.sort((a,b) => Number(b.pair?.liquidity?.usd || 0)-Number(a.pair?.liquidity?.usd || 0));
    if (sort === "volume") rows.sort((a,b) => Number(b.pair?.volume?.h24 || 0)-Number(a.pair?.volume?.h24 || 0));
    const root = $("tokens"); root.replaceChildren();
    if (!rows.length) { setStatus(text("没有匹配项目。可尝试合约地址搜索或稍后刷新。","No matching profiles. Try a contract address or refresh later.")); return; }
    setStatus(text("显示 "+rows.length+" 个 BNB Chain 公开资料","Showing "+rows.length+" public BNB Chain profiles"));
    rows.forEach(row => {
      const pair = row.pair;
      const token = pair ? (pair.baseToken.address.toLowerCase() === row.tokenAddress.toLowerCase() ? pair.baseToken : pair.quoteToken) : null;
      const card = make("article","token");
      const main = make("div","token-main");
      if (row.icon) { const img=make("img"); img.src=row.icon; img.alt=""; img.loading="lazy"; img.referrerPolicy="no-referrer"; img.onerror=()=>img.remove(); main.append(img); }
      else main.append(make("div","placeholder","B"));
      const info=make("div","token-name");
      info.append(make("b","",token ? token.name+" ("+token.symbol+")" : text("资料已发布，暂无配对数据","Profile available · no pair data")));
      info.append(make("small","",row.description || short(row.tokenAddress)));
      info.append(make("div","token-address",short(row.tokenAddress)));
      main.append(info); card.append(main);
      const liq=make("div","metric"); liq.append(make("b","",pair ? fmt(pair.liquidity?.usd) : "—"),make("small","",text("流动性","Liquidity"))); card.append(liq);
      const vol=make("div","metric"); vol.append(make("b","",pair ? fmt(pair.volume?.h24) : "—"),make("small","",text("24h 成交量","24h volume"))); card.append(vol);
      const trades=make("div","metric"); trades.append(make("b","",pair ? String((pair.txns?.h24?.buys||0)+(pair.txns?.h24?.sells||0)) : "—"),make("small","",text("24h 买卖笔数","24h buys + sells"))); card.append(trades);
      const actions=make("div","token-actions");
      const scan=make("a","",text("BscScan ↗","BscScan ↗")); scan.href="https://bscscan.com/token/"+row.tokenAddress; scan.target="_blank"; scan.rel="noopener noreferrer"; actions.append(scan);
      if (pair?.url && /^https:\/\//i.test(pair.url)) { const dex=make("a","","DEX Screener ↗"); dex.href=pair.url; dex.target="_blank"; dex.rel="noopener noreferrer"; actions.append(dex); }
      const copy=make("button","",text("复制地址","Copy address")); copy.type="button"; copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(row.tokenAddress);copy.textContent=text("已复制","Copied");}catch{copy.textContent=short(row.tokenAddress);}}); actions.append(copy);
      card.append(actions); root.append(card);
    });
  }
  async function load() {
    $("refresh").disabled=true; setStatus(text("正在读取 DEX Screener 公开资料…","Fetching public DEX Screener profiles…"));
    try {
      const response=await fetch(API+"/token-profiles/latest/v1",{headers:{accept:"application/json"}});
      if(!response.ok) throw new Error("HTTP "+response.status);
      const all=await response.json();
      state.profiles=(Array.isArray(all)?all:[]).filter(p=>p.chainId==="bsc" && /^0x[a-fA-F0-9]{40}$/.test(p.tokenAddress||"")).slice(0,30);
      state.pairs.clear();
      if(state.profiles.length) {
        const addresses=state.profiles.map(p=>p.tokenAddress).join(",");
        const market=await fetch(API+"/tokens/v1/bsc/"+addresses,{headers:{accept:"application/json"}});
        if(market.ok) {
          const pairs=await market.json();
          (Array.isArray(pairs)?pairs:[]).forEach(pair=>{
            const candidates=[pair.baseToken?.address,pair.quoteToken?.address].filter(Boolean);
            candidates.forEach(address=>{
              const key=address.toLowerCase();
              const old=state.pairs.get(key);
              if(!old || Number(pair.liquidity?.usd||0)>Number(old.liquidity?.usd||0)) state.pairs.set(key,pair);
            });
          });
        }
      }
      $("updated").textContent=text("数据来源：DEX Screener · 最近读取 "+new Date().toLocaleString("zh-CN"),"Source: DEX Screener · Updated "+new Date().toLocaleString());
      render();
    } catch(error) {
      setStatus(text("暂时无法读取公开数据。请稍后重试；发币和流动性工具不受影响。","Could not load public data. Please retry later; token creation and liquidity tools are unaffected."));
      $("updated").textContent=""; 
    } finally { $("refresh").disabled=false; }
  }
  $("refresh").addEventListener("click",load);
  $("search").addEventListener("input",render);
  $("sort").addEventListener("change",render);
  $("language-toggle").addEventListener("click",()=>setLanguage(state.lang==="zh"?"en":"zh"));
  try { state.lang=localStorage.getItem("dexlaunchpad-language")==="en"?"en":"zh"; } catch {}
  setLanguage(state.lang);
  load();
})();