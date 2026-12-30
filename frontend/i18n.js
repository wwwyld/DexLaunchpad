(() => {
  const KEY = "dexlaunchpad-language";
  const dict = {
    "项目资料":"Project Profile","部署后生成可分享的项目页面":"A shareable project page is generated after deployment","Logo 图片地址（HTTPS）":"Logo image URL (HTTPS)","项目介绍":"Project Description","官网（HTTPS）":"Website (HTTPS)","X（HTTPS）":"X (HTTPS)","Telegram（HTTPS）":"Telegram (HTTPS)","介绍项目用途、社区和计划；请勿填写未经证实的承诺。":"Describe the project, community, and plans. Do not make unverified claims.","资料会打包进分享链接，不会写入代币合约。建议使用长期可访问的 Logo 图片链接。":"Profile details are embedded in the share link, not written to the token contract. Use a durable public logo URL.",    "发现项目":"Discover","浏览 BNB Chain 新交易池、流动性与 24 小时交易数据。先研究，再决定。":"Explore new BNB Chain pools, liquidity and 24-hour trading data. Research before deciding.","发现 BNB Chain 项目":"Discover BNB Chain tokens","浏览公开代币资料、流动性与 24 小时交易数据。先研究，再决定。":"Browse public token profiles, liquidity and 24-hour market data. Research before deciding.","打开发现页 ↗":"Open Discover ↗",
    "首页":"Home","项目启动":"Launch","启动":"Launch","流动性":"Liquidity","管理 V2 LP":"Manage V2 LP","帮助中心":"Help","主题":"Theme",
    "为 BNB Chain 创作者打造的代币启动工具":"Token launch tools built for BNB Chain creators",
    "探索平台功能":"Explore the platform","一键发币":"Create Token","添加流动性":"Add Liquidity","创建流动性":"Create Liquidity","项目运营":"Project Growth",
    "让每一个":"Bring every","好想法":"great idea","都能快速启动。":"to life, faster.",
    "从创建代币到流动性管理，把项目启动需要的工具放在一个简单、透明的工作台里。":"From token creation to liquidity management, find the tools you need in one simple, transparent workspace.",
    "开始项目启动":"Start Building","浏览全部工具":"Explore Tools","钱包签名 · 链上执行":"Wallet-signed · On-chain execution","费用透明 · 自主管理":"Transparent fees · Self-custody",
    "项目启动工作台":"Launch Workspace","选择一个步骤，开始构建你的项目。":"Choose a step to start building your project.","创建代币":"Create Token","固定供应量 · BNB Chain · USDT / BNB 支付":"Fixed supply · BNB Chain · USDT / BNB payment",
    "PancakeSwap V2 · 代币 / WBNB":"PancakeSwap V2 · Token / WBNB","开始创建":"Create Token","开始添加":"Add Liquidity",
    "项目每个阶段，":"Tools for every","都有趁手的工具。":"stage of your project.",
    "从第一笔部署交易开始，逐步完成项目启动和日常运营。":"From the first deployment transaction to launch and ongoing operations.",
    "项目启动":"Project Launch","从一个代币开始，搭建项目基础。":"Start with a token and build your project foundation.","发币服务可用":"Token creation available",
    "填写名称、符号和发行总量，通过钱包签名部署你的固定供应量代币。":"Enter a name, symbol, and supply, then deploy your fixed-supply token with your wallet.",
    "已验证 · 可用":"Verified · Available","创建 V2 流动性池":"Create V2 Liquidity Pool",
    "通过 PancakeSwap V2 添加代币/WBNB 流动性，LP 代币直接进入你的钱包。":"Add Token/WBNB liquidity through PancakeSwap V2. LP tokens go directly to your wallet.",
    "项目启动向导":"Launch Wizard","即将开放":"Coming soon","把代币创建、交易池配置和上线检查串联成清晰的项目启动流程。":"Connect token creation, pool setup, and launch checks in one guided workflow.",
    "流动性管理":"Liquidity Management","让项目方清楚掌握自己的 LP 头寸。":"Keep clear control of your project's LP positions.","V2 LP 管理可用":"V2 LP management available",
    "查询钱包持有的 LP ERC-20 余额、池子份额和预计可赎回资产，授权 Router 后撤出流动性。":"View LP ERC-20 balance, pool share, and estimated withdrawable assets. Approve the Router and remove liquidity.",
    "LP 锁仓":"LP Locking","为流动性设置公开、可验证的锁定期限，增强社区信任。":"Set a public, verifiable liquidity lock period to build community trust.",
    "帮助中心":"Help Center","项目运营":"Project Growth","帮助项目持续触达和服务社区。":"Tools to keep reaching and serving your community.","规划中":"Planned",
    "批量空投":"Bulk Airdrop","向多个钱包地址安全分发代币。":"Safely distribute tokens to multiple wallet addresses.",
    "持币快照":"Holder Snapshot","读取指定区块的持币分布与地址数据。":"Read holder distribution and address data at a selected block.",
    "项目数据分析":"Project Analytics","集中查看项目关键链上数据。":"Track your project's key on-chain metrics in one place.",
    "复杂的留给合约。":"Let smart contracts handle the complexity.","简单的留给你。":"Keep things simple for you.",
    "不需要理解复杂的部署命令。连接钱包，按页面提示完成操作，关键交易始终由你自己确认。":"No deployment commands to learn. Connect your wallet and follow the steps. You remain in control of every transaction.",
    "选择工具":"Choose a tool","从项目启动或运营工具中选择需要的功能。":"Select the feature you need for launch or operations.",
    "填写参数":"Enter details","按照向导填写信息，页面会展示关键费用和设置。":"Follow the guide. Key fees and settings are shown before you proceed.",
    "钱包确认":"Confirm in wallet","检查交易内容，在钱包中自行签名并等待链上确认。":"Review the transaction, sign it in your wallet, and wait for on-chain confirmation.",
    "每一步，都清楚可见。":"Clarity at every step.","资产与交易签名始终由你的钱包控制。":"Your wallet always controls your assets and transaction signatures.",
    "钱包自主管理":"Self-custody","网站不会索取或保存你的私钥。":"The website never asks for or stores your private key.",
    "创建服务费可查":"Transparent creation fees","提交交易前查看平台服务费和网络 Gas。":"Review platform fees and network gas before submitting.",
    "链上结果可查":"Verifiable on-chain results","成功交易提供区块浏览器查询入口。":"Successful transactions include a block explorer link.",
    "请在签名前核对网络、地址与交易费用。":"Always verify the network, address, and transaction fees before signing.",
    "返回首页":"Back to Home","从一个代币，":"Start with a token,","开始你的项目。":"launch your project.",
    "在 BNB Smart Chain 创建固定供应量 BEP-20 代币。由你的钱包直接部署合约，不经过平台 Factory。":"Create a fixed-supply BEP-20 token on BNB Smart Chain. Your wallet deploys the contract directly, without a platform factory.",
    "代币信息":"Token Details","钱包确认与部署":"Wallet Confirmation & Deployment","完成创建":"Complete",
    "填写你的代币信息":"Enter Your Token Details","固定供应量，全部代币在部署时一次性铸造至当前钱包。":"Fixed supply. All tokens are minted to the connected wallet at deployment.",
    "代币名称":"Token Name","代币符号":"Token Symbol","发行总量":"Total Supply","小数位数":"Decimals",
    "例如：Optimus":"e.g. Optimus","例如：OPT":"e.g. OPT","平台服务费":"Platform Fee","网络 Gas":"Network Gas",
    "按钱包实时估算，使用 BNB 支付":"Estimated by your wallet and paid in BNB","连接钱包后创建":"Connect wallet to create",
    "连接钱包":"Connect Wallet","尚未连接钱包":"Wallet not connected","请连接钱包开始创建。":"Connect your wallet to get started.",
    "费用与钱包安全":"Fees & Wallet Security","当前平台发币服务费为 0，不收取 USDT 或 BNB 服务费。代币合约由你的钱包直接部署，钱包只需支付 BNB Chain 网络 Gas。网页不会读取、上传或保存私钥。":"The platform token creation fee is currently 0. No USDT or BNB service fee is charged. Your wallet deploys the token contract directly and only pays BNB Chain network gas. This website never reads, uploads, or stores private keys.",
    "代币规则说明":"Token Rules","创建的代币为固定供应量，不含买卖税、黑名单、暂停或增发功能。部署成功不代表已有交易池；如需交易，还需创建 PancakeSwap V2 流动性池并添加初始流动性。":"Tokens have a fixed supply and no buy/sell tax, blacklist, pause, or mint function. Deployment does not create a trading pool. To enable trading, create a PancakeSwap V2 pool and add initial liquidity.",
    "添加代币":"Add Token","创建初始流动性。":"create initial liquidity.","使用 PancakeSwap V2 Router02 添加代币/WBNB 流动性。LP 代币直接发给当前连接的钱包。":"Add Token/WBNB liquidity using PancakeSwap V2 Router02. LP tokens are sent directly to the connected wallet.",
    "代币部署":"Token Deployment","开放交易":"Trading Open","加池参数":"Liquidity Settings","填写任意支持的 BSC ERC-20 代币合约地址及投入数量，页面会先核验钱包余额、代币精度和池子状态。":"Enter a supported BSC ERC-20 token address and amounts. The page checks wallet balance, token decimals, and pool status first.",
    "代币合约地址":"Token Contract Address","输入 BSC 代币合约地址":"Enter BSC token contract address","输入代币合约地址后，将自动读取代币名称、符号和精度。":"Token name, symbol, and decimals will be loaded automatically.",
    "配对资产（WBNB）合约地址":"Paired Asset (WBNB) Contract","投入代币数量":"Token Amount","投入 BNB":"BNB Amount","输入代币数量":"Enter token amount","输入 BNB 数量":"Enter BNB amount",
    "初始价格（WBNB / 代币）":"Initial Price (WBNB / Token)","按输入的代币数量与 BNB 数量计算初始价格":"Initial price is calculated from the entered token and BNB amounts",
    "连接钱包后自动加池":"Connect wallet to add liquidity","连接 OKX 钱包":"Connect OKX Wallet",
    "尚未连接钱包。连接后先进行只读链上预检；只有余额、合约和池子检查通过才会请求签名。":"Wallet not connected. Read-only on-chain checks run first; a signature is requested only after balance, contract, and pool checks pass.",
    "安全说明":"Security","网络固定为 BNB Smart Chain 主网（Chain ID 56）。流程按输入的代币数量进行授权，再调用 PancakeSwap V2 Router02 创建/添加代币-WBNB 流动性。滑点保护 0.5%，LP 代币接收地址为当前连接钱包。页面不会读取私钥。":"Network: BNB Smart Chain Mainnet (Chain ID 56). The flow approves the entered token amount, then calls PancakeSwap V2 Router02 to create/add Token-WBNB liquidity. Slippage protection is 0.5%. LP tokens go to the connected wallet. The page never reads private keys.",
    "金额说明":"Amount Notes","BNB 价格会实时变化。本页面不提供固定法币估值；请在钱包确认前核对投入金额与当前市场价格。Gas 另计。若已存在活跃池且价格与目标比例偏差超过 1%，页面会停止，避免按错误价格加池。":"BNB prices change in real time. No fixed fiat valuation is provided. Check your amounts and market price before confirming in your wallet. Gas is extra. If an active pool's price differs from the target ratio by more than 1%, the page stops to avoid adding liquidity at the wrong price.",
    "代币兼容性警告":"Token Compatibility Warning","当前加池流程使用 PancakeSwap V2 标准 Router02，不保证支持转账税、反射分红、自动 rebasing、黑名单或转账限制代币。此类代币可能导致实际入池数量与页面估算不同，甚至交易回滚。请优先使用无转账税、标准 ERC-20 行为的代币；签名前务必核对钱包交易详情。":"This flow uses the standard PancakeSwap V2 Router02 and may not support transfer-tax, reflection, rebasing, blacklist, or transfer-restricted tokens. These tokens may cause actual deposited amounts to differ from estimates or revert the transaction. Prefer standard ERC-20 tokens without transfer taxes and review wallet transaction details before signing.",
    "LP NFT 管理":"LP NFT Management","你的流动性，":"Your liquidity,","由你掌控。":"under your control.","LP NFT 始终由项目方钱包持有。你可以查看仓位、领取 LP 手续费，或撤出部分/全部流动性。":"The project wallet holds the LP NFT. View your position, collect LP fees, or remove part or all of your liquidity.",
    "读取你的仓位":"Load Your Position","只允许当前连接钱包管理自己拥有的 LP NFT。":"Only the connected wallet can manage LP NFTs it owns.",
    "LP NFT 编号":"LP NFT ID","例如 1":"e.g. 1","读取 LP NFT":"Load LP NFT","领取 LP 手续费":"Collect LP Fees",
    "领取操作不减少流动性，只把已累计的 LP 交易手续费提取到当前钱包。平台 Hook 收取的 0.25% 平台费不属于 LP 手续费。":"Collecting fees does not reduce liquidity. Accumulated LP trading fees are sent to the current wallet. The 0.25% platform fee charged by the Hook is not an LP fee.",
    "撤出流动性":"Remove Liquidity","撤出比例":"Withdrawal Percentage","Token0 最低收回数量":"Minimum Token0 Received","Token1 最低收回数量":"Minimum Token1 Received",
    "最低收回数量用于防止撤出时收到的代币低于预期。填写 0 表示不设置该币种的最低数量限制；请结合池子价格和滑点谨慎填写。":"Minimum received amounts protect against receiving less than expected. Enter 0 for no minimum on that token. Set values carefully based on pool price and slippage.",
    "撤出流动性并收回代币":"Remove Liquidity & Receive Tokens","请先连接钱包。正式 V4 Hook 启用前，管理交易保持禁用。":"Connect your wallet first. Management transactions remain disabled until the official V4 Hook is enabled.",
    "所有撤出代币和 LP 手续费都直接发送到当前 NFT 所有者钱包，DexLaunchpad 不托管 NFT 或代币。交易需要 NFT 所有者本人在钱包签名。撤出前请确认池子、NFT 编号和流动性比例。":"All withdrawn tokens and LP fees are sent directly to the current NFT owner's wallet. DexLaunchpad does not custody NFTs or tokens. The NFT owner must sign transactions. Verify the pool, NFT ID, and withdrawal percentage before proceeding.",
    "当前网络状态":"Current Network Status","正在检查 V4 配置…":"Checking V4 configuration…",
    "管理 V2 流动性":"Manage V2 Liquidity","管理你的":"Manage your","V2 流动性。":"V2 liquidity.","V2 LP 是钱包持有的 ERC-20 代币，不是 NFT。输入代币合约地址，读取对应 Pair、LP 余额和可赎回资产。":"V2 LPs are ERC-20 tokens held in your wallet, not NFTs. Enter a token contract address to load its Pair, LP balance, and redeemable assets.",
    "读取 LP 资产":"Load LP Assets","只读取当前连接钱包自己的 LP 余额。撤出前会重新核对余额、池子储备和授权状态。":"Only your connected wallet's LP balance is read. Balance, pool reserves, and allowance are rechecked before withdrawal.",
    "项目代币合约地址":"Project Token Contract","输入代币地址后，读取代币名称和交易对。":"Enter a token address to load its name and trading pair.",
    "读取 V2 LP 余额":"Load V2 LP Balance","撤出 LP 比例":"LP Withdrawal Percentage","预计收回":"Estimated Return","读取 LP 后计算":"Calculated after loading LP",
    "授权并撤出流动性":"Approve & Remove Liquidity","请连接钱包并输入代币地址。页面仅支持 PancakeSwap V2 的 Token/WBNB Pair。":"Connect your wallet and enter a token address. Only PancakeSwap V2 Token/WBNB pairs are supported.",
    "撤出流程":"Withdrawal Process","首次撤出通常需要两笔交易：先授权 Pair LP 代币给 Router，再调用 removeLiquidityETH 撤出。LP 授权不等于转走资产；撤出后 Token 和 BNB 直接返回当前钱包。两笔交易都需要你在钱包确认。":"The first withdrawal usually requires two transactions: approve the Pair LP token for the Router, then call removeLiquidityETH. LP approval does not transfer your assets. Tokens and BNB return directly to your wallet after withdrawal. Confirm both transactions in your wallet.",
    "风险边界":"Risk Limits","页面使用 0.5% 最低收回滑点保护，并检查 Gas 余额。当前不支持转账税、黑名单、反机器人、rebasing 或其他非标准 ERC-20 代币。尤其注意：标准 Router 的最低到账检查不等于扣除转账税后的钱包净到账保证；税费代币可能少到账或导致交易失败。":"The page uses 0.5% minimum-received slippage protection and checks your gas balance. Transfer-tax, blacklist, anti-bot, rebasing, and other non-standard ERC-20 tokens are not supported. Router minimum-received checks do not guarantee net wallet receipts after transfer taxes; taxed tokens may deliver less or cause failure.",
    "页面通过交易前后钱包余额差估算实际到账；如果同一时间发生其他转账、分红或余额重基，该差值可能无法准确归因于本次撤出。请以区块浏览器交易详情和代币 Transfer 事件为准。撤出会销毁对应 LP 份额，不能撤回。":"Actual receipts are estimated from wallet balance changes before and after the transaction. Concurrent transfers, rewards, or rebases can affect this estimate. Refer to the block explorer transaction and token Transfer events. Withdrawal burns the corresponding LP shares and cannot be reversed.",
    "首页":"Home","浅色":"Light","深色":"Dark"
  };
  let lang = "zh";
  try { lang = localStorage.getItem(KEY) === "en" ? "en" : "zh"; } catch {}
  const translate = () => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const original = node.nodeValue;
      const trimmed = original.trim();
      if (!trimmed) continue;
      if (lang === "en" && dict[trimmed]) node.nodeValue = original.replace(trimmed, dict[trimmed]);
      else if (lang === "zh" && node.__zhOriginal) node.nodeValue = node.__zhOriginal;
      if (!node.__zhOriginal) node.__zhOriginal = original;
    }
    document.querySelectorAll("[placeholder]").forEach(el => {
      if (!el.dataset.zhPlaceholder) el.dataset.zhPlaceholder = el.placeholder;
      if (lang === "en") el.placeholder = dict[el.dataset.zhPlaceholder] || el.dataset.zhPlaceholder;
      else el.placeholder = el.dataset.zhPlaceholder;
    });
    document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
    const picker = document.getElementById("language-toggle");
    if (picker) picker.textContent = lang === "en" ? "中文" : "EN";
    document.title = lang === "en" ? (document.title.includes("免费") ? "DexLaunchpad · Create Token for Free" : document.title.replace("管理 V2 流动性","Manage V2 Liquidity").replace("添加代币流动性","Add Token Liquidity").replace("LP NFT 管理","LP NFT Management")) : document.title;
  };
  const addPicker = () => {
    if (document.getElementById("language-toggle")) return;
    const nav = document.querySelector(".nav-actions") || document.querySelector(".topbar-nav");
    if (!nav) return;
    const button = document.createElement("button");
    button.id = "language-toggle";
    button.type = "button";
    button.className = "language-toggle";
    button.style.cssText = "border:1px solid var(--border,#d7dfdc);background:transparent;color:inherit;border-radius:9px;padding:8px 12px;font:600 13px inherit;cursor:pointer;margin-left:8px";
    button.addEventListener("click", () => {
      lang = lang === "zh" ? "en" : "zh";
      try { localStorage.setItem(KEY, lang); } catch {}
      translate();
    });
    nav.appendChild(button);
  };
  addPicker();
  translate();
})();