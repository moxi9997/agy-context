// AGY Context — Global Insights Dashboard (First-Party Readable Source)
var C={range:"30d",sourceFilter:"all",onlyStarred:!1,selectedTag:"",noteModalCid:"",analytics:null,selectedDate:"",selectedWs:"all",sortBy:"recent",searchQuery:"",loadingRange:!1,activeSessionId:"",sessionData:null,loadingSession:!1,subTab:"stats",pinnedTurnIdx:null,openBrowserKeys:new Set(["tool"]),turnsOrder:"desc",openTurns:new Set,openSubsteps:new Set,fleetFilter:"all",selectedEventIdx:null,actMode:"commands",progFilter:"",openCmdIdx:new Set,openFilePaths:new Set,openGanttTurns:new Set,prefsOpen:!1,cmdkOpen:!1,cmdkQuery:"",cmdkIdx:0,budgetEditOpen:!1,budgetCfg:null,compareOpen:!1,compareA:"",compareB:"",compareData:null,compareLoading:!1,compareCopied:!1,reportModalOpen:!1,reportRedact:!0,reportCopied:!1},Zr=new Fd({name:"AGY Context",version:"3.0.0"},{});
function K(e){
return String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
function ve(e){
let t=Number(e||0);
return Math.abs(t)>=1e6?(t/1e6).toFixed(1)+"M":Math.abs(t)>=1e3?(t/1e3).toFixed(1)+"K":String(Math.round(t))}
function uo(e){
return(Number(e||0)*100).toFixed(2)+"%"}
function Re(e){
if(e==null||Number.isNaN(e))return"\u2014";
let t=Number(e);
if(t<=0)return"\u2014";
if(t<1)return`${Math.round(t*1e3)} ms`;
if(t<60)return`${t.toFixed(2)} s`;
let n=Math.floor(t/60),o=Math.round(t%60);
return n<60?`${n}m${o>0?o+"s":""}`:`${Math.floor(n/60)}h${n%60}m`}
function Jv(e){
if(!e)return"";
let t=new Date(e*1e3),n=o=>String(o).padStart(2,"0");
return`${n(t.getMonth()+1)}-${n(t.getDate())} ${n(t.getHours())}:${n(t.getMinutes())}`}
function A0(e){
if(!e)return"";
let t=new Date(e),n=(o,r=2)=>String(o).padStart(r,"0");
return`${n(t.getMonth()+1)}-${n(t.getDate())} ${n(t.getHours())}:${n(t.getMinutes())}:${n(t.getSeconds())}.${n(t.getMilliseconds(),3)}`}
function U0(e){
if(!e)return"";
let t=Math.max(0,Math.floor(Date.now()/1e3-e));
return t<60?"\u521A\u521A":t<3600?`${Math.floor(t/60)} \u5206\u949F\u524D`:t<86400?`${Math.floor(t/3600)} \u5C0F\u65F6\u524D`:`${Math.floor(t/86400)} \u5929\u524D`}
function Hd(e,t=96,n=11,o="",r=""){
let i=(t-n)/2,a=2*Math.PI*i,s=0,c=Math.max(1e-4,e.reduce((d,m)=>d+(Number(m.val)||0),0)),l=e.map(d=>{
let p=Math.max(0,(Number(d.val)||0)/c)*a,h=`${p.toFixed(2)} ${(a-p).toFixed(2)}`,g=-s;return s+=p,p<=.2?"":`<circle cx="${t/2}" cy="${t/2}" r="${i}" fill="none" stroke="${d.color}" stroke-width="${n}" stroke-dasharray="${h}" stroke-dashoffset="${g.toFixed(2)}" transform="rotate(-90 ${t/2} ${t/2})" />`}).join("");
return`
    <div class="donut-svg-wrap" style="width:${t}px;height:${t}px;flex:0 0 ${t}px">
      <svg width="${t}" height="${t}" viewBox="0 0 ${t} ${t}">
        <circle cx="${t/2}" cy="${t/2}" r="${i}" fill="none" stroke="rgba(148,163,184,0.14)" stroke-width="${n}" />
        ${l}
      </svg>
      <div class="donut-center">
        <div class="big">${K(o)}</div>
        ${r?`<div class="sm">${K(r)}</div>`:""}
      </div>
    </div>`}
function D0(e,t,n){
let a=2*Math.PI*25.5,s=Math.max(0,Math.min(100,e||0)),c=s/100*a,l=s>=80?"#ef4444":s>=55?"#eab308":"#38bdf8";
return`
    <div class="mini-ring">
      <svg width="56" height="56" viewBox="0 0 56 56">
        <circle cx="${56/2}" cy="${56/2}" r="${25.5}" fill="none" stroke="rgba(148,163,184,0.15)" stroke-width="5" />
        <circle cx="${56/2}" cy="${56/2}" r="${25.5}" fill="none" stroke="${l}" stroke-width="5" stroke-linecap="round"
          stroke-dasharray="${c.toFixed(1)} ${(a-c).toFixed(1)}" transform="rotate(-90 ${56/2} ${56/2})" />
      </svg>
      <div class="mini-ring-txt">
        <div class="t1">${K(t)}</div>
        <div class="t2">${K(n)}</div>
      </div>
    </div>`}
function M0(){
let e=C.analytics;
if(!e||!e.kpi)return'<div class="loading">\u6B63\u5728\u6C47\u603B Antigravity \u5168\u5C40\u4E0A\u4E0B\u6587\u6D1E\u5BDF\u2026</div>';
let t=e.kpi,n=e.daily_7d||[],o=Math.max(1e3,...n.map(R=>R.tokens||0)),r=Math.max(.05,...n.map(R=>R.cost_usd||0)),i=n.map(R=>{
let X=R.tokens>0?Math.max(5,Math.round(R.tokens/o*92)):2,Se=R.cost_usd>0?Math.max(5,Math.round(R.cost_usd/r*92)):2;return`
      <div class="d7-col${C.selectedDate===R.date?" sel":""}" data-date="${K(R.date)}">
        <div class="d7-top-num">${R.tokens>0?ve(R.tokens):""}</div>
        <div class="d7-pair">
          <div class="d7-b-tok" style="height:${X}px"></div>
          <div class="d7-b-cost" style="height:${Se}px"></div>
        </div>
      </div>`}).join(""),a=n.map(R=>`<span>${K(R.label)}</span>`).join(""),s=e.heatmap_56d||[],c=Math.max(1,...s.map(R=>R.tokens||0)),l=[];
for(let R=0;R<8;R++)l.push(s.slice(R*7,R*7+7));
let d="",m=l.map(R=>{
let X=R[0]?.month||"";return X&&X!==d?(d=X,`<span>${K(X)}</span>`):"<span></span>"}).join(""),p=l.map(R=>`
    <div class="hm-col">
      ${R.map(X=>{let Se=(X.tokens||0)/c,Ee=X.tokens<=0?"":Se>.72?" l4":Se>.4?" l3":Se>.15?" l2":" l1",qe=X.future?" fut":"",Le=C.selectedDate===X.date?" sel":"";return`<div class="hm-sq${Ee}${qe}${Le}" data-date="${K(X.date)}"></div>`}).join("")}
    </div>`).join(""),h=(e.token_breakdown||[]).map(R=>({...R,val:R.tokens})),g=Hd(h,96,11,ve(t.total_tokens),"\u603B\u7528\u91CF"),_=h.map(R=>`
    <div class="d-item">
      <div class="d-item-top"><span><span class="sq" style="background:${R.color}"></span>${K(R.label)}</span><strong class="mono">${R.pct}%</strong></div>
      <span class="dim mono" style="padding-left:13px">\u2248${ve(R.tokens)}</span>
    </div>`).join(""),z=(e.timing_breakdown||[]).map(R=>({...R,val:R.sec})),O=Hd(z,96,11,Re(t.total_active_sec),"\u6D3B\u8DC3\u65F6\u957F"),T=z.map(R=>`
    <div class="d-item">
      <div class="d-item-top"><span><span class="sq" style="background:${R.color}"></span>${K(R.label)}</span><strong class="mono">${R.pct}%</strong></div>
      <span class="dim mono" style="padding-left:13px">${Re(R.sec)}</span>
    </div>`).join(""),w=["#38bdf8","#22c55e","#f59e0b","#a855f7","#ec4899","#60a5fa","#34d399","#fb923c"],L=e.projects||[],ie=Math.max(1,...L.map(R=>R.tokens||0)),F=L.slice(0,8).map((R,X)=>`
    <div class="r-item">
      <div class="r-top"><span class="r-name"><span class="sq" style="background:${w[X%8]}"></span>${K(R.name)}</span><span class="r-val">\xD7${R.sessions} \xB7 ${ve(R.tokens)}</span></div>
      <div class="r-bar"><div class="r-fill" style="width:${Math.max(4,Math.round(R.tokens/ie*100))}%;background:${w[X%8]}"></div></div>
    </div>`).join("")||'<div class="dim">\u6682\u65E0\u9879\u76EE\u8BB0\u5F55</div>',le=e.top_skills||[],Ne=Math.max(1,...le.map(R=>R[1])),_e=le.slice(0,8).map(([R,X],Se)=>`
    <div class="r-item">
      <div class="r-top"><span class="r-name"><span class="sq" style="background:${w[(Se+2)%8]}"></span>${K(R)}</span><span class="r-val">\xD7${X}</span></div>
      <div class="r-bar"><div class="r-fill" style="width:${Math.max(5,Math.round(X/Ne*100))}%;background:${w[(Se+2)%8]}"></div></div>
    </div>`).join("")||'<div class="dim">\u6682\u65E0\u6280\u80FD\u52A0\u8F7D</div>',Pe=e.top_tools||[],He=Math.max(1,...Pe.map(R=>R[1])),$t=Pe.slice(0,8).map(([R,X],Se)=>`
    <div class="r-item">
      <div class="r-top"><span class="r-name"><span class="sq" style="background:${w[Se%8]}"></span>${K(R)}</span><span class="r-val">\xD7${ve(X)}</span></div>
      <div class="r-bar"><div class="r-fill" style="width:${Math.max(4,Math.round(X/He*100))}%;background:${w[Se%8]}"></div></div>
    </div>`).join("")||'<div class="dim">\u6682\u65E0\u5DE5\u5177\u8C03\u7528</div>',nt=e.top_programs||[],zt=Math.max(1,...nt.map(R=>R[1])),it=nt.slice(0,8).map(([R,X],Se)=>`
    <div class="r-item">
      <div class="r-top"><span class="r-name"><span class="sq" style="background:${w[(Se+1)%8]}"></span>${K(R)}</span><span class="r-val">\xD7${ve(X)}</span></div>
      <div class="r-bar"><div class="r-fill" style="width:${Math.max(4,Math.round(X/zt*100))}%;background:${w[(Se+1)%8]}"></div></div>
    </div>`).join("")||'<div class="dim">\u6682\u65E0\u547D\u4EE4\u6267\u884C</div>',ot=e.sessions||[],je={};
ot.forEach(R=>{
let X=R.workspace||"default-workspace";je[X]=(je[X]||0)+1});
let at=[["all",ot.length],...Object.entries(je)].map(([R,X])=>`
    <button class="btn ${C.selectedWs===R?"active":""}" data-ws="${K(R)}">${R==="all"?"\u5168\u90E8":K(R)} <span class="dim mono">${X}</span></button>
  `).join(""),ht=C.searchQuery.trim().toLowerCase(),Je=ot.filter(R=>!(C.selectedDate&&R.date_key!==C.selectedDate||C.selectedWs!=="all"&&(R.workspace||"default-workspace")!==C.selectedWs||(C.onlyStarred&&!R.starred)||(C.selectedTag&&!(R.tags||[]).includes(C.selectedTag))||ht&&!`${R.title} ${R.workspace} ${R.last_message} ${R.model} ${(R.tags||[]).join(" ")} ${R.note||""}`.toLowerCase().includes(ht))).sort((R,X)=>C.sortBy==="tokens"?(X.total_tokens||0)-(R.total_tokens||0):C.sortBy==="context"?(X.active_context_tokens||0)-(R.active_context_tokens||0):(X.updated_ts||0)-(R.updated_ts||0)),Me=Je.map(R=>{
let X=R.usage_pct_512||0;return`
      <div class="scard" data-open-session="${K(R.conversation_id)}">
        <div class="scard-hdr">
          <div class="scard-title">${R.is_running?'<span style="color:var(--green)">\u25CF </span>':""}${K(R.title)}</div>
          <div style="display:flex;align-items:center;gap:4px;flex-shrink:0">
            <button class="note-ico-btn ${R.starred?"starred":""}" data-star-cid="${K(R.conversation_id)}" type="button">${R.starred?"★":"☆"}</button>
            <button class="note-ico-btn ${R.note||((R.tags||[]).length)?"has-note":""}" data-note-cid="${K(R.conversation_id)}" type="button">✎</button>
            <div class="scard-time">${U0(R.updated_ts)}<br/>${R.date_key||""}</div>
          </div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          ${renderSourceBadge(R.source)}
          <span class="ws-tag">${K(R.workspace||"default-workspace")}</span>
          ${(R.tags||[]).slice(0,3).map(tg=>`<span class="note-tag-pill">#${K(tg)}</span>`).join("")}
          ${R.failure_count>0?`<span class="tpill fail">${trApp("重试","Retries")} ${R.failure_count}</span>`:""}
          <button class="scard-cmp-btn ${(C.compareA===R.conversation_id||C.compareB===R.conversation_id)?"picked":""}" data-pick-cmp="${K(R.conversation_id)}" title="${trApp("选 2 个会话进行 A/B 对比","Pick 2 sessions for A/B compare")}">${C.compareA===R.conversation_id?"A ✓":C.compareB===R.conversation_id?"B ✓":trApp("对比","A/B")}</button>
        </div>
        <div class="scard-mid">
          ${D0(X,ve(R.active_context_tokens),`${X}%`)}
          <div class="scard-stats">
            <div class="scard-stat-row"><span>\u8F6E\u6B21</span><strong>${R.turn_count||0} \u8F6E ${R.step_count||0} \u6B65</strong></div>
            <div class="scard-stat-row"><span>Token \u603B\u7528\u91CF</span><strong>${ve(R.total_tokens)}</strong></div>
            <div class="scard-stat-row"><span>\u603B\u9884\u4F30\u8D39\u7528</span><strong>${fmtCostApp(R.estimated_cost_usd)}</strong></div>
          </div>
        </div>
        <div class="scard-foot">\u6700\u540E\u6D88\u606F ${K(R.last_message||R.title)}</div>
      </div>`}).join("")||'<div class="loading" style="grid-column:1/-1;padding:28px">\u5F53\u524D\u7B5B\u9009\u6761\u4EF6\u4E0B\u6682\u65E0\u4F1A\u8BDD</div>';
return`
    <div class="wrap">
      <header class="topbar">
        <div class="top-left">
          <span class="page-title">\u4E0A\u4E0B\u6587\u6D1E\u5BDF</span>
          <span class="tag-pill">\u7EAF\u672C\u5730\u53EA\u8BFB \xB7 \u96F6\u8D26\u53F7\u98CE\u9669</span>
          ${t.running_count>0?`<span class="tag-pill" style="color:var(--green);border-color:rgba(34,197,94,0.4)">\u25CF ${t.running_count} \u4E2A\u4F1A\u8BDD\u8FD0\u884C\u4E2D</span>`:""}
          ${C.selectedDate?`<button class="btn active" id="btnClrDate">\u65E5\u671F\u7B5B\u9009: ${K(C.selectedDate)} \xD7</button>`:""}
        </div>
        <div class="top-left">
          <div class="seg-group">
            ${[["today",trApp("今天","24h")],["7d",trApp("近 7 天","7d")],["30d",trApp("近 30 天","30d")],["all",trApp("全部","All")]].map(([R,X])=>`
              <button class="seg-btn ${C.range===R?"active":""}" data-range="${R}">${X}</button>
            `).join("")}
          </div>
          <button class="btn" id="btnOpenCompare" title="${trApp("对比两个会话的耗时、缓存与费用","Compare two sessions side-by-side")}">⇄ ${trApp("会话对比","Compare")}</button>
          <button class="btn" id="btnOpenReport" title="${trApp("导出当前周期的复盘报告 (Markdown)","Export Period Review Report (Markdown)")}">↓ ${trApp("周报","Report")}</button>
          <button class="btn" id="btnRefreshGlobal">${C.loadingRange?trApp("同步中…","Syncing…"):trApp("↻ 刷新","↻ Refresh")}</button>
          <button class="btn cmdk-pill" id="btnAppCmdk" title="${trApp("极速命令面板 (⌘K / Ctrl+K)","Command Palette (⌘K / Ctrl+K)")}">⌘K</button>
          <div class="app-prefs-anchor">
            <button class="btn ${C.prefsOpen?"active":""}" id="btnAppPrefs" title="${trApp("偏好设置（主题 / 语言 / 币种）","Preferences (Theme / Language / Currency)")}">⚙</button>
            ${C.prefsOpen?`<div class="app-prefs-pop" id="appPrefsMenu">
              <div class="app-prefs-row"><span>${trApp("主题","Theme")}</span><div class="seg-group">
                <button class="seg-btn ${(!C.themePref||C.themePref==="auto")?"active":""}" data-apref-theme="auto">${trApp("跟随","Auto")}</button>
                <button class="seg-btn ${C.themePref==="dark"?"active":""}" data-apref-theme="dark">${trApp("深色","Dark")}</button>
                <button class="seg-btn ${C.themePref==="light"?"active":""}" data-apref-theme="light">${trApp("浅色","Light")}</button>
              </div></div>
              <div class="app-prefs-row"><span>${trApp("语言","Language")}</span><div class="seg-group">
                <button class="seg-btn ${getAppLang()==="zh"?"active":""}" data-apref-lang="zh">中文</button>
                <button class="seg-btn ${getAppLang()==="en"?"active":""}" data-apref-lang="en">EN</button>
              </div></div>
              <div class="app-prefs-row"><span>${trApp("币种","Currency")}</span><div class="seg-group">
                <button class="seg-btn ${C.ccy!=="CNY"?"active":""}" data-apref-ccy="USD">$ USD</button>
                <button class="seg-btn ${C.ccy==="CNY"?"active":""}" data-apref-ccy="CNY">¥ CNY</button>
              </div></div>
            </div>`:""}
          </div>
          <button class="btn ${C.upd?.has_update?"has-upd":""}" id="btnOpenUpdate">${C.upd?.has_update?`v${K(C.analytics?.plugin_meta?.version||"1.6.0")} → v${K(C.upd.latest_version)}`:`v${K(C.analytics?.plugin_meta?.version||"1.6.0")} · ${trApp("更新","Update")}`}</button>
        </div>
      </header>

      <section class="overview-row1">
        <div class="kpi-6">
          ${(()=>{let pc=e.period_compare||{},d=pc.deltas||{},hasP=Boolean(pc.has_prev),badge=(val,unit,invert)=>{if(!hasP||val===undefined||val===null)return"";let s=val>0?`+${val}${unit}`:`${val}${unit}`;let cls=val===0?"neutral":((val>0)!==invert?"good":"bad");return`<span class="kpi-delta ${cls}" title="${trApp("较上一同等周期变化","vs previous period")}">${s}</span>`};return`
          <div class="kpi-cell"><span class="k">${trApp("全部会话","Sessions")}${badge(d.sessions_pct,"%",!1)}</span><span class="v">${t.session_count}</span><span class="s">${trApp("运行中","Running")} ${t.running_count}</span></div>
          <div class="kpi-cell"><span class="k">${trApp("Token 消耗","Tokens")}${badge(d.tokens_pct,"%",!0)}</span><span class="v">${ve(t.total_tokens)}</span><span class="s">${trApp("轮次","Turns")} ${t.total_turns||0}</span></div>
          <div class="kpi-cell"><span class="k">${trApp("预估费用","Est. Cost")}${badge(d.cost_pct,"%",!0)}</span><span class="v">${fmtCostApp(t.estimated_cost_usd)}</span><span class="s">${trApp("累计重试","Retries")} ${t.total_failures}${badge(d.failures_pct,"%",!0)}</span></div>
          <div class="kpi-cell"><span class="k">${trApp("缓存命中","Cache Hit")}${badge(d.cache_pp,"pp",!1)}</span><span class="v">${uo(t.avg_cache_hit_rate)}</span><span class="s">${t.session_count} ${trApp("个会话","sessions")}</span></div>
          <div class="kpi-cell"><span class="k">${trApp("工具调用","Tool Calls")}</span><span class="v">${ve(t.total_tool_calls)}</span><span class="s">${trApp("工具耗时","Tool Time")} ${Re(t.tool_sec)}</span></div>
          <div class="kpi-cell"><span class="k">${trApp("活跃时长","Active Time")}</span><span class="v">${Re(t.total_active_sec)}</span><span class="s">${trApp("模型耗时","Model Time")} ${Re(t.model_sec)}</span></div>`})()}
        </div>

        <div class="card">
          <div class="card-hdr"><span>${trApp("近 7 天用量","7-Day Usage")}</span><span class="card-sub">${trApp("点击柱子按日筛选","Click bar to filter by day")}</span></div>
          <div class="d7-wrap">
            <div class="d7-bars">${i}</div>
            <div class="d7-dates">${a}</div>
            <div class="d7-legend">
              <span><span class="sq" style="background:#2563eb"></span>Token</span>
              <span><span class="sq" style="background:#22c55e"></span>${trApp("参考费用","Est. Cost")}</span>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-hdr"><span>${trApp("活跃度","Activity")}</span><span class="card-sub">${trApp("按星期排布 · 近 8 周","8-Week Heatmap")}</span></div>
          <div class="hm-box">
            <div class="hm-months"><span></span>${m}</div>
            <div class="hm-body">
              <div class="hm-wdays"><span>\u661F\u671F\u4E00</span><span></span><span>\u661F\u671F\u4E09</span><span></span><span>\u661F\u671F\u4E94</span><span></span><span></span></div>
              <div class="hm-cols">${p}</div>
            </div>
            <div style="display:flex;justify-content:flex-end;align-items:center;gap:4px;font-size:10px;color:var(--dim)">
              <span>\u5C11</span>
              <span class="sq" style="background:rgba(148,163,184,0.12);margin:0"></span>
              <span class="sq" style="background:rgba(59,130,246,0.32);margin:0"></span>
              <span class="sq" style="background:rgba(59,130,246,0.62);margin:0"></span>
              <span class="sq" style="background:#3b82f6;margin:0"></span>
              <span>\u591A</span>
            </div>
          </div>
        </div>
      </section>

      ${renderSourceAndNotesBar(e)}

      ${renderSavingsAndBudgetStrip(e)}

      <section class="overview-row2">
        <div class="card">
          <div class="card-hdr"><span>${trApp("Token 统计","Token Breakdown")}</span><span class="card-sub">${trApp("缓存命中","Cache Hit")} ${uo(t.avg_cache_hit_rate)}</span></div>
          <div class="donut-layout">${g}<div class="donut-items">${_}</div></div>
        </div>
        <div class="card">
          <div class="card-hdr"><span>${trApp("耗时统计","Timing Breakdown")}</span><span class="card-sub">${trApp("输出速度","Speed")} ${t.avg_tps||0} tok/s</span></div>
          <div class="donut-layout">${O}<div class="donut-items">${T}</div></div>
        </div>
      </section>

      <section class="overview-row3">
        <div class="card"><div class="card-hdr"><span>${trApp("项目分布","Workspaces")}</span><span class="card-sub">${L.length} ${trApp("个项目","projects")}</span></div><div class="r-list">${F}</div></div>
        <div class="card"><div class="card-hdr"><span>${trApp("技能加载","Skills Loaded")}</span><span class="card-sub">${le.length} ${trApp("个技能","skills")}</span></div><div class="r-list">${_e}</div></div>
        <div class="card"><div class="card-hdr"><span>${trApp("工具调用","Top Tools")}</span><span class="card-sub">${Pe.length} ${trApp("类工具","tools")}</span></div><div class="r-list">${$t}</div></div>
        <div class="card"><div class="card-hdr"><span>${trApp("命令执行","Top Commands")}</span><span class="card-sub">${nt.length} ${trApp("类程序","programs")}</span></div><div class="r-list">${it}</div></div>
      </section>

      ${(()=>{let ms=e.top_models||[],ps=e.projects||[];if(!ms.length&&!ps.length)return"";let rateCls=r=>r>=0.8?"hi":r>=0.5?"mid":"lo";return`
      <section class="eff-grid">
        <div class="card">
          <div class="card-hdr"><span>${trApp("模型缓存效率与费用榜","Model Cache Efficiency & Cost")}</span><span class="card-sub">${ms.length} ${trApp("个模型","models")}</span></div>
          <div class="eff-tbl">${ms.slice(0,6).map(m=>`
            <div class="eff-row">
              <span class="eff-name" title="${K(m.name)}">${K(m.name)}</span>
              <span class="eff-pill">${m.turns} ${trApp("轮","t")} (${m.pct}%)</span>
              <span class="eff-pill ${rateCls(m.cache_hit_rate||0)}">${trApp("缓存","Hit")} ${uo(m.cache_hit_rate||0)}</span>
              <span class="eff-pill">${fmtCostApp(m.cost_usd||0)}</span>
            </div>`).join("")||`<div class="dim">${trApp("暂无模型统计","No model stats")}</div>`}
          </div>
        </div>
        <div class="card">
          <div class="card-hdr"><span>${trApp("项目缓存效率与费用榜","Project Cache Efficiency & Cost")}</span><span class="card-sub">${ps.length} ${trApp("个项目","projects")}</span></div>
          <div class="eff-tbl">${ps.slice(0,6).map(p=>`
            <div class="eff-row">
              <span class="eff-name" title="${K(p.name)}">${K(p.name)}</span>
              <span class="eff-pill">${p.sessions} ${trApp("会话","sess")}</span>
              <span class="eff-pill ${rateCls(p.cache_hit_rate||0)}">${trApp("缓存","Hit")} ${uo(p.cache_hit_rate||0)}</span>
              <span class="eff-pill">${fmtCostApp(p.cost_usd||0)}</span>
            </div>`).join("")||`<div class="dim">${trApp("暂无项目统计","No project stats")}</div>`}
          </div>
        </div>
      </section>`})()}

      <section class="card">
        <div class="card-hdr">
          <span>${trApp("跨会话全文检索","Cross-Session Full-Text Search")}</span>
          <span class="card-sub">${C.xSearchLoading?trApp("检索中…","Searching…"):C.xSearchRes?trApp(`扫描 ${C.xSearchRes.scanned_sessions} 个会话 · 命中 ${C.xSearchRes.total_matches} 条`,`Scanned ${C.xSearchRes.scanned_sessions} sessions · ${C.xSearchRes.total_matches} hits`):trApp("搜历史命令 / 报错 / 文件 / 提问","Search commands, errors, files & prompts")}</span>
        </div>
        <div class="xsearch-bar">
          <input id="crossSearchInput" class="search-box" type="search" value="${K(C.xSearchQuery||"")}" placeholder="${trApp("输入关键词按回车检索所有历史会话（如 sqlite / 503 / ui.html）…","Type keywords & press Enter to search all sessions…")}" />
          <div class="seg-group">
            ${[["all",trApp("全部","All")],["command",trApp("命令","Cmd")],["error",trApp("报错","Error")],["file",trApp("文件","File")],["user",trApp("提问","Prompt")]].map(([k,lbl])=>`<button class="seg-btn ${(C.xSearchKind||"all")===k?"active":""}" data-xkind="${k}">${lbl}</button>`).join("")}
          </div>
          <button class="btn" id="btnRunCrossSearch">${C.xSearchLoading?trApp("检索中…","Searching…"):trApp("检索","Search")}</button>
          ${C.xSearchQuery?`<button class="btn" id="btnClrCrossSearch">${trApp("清空","Clear")}</button>`:""}
        </div>
        ${C.xSearchRes&&C.xSearchQuery?`<div class="xsearch-list">${(C.xSearchRes.items||[]).length?(C.xSearchRes.items||[]).map(it=>`
          <div class="xsearch-hit k-${K(it.kind)}" data-open-hit="${K(it.conversation_id)}" data-hit-kind="${K(it.kind)}">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap" class="mono">
              <span class="ws-tag">${it.kind==="command"?trApp("命令","Cmd"):it.kind==="error"?trApp("报错","Error"):it.kind==="file"?trApp("文件","File"):trApp("提问","Prompt")}</span>
              <strong>#${it.idx}</strong>
              <span style="font-weight:600;color:var(--text)">${K(it.session_title)}</span>
              <span class="ws-tag">${K(it.workspace)}</span>
              <span class="dim" style="margin-left:auto">${Jv(it.created_ts)}</span>
            </div>
            <div style="font-size:11.5px;color:var(--text)">${K(it.summary)}</div>
            ${it.snippet&&it.snippet!==it.summary?`<div class="mono muted" style="font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${K(it.snippet)}</div>`:""}
          </div>`).join(""):'<div class="dim" style="padding:12px;text-align:center">'+trApp("未在当前时间范围内找到匹配记录","No matches in the selected time range")+'</div>'}</div>`:""}
      </section>

      <section class="filter-strip">
        <strong style="font-size:13px">${trApp("会话","Sessions")} <span class="muted mono">${Je.length}</span></strong>
        <input id="globalSearch" class="search-box" type="search" value="${K(C.searchQuery)}" placeholder="${trApp("搜索标题 / 工作区 / 最后消息…","Filter title, workspace or last prompt…")}" />
        <div class="seg-group" style="margin-left:auto">
          ${[["recent",trApp("最近更新","Recent")],["tokens",trApp("Token 总用量","Tokens")],["context",trApp("当前上下文","Context")]].map(([R,X])=>`
            <button class="seg-btn ${C.sortBy===R?"active":""}" data-sort="${R}">${X}</button>
          `).join("")}
        </div>
      </section>

      <div class="ws-chips">${at}</div>
      <section class="cards-wall">${Me}</section>
    </div>`}
function q0(){
if(C.loadingSession&&!C.sessionData)return`<div class="wrap"><button class="btn" id="btnBackOverview" style="align-self:flex-start">← ${trApp("返回上下文洞察","Back to Insights")}</button><div class="loading">${trApp("正在加载会话全景数据…","Loading session details…")}</div></div>`;
let e=C.sessionData;
if(!e||!e.session)return`<div class="wrap"><button class="btn" id="btnBackOverview" style="align-self:flex-start">← ${trApp("返回上下文洞察","Back to Insights")}</button><div class="loading">${trApp("未找到会话数据","Session not found")}</div></div>`;
let t=e.session,n=e.stats||{},o=e.context||{},r=(e.user_turns||[]).length,i="";
return C.subTab==="stats"?i=L0(e):C.subTab==="context"?i=V0(e):C.subTab==="fleet"?i=Z0(e):C.subTab==="live"?i=F0(e):i=H0(e),`
    <div class="wrap">
      <header class="topbar" style="padding-bottom:0">
        <div class="top-left">
          ${C.auxWorkbench?"":`<button class="btn" id="btnBackOverview">← ${trApp("上下文洞察","Insights")}</button>`}
          ${C.auxWorkbench&&Array.isArray(e.sessions)&&e.sessions.length>1?`<select id="auxSessionSel" class="cb-sel" style="max-width:220px">${e.sessions.map(s=>`<option value="${K(s.conversation_id)}" ${s.conversation_id===t.conversation_id?"selected":""}>${s.is_running?"● ":""}${K(s.title)}</option>`).join("")}</select>`:`<span class="page-title">${K(t.title)}</span>`}
          <span class="tag-pill" style="${t.is_running?"color:var(--green)":""}">${t.is_running?trApp("● 运行中 · 静默 ","● Running · Idle ")+Re(n.silence_seconds):trApp("已结束","Idle")}</span>
          <span class="tag-pill">#${n.latest_step||0} ${trApp("步","steps")} · ${r} ${trApp("轮","turns")}</span>
          ${n.failure_count>0?`<span class="tpill fail">${trApp("API 重试","Retries")} ${n.failure_count}</span>`:""}
        </div>
        <div class="top-left">
          <button class="btn" id="btnToggleLangApp">${getAppLang()==="en"?"中文":"EN"}</button>
          <button class="btn" id="btnToggleCcy" title="${trApp("切换费用币种 ($ / ¥)","Toggle Currency")}">${C.ccy==="CNY"?"¥":"$"}</button>
          <button class="btn" id="btnToggleThemeApp" title="${trApp("主题模式","Theme")}">${C.themePref==="dark"?"☾":C.themePref==="light"?"☀":"◐"}</button>
          <button class="btn" id="btnExportMdApp" title="${trApp("复制当前会话 Markdown 复盘报告（已脱敏）","Copy Redacted Session Markdown")}">${C.exportDone?trApp("✓ 已复制","✓ Copied"):trApp("导出 MD","Export MD")}</button>
          <button class="btn" id="btnReloadSession">${C.loadingSession?trApp("刷新中…","Syncing…"):trApp("↻ 刷新","↻ Refresh")}</button>
          ${C.auxWorkbench?`<button class="btn ${C.upd?.has_update?"has-upd":""}" id="btnOpenUpdate">v${K(e.plugin_meta?.version||"1.2.0")}</button>`:""}
        </div>
      </header>
      ${(e.diagnostics?.items?.length)?`<div style="display:flex;flex-direction:column;gap:6px">${e.diagnostics.items.map(di=>`<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 12px;border-radius:8px;font-size:12px;background:${di.level==="critical"?"rgba(239,68,68,0.12)":"rgba(234,179,8,0.11)"};border:1px solid ${di.level==="critical"?"rgba(239,68,68,0.4)":"rgba(234,179,8,0.36)"};color:${di.level==="critical"?"var(--red)":"var(--amber)"}"><span style="flex:1"><strong>\u26A0 ${K(di.title)}</strong>${di.suggestion?` \xB7 <span style="opacity:0.9">${K(di.suggestion)}</span>`:""}</span>${di.copy_cmd?`<button class="btn" data-diagcopy="${K(di.copy_cmd)}" style="padding:2px 8px;font-size:11px">\u590D\u5236 ${K(di.copy_cmd)}</button>`:""}</div>`).join("")}</div>`:""}

      <nav class="sub-nav">
        ${[["live",`${trApp("实时流","Live")} (${(e.steps||[]).length})`],["context",`${trApp("上下文","Context")} (${o.usage_pct||0}%)`],["stats",`${trApp("统计","Turns")} (${r})`],["fleet",trApp("编队","Fleet")],["activity",trApp("命令 & 文件","Cmds & Files")]].map(([a,s])=>`<button class="sub-tab ${C.subTab===a?"active":""}" data-stab="${a}">${s}</button>`).join("")}
      </nav>

      ${i}
    </div>`}
function gz(e,t,n,o,r){
let i=Math.max(.01,(e||0)+(t||0)+(n||0)+(o||0));
return`
    <div class="dur-bar-cell">
      <div class="dur-track" title="\u9996Token\u7B49\u5F85 ${Re(e)} | \u6A21\u578B\u751F\u6210 ${Re(t)} | \u5DE5\u5177 ${Re(n)} | \u91CD\u8BD5 ${Re(o)}">
        <div style="width:${((e||0)/i*100).toFixed(1)}%;background:#3b82f6"></div>
        <div style="width:${((t||0)/i*100).toFixed(1)}%;background:#22d3ee"></div>
        <div style="width:${((n||0)/i*100).toFixed(1)}%;background:#f59e0b"></div>
        <div style="width:${((o||0)/i*100).toFixed(1)}%;background:#ef4444"></div>
      </div>
      <span class="mono" style="width:56px;text-align:right">${Re(r)}</span>
    </div>`}
function L0(e){
let t=e.user_turns||[],n=C.turnsOrder==="desc"?t.slice().reverse():t,o={run_command:"#3b82f6",edit_file:"#f59e0b",write_file:"#22c55e",read_file:"#38bdf8",search_web:"#a855f7"},r=n.map(i=>{
let a=C.openTurns.has(i.turn_num),s=[i.failed_tools>0?`<span class="tpill fail">\u5931\u8D25 ${i.failed_tools}</span>`:"",...(i.tools||[]).map(([l,d])=>`<span class="tpill"><span class="sq" style="background:${o[l]||"#94a3b8"};border-radius:50%"></span>${K(l)} \xD7${d}</span>`),i.output_chars>0?`<span class="tpill muted">\u2192 ${ve(i.output_chars)} \u5B57\u7B26</span>`:""].join(""),c="";return a&&Array.isArray(i.substeps)&&(c=(i.substeps.length?`<tr class="sub-detail-row"><td colspan="11">${renderAppTurnGantt(i)}</td></tr>`:"")+i.substeps.map(l=>{
let d=`${i.turn_num}:${l.sub_num}`,m=C.openSubsteps.has(d),p=m?`
          <tr class="sub-detail-row">
            <td colspan="11">
              <div class="detail-box">
                ${l.errors?.length?`<div style="color:var(--red)" class="mono">\u2715 \u91CD\u8BD5\u8BB0\u5F55\uFF1A${l.errors.map(K).join(" | ")}</div>`:""}
                ${l.reply_text?`<div><div class="dim mono" style="margin-bottom:4px">\u56DE\u7B54 \xB7 ${l.reply_chars} \u5B57\u7B26</div><div class="detail-pre">${K(l.reply_text)}</div></div>`:""}
                ${l.thought_text?`<div><div class="dim mono" style="margin-bottom:4px">\u601D\u8003\u6458\u8981</div><div class="detail-pre" style="color:var(--muted)">${K(l.thought_text)}</div></div>`:""}
                ${l.tools?.length?`
                  <div>
                    <div class="dim mono" style="margin-bottom:4px">\u6B65\u9AA4\u52A8\u4F5C (${l.tools.length})</div>
                    <div style="display:flex;flex-direction:column;gap:4px">
                      ${l.tools.map(h=>`<div class="l-code">#${h.idx} [${K(h.name)}] ${K(h.command||h.summary)} ${h.exit_code!==null&&h.exit_code!==void 0?`(exit ${h.exit_code})`:""} \xB7 ${Re(h.dur_s)}</div>`).join("")}
                    </div>
                  </div>`:""}
              </div>
            </td>
          </tr>`:"";return`
          <tr class="sub-row" data-toggle-sub="${K(d)}" style="cursor:pointer">
            <td class="mono" style="padding-left:22px">\u7B2C ${l.sub_num} \u6B65 \xB7 <span style="color:var(--cyan)">${m?"\u6536\u8D77":"\u8BE6\u60C5"}</span></td>
            <td class="mono muted">${A0(l.ts_ms)}</td>
            <td style="max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${K(l.action_summary)}</td>
            <td class="mono">${l.context_tokens?ve(l.context_tokens):"\u2014"}</td>
            <td class="mono">${l.output_tokens?ve(l.output_tokens):"\u2014"}</td>
            <td class="mono">${l.context_tokens?uo(l.cache_hit_rate):"\u2014"}</td>
            <td class="mono">${Re(l.ttft_s)}</td>
            <td class="mono">${Re(l.model_s)}</td>
            <td class="mono">${l.tps?l.tps+" tok/s":"\u2014"}</td>
            <td class="mono">${l.tool_s?Re(l.tool_s):"\u2014"}</td>
            <td>${gz(l.wait_s,l.gen_s,l.tool_s,l.retry_s,l.total_s)}</td>
          </tr>
          ${p}`}).join("")),`
      <tr class="turn-row ${a?"open":""}" data-toggle-turn="${i.turn_num}">
        <td class="mono">
          <strong>\u7B2C ${i.turn_num} \u8F6E</strong> \xB7 <span style="color:var(--cyan)">${Jv(i.created_ts)}</span>
          ${i.retry_count>0?`<span class="tpill retry">\u91CD\u8BD5 ${i.retry_count} \u6B21</span>`:""}
        </td>
        <td style="max-width:240px;font-weight:500">${K(i.trigger)}</td>
        <td style="max-width:300px">${s||`<span class="muted">${K(i.reply_preview||"\u76F4\u63A5\u56DE\u590D")}</span>`}</td>
        <td class="mono"><strong>${ve(i.context_tokens)}</strong></td>
        <td class="mono">${ve(i.output_tokens)}</td>
        <td class="mono">${uo(i.cache_hit_rate)}</td>
        <td class="mono">${Re(i.ttft_s)}</td>
        <td class="mono">${Re(i.model_s)}</td>
        <td class="mono">${i.tps?i.tps+" tok/s":"\u2014"}</td>
        <td class="mono">${i.tool_s?Re(i.tool_s):"\u2014"}</td>
        <td>${gz(i.wait_s,i.gen_s,i.tool_s,i.retry_s,i.total_s)}</td>
      </tr>
      ${c}`}).join("");
return`
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <span class="muted">\u70B9\u51FB\u4EFB\u610F\u8F6E\u6B21\u884C\u5C55\u5F00\u5B50\u6B65\u9AA4\uFF0C\u70B9\u51FB\u5B50\u6B65\u9AA4\u300C\u8BE6\u60C5\u300D\u67E5\u770B\u5B8C\u6574\u56DE\u7B54\u3001\u601D\u8003\u4E0E\u771F\u5B9E\u547D\u4EE4\uFF08\u84DD=\u9996Token\u7B49\u5F85 \xB7 \u9752=\u6A21\u578B\u751F\u6210 \xB7 \u6A59=\u5DE5\u5177 \xB7 \u7EA2=\u91CD\u8BD5\uFF09</span>
      <div style="display:flex;gap:6px">
        <div class="seg-group">
          <button class="seg-btn ${C.turnsOrder==="desc"?"active":""}" data-torder="desc">\u6700\u65B0\u5728\u524D</button>
          <button class="seg-btn ${C.turnsOrder==="asc"?"active":""}" data-torder="asc">\u6309\u65F6\u95F4\u987A\u5E8F</button>
        </div>
        <button class="btn" id="btnToggleAllTurns">${C.openTurns.size>0?"\u6536\u8D77\u5168\u90E8":"\u5C55\u5F00\u5168\u90E8"}</button>
      </div>
    </div>
    <div class="turn-table-wrap">
      <table class="turn-tbl">
        <thead>
          <tr>
            <th>\u8F6E\u6B21 / \u6B65\u9AA4</th><th>\u89E6\u53D1</th><th>\u6267\u884C\u5185\u5BB9</th><th>\u4E0A\u4E0B\u6587</th><th>\u8F93\u51FA</th>
            <th>\u7F13\u5B58\u547D\u4E2D</th><th>\u9996 token</th><th>\u6A21\u578B\u7528\u65F6</th><th>\u8F93\u51FA\u901F\u5EA6</th><th>\u5DE5\u5177\u7528\u65F6</th><th>\u603B\u7528\u65F6</th>
          </tr>
        </thead>
        <tbody>${r||'<tr><td colspan="11" class="loading">\u6682\u65E0\u8F6E\u6B21\u8BB0\u5F55</td></tr>'}</tbody>
      </table>
    </div>`}
function fmtCostApp(u){
let v=Number(u||0);
return C.ccy==="CNY"?`\xA5${(v*7.2).toFixed(2)}`:`$${v.toFixed(2)}`}
const CTX_CAT_DEF=[{key:"system",label:"\u7CFB\u7EDF\u63D0\u793A\u4E0E\u6CE8\u5165",color:"#6366f1"},{key:"tool_def",label:"\u5DE5\u5177\u8C03\u7528\u4E0E\u53C2\u6570",color:"#f59e0b"},{key:"user",label:"\u7528\u6237\u6D88\u606F",color:"#22c55e"},{key:"skill",label:"\u6280\u80FD\u6CE8\u5165",color:"#a855f7"},{key:"assistant",label:"\u52A9\u624B\u6D88\u606F\u4E0E\u601D\u8003",color:"#38bdf8"},{key:"tool_result",label:"\u5DE5\u5177\u7ED3\u679C",color:"#14b8a6"}];
function renderMiniMdApp(txt,q=""){
let s=K(String(txt||""));
s=s.replace(/```[^\n]*\n([\s\S]*?)```/g,(_,c)=>`<pre><code>${c}</code></pre>`).replace(/^###\s+(.+)$/gm,"<h4>$1</h4>").replace(/^##\s+(.+)$/gm,"<h3>$1</h3>").replace(/`([^`\n]+)`/g,"<code>$1</code>").replace(/\*\*([^*\n]+)\*\*/g,"<strong>$1</strong>").replace(/\n/g,"<br>");
if(q&&q.trim()){
try{
let r=new RegExp(`(${q.trim().replace(/[.*+?^${}()|[\]\\]/g,"\\$&")})`,"gi");
s=s.replace(/(>[^<]*<)/g,seg=>seg.replace(r,"<mark>$1</mark>"))}
catch{}}
return s}
function buildCtxTlSvg(turns,mode,pinnedIdx,focusedCat,gran,overlay){
if(!turns||!turns.length)return'<div class="muted" style="padding:20px;text-align:center">\u6682\u65E0\u66F2\u7EBF</div>';
let series=gran==="turn"?Array.from(turns.reduce((m,t,idx)=>{
let tn=t.turn_num||(idx+1),cur=m.get(tn);if(!cur)m.set(tn,{...t,_origIdx:idx,dur_s:Number(t.dur_s||0),delta_cats:{...(t.delta_cats||{})}});else{
cur.step_index=t.step_index,cur._origIdx=idx,cur.total=t.total,cur.cats=t.cats||cur.cats,cur.dur_s=Math.round((cur.dur_s+Number(t.dur_s||0))*10)/10,cur.tps=t.tps||cur.tps,cur.cache_hit_rate=t.cache_hit_rate,cur.compacted=cur.compacted||t.compacted,cur.had_error=cur.had_error||t.had_error;if(t.delta_cats)for(let c of CTX_CAT_DEF)cur.delta_cats[c.key]=(cur.delta_cats[c.key]||0)+(t.delta_cats[c.key]||0)}return m},new Map).values()):turns.map((t,idx)=>({...t,_origIdx:idx}));
let W=540,H=168,padL=46,padR=overlay!=="none"?40:12,padT=16,padB=20,plotW=W-padL-padR,plotH=H-padT-padB,n=series.length,xOf=i=>padL+(n===1?plotW/2:i/(n-1)*plotW),cats=focusedCat?CTX_CAT_DEF.filter(c=>c.key===focusedCat):CTX_CAT_DEF,getVal=(pt,k)=>{
let src=mode==="delta"?pt.delta_cats:pt.cats;
if(src&&typeof src[k]=="number")return Math.max(0,src[k]);
return!focusedCat&&k==="tool_result"?Math.max(0,mode==="delta"?Math.abs(pt.delta||0):(pt.total||0)):0},totals=series.map(pt=>cats.reduce((sum,c)=>sum+getVal(pt,c.key),0)),maxY=Math.max(100,...totals),yOf=v=>padT+plotH-Math.max(0,v)/maxY*plotH,grid="";
for(let g=0;g<=3;g++){
let v=maxY*g/3,y=yOf(v);
grid+=`<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W-padR}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="${g===0?"0":"2,3"}"/>`,grid+=`<text x="${padL-5}" y="${(y+3).toFixed(1)}" text-anchor="end" fill="#64748b" font-size="9" font-family="ui-monospace,monospace">${ve(Math.round(v))}</text>`}
let base=new Array(n).fill(0),areas="";
for(let cat of cats){
let top=[],bot=[];
for(let i=0;i<n;i++){
let x=xOf(i).toFixed(1),bv=base[i],tv=bv+getVal(series[i],cat.key);
base[i]=tv,top.push(`${x},${yOf(tv).toFixed(1)}`),bot.push(`${x},${yOf(bv).toFixed(1)}`)}
if(n===1){
let yT=yOf(base[0]).toFixed(1),yB=yOf(base[0]-getVal(series[0],cat.key)).toFixed(1);
areas+=`<rect x="${padL+10}" y="${yT}" width="${Math.max(8,plotW-20)}" height="${Math.max(1,Number(yB)-Number(yT))}" fill="${cat.color}" opacity="0.84"/>`}
else areas+=`<path d="M ${top.join(" L ")} L ${bot.reverse().join(" L ")} Z" fill="${cat.color}" opacity="${focusedCat?"0.88":"0.80"}"/>`}
let ovHtml="";
if(overlay!=="none"&&n>=2){
let ovVals=series.map(pt=>overlay==="tps"?Number(pt.tps||0):overlay==="cache"?Math.round(Number(pt.cache_hit_rate||0)*100):Number(pt.dur_s||0)),ovMax=overlay==="cache"?100:Math.max(1,...ovVals),ovCol=overlay==="tps"?"var(--amber)":overlay==="cache"?"var(--green)":"var(--blue)",ovPts=ovVals.map((v,i)=>`${xOf(i).toFixed(1)},${(padT+plotH-v/ovMax*plotH).toFixed(1)}`).join(" ");
ovHtml+=`<polyline points="${ovPts}" fill="none" stroke="${ovCol}" stroke-width="1.5" opacity="0.92"/>`;
let fOv=v=>overlay==="cache"?`${Math.round(v)}%`:overlay==="tps"?`${Math.round(v)}`:`${v.toFixed(0)}s`;
for(let g=1;g<=3;g++){
let v=ovMax*g/3,y=padT+plotH-g/3*plotH;
ovHtml+=`<text x="${W-padR+5}" y="${(y+3).toFixed(1)}" text-anchor="start" fill="${ovCol}" opacity="0.82" font-size="8.5" font-family="ui-monospace,monospace">${fOv(v)}</text>`}}
let flags="",hits="",hitW=n>1?plotW/(n-1):plotW;
series.forEach((pt,i)=>{
let cx=xOf(i),sel=pt._origIdx===pinnedIdx;pt.compacted?flags+=`<circle cx="${cx.toFixed(1)}" cy="7" r="3" fill="#facc15"/>`:pt.had_error&&(flags+=`<circle cx="${cx.toFixed(1)}" cy="7" r="2.8" fill="#ef4444"/>`),sel&&(flags+=`<line x1="${cx.toFixed(1)}" y1="${padT}" x2="${cx.toFixed(1)}" y2="${H-padB}" stroke="var(--text)" stroke-width="1.2" stroke-dasharray="2,2" opacity="0.85"/><circle cx="${cx.toFixed(1)}" cy="${yOf(totals[i]).toFixed(1)}" r="3.6" fill="var(--text)" stroke="var(--bg)" stroke-width="1.2"/>`);let hx=Math.max(padL,cx-hitW/2),hw=Math.max(4,Math.min(W-padR-hx,hitW));hits+=`<rect class="ctx-tl-hit" data-ti="${pt._origIdx}" x="${hx.toFixed(1)}" y="${padT}" width="${hw.toFixed(1)}" height="${plotH}" fill="transparent" style="cursor:pointer"/>`});
let xIdxs=n<=5?series.map((_,i)=>i):[0,Math.floor(n/3),Math.floor(2*n/3),n-1],xTicks="";
for(let i of new Set(xIdxs)){
let pt=series[i],lbl=gran==="turn"?`T${pt.turn_num||i+1}`:`#${pt.step_index}`;
xTicks+=`<text x="${xOf(i).toFixed(1)}" y="${H-5}" text-anchor="middle" fill="#64748b" font-size="9" font-family="ui-monospace,monospace">${lbl}</text>`}
return`<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" style="display:block">${grid}${areas}${ovHtml}${flags}${xTicks}${hits}</svg>`}
function V0(e){
let t=e.context||{},n=t.timing_summary||{wait_s:0,gen_s:0,tool_s:0,retry_s:0,total_s:0,segments:[]},o=(t.breakdown||[]).filter(w=>w.key!=="remaining").map(w=>({...w,val:w.tokens})),r=Hd(o,94,11,ve(t.cumulative_tokens),"\u7D2F\u8BA1\u91CF"),i=[{label:"\u6A21\u578B\u7B49\u5F85 (TTFT)",color:"#3b82f6",val:n.wait_s},{label:"\u6A21\u578B\u601D\u8003\u4E0E\u56DE\u590D",color:"#a855f7",val:n.gen_s},{label:"\u5DE5\u5177\u6267\u884C",color:"#22c55e",val:n.tool_s},{label:"\u91CD\u8BD5\u635F\u8017",color:"#ef4444",val:n.retry_s}],a=Math.max(1,n.total_s||1),s=Hd(i,94,11,Re(n.total_s),"\u603B\u8017\u65F6"),c={wait:"#3b82f6",gen:"#a855f7",tool:"#22c55e",retry:"#ef4444"},l=(n.segments||[]).map(([w,L])=>`<div style="flex:${Math.max(.2,L)};background:${c[w]||"#64748b"}" title="${w}: ${L}s"></div>`).join(""),d=t.turns||[],m=C.pinnedTurnIdx!==null&&C.pinnedTurnIdx<d.length?C.pinnedTurnIdx:d.length?d.length-1:null,p=m!==null?d[m]:null,tlMode=C.tlMode||"total",tlGran=C.tlGran||"step",tlOv=C.tlOv||"dur",fCat=C.focusedCat||null,cbMode=C.cbMode||"full",cbCmp=C.cbCmp||"step",cbSort=C.cbSort||"size",cbRmode=C.cbRmode||"md",cbQ=C.cbQuery||"",bCats=(t.browser_categories&&t.browser_categories.length)?t.browser_categories:(t.context_browser||[]),fCatObj=fCat?bCats.find(w=>w.key===fCat):null,catsSnap=p?.cats||null,dSnap=cbCmp==="turn"?(p?.turn_diff_cats||p?.delta_cats||null):(p?.step_diff_cats||p?.delta_cats||null),estTot=bCats.reduce((sum,w)=>sum+(catsSnap?Number(catsSnap[w.key]||0):Number(w.approx_tokens||0)),0),propBar=bCats.map(w=>{
let val=catsSnap?Number(catsSnap[w.key]||0):Number(w.approx_tokens||0),pw=estTot>0?Math.max(.6,val/estTot*100):0,dim=fCat&&fCat!==w.key?"dim":"";return`<div class="cb-prop-seg ${dim}" data-focus-cat="${K(w.key)}" style="width:${pw.toFixed(2)}%;background:${w.color}" title="${K(w.label)}: \u2248${ve(val)}"></div>`}).join(""),catLegend=bCats.map(w=>{
let val=catsSnap?Number(catsSnap[w.key]||0):Number(w.approx_tokens||0),pct=p?.total>0?Math.round(val/p.total*100):Math.round(w.pct||0),dim=fCat&&fCat!==w.key?"opacity:0.45":"";return`<span data-focus-cat="${K(w.key)}" style="cursor:pointer;display:inline-flex;align-items:center;gap:4px;font-size:11px;${dim}"><span class="sq" style="background:${w.color}"></span>${K(w.label)} <strong class="mono">\u2248${ve(val)}</strong> <span class="muted">${pct}%</span></span>`}).join(""),O=buildCtxTlSvg(d,tlMode,m,fCat,tlGran,tlOv),T=bCats.map(w=>{
let L=C.openBrowserKeys.has(w.key),isF=fCat===w.key,dTok=dSnap?Number(dSnap[w.key]||0):Number(w.delta_tokens||0),cTok=cbMode==="delta"?dTok:(catsSnap?Number(catsSnap[w.key]||0):Number(w.approx_tokens||0)),cPct=p?.total>0?Math.round(Math.abs(cTok)/p.total*1000)/10:(w.pct||0),body="";if(L){
let items=(w.items||[]).slice();if(p&&C.pinnedTurnIdx!==null&&w.key!=="tool_def")items=items.filter(it=>!it.step_idx||it.step_idx<=p.step_index);let ql=cbQ.trim().toLowerCase();if(ql)items=items.filter(it=>`${it.title||""} ${it.meta||""} ${it.content||it.preview||""}`.toLowerCase().includes(ql));cbSort==="size"?items.sort((x,y)=>(y.tokens||0)-(x.tokens||0)):cbSort==="count"?items.sort((x,y)=>(y.count||1)-(x.count||1)||(y.tokens||0)-(x.tokens||0)):items.sort((x,y)=>String(x.title||"").localeCompare(String(y.title||"")));body=`<div class="cb-body" style="gap:6px"><div class="cb-tools-bar"><input class="cb-search" id="cbSearchApp" placeholder="\u6309\u540D\u79F0\u3001\u53C2\u6570\u6216\u5185\u5BB9\u8FC7\u6EE4\u2026" value="${K(cbQ)}"/><div class="seg-group"><button class="seg-btn ${cbSort==="size"?"active":""}" data-cbsort="size">\u6309\u5927\u5C0F</button><button class="seg-btn ${cbSort==="count"?"active":""}" data-cbsort="count">\u6309\u6B21\u6570</button><button class="seg-btn ${cbSort==="name"?"active":""}" data-cbsort="name">\u6309\u540D\u79F0</button></div></div>${items.map(it=>{let iid=it.id||`${w.key}-${it.step_idx||it.idx}`,openIt=C.openCbItemId===iid,rawT=it.content||it.preview||"",lCnt=it.lines||(rawT?rawT.split("\n").length:0);return`<div class="cb-item"><div class="cb-item-hdr" data-cbitem="${K(iid)}"><span class="dim">${openIt?"\u25BE":"\u25B8"}</span><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${K(it.title||it.preview||"")}</span>${it.meta?`<span class="ws-tag">${K(it.meta)}</span>`:""}<span class="mono" style="color:var(--yellow)">\u2248${ve(it.tokens||0)}</span></div>${openIt?`<div class="cb-viewer"><div class="cb-viewer-bar"><span style="color:${w.color};font-weight:700">${K(w.label)}</span><span>\xB7 ${lCnt} \u884C</span><div class="seg-group" style="margin-left:auto"><button class="seg-btn ${cbRmode==="raw"?"active":""}" data-cbrm="raw">\u539F\u6587</button><button class="seg-btn ${cbRmode==="md"?"active":""}" data-cbrm="md">Markdown</button></div><button class="btn" data-cbcopy="${K(iid)}" style="padding:2px 8px;font-size:11px">\u590D\u5236</button></div>${cbRmode==="raw"?`<pre class="cb-viewer-raw">${K(rawT)}</pre>`:`<div class="cb-viewer-md">${renderMiniMdApp(rawT,cbQ)}</div>`}</div>`:""}</div>`}).join("")||'<div class="dim" style="padding:8px">\u65E0\u5339\u914D\u6761\u76EE</div>'}</div>`}return`
      <div class="cb-row ${isF?"focused":""}" style="border-left-color:${w.color}">
        <div class="cb-hdr" data-cb="${K(w.key)}">
          <span>${L?"\u25BE":"\u25B8"}</span>
          <span style="display:inline-flex;align-items:center;gap:6px"><span class="sq" style="background:${w.color}"></span><span>${K(w.label)}</span><span class="muted mono">${w.count} \u9879</span>${dTok!==0?`<span class="mono" style="color:${dTok>0?"var(--green)":"var(--cyan)"};font-size:10.5px">${dTok>0?"+":""}${ve(dTok)}</span>`:""}</span>
          <span class="mono" style="margin-left:auto">${cbMode==="delta"&&cTok>0?"+":"\u2248"}${ve(cTok)} <span class="muted">${cPct}%</span></span>
        </div>
        ${body}
      </div>`}).join("");
return`
    <div class="overview-row2">
      <div class="card">
        <div class="card-hdr"><span>Token \u7EDF\u8BA1</span><span class="card-sub">\u7F13\u5B58\u547D\u4E2D ${uo(t.avg_cache_hit_rate)}</span></div>
        <div class="donut-layout">
          ${r}
          <div class="donut-items">${o.map(w=>`<div class="d-item"><div class="d-item-top"><span><span class="sq" style="background:${w.color}"></span>${K(w.label)}</span><strong class="mono">${ve(w.tokens)}</strong></div></div>`).join("")}</div>
        </div>
      </div>
      <div class="card">
        <div class="card-hdr"><span>\u8017\u65F6\u7EDF\u8BA1</span><span class="card-sub">\u8F93\u51FA\u901F\u5EA6 ${t.avg_tps||0} tok/s</span></div>
        <div class="donut-layout">
          ${s}
          <div class="donut-items">${i.map(w=>`<div class="d-item"><div class="d-item-top"><span><span class="sq" style="background:${w.color}"></span>${K(w.label)}</span><strong class="mono">${(w.val/a*100).toFixed(1)}% (${Re(w.val)})</strong></div></div>`).join("")}</div>
        </div>
        <div class="seg-bar">${l}</div>
      </div>
    </div>

    <div class="overview-row2">
      <div class="card">
        <div class="card-hdr"><span>\u5F53\u524D\u4E0A\u4E0B\u6587</span><span class="card-sub">${K(t.model||"")}</span></div>
        <div style="display:flex;justify-content:space-between;align-items:baseline">
          <span class="mono" style="font-size:20px;font-weight:700">${ve(t.active_context_tokens)} <span class="muted" style="font-size:12px">/ 512.0K tokens</span></span>
          <span class="mono" style="font-size:18px;font-weight:700;color:var(--cyan)">${t.usage_pct||0}% <span class="muted" style="font-size:11px">\u5DF2\u7528</span></span>
        </div>
        <div class="cb-prop-bar">${propBar}</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px">${catLegend}</div>
        <div class="tl-bar-row" style="margin-top:4px;padding-top:8px;border-top:1px solid var(--border)">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <strong style="font-size:12px">\u4E0A\u4E0B\u6587\u65F6\u95F4\u7EBF</strong>
            <button class="btn ${!fCat?"active":""}" id="btnAppTlOvAll" style="padding:2px 8px;font-size:11px">\u603B\u89C8</button>
            ${fCatObj?`<button class="btn" id="btnAppClrF" style="padding:2px 8px;font-size:11px;border-color:${fCatObj.color};color:${fCatObj.color}">\u25CF ${K(fCatObj.label)} \xD7</button>`:""}
          </div>
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
            <div class="seg-group">
              <button class="seg-btn ${tlOv==="dur"?"active":""}" data-tlov="dur">\u8017\u65F6</button>
              <button class="seg-btn ${tlOv==="tps"?"active":""}" data-tlov="tps">\u541E\u5410\u7387</button>
              <button class="seg-btn ${tlOv==="cache"?"active":""}" data-tlov="cache">\u7F13\u5B58</button>
            </div>
            <div class="seg-group">
              <button class="seg-btn ${tlGran==="step"?"active":""}" data-tlgran="step">\u6B65\u9AA4</button>
              <button class="seg-btn ${tlGran==="turn"?"active":""}" data-tlgran="turn">\u8F6E\u6B21</button>
            </div>
            <div class="seg-group">
              <button class="seg-btn ${tlMode==="total"?"active":""}" data-tlmode="total">\u5168\u91CF</button>
              <button class="seg-btn ${tlMode==="delta"?"active":""}" data-tlmode="delta">\u589E\u91CF</button>
            </div>
          </div>
        </div>
        ${O}
        ${p?`
          <div style="background:var(--bg-sub);border:1px solid var(--border);border-radius:7px;padding:9px 11px;display:flex;flex-direction:column;gap:5px;font-size:11.5px">
            <div class="mono muted">\u7B2C ${p.turn_num||1} \u8F6E \xB7 \u6B65\u9AA4 #${p.step_index} \xB7 \u5B9E\u9645 ${ve(p.total)} \xB7 \u8F93\u51FA ${ve(p.output_tokens)} \xB7 \u7F13\u5B58 ${uo(p.cache_hit_rate)} \xB7 ${p.tps||0} tok/s \xB7 \u8017\u65F6 ${Re(p.dur_s||0)}</div>
            <div><span class="ws-tag">\u7528\u6237</span> ${K(p.user_prompt||"\u2014")}</div>
            <div><span class="ws-tag">\u8F93\u5165</span> <span class="muted">${K((p.in_tools||[]).join(", ")||"\u65E0\u65B0\u589E\u5DE5\u5177\u7ED3\u679C")}</span></div>
            <div><span class="ws-tag">\u56DE\u590D</span> ${K(p.response_preview||(p.tools_called||[]).join(", ")||"\u2014")}</div>
          </div>`:""}
      </div>

      <div class="card">
        <div class="tl-bar-row">
          <div style="display:flex;align-items:center;gap:6px">
            <span class="card-hdr" style="margin:0"><span>\u4E0A\u4E0B\u6587\u6D4F\u89C8\u5668</span></span>
            <span class="ws-tag">${C.pinnedTurnIdx!==null&&p?`\u7B2C ${p.turn_num||1} \u8F6E \xB7 #${p.step_index}`:"\u5F53\u524D \xB7 \u4E0B\u4E00\u6B21\u8BF7\u6C42"}</span>
          </div>
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
            <span class="mono muted" style="font-size:11px">\u4F30\u7B97 \u2248${ve(estTot)} / \u5B9E\u9645 ${ve(p?.total||t.active_context_tokens)}</span>
            <div class="seg-group">
              <button class="seg-btn ${cbCmp==="step"?"active":""}" data-cbcmp="step">\u6BD4\u524D\u6B65</button>
              <button class="seg-btn ${cbCmp==="turn"?"active":""}" data-cbcmp="turn">\u6BD4\u524D\u8F6E</button>
            </div>
            <div class="seg-group">
              <button class="seg-btn ${cbMode==="full"?"active":""}" data-cbmode="full">\u5168\u91CF</button>
              <button class="seg-btn ${cbMode==="delta"?"active":""}" data-cbmode="delta">\u589E\u91CF</button>
            </div>
          </div>
        </div>
        <div class="cb-prop-bar">${propBar}</div>
        <div style="display:flex;flex-direction:column;gap:7px">${T}</div>
      </div>
      ${(t.cache_drop_events||[]).length?`
      <div class="card" style="grid-column:1/-1">
        <div class="card-hdr"><span>\u7F13\u5B58\u8DCC\u843D\u5F52\u56E0\u8BCA\u65AD</span><span class="card-sub">${t.cache_drop_events.length} \u6B21\u8DCC\u843D</span></div>
        <div style="display:flex;flex-direction:column;gap:6px">
          ${t.cache_drop_events.slice(0,8).map(ev=>`
            <div class="cdrop-row">
              <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap" class="mono">
                <strong>#${ev.step_index}</strong>
                <span class="ws-tag">\u7B2C ${ev.turn_num||1} \u8F6E</span>
                <span class="tpill retry">${K(ev.cause_label)}</span>
                <span style="color:var(--red);font-weight:700">${uo(ev.prev_hit_rate)} \u2192 ${uo(ev.hit_rate)} (-${ev.drop_pct}%)</span>
                <span class="muted" style="margin-left:auto">\u5931\u6548 \u2248${ve(ev.lost_cache_tokens)} tok</span>
              </div>
              <div>${K(ev.cause_detail)}</div>
              <div class="muted" style="font-size:11px">\u{1F4A1} ${K(ev.suggestion)}</div>
            </div>`).join("")}
        </div>
      </div>`:""}
    </div>`}
function Z0(e){
let t=e.fleet||{parent:null,children:[],events:[]},n=t.children||[],o=t.events||[],r=1+(t.parent?1:0)+n.length,i=(e.session?.is_running?1:0)+n.filter(s=>s.is_running).length,a=o.find(s=>s.idx===C.selectedEventIdx)||o[0]||null;
return`
    <div class="fleet-hero">
      <div>
        <div class="mono" style="font-size:10.5px;color:var(--purple);letter-spacing:0.08em">AGENT \u7F51\u7EDC / \u65F6\u95F4\u7EBF</div>
        <div style="font-size:17px;font-weight:700;margin-top:2px">\u591A Agent \u7F16\u961F</div>
        <div class="muted" style="font-size:11.5px">\u5728\u540C\u4E00\u65F6\u95F4\u7EBF\u4E0A\u89C2\u5BDF\u7236\u5B50 Agent \u59D4\u6D3E\u3001\u6D88\u606F\u901A\u8BAF\u4E0E\u540E\u53F0\u5F02\u6B65\u4EFB\u52A1\u3002</div>
      </div>
      <div class="fleet-hero-nums">
        <div class="fh-box"><div class="v">${r}</div><div class="k">Agent</div></div>
        <div class="fh-box"><div class="v" style="color:var(--green)">${i}</div><div class="k">\u8FD0\u884C\u4E2D</div></div>
        <div class="fh-box"><div class="v">${o.filter(s=>s.kind==="task").length}</div><div class="k">\u540E\u53F0\u4EFB\u52A1</div></div>
        <div class="fh-box"><div class="v" style="color:var(--purple)">${o.filter(s=>s.kind!=="task").length}</div><div class="k">\u59D4\u6D3E/\u6D88\u606F</div></div>
      </div>
    </div>

    <div class="fleet-grid">
      <div class="card">
        <div class="card-hdr"><span>Agent \u7F51\u7EDC</span><span class="card-sub">\u70B9\u51FB\u5B50/\u7236\u8282\u70B9\u76F4\u63A5\u8DF3\u8F6C</span></div>
        ${t.parent?`<div class="agent-node" style="border-color:var(--yellow);cursor:pointer" data-open-session="${K(t.parent.conversation_id)}"><strong>\u7236\u4F1A\u8BDD \xB7 ${K(t.parent.title)}</strong><div class="muted mono">#${t.parent.step_count} \u6B65 \xB7 \u70B9\u51FB\u67E5\u770B</div></div>`:""}
        <div class="agent-node">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong>\u25CF ${K(e.session.title)}</strong>
            <span class="ws-tag">\u5F53\u524D</span>
          </div>
          <div class="mono muted" style="font-size:11px">${ve(e.context?.cumulative_tokens||0)} tok \xB7 $${Number(e.context?.estimated_cost_usd||0).toFixed(2)}</div>
          <div class="r-bar" style="height:5px"><div class="r-fill" style="width:${Math.min(100,e.context?.usage_pct||0)}%;background:var(--emerald)"></div></div>
          <div style="display:flex;justify-content:space-between;font-size:11px" class="mono muted"><span>#${e.stats?.total_steps||0} \u6B65</span><span style="color:var(--emerald)">${e.context?.usage_pct||0}%</span></div>
        </div>
        ${n.map(s=>`
          <div class="agent-node" style="border-color:var(--purple);cursor:pointer" data-open-session="${K(s.conversation_id)}">
            <div style="display:flex;justify-content:space-between"><strong>${K(s.title)}</strong><span class="ws-tag">${s.is_running?"\u8FD0\u884C\u4E2D":"\u5B50Agent"}</span></div>
            <div class="mono muted" style="font-size:11px">#${s.step_count} \u6B65 \xB7 \u7A97\u53E3 ${ve(s.active_context_tokens)} (${s.usage_pct||0}%)</div>
          </div>`).join("")}
        ${!n.length&&!t.parent?'<div class="dim" style="text-align:center;padding:12px">\u5F53\u524D\u4F1A\u8BDD\u5C1A\u672A\u6D3E\u751F\u5B50 Agent \u2014 \u8C03\u7528 subagent \u5DE5\u5177\u59D4\u6D3E\u4EFB\u52A1\u65F6\u7F51\u7EDC\u5C06\u81EA\u52A8\u5C55\u5F00</div>':""}
      </div>

      <div class="card">
        <div class="card-hdr"><span>\u4E8B\u4EF6\u68C0\u67E5</span><span class="card-sub">${o.length} \u6761\u8BB0\u5F55</span></div>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:260px;overflow-y:auto">
          ${o.map(s=>`
            <div class="l-step" style="cursor:pointer;border-left-color:${s.kind==="task"?"var(--cyan)":"var(--purple)"}" data-ev="${s.idx}">
              <div style="display:flex;justify-content:space-between" class="mono muted"><span>#${s.idx} \xB7 ${K(s.actor)}</span><span>${Jv(s.created_ts)}</span></div>
              <div style="font-size:11.5px">${K(s.summary)}</div>
            </div>`).join("")||'<div class="dim" style="padding:24px;text-align:center">\u8FD9\u4E2A\u7F16\u961F\u8FD8\u6CA1\u6709\u8DE8 Agent \u6216\u540E\u53F0\u4EFB\u52A1\u4E8B\u4EF6</div>'}
        </div>
        ${a?`<div class="detail-pre" style="margin-top:6px">#${a.idx} [${K(a.tool)}] ${K(a.actor)}

${K(a.summary)}</div>`:""}
      </div>
    </div>`}
function F0(e){
return`<div style="display:flex;flex-direction:column;gap:7px">
    ${(e.steps||[]).slice().reverse().map(n=>`
      <div class="l-step cat-${K(n.category)}">
        <div style="display:flex;gap:8px;align-items:center" class="mono">
          <strong class="muted">#${n.idx}</strong>
          <span class="ws-tag">${K(n.label)}</span>
          ${n.attempt?`<span class="tpill fail">\u7B2C ${n.attempt} \u6B21\u91CD\u8BD5</span>`:""}
          <span class="dim" style="margin-left:auto">${Jv(n.created_ts)}</span>
        </div>
        <div>${K(n.summary)}</div>
        ${n.command?`<div class="l-code">${K((n.tool_name==="run_command"?"$ ":"\u2192 ")+n.command)}</div>`:""}
      </div>`).join("")}
  </div>`}
function H0(e){
let t=e.commands?.items||[],n=e.files?.items||[];
return`
    <div style="display:flex;gap:6px">
      <button class="btn ${C.actMode==="commands"?"active":""}" data-amode="commands">${trApp("命令执行","Commands")} (${e.commands?.total||0})</button>
      <button class="btn ${C.actMode==="files"?"active":""}" data-amode="files">${trApp("文件活动","Files")} (${e.files?.unique_files||0})</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:7px">
      ${C.actMode==="commands"?t.map(o=>{let op=C.openCmdIdx.has(o.idx),fl=String(o.command||"").split(/\r?\n/).find(l=>l.trim())||"";return`<div class="l-step cat-tool" style="cursor:pointer" data-cmdidx="${o.idx}"><div style="display:flex;gap:8px;align-items:center" class="mono"><span class="dim">${op?"\u25BE":"\u25B8"}</span><strong>#${o.idx}</strong><span class="ws-tag">${K(o.program)}</span>${o.exit_code!==null&&o.exit_code!==void 0?`<span class="tpill ${o.exit_code===0?"":"fail"}">exit ${o.exit_code}</span>`:""}<span class="dim" style="margin-left:auto">${Re(o.duration_s)}</span></div>${o.summary?`<div style="font-size:12px;color:var(--text)">${K(o.summary)}</div>`:(!op&&fl?`<div class="mono muted" style="font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">$ ${K(fl)}</div>`:"")}${op?`<div class="l-code" style="cursor:text;user-select:text">$ ${K(o.command)}</div>`:""}</div>`}).join(""):n.map(o=>{let op=C.openFilePaths.has(o.path),evs=Array.isArray(o.events)?o.events:[];return`<div class="l-step" style="cursor:pointer" data-fpath="${K(o.path)}"><div style="display:flex;gap:8px;align-items:center"><span class="mono dim">${op?"\u25BE":"\u25B8"}</span><strong>${K(o.basename)}</strong><span class="mono muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${K(o.short_path)}</span><span class="mono" style="margin-left:auto;white-space:nowrap"><span style="color:var(--green)">+${o.added_lines}</span> <span style="color:var(--red)">-${o.removed_lines}</span></span></div>${op?`<div style="display:flex;flex-direction:column;gap:4px;margin-top:6px;padding-top:6px;border-top:1px solid var(--border)">${evs.length?evs.map(ev=>`<div style="display:flex;flex-direction:column;gap:4px"><div class="mono" style="display:flex;gap:8px;align-items:center;font-size:11px;color:var(--text-muted)"><strong>#${ev.idx}</strong><span class="ws-tag">${K(ev.op)}</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--text)">${K(ev.summary)}</span>${(ev.added_lines||ev.removed_lines)?`<span><span style="color:var(--green)">+${ev.added_lines}</span> <span style="color:var(--red)">-${ev.removed_lines}</span></span>`:""}</div>${renderAppDiffHunks(ev.diff_hunks)}</div>`).join(""):`<div class="muted" style="font-size:11px">\u6700\u8FD1\u89E6\u8FBE\u4E8E\u6B65\u9AA4 #${o.last_idx}</div>`}</div>`:""}</div>`}).join("")}
    </div>`}
function renderUpdModal(){
if(!C.updModalOpen)return"";
let u=C.upd||{},cur=u.current_version||C.sessionData?.plugin_meta?.version||C.analytics?.plugin_meta?.version||"1.1.3",lat=u.latest_version?`v${u.latest_version}`:(C.updBusy?"\u68C0\u67E5\u4E2D\u2026":"\u672A\u68C0\u67E5"),cls=C.updErr?"err":(C.updMsg?"ok":""),txt=C.updErr||C.updMsg||"\u9ED8\u8BA4\u4EC5\u5728\u624B\u52A8\u70B9\u51FB\u65F6\u8FDE\u63A5 GitHub Releases\uFF0C\u4E0B\u8F7D\u524D\u5F3A\u5236\u6821\u9A8C SHA-256 \u5E76\u5728\u5931\u8D25\u65F6\u81EA\u52A8\u56DE\u6EDA\u3002",canApply=Boolean(u.has_update&&u.can_auto_apply&&!C.updBusy),relUrl=u.releases_url||C.analytics?.plugin_meta?.releases_url||"https://github.com/moxi9997/agy-context/releases";
return`<div class="upd-backdrop" id="updBackdrop"><div class="upd-modal"><div style="display:flex;align-items:center;justify-content:space-between"><strong>AGY Context \u5728\u7EBF\u66F4\u65B0</strong><button class="btn" id="btnCloseUpd">\xD7</button></div><div class="upd-ver-grid"><div class="upd-ver-box"><span class="k">\u5F53\u524D\u7248\u672C</span><span class="v">v${K(cur)}</span></div><div class="upd-ver-box"><span class="k">\u8FDC\u7A0B\u6700\u65B0\u7248\u672C</span><span class="v">${K(lat)}</span></div></div><div class="upd-status ${cls}">${K(txt)}</div>${u.notes?`<div class="upd-notes">${K(u.notes)}</div>`:""}<div style="display:flex;gap:8px;align-items:center;justify-content:flex-end"><a href="${K(relUrl)}" target="_blank" rel="noreferrer" style="margin-right:auto;color:var(--cyan);font-size:12px;text-decoration:none">Releases \u2197</a><button class="btn" id="btnDoCheckUpd" ${C.updBusy?"disabled":""}>\u68C0\u67E5\u66F4\u65B0</button><button class="btn ${canApply?"has-upd":""}" id="btnDoApplyUpd" ${canApply?"":"disabled"}>\u4E00\u952E\u66F4\u65B0</button></div></div></div>`}
async function doCheckUpdApp(){
if(C.updBusy)return;
C.updBusy=!0,C.updErr="",C.updMsg="\u6B63\u5728\u8FDE\u63A5 GitHub Releases \u68C0\u67E5\u6700\u65B0\u7248\u672C\u2026",Ie();
try{
let r=await Zr.callServerTool({name:"check_update",arguments:{}});
let d=r?.structuredContent;
if(d?.ok){
C.upd=d,C.updMsg=d.has_update?`\u53D1\u73B0\u65B0\u7248\u672C v${d.latest_version}\uFF08\u5F53\u524D v${d.current_version}\uFF09\uFF0C\u70B9\u51FB\u300C\u4E00\u952E\u66F4\u65B0\u300D\u81EA\u52A8\u6821\u9A8C\u5E76\u8986\u76D6\u5B89\u88C5\u3002`:`\u5F53\u524D\u5DF2\u662F\u6700\u65B0\u7248\u672C v${d.current_version}\u3002`}
else{
C.updErr=d?.error||"\u68C0\u67E5\u66F4\u65B0\u5931\u8D25"}}
catch(e){
C.updErr=`\u68C0\u67E5\u66F4\u65B0\u5F02\u5E38: ${e?.message||e}`}
C.updBusy=!1,Ie()}
async function doApplyUpdApp(){
if(C.updBusy)return;
C.updBusy=!0,C.updErr="",C.updMsg="\u6B63\u5728\u4E0B\u8F7D\u66F4\u65B0\u5305\u5E76\u6821\u9A8C SHA-256 \u5B8C\u6574\u6027\u2026",Ie();
try{
let r=await Zr.callServerTool({name:"apply_update",arguments:{}});
let d=r?.structuredContent;
if(d?.ok&&d?.updated){
C.upd={...(C.upd||{}),current_version:d.to_version,has_update:!1};
if(C.analytics?.plugin_meta)C.analytics.plugin_meta.version=d.to_version;
C.updMsg=`\u5DF2\u6210\u529F\u66F4\u65B0\u81F3 v${d.to_version}\uFF08\u5171 ${d.files_count} \u4E2A\u6587\u4EF6\u6821\u9A8C\u901A\u8FC7\uFF09\u3002${d.mcp_reload_needed?"\u8BF7\u5728\u63D2\u4EF6\u9875\u5173\u95ED\u518D\u91CD\u65B0\u5F00\u542F AGY Context \u5B8C\u6210\u91CD\u8F7D\u3002":"\u91CD\u65B0\u6253\u5F00\u4EEA\u8868\u677F\u5373\u53EF\u751F\u6548\u3002"}`}
else if(d?.ok){
C.updMsg=d.message||"\u5F53\u524D\u5DF2\u662F\u6700\u65B0\u7248\u672C"}
else{
C.updErr=d?.error||"\u66F4\u65B0\u5931\u8D25"}}
catch(e){
C.updErr=`\u66F4\u65B0\u5F02\u5E38: ${e?.message||e}`}
C.updBusy=!1,Ie()}
const CAT_TINTS={system:{bg:"rgba(99,102,241,0.11)",bd:"rgba(99,102,241,0.34)"},tool_def:{bg:"rgba(245,158,11,0.10)",bd:"rgba(245,158,11,0.34)"},user:{bg:"rgba(34,197,94,0.10)",bd:"rgba(34,197,94,0.34)"},skill:{bg:"rgba(168,85,247,0.10)",bd:"rgba(168,85,247,0.34)"},assistant:{bg:"rgba(56,189,248,0.10)",bd:"rgba(56,189,248,0.34)"},tool_result:{bg:"rgba(20,184,166,0.10)",bd:"rgba(20,184,166,0.34)"}};
function renderInlineContext(e){
let t=e.context||{},d=t.turns||[],lim=C.inlineCtxLimit||t.target_limit||512e3,m=C.pinnedTurnIdx!==null&&C.pinnedTurnIdx<d.length?C.pinnedTurnIdx:d.length?d.length-1:null,p=m!==null?d[m]:null,activeTok=p?.total??t.active_context_tokens??0,usagePct=lim>0?Math.round(activeTok/lim*1e3)/10:0,cbMode=C.cbMode||"full",cbSort=C.cbSort||"size",cbRmode=C.cbRmode||"md",cbQ=C.cbQuery||"",bCats=(t.browser_categories&&t.browser_categories.length)?t.browser_categories:[],catsSnap=p?.cats||null,dSnap=p?.delta_cats||null,estTot=bCats.reduce((sum,w)=>sum+(catsSnap?Number(catsSnap[w.key]||0):Number(w.approx_tokens||0)),0),meterSegs=bCats.map(w=>{
let val=catsSnap?Number(catsSnap[w.key]||0):Number(w.approx_tokens||0),pw=lim>0?Math.max(0,val/lim*100):0;return`<div style="width:${pw.toFixed(2)}%;background:${w.color}" title="${K(w.label)}: \u2248${ve(val)}"></div>`}).join(""),propSegs=bCats.map(w=>{
let val=catsSnap?Number(catsSnap[w.key]||0):Number(w.approx_tokens||0),pw=estTot>0?Math.max(.6,val/estTot*100):0;return`<div class="cb-prop-seg" data-cb="${K(w.key)}" style="width:${pw.toFixed(2)}%;background:${w.color}" title="${K(w.label)}: \u2248${ve(val)}"></div>`}).join(""),legendHtml=bCats.map(w=>{
let val=catsSnap?Number(catsSnap[w.key]||0):Number(w.approx_tokens||0),pct=activeTok>0?Math.round(val/activeTok*100):Math.round(w.pct||0);return`<span data-cb="${K(w.key)}" style="cursor:pointer;display:inline-flex;align-items:center;gap:5px;font-size:11.5px"><span class="sq" style="background:${w.color}"></span><span>${K(w.label)}</span><strong class="mono">\u2248${ve(val)}</strong><span class="muted">${pct}%</span></span>`}).join(""),stepOpts=`<option value="latest" ${C.pinnedTurnIdx===null?"selected":""}>\u5F53\u524D</option>`+d.slice().reverse().slice(0,40).map(pt=>{
let origIdx=d.indexOf(pt);return`<option value="${origIdx}" ${C.pinnedTurnIdx===origIdx?"selected":""}>T${pt.turn_num||1} \xB7 #${pt.step_index} (${ve(pt.total)})</option>`}).join(""),rowsHtml=bCats.map(w=>{
let open=C.openBrowserKeys.has(w.key),tint=CAT_TINTS[w.key]||{bg:"var(--bg-panel)",bd:"var(--border)"},cTok=cbMode==="delta"?(dSnap?Number(dSnap[w.key]||0):Number(w.delta_tokens||0)):(catsSnap?Number(catsSnap[w.key]||0):Number(w.approx_tokens||0)),cPct=activeTok>0?Math.round(cTok/activeTok*100):Math.round(w.pct||0),dTok=dSnap?Number(dSnap[w.key]||0):Number(w.delta_tokens||0),body="";if(open){
let items=(w.items||[]).slice();if(p&&C.pinnedTurnIdx!==null&&w.key!=="tool_def")items=items.filter(it=>!it.step_idx||it.step_idx<=p.step_index);let ql=cbQ.trim().toLowerCase();if(ql)items=items.filter(it=>`${it.title||""} ${it.meta||""} ${it.content||it.preview||""}`.toLowerCase().includes(ql));cbSort==="size"?items.sort((x,y)=>(y.tokens||0)-(x.tokens||0)):cbSort==="count"?items.sort((x,y)=>(y.count||1)-(x.count||1)||(y.tokens||0)-(x.tokens||0)):items.sort((x,y)=>String(x.title||"").localeCompare(String(y.title||"")));body=`<div class="cb-body"><div class="cb-tools-bar"><input class="cb-search" id="cbSearchApp" placeholder="\u6309\u540D\u79F0\u3001\u53C2\u6570\u6216\u5185\u5BB9\u8FC7\u6EE4\u2026" value="${K(cbQ)}"/><div class="seg-group"><button class="seg-btn ${cbSort==="size"?"active":""}" data-cbsort="size">\u6309\u5927\u5C0F</button><button class="seg-btn ${cbSort==="count"?"active":""}" data-cbsort="count">\u6309\u6B21\u6570</button><button class="seg-btn ${cbSort==="name"?"active":""}" data-cbsort="name">\u6309\u540D\u79F0</button></div></div>${items.map(it=>{let iid=it.id||`${w.key}-${it.step_idx||it.idx}`,openIt=C.openCbItemId===iid,rawT=it.content||it.preview||"",lCnt=it.lines||(rawT?rawT.split("\n").length:0);return`<div class="cb-item"><div class="cb-item-hdr" data-cbitem="${K(iid)}"><span class="dim">${openIt?"\u25BE":"\u25B8"}</span><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${K(it.title||it.preview||"")}</span>${it.meta?`<span class="ws-tag">${K(it.meta)}</span>`:""}<span class="mono" style="color:var(--yellow)">\u2248${ve(it.tokens||0)}</span></div>${openIt?`<div class="cb-viewer"><div class="cb-viewer-bar"><span style="color:${w.color};font-weight:700">${K(w.label)}</span><span>\xB7 ${lCnt} \u884C</span><div class="seg-group" style="margin-left:auto"><button class="seg-btn ${cbRmode==="raw"?"active":""}" data-cbrm="raw">\u539F\u6587</button><button class="seg-btn ${cbRmode==="md"?"active":""}" data-cbrm="md">Markdown</button></div><button class="btn" data-cbcopy="${K(iid)}" style="padding:2px 8px;font-size:11px">\u590D\u5236</button></div>${cbRmode==="raw"?`<pre class="cb-viewer-raw">${K(rawT)}</pre>`:`<div class="cb-viewer-md">${renderMiniMdApp(rawT,cbQ)}</div>`}</div>`:""}</div>`}).join("")||'<div class="dim" style="padding:8px">\u65E0\u5339\u914D\u6761\u76EE</div>'}</div>`}return`<div class="cb-row-tint" style="--row-bg:${tint.bg};--row-bd:${tint.bd}"><div class="cb-hdr" data-cb="${K(w.key)}"><span class="muted">${open?"\u25BE":"\u25B8"}</span><span class="sq" style="background:${w.color}"></span><strong>${K(w.label)}</strong><span class="muted mono">${w.count} \u9879</span>${dTok>0?`<span class="delta-pill">+${ve(dTok)}</span>`:""}<span class="mono" style="margin-left:auto">\u2248${ve(cTok)}</span><span class="mono muted" style="width:36px;text-align:right">${cPct}%</span></div>${body}</div>`}).join("");
return`<div class="inline-wrap ${e._surface==="aux_context"?"aux-full":""}"><div class="inline-hdr"><span class="inline-title">\u4E0A\u4E0B\u6587</span><span class="inline-sub">${K(e.session?.title||"\u5F53\u524D\u4F1A\u8BDD")}</span><div class="seg-group">${[[2e5,"200K"],[512e3,"512K"],[1e6,"1M"]].map(([lv,lb])=>`<button class="seg-btn ${lim===lv?"active":""}" data-inlim="${lv}" style="padding:2px 7px;font-size:10.5px">${lb}</button>`).join("")}</div><button class="btn" id="btnInlineRefresh" style="padding:2px 8px;font-size:11px">${C.inlineLoading?"\u5237\u65B0\u4E2D\u2026":"\u21BB"}</button></div><div class="card"><div class="card-hdr"><span>\u25D4 \u5F53\u524D\u4E0A\u4E0B\u6587</span><span class="card-sub">${K(t.model||"\u672A\u8BC6\u522B\u6A21\u578B")} \xB7 \u7F13\u5B58 ${uo(t.avg_cache_hit_rate)}</span></div><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><span class="mono" style="font-size:19px;font-weight:700">${ve(activeTok)} <span class="muted" style="font-size:12px">/ ${ve(lim)} tokens</span></span><span class="mono" style="font-size:17px;font-weight:700;color:${usagePct>=80?"var(--red)":usagePct>=60?"var(--yellow)":"var(--text)"}">${usagePct}% <span class="muted" style="font-size:11.5px;font-weight:500">\u4E0A\u4E0B\u6587\u5DF2\u7528</span></span></div><div class="ctx-meter-track">${meterSegs}<div class="ctx-meter-hatch" title="80%-100% \u81EA\u52A8\u538B\u7F29\u9884\u8B66\u533A"></div></div><div style="display:flex;flex-wrap:wrap;gap:10px;padding-top:2px">${legendHtml}</div></div><div class="card"><div class="tl-bar-row"><div style="display:flex;align-items:center;gap:8px"><strong style="font-size:12.5px">\u4E0A\u4E0B\u6587\u6D4F\u89C8\u5668</strong><span class="ws-tag">${C.pinnedTurnIdx!==null&&p?`\u7B2C ${p.turn_num||1} \u8F6E \xB7 #${p.step_index}`:"\u5F53\u524D \xB7 \u4E0B\u4E00\u6B21\u8BF7\u6C42"}</span></div><div style="display:flex;align-items:center;gap:6px"><select id="inlineStepSel" class="cb-sel">${stepOpts}</select><div class="seg-group"><button class="seg-btn ${cbMode==="full"?"active":""}" data-cbmode="full">\u5168\u91CF</button><button class="seg-btn ${cbMode==="delta"?"active":""}" data-cbmode="delta">\u589E\u91CF</button></div></div></div><div style="display:flex;align-items:center;justify-content:space-between;font-size:11.5px"><span class="muted">${C.pinnedTurnIdx!==null&&p?`\u6B65\u9AA4 #${p.step_index} \xB7 \u8F93\u51FA ${ve(p.output_tokens)} \xB7 \u7F13\u5B58 ${uo(p.cache_hit_rate)}`:"\u70B9\u51FB\u4E0B\u65B9\u5206\u7C7B\u5C55\u5F00\u68C0\u89C6\u8BE6\u60C5"}</span><span class="mono muted">\u4F30\u7B97\u5408\u8BA1 \u2248 ${ve(estTot)} &nbsp;\u5B9E\u9645 <strong style="color:var(--text)">${ve(activeTok)}</strong></span></div><div class="cb-prop-bar">${propSegs}</div><div style="display:flex;flex-direction:column;gap:6px">${rowsHtml}</div></div></div>`}
function findAppAttr(root,attr,val){
if(!root||val===null||val===undefined)return null;
let t=String(val);
for(let el of root.querySelectorAll(`[${attr}]`))if(el.getAttribute(attr)===t)return el;
return null}
function buildAppMarkdown(e){
if(!e||!e.session)return"";
let s=e.session,st=e.stats||{},c=e.context||{},ts=c.timing_summary||{},mask=v=>String(v??"").replace(/\/Users\/[^/\s"'`]+/g,"/Users/<user>").replace(/\/home\/[^/\s"'`]+/g,"/home/<user>").replace(/[A-Za-z]:\\Users\\[^\\\s"'`]+/g,"C:\\Users\\<user>").replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi,"$1<redacted>").replace(/\b(sk-[A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9_]{16,}|AKIA[0-9A-Z]{16})\b/g,"<redacted-key>");
let L=[`# AGY Context \u4F1A\u8BDD\u590D\u76D8\u62A5\u544A`,"",`- **\u6807\u9898**\uFF1A${mask(s.title)}`,`- **ID**\uFF1A\`${s.conversation_id}\` | **\u6A21\u578B**\uFF1A\`${c.model||"unknown"}\``,"",`## \u6838\u5FC3\u6307\u6807`,"",`- \u6B65\u9AA4 / \u8F6E\u6B21\uFF1A${st.total_steps||0} / ${(e.user_turns||[]).length}`,`- \u4E0A\u4E0B\u6587\u7A97\u53E3\uFF1A${c.usage_pct||0}% (${ve(c.active_context_tokens)} / ${ve(c.target_limit||512e3)})`,`- \u7D2F\u8BA1 Token / \u7F13\u5B58\u547D\u4E2D / \u8D39\u7528\uFF1A${ve(c.cumulative_tokens)} / ${uo(c.avg_cache_hit_rate)} / ${fmtCostApp(c.estimated_cost_usd)}`,`- \u8017\u65F6\u62C6\u89E3\uFF1A\u7B49\u5F85 ${Re(ts.wait_s)} / \u751F\u6210 ${Re(ts.gen_s)} / \u5DE5\u5177 ${Re(ts.tool_s)} / \u91CD\u8BD5 ${Re(ts.retry_s)}`,""];
let drops=c.cache_drop_events||[];
if(drops.length){
L.push("## \u7F13\u5B58\u8DCC\u843D\u5F52\u56E0","");
for(let d of drops.slice(0,10))L.push(`- **#${d.step_index} (${d.cause_label})**\uFF1A${uo(d.prev_hit_rate)} -> ${uo(d.hit_rate)} (\u5931\u6548 ~${ve(d.lost_cache_tokens)}) - ${mask(d.cause_detail)}`);
L.push("")}
let files=(e.files?.items||[]).slice(0,20);
if(files.length){
L.push("## \u6D89\u53CA\u6587\u4EF6","");
for(let f of files)L.push(`- \`${mask(f.short_path||f.path)}\` (+${f.added_lines||0}/-${f.removed_lines||0}) #${f.last_idx}`);
L.push("")}
return L.join("\n")}
function applyAppThemePref(){
let p=C.themePref||"auto";
let eff=(p==="dark"||p==="light")?p:(C.hostTheme||(window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"));
document.documentElement.dataset.theme=eff;
document.documentElement.style.colorScheme=eff}
async function runCrossSearchApp(){
let q=String(C.xSearchQuery||"").trim();
if(!q){
C.xSearchRes=null,Ie();
return}
C.xSearchLoading=!0,Ie();
try{
let r=await Zr.callServerTool({name:"search_sessions",arguments:{query:q,kind:C.xSearchKind||"all",range:C.range||"30d",limit:40}});
if(r?.structuredContent)C.xSearchRes=r.structuredContent}
catch(err){
console.error(err)}
C.xSearchLoading=!1,Ie()}
function Ie(anchorSpec){
let e=document.getElementById("root"),oldWrap=e.querySelector(".wrap, .inline-wrap"),oldScroll=oldWrap?oldWrap.scrollTop:0,oldCb=e.querySelector(".cb-body"),oldCbScroll=oldCb?oldCb.scrollTop:0,oldAnchor=anchorSpec?findAppAttr(e,anchorSpec.attr,anchorSpec.val):null,anchorOff=(oldWrap&&oldAnchor&&oldWrap.contains(oldAnchor))?(oldAnchor.getBoundingClientRect().top-oldWrap.getBoundingClientRect().top):null;
if(C.inlineData){
e.innerHTML=renderInlineContext(C.inlineData);
J0()}
else{
e.innerHTML=(C.compareOpen?renderCompareView():C.activeSessionId?q0():M0())+renderUpdModal()+renderReportModal()+renderAppPaletteModal()+renderSessionNoteModal();
J0()}
let newWrap=e.querySelector(".wrap, .inline-wrap"),newCb=e.querySelector(".cb-body");
if(newWrap&&oldScroll>0)newWrap.scrollTop=oldScroll;
if(newCb&&oldCbScroll>0)newCb.scrollTop=oldCbScroll;
if(newWrap&&anchorSpec&&anchorOff!==null){
let na=findAppAttr(e,anchorSpec.attr,anchorSpec.val);
if(na&&newWrap.contains(na)){
let d=(na.getBoundingClientRect().top-newWrap.getBoundingClientRect().top)-anchorOff;
if(Math.abs(d)>0.5)newWrap.scrollTop+=d}}}
function J0(){
document.querySelectorAll("[data-range]").forEach(a=>a.addEventListener("click",()=>vz(a.dataset.range)));
let e=document.getElementById("btnRefreshGlobal");
e&&e.addEventListener("click",()=>vz(C.range));
let bth=document.getElementById("btnToggleThemeApp");
bth&&bth.addEventListener("click",()=>{
let cur=C.themePref||"auto";C.themePref=cur==="auto"?"dark":cur==="dark"?"light":"auto";applyAppThemePref();Ie()});
let bapref=document.getElementById("btnAppPrefs");
bapref&&bapref.addEventListener("click",ev=>{
ev.stopPropagation();C.prefsOpen=!C.prefsOpen;Ie()});
document.querySelectorAll("[data-apref-theme]").forEach(b=>b.addEventListener("click",ev=>{
ev.stopPropagation();C.themePref=b.dataset.aprefTheme;applyAppThemePref();Ie()}));
document.querySelectorAll("[data-apref-lang]").forEach(b=>b.addEventListener("click",ev=>{
ev.stopPropagation();setAppLang(b.dataset.aprefLang);Ie()}));
document.querySelectorAll("[data-apref-ccy]").forEach(b=>b.addEventListener("click",ev=>{
ev.stopPropagation();C.ccy=b.dataset.aprefCcy;Ie()}));
let bbudEd=document.getElementById("btnToggleBudgetEdit");
bbudEd&&bbudEd.addEventListener("click",()=>{
C.budgetEditOpen=!C.budgetEditOpen;Ie()});
let bbudSv=document.getElementById("btnSaveBudget");
bbudSv&&bbudSv.addEventListener("click",()=>{
let next={enabled:Boolean(document.getElementById("chkBudgetOn")?.checked),today:Math.max(0,Number(document.getElementById("inpBudToday")?.value||0)),"7d":Math.max(0,Number(document.getElementById("inpBud7d")?.value||0)),"30d":Math.max(0,Number(document.getElementById("inpBud30d")?.value||0))};C.budgetCfg=next;saveBudgetCfg(next);C.budgetEditOpen=!1;Ie()});
document.querySelectorAll("[data-app-gantt]").forEach(g=>g.addEventListener("click",()=>{
let n=Number(g.dataset.appGantt);C.openGanttTurns.has(n)?C.openGanttTurns.delete(n):C.openGanttTurns.add(n);Ie({attr:"data-app-gantt",val:n})}));
let blang=document.getElementById("btnToggleLangApp");
blang&&blang.addEventListener("click",()=>{
toggleAppLang();Ie()});
let bcmpOpen=document.getElementById("btnOpenCompare");
bcmpOpen&&bcmpOpen.addEventListener("click",()=>{
let ss=C.analytics?.sessions||[];if(!C.compareA&&ss[0])C.compareA=ss[0].conversation_id;if(!C.compareB&&ss[1])C.compareB=ss[1].conversation_id;C.compareOpen=!0;if(C.compareA&&C.compareB)runCompareApp(C.compareA,C.compareB);else Ie()});
let bcmpClose=document.getElementById("btnCloseCompare");
bcmpClose&&bcmpClose.addEventListener("click",()=>{
C.compareOpen=!1,Ie()});
let bcmpRun=document.getElementById("btnRunCompare");
bcmpRun&&bcmpRun.addEventListener("click",()=>{
let sa=document.getElementById("selCompareA")?.value||"",sb=document.getElementById("selCompareB")?.value||"";runCompareApp(sa,sb)});
let bcmpSwap=document.getElementById("btnSwapCompare");
bcmpSwap&&bcmpSwap.addEventListener("click",()=>{
let tmp=C.compareA;C.compareA=C.compareB;C.compareB=tmp;runCompareApp(C.compareA,C.compareB)});
let bcmpCopy=document.getElementById("btnCopyCompareMd");
bcmpCopy&&bcmpCopy.addEventListener("click",()=>{
let md=buildCompareMarkdown(C.compareData);md&&navigator.clipboard&&navigator.clipboard.writeText(md).then(()=>{
C.compareCopied=!0,Ie(),setTimeout(()=>{
C.compareCopied=!1,Ie()},1500)}).catch(()=>{})});
document.querySelectorAll("[data-pick-cmp]").forEach(btn=>btn.addEventListener("click",ev=>{
ev.stopPropagation();let id=btn.dataset.pickCmp;if(C.compareA===id){
C.compareA="";Ie();return}if(C.compareB===id){
C.compareB="";Ie();return}if(!C.compareA){
C.compareA=id;Ie();return}C.compareB=id;runCompareApp(C.compareA,C.compareB)}));
let brptOpen=document.getElementById("btnOpenReport");
brptOpen&&brptOpen.addEventListener("click",()=>{
C.reportModalOpen=!0,C.reportCopied=!1,Ie()});
let brptClose=document.getElementById("btnCloseRpt");
brptClose&&brptClose.addEventListener("click",()=>{
C.reportModalOpen=!1,Ie()});
let bAppCmdk=document.getElementById("btnAppCmdk");
bAppCmdk&&bAppCmdk.addEventListener("click",()=>{
C.cmdkOpen=!0;C.cmdkQuery="";C.cmdkIdx=0;Ie()});
if(typeof bindAppPaletteEvents==="function")bindAppPaletteEvents();
if(typeof bindSourceAndNotesEvents==="function")bindSourceAndNotesEvents();
let brptBg=document.getElementById("rptBackdrop");
brptBg&&brptBg.addEventListener("click",a=>{
a.target===brptBg&&(C.reportModalOpen=!1,Ie())});
let chkRpt=document.getElementById("chkRptRedact");
chkRpt&&chkRpt.addEventListener("change",()=>{
C.reportRedact=chkRpt.checked,Ie()});
let bCopyRpt=document.getElementById("btnCopyRptMd");
bCopyRpt&&bCopyRpt.addEventListener("click",()=>{
let md=buildPeriodReportMarkdown(C.analytics,{redact:C.reportRedact!==!1});navigator.clipboard&&navigator.clipboard.writeText(md).then(()=>{
C.reportCopied=!0,Ie(),setTimeout(()=>{
C.reportCopied=!1,Ie()},1600)}).catch(()=>{})});
let bDlRpt=document.getElementById("btnDlRptMd");
bDlRpt&&bDlRpt.addEventListener("click",()=>{
let md=buildPeriodReportMarkdown(C.analytics,{redact:C.reportRedact!==!1});let blob=new Blob([md],{type:"text/markdown;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`agy-context-report-${C.range||"7d"}.md`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)});
let bex=document.getElementById("btnExportMdApp");
bex&&bex.addEventListener("click",()=>{
let md=buildAppMarkdown(C.sessionData);md&&navigator.clipboard&&navigator.clipboard.writeText(md).then(()=>{
C.exportDone=!0,Ie(),setTimeout(()=>{
C.exportDone=!1,Ie()},1600)}).catch(()=>{})});
let xIn=document.getElementById("crossSearchInput");
xIn&&xIn.addEventListener("input",()=>{
C.xSearchQuery=xIn.value});
xIn&&xIn.addEventListener("keydown",ev=>{
if(ev.key==="Enter"){
ev.preventDefault();runCrossSearchApp()}});
let bxs=document.getElementById("btnRunCrossSearch");
bxs&&bxs.addEventListener("click",()=>runCrossSearchApp());
let bxc=document.getElementById("btnClrCrossSearch");
bxc&&bxc.addEventListener("click",()=>{
C.xSearchQuery="",C.xSearchRes=null,Ie()});
document.querySelectorAll("[data-xkind]").forEach(a=>a.addEventListener("click",()=>{
C.xSearchKind=a.dataset.xkind;C.xSearchQuery?runCrossSearchApp():Ie()}));
document.querySelectorAll("[data-open-hit]").forEach(a=>a.addEventListener("click",()=>{
let k=a.dataset.hitKind;C.subTab=(k==="command"||k==="file")?"activity":"live";C.actMode=k==="file"?"files":"commands";_z(a.dataset.openHit)}));
let bu=document.getElementById("btnOpenUpdate");
bu&&bu.addEventListener("click",()=>{
C.updModalOpen=!0,Ie(),!C.upd&&doCheckUpdApp()});
let bc=document.getElementById("btnCloseUpd");
bc&&bc.addEventListener("click",()=>{
C.updModalOpen=!1,Ie()});
let bb=document.getElementById("updBackdrop");
bb&&bb.addEventListener("click",a=>{
a.target===bb&&(C.updModalOpen=!1,Ie())});
let bck=document.getElementById("btnDoCheckUpd");
bck&&bck.addEventListener("click",()=>doCheckUpdApp());
let bap=document.getElementById("btnDoApplyUpd");
bap&&bap.addEventListener("click",()=>doApplyUpdApp()),document.querySelectorAll("[data-date]").forEach(a=>a.addEventListener("click",()=>{
let s=a.dataset.date;C.selectedDate=C.selectedDate===s?"":s,Ie()}));
let t=document.getElementById("btnClrDate");
t&&t.addEventListener("click",()=>{
C.selectedDate="",Ie()}),document.querySelectorAll("[data-ws]").forEach(a=>a.addEventListener("click",()=>{
C.selectedWs=a.dataset.ws,Ie()})),document.querySelectorAll("[data-sort]").forEach(a=>a.addEventListener("click",()=>{
C.sortBy=a.dataset.sort,Ie()}));
let n=document.getElementById("globalSearch");
n&&n.addEventListener("input",()=>{
C.searchQuery=n.value,Ie();let a=document.getElementById("globalSearch");a&&(a.focus(),a.setSelectionRange(a.value.length,a.value.length))}),document.querySelectorAll("[data-open-session]").forEach(a=>a.addEventListener("click",()=>{
C.compareOpen=!1,_z(a.dataset.openSession)}));
let o=document.getElementById("btnBackOverview");
o&&o.addEventListener("click",()=>{
C.activeSessionId="",C.sessionData=null,Ie()});
let r=document.getElementById("btnReloadSession");
r&&r.addEventListener("click",()=>_z(C.activeSessionId));
let auxSel=document.getElementById("auxSessionSel");
auxSel&&auxSel.addEventListener("change",()=>_z(auxSel.value)),document.querySelectorAll("[data-stab]").forEach(a=>a.addEventListener("click",()=>{
C.subTab=a.dataset.stab,Ie()})),document.querySelectorAll("[data-toggle-turn]").forEach(a=>a.addEventListener("click",()=>{
let s=Number(a.dataset.toggleTurn);C.openTurns.has(s)?C.openTurns.delete(s):C.openTurns.add(s),Ie({attr:"data-toggle-turn",val:s})})),document.querySelectorAll("[data-toggle-sub]").forEach(a=>a.addEventListener("click",s=>{
s.stopPropagation();let c=a.dataset.toggleSub;C.openSubsteps.has(c)?C.openSubsteps.delete(c):C.openSubsteps.add(c),Ie({attr:"data-toggle-sub",val:c})})),document.querySelectorAll("[data-torder]").forEach(a=>a.addEventListener("click",()=>{
C.turnsOrder=a.dataset.torder,Ie()}));
let i=document.getElementById("btnToggleAllTurns");
i&&i.addEventListener("click",()=>{
C.openTurns.size>0?(C.openTurns.clear(),C.openSubsteps.clear()):(C.sessionData?.user_turns||[]).forEach(a=>C.openTurns.add(a.turn_num)),Ie()}),document.querySelectorAll("[data-cb]").forEach(a=>a.addEventListener("click",()=>{
let s=a.dataset.cb;if(C.openBrowserKeys.has(s)){
C.openBrowserKeys.delete(s),C.focusedCat===s&&(C.focusedCat=null)}else{
C.openBrowserKeys.clear(),C.openBrowserKeys.add(s),C.focusedCat=s,C.openCbItemId=null,C.cbQuery=""}Ie({attr:"data-cb",val:s})})),document.querySelectorAll("[data-focus-cat]").forEach(a=>a.addEventListener("click",()=>{
let s=a.dataset.focusCat;C.focusedCat===s?C.focusedCat=null:(C.focusedCat=s,C.openBrowserKeys.clear(),C.openBrowserKeys.add(s)),Ie({attr:"data-cb",val:s})}));
let btlo=document.getElementById("btnAppTlOvAll");
btlo&&btlo.addEventListener("click",()=>{
C.focusedCat=null,Ie()});
let bclf=document.getElementById("btnAppClrF");
bclf&&bclf.addEventListener("click",()=>{
C.focusedCat=null,Ie()}),document.querySelectorAll("[data-tlov]").forEach(a=>a.addEventListener("click",()=>{
C.tlOv=C.tlOv===a.dataset.tlov?"none":a.dataset.tlov,Ie()})),document.querySelectorAll("[data-tlgran]").forEach(a=>a.addEventListener("click",()=>{
C.tlGran=a.dataset.tlgran,Ie()})),document.querySelectorAll("[data-tlmode]").forEach(a=>a.addEventListener("click",()=>{
C.tlMode=a.dataset.tlmode,Ie()})),document.querySelectorAll("[data-cbmode]").forEach(a=>a.addEventListener("click",()=>{
C.cbMode=a.dataset.cbmode,Ie()})),document.querySelectorAll("[data-cbcmp]").forEach(a=>a.addEventListener("click",()=>{
C.cbCmp=a.dataset.cbcmp,Ie()})),document.querySelectorAll("[data-diagcopy]").forEach(a=>a.addEventListener("click",()=>{
navigator.clipboard&&navigator.clipboard.writeText(a.dataset.diagcopy).catch(()=>{})}));
let bccy=document.getElementById("btnToggleCcy");
bccy&&bccy.addEventListener("click",()=>{
C.ccy=C.ccy==="CNY"?"USD":"CNY",Ie()}),document.querySelectorAll("[data-cbsort]").forEach(a=>a.addEventListener("click",s=>{
s.stopPropagation(),C.cbSort=a.dataset.cbsort,Ie()})),document.querySelectorAll("[data-cbitem]").forEach(a=>a.addEventListener("click",()=>{
let id=a.dataset.cbitem;C.openCbItemId=C.openCbItemId===id?null:id,Ie({attr:"data-cbitem",val:id})})),document.querySelectorAll("[data-cbrm]").forEach(a=>a.addEventListener("click",s=>{
s.stopPropagation(),C.cbRmode=a.dataset.cbrm,Ie()})),document.querySelectorAll("[data-cbcopy]").forEach(a=>a.addEventListener("click",s=>{
s.stopPropagation();let id=a.dataset.cbcopy,cats=(C.inlineData||C.sessionData)?.context?.browser_categories||[],txt="";for(let c of cats){
let f=(c.items||[]).find(it=>(it.id||`${c.key}-${it.step_idx||it.idx}`)===id);if(f){
txt=f.content||f.preview||"";break}}txt&&navigator.clipboard&&navigator.clipboard.writeText(txt).catch(()=>{})}));
let inSel=document.getElementById("inlineStepSel");
inSel&&inSel.addEventListener("change",()=>{
C.pinnedTurnIdx=inSel.value==="latest"?null:Number(inSel.value),Ie()}),document.querySelectorAll("[data-inlim]").forEach(a=>a.addEventListener("click",()=>{
C.inlineCtxLimit=Number(a.dataset.inlim),Ie()}));
let inRef=document.getElementById("btnInlineRefresh");
inRef&&inRef.addEventListener("click",async()=>{
if(C.inlineLoading)return;C.inlineLoading=!0,Ie();try{
let sid=C.inlineData?.session?.conversation_id||"";let r=await Zr.callServerTool({name:"get_session_detail",arguments:{session:sid,limit:40,view:"window",ctx_limit:C.inlineCtxLimit||512e3}});if(r?.structuredContent)C.inlineData={...r.structuredContent,_surface:C.inlineData?._surface||"aux_context"}}catch{}C.inlineLoading=!1,Ie()});
let cbs=document.getElementById("cbSearchApp");
cbs&&cbs.addEventListener("input",()=>{
C.cbQuery=cbs.value;let pos=cbs.selectionStart;Ie();let nx=document.getElementById("cbSearchApp");nx&&(nx.focus(),nx.setSelectionRange(pos,pos))}),document.querySelectorAll(".ctx-tl-hit").forEach(a=>a.addEventListener("click",()=>{
let ti=Number(a.dataset.ti);C.pinnedTurnIdx=C.pinnedTurnIdx===ti?null:ti,Ie()})),document.querySelectorAll("[data-ev]").forEach(a=>a.addEventListener("click",()=>{
C.selectedEventIdx=Number(a.dataset.ev),Ie({attr:"data-ev",val:a.dataset.ev})})),document.querySelectorAll("[data-amode]").forEach(a=>a.addEventListener("click",()=>{
C.actMode=a.dataset.amode,Ie()})),document.querySelectorAll("[data-cmdidx]").forEach(a=>a.addEventListener("click",ev=>{
if(ev.target.closest(".l-code"))return;let idx=Number(a.dataset.cmdidx);C.openCmdIdx.has(idx)?C.openCmdIdx.delete(idx):C.openCmdIdx.add(idx),Ie({attr:"data-cmdidx",val:idx})})),document.querySelectorAll("[data-fpath]").forEach(a=>a.addEventListener("click",()=>{
let fp=a.getAttribute("data-fpath");C.openFilePaths.has(fp)?C.openFilePaths.delete(fp):C.openFilePaths.add(fp),Ie({attr:"data-fpath",val:fp})}))}
async function vz(e){
C.range=e,C.loadingRange=!0,Ie();
try{
let t=await Zr.callServerTool({name:"get_global_insights",arguments:{range:e,source:C.sourceFilter||"all"}});
t?.structuredContent&&(C.analytics=t.structuredContent)}
catch(t){
console.error(t)}
C.loadingRange=!1,Ie()}
async function _z(e){
C.activeSessionId=e,C.loadingSession=!0,C.openTurns.clear(),C.openSubsteps.clear(),C.openGanttTurns.clear(),C.openCmdIdx.clear(),C.openFilePaths.clear(),Ie();
try{
let t=await Zr.callServerTool({name:"get_session_detail",arguments:{session:e,limit:200,view:"window",ctx_limit:512e3}});
if(t?.structuredContent){
C.sessionData=t.structuredContent;
let n=C.sessionData.user_turns||[];
n.length&&C.openTurns.add(n[n.length-1].turn_num)}}
catch(t){
console.error(t)}
C.loadingSession=!1,Ie()}
Zr.ontoolinput=()=>{};
Zr.ontoolresult=e=>{
let sc=e?.structuredContent;
if(!sc)return;
if(sc._surface==="aux_workbench"){
C.inlineData=null,C.auxWorkbench=!0,document.documentElement.classList.remove("inline-mode"),document.body.classList.remove("inline-mode"),C.activeSessionId=sc.session?.conversation_id||"current",C.sessionData=sc,C.subTab=sc.default_tab||"context",C.openTurns.clear(),C.openSubsteps.clear();
let uts=sc.user_turns||[];
uts.length&&C.openTurns.add(uts[uts.length-1].turn_num),Ie();
return}
if(sc._surface==="inline"||sc._surface==="aux_context"){
let isIn=sc._surface==="inline";
C.auxWorkbench=!1,document.documentElement.classList.toggle("inline-mode",isIn),document.body.classList.toggle("inline-mode",isIn),C.inlineData=sc,C.inlineCtxLimit=sc.context?.target_limit||512e3,Ie();
return}
C.inlineData=null,C.auxWorkbench=!1,document.documentElement.classList.remove("inline-mode"),document.body.classList.remove("inline-mode"),C.analytics=sc,C.range=sc.range||"7d",Ie()};
Zr.onhostcontextchanged=e=>{
if(e?.theme){
C.hostTheme=e.theme;
if(!C.themePref||C.themePref==="auto")Fv(e.theme)}
e?.styles?.variables&&Hv(e.styles.variables)};
async function B0(){
await Zr.connect();
let e=Zr.getHostContext();
if(e?.theme){
C.hostTheme=e.theme;
if(!C.themePref||C.themePref==="auto")Fv(e.theme)}
e?.styles?.variables&&Hv(e.styles.variables),setInterval(()=>{
C.activeSessionId&&!C.loadingSession&&K0(C.activeSessionId)},5e3)}
async function K0(e){
try{
let t=await Zr.callServerTool({name:"get_session_detail",arguments:{session:e,limit:200,view:"window",ctx_limit:512e3}});
t?.structuredContent&&C.activeSessionId===e&&(C.sessionData={...t.structuredContent,plugin_meta:C.sessionData?.plugin_meta},Ie())}
catch{}}
document.addEventListener("click",ev=>{
if(C.prefsOpen&&!ev.target.closest(".app-prefs-anchor")){
C.prefsOpen=!1;Ie()}});
document.addEventListener("keydown",ev=>{
if((ev.metaKey||ev.ctrlKey)&&ev.key.toLowerCase()==="k"){
ev.preventDefault();C.cmdkOpen=!C.cmdkOpen;C.cmdkQuery="";C.cmdkIdx=0;Ie();return}if(ev.key==="Escape"){
if(C.cmdkOpen||C.prefsOpen||C.reportModalOpen||C.updModalOpen||C.noteModalCid){
C.cmdkOpen=!1;C.prefsOpen=!1;C.reportModalOpen=!1;C.updModalOpen=!1;C.noteModalCid="";Ie();return}const tg=(ev.target&&ev.target.tagName||"").toUpperCase();if(tg==="INPUT"||tg==="TEXTAREA"||tg==="SELECT")return;if(C.compareOpen){
C.compareOpen=!1;Ie();return}if(C.activeSessionId){
C.activeSessionId="";Ie();return}}});
B0();
/*! Bundled license information:

@modelcontextprotocol/client/dist/src-CeKsbNLO.mjs:
  (*!
  * content-type
  * Copyright(c) 2015 Douglas Christopher Wilson
  * MIT Licensed
  *)
*/
