/* =====================================================================
 * 맞후임 — 장병 할인업소 (discounts.js)
 * ---------------------------------------------------------------------
 * 지자체·국방복지포털이 공개한 "군장병 할인업소"를 지역 → 분류 → 검색으로 찾아보는 탭이에요 (할인업소 탭, 2026-11 군 생활 탭에서 독립).
 * 지도 대신 목록으로 만들었어요:
 *   - 장병이 할인업소를 찾는 건 주로 외출·외박·휴가 전에 "부대 근처 읍내 어디 갈까" 정할 때라, 내 위치 300m보다 지역 목록이 맞아요
 *   - 위치 권한이 필요 없어요 (부대 안에서 위치를 켜는 부담, 앱 스토어 심사 문구도 필요 없음)
 *   - 할인 내용이 글이라 목록으로 읽는 게 편해요. 위치는 가게마다 "지도" 버튼으로 네이버 지도(기본)·카카오맵 앱에서 봐요
 *
 *   - discountsFilter(D, opt) : 고른 지역·분류·검색어로 가게 고르기 (순수 함수, tests/check_service.js가 검사)
 *   - discountsHtml() / bindDiscounts() : 할인업소 탭 내용 (service.js renderDcTab이 불러요)
 *
 * 데이터: js/discounts_data.js (자동 생성, 원본은 data/discounts/ → tools/build_discounts.py)
 *   100KB쯤 돼서 앱을 켤 때는 안 불러오고, 할인업소 탭을 처음 열 때만 불러와요 (loadDiscounts)
 * 저장: S.discount = { src:"paju", cat:"음식점" }  (고른 지역·분류만 기기에 저장)
 * ===================================================================== */

// 분류 → 카드 추천 탭에서 찾을 말 (이 분류의 내 카드 혜택 모아 보기). 없는 분류는 카드 버튼을 안 보여줘요
const DC_CARD_WORD = {"음식점":"식당", "카페·간식":"카페", "미용":"미용실", "영화·공연":"영화"};
const DC_PAGE = 20;             // 처음에 보여줄 가게 수 ("더 보기"로 늘어나요)
let dcQuery = "", dcShow = DC_PAGE, dcLoading = false;

function discountState(){ return S.discount || {}; }

// ---------- 데이터 불러오기 (한 번만) ----------
// 앱(iOS·안드로이드)으로 감쌌을 때는 서버에 있는 최신 파일을 먼저 받고, 안 되면(인터넷 끊김) 앱에 같이 넣은 파일을 써요.
// 그래야 할인업소를 고쳐도 앱을 새로 내지 않고 바로 반영돼요 (boot.js apiUrl).
function loadDiscounts(){
  if(window.DISCOUNTS || dcLoading) return;
  dcLoading = true;
  const urls = typeof apiUrl==="function" && isNativeApp() ? [apiUrl("/js/discounts_data.js"), "js/discounts_data.js"] : ["js/discounts_data.js"];
  const tryLoad=i=>{
    const s=document.createElement("script");
    s.src=urls[i];
    s.onload=()=>{ dcLoading=false; renderDcTab(); };
    s.onerror=()=>{
      s.remove();
      if(i+1<urls.length) return tryLoad(i+1);
      dcLoading=false; const b=$("dcList"); if(b) b.innerHTML=`<p class="ddsub">할인업소 목록을 못 불러왔어요. 인터넷 연결을 확인하고 다시 열어 주세요.</p>`;
    };
    document.body.appendChild(s);
  };
  tryLoad(0);
}

// ---------- 고르기 (순수 함수) ----------
// D: DISCOUNTS, opt: {src, cat("전체"|분류), q(검색어), today("YYYY-MM-DD")}
// 전국 제휴는 시작일 전·종료일 지난 것을 빼요 (데이터를 다시 만들지 않아도 날짜가 지나면 저절로 빠지게, 화면에서 걸러요)
function discountsFilter(D, opt){
  const q=String(opt.q||"").replace(/\s+/g,"").toLowerCase();
  const live=D.places.filter(p=>p.s===opt.src && (!p.to || p.to>=opt.today) && (!p.from || p.from<=opt.today));
  // 분류 숫자(cats·total)는 검색어로 거른 뒤에 세요 (분류로는 안 거른 수). 예전엔 검색 전 숫자라
  //   "치킨"으로 3곳만 보이는데 "전체 135 · 음식점 101"이 나왔어요 (2026-11 사용 후기 2)
  const hit=live.filter(p=>!q || [p.n,p.m,p.area,p.a,p.d,p.k].join(" ").replace(/\s+/g,"").toLowerCase().includes(q));
  const cats={}; hit.forEach(p=>{ cats[p.c]=(cats[p.c]||0)+1; });
  const list=hit.filter(p=>!opt.cat || opt.cat==="전체" || p.c===opt.cat);
  return {list, cats, total:hit.length};
}

// ---------- 지도 앱으로 열기 ----------
// 🗺️ 지도 버튼은 고른 지도 앱(S.mapApp, 기본 네이버 지도)으로 가게를 보여줘요. 지도 SDK·키 없이 주소(링크)만 써요.
//   네이버 지도: 공식 URL 스킴 nmap:// 으로 앱을 바로 열어요
//     - 좌표가 있으면(파주)  nmap://place?lat=…&lng=…&name=가게이름   → 그 자리에 핀
//     - 없으면(포천 등)      nmap://search?query=가게이름 주소        → 검색 결과
//     - appname: 네이버가 "어느 앱에서 불렀는지" 적어 달라고 하는 값이에요 (웹은 사이트 주소)
//     앱이 없거나(또는 컴퓨터면) 네이버 지도 웹(map.naver.com)으로 열어요
//   카카오맵: map.kakao.com 링크. 폰에 카카오맵이 있으면 카카오가 알아서 앱으로 넘겨줘요
const MAP_APPS = [["naver","네이버 지도"], ["kakao","카카오맵"]];
const MAP_APPNAME = "card-for-me.sam030216.workers.dev";
const MAP_FALLBACK_MS = 1500;   // 앱 주소로 보낸 뒤 이 시간 안에 화면이 그대로면(앱이 안 열림) 웹으로 열어요
function mapQuery(p){ return [p.n, (p.a||"").split(",")[0]].join(" ").trim(); }
// 돌려주는 값: { app: 지도 앱 주소(없으면 null), web: 웹 주소 }  (순수 함수, tests/check_service.js가 검사)
function mapLinks(p, which){
  const q=encodeURIComponent(mapQuery(p)), has=p.lat!=null && p.lng!=null;
  if(which==="kakao") return {app:null, web: has
    ? `https://map.kakao.com/link/map/${encodeURIComponent(p.n)},${p.lat},${p.lng}`
    : `https://map.kakao.com/link/search/${q}`};
  const an=encodeURIComponent(MAP_APPNAME);
  return {
    app: has ? `nmap://place?lat=${p.lat}&lng=${p.lng}&name=${encodeURIComponent(p.n)}&appname=${an}`
             : `nmap://search?query=${q}&appname=${an}`,
    web: `https://map.naver.com/p/search/${q}`,
  };
}
// 폰인지 (컴퓨터에서는 지도 앱이 없어서 바로 웹으로). 아이패드는 컴퓨터처럼 보여서 터치 수로 한 번 더 봐요
function isPhone(){ return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints>1 && /Macintosh/.test(navigator.userAgent)); }
function openMap(p){
  const L=mapLinks(p, S.mapApp||"naver");
  const native=typeof isNativeApp==="function" && isNativeApp();
  if(!L.app || (!isPhone() && !native)){ openExternal(L.web); return; }
  // 앱 주소로 보내고, 앱이 열리면 이 화면이 뒤로 가요(hidden). 안 열리면 잠시 뒤 웹으로.
  //   ※ 아이폰 사파리는 앱이 없을 때 "주소가 유효하지 않음" 알림이 한 번 뜬 뒤 웹으로 넘어가요
  let gone=false;
  const onHide=()=>{ if(document.visibilityState==="hidden") gone=true; };
  document.addEventListener("visibilitychange", onHide);
  setTimeout(()=>{ document.removeEventListener("visibilitychange", onHide); if(!gone) openExternal(L.web); }, MAP_FALLBACK_MS);
  openExternal(L.app);
}

// ---------- 할인업소 탭 ----------
let dcShown=[];   // 지금 목록에 보이는 가게들 (지도 버튼이 몇 번째 가게인지로 찾아요)
// 현금으로 내야 할인되는 가게("5%할인(현금)")는 [낼 카드]를 안 보여줘요. 카드를 내면 그 할인을 못 받아서요
//   ("카드 이용시 5% 할인"처럼 카드도 적혀 있으면 보여줘요) (2026-11 사용 후기 2)
function dcCashOnly(p){ const d=String(p.d||""); return /현금/.test(d) && !/카드/.test(d); }
function dcRow(p, i){
  const word=DC_CARD_WORD[p.c];
  const tel=(p.t||"").split("/")[0].replace(/[^0-9]/g,"");
  const who=p.w ? (p.w.includes("병사") ? `대상: ${p.w}` : `⚠ 간부만 (${p.w})`) : "";
  return `<div class="dcrow">
    <div class="dch"><b>${esc(p.n)}</b><small class="muted">${esc([p.c, p.area].filter(Boolean).join(" · "))}</small></div>
    <p class="dcd">${esc(p.d)}</p>
    ${who||p.m?`<p class="ddnote">${esc([who, p.m?`주메뉴: ${p.m}`:""].filter(Boolean).join(" · "))}</p>`:""}
    ${p.to?`<p class="ddnote">${esc(p.to)}까지</p>`:""}
    <div class="svbtns">${tel?`<a class="ddx" href="tel:${tel}" data-ext>전화</a>`:""}
      ${p.url?`<a class="ddx" href="${esc(p.url)}" target="_blank" rel="noopener" data-ext>🔗 안내 페이지</a>`:`<button type="button" class="ddx" data-dcmap="${i}">지도</button>`}
      ${word && !dcCashOnly(p)?`<button type="button" class="ddx" data-dccard="${esc(p.n)}">낼 카드</button>`:""}</div></div>`;
}
// 찾은 가게가 없을 때 (2026-11 사용자 결정, 검색 결과 없음 + 버튼): "없어요" 한 줄 대신 바로 누를 다음 할 일.
//   [검색어 지우기] · [전체 분류] (분류를 골라 둔 경우) · 같은 검색어로 가게가 있는 다른 지역 버튼(최대 3곳, 많은 순)
function dcEmptyHtml(src, cat){
  const D=window.DISCOUNTS, t=iso(today()), btns=[];
  if(dcQuery) btns.push(`<button type="button" class="ddx" id="dcClearQ">검색어 지우기</button>`);
  if(cat && cat!=="전체") btns.push(`<button type="button" class="ddx" data-dccat="전체">전체 분류</button>`);
  if(dcQuery && D) D.sources.filter(s=>s.id!==src)
    .map(s=>[s, discountsFilter(D, {src:s.id, cat:"전체", q:dcQuery, today:t}).total])
    .filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]).slice(0,3)
    .forEach(([s,n])=>btns.push(`<button type="button" class="ddx" data-dcgo="${esc(s.id)}">${esc(s.label)} ${n}곳</button>`));
  return `<div class="dcempty"><span class="ib" aria-hidden="true">${typeof ico==="function"?ico("search"):""}</span>
    <b>${dcQuery?`"${esc(dcQuery)}" 가게가 없어요`:"이 분류에는 가게가 없어요"}</b>
    ${btns.length?`<div class="svbtns">${btns.join("")}</div>`:""}</div>`;
}
function dcListHtml(r, src, cat){
  if(!r.list.length) return dcEmptyHtml(src, cat);
  dcShown=r.list.slice(0,dcShow);
  return dcShown.map((p,i)=>dcRow(p,i)).join("")
    + (r.list.length>dcShow ? `<button type="button" class="ddlink" id="dcMore">${r.list.length-dcShow}곳 더 보기</button>` : "");
}
// 분류 버튼 줄: 숫자는 검색어로 거른 뒤의 곳 수예요 (all = 검색어만 적용하고 분류는 "전체"로 거른 결과).
//   예전엔 검색해도 "전체 135 · 음식점 101"이 그대로라 3곳만 보이는데 헷갈렸어요 (2026-11 사용 후기 2)
function dcChipsHtml(all, cat){
  const cats=Object.entries(all.cats).sort((a,b)=>b[1]-a[1]);
  if(cat!=="전체" && !all.cats[cat]) cats.push([cat,0]);   // 고른 분류가 검색 결과에 없어도 버튼은 남겨요 (0곳)
  return [["전체",all.total], ...cats].map(([c,n])=>`<button type="button" class="${c===cat?"on":""}" data-dccat="${esc(c)}">${esc(c)} ${n}</button>`).join("");
}
// 처음 열 때 데이터(100KB쯤)를 받는 동안 보이는 회색 틀 (2026-11 사용자 결정, 스켈레톤).
//   예전 "불러오는 중이에요…" 한 줄보다 곧 목록이 나온다는 걸 알 수 있어요. 화면 읽기 프로그램엔 글로 알려요(.sr)
function dcSkeletonHtml(){
  const row=w=>`<div class="skrow"><div><i class="sk" style="width:${w}%"></i><i class="sk sm" style="width:${w+25}%"></i></div><i class="sk pill"></i></div>`;
  return `<div class="dcskel" aria-busy="true"><span class="sr">목록을 불러오는 중이에요</span>
    <i class="sk box"></i><div class="skchips"><i class="sk pill w"></i><i class="sk pill"></i><i class="sk pill"></i></div>
    ${[60,45,55,40].map(row).join("")}</div><div id="dcList"></div>`;
}
function discountsHtml(){
  // 탭 맨 위 작은 제목 "장병 할인업소"는 뺐어요 (2026-11 통일성 점검: 군 생활·설정 탭처럼 탭 이름이 곧 제목. 화면 읽기용 h1.sr은 index.html에 있어요)
  const head="";
  if(!window.DISCOUNTS){ loadDiscounts(); return head+dcSkeletonHtml(); }
  const D=window.DISCOUNTS, st=discountState();
  const src=D.sources.find(s=>s.id===st.src) || D.sources[0];
  // 저장된 분류가 이 지역에 없으면(지역을 바꾼 경우 등) "전체"로 보여줘요
  const all=discountsFilter(D, {src:src.id, cat:"전체", q:dcQuery, today:iso(today())});
  const cat = st.cat && all.cats[st.cat] ? st.cat : "전체";
  const r = cat==="전체" ? all : discountsFilter(D, {src:src.id, cat, q:dcQuery, today:iso(today())});
  return head+`<div class="svform dcform"><label>지역<select id="dcSrc">${D.sources.map(s=>`<option value="${s.id}" ${s.id===src.id?"selected":""}>${esc(s.label)} (${s.count}곳)</option>`).join("")}</select></label>
      <label>검색<input type="search" id="dcQ" value="${esc(dcQuery)}" placeholder="예: 짜장, 미용실, 문산" autocomplete="off"></label></div>
    <div class="dcchips swipe-no" id="dcChips">${dcChipsHtml(all, cat)}</div>
    <div id="dcList">${dcListHtml(r, src.id, cat)}</div>
    <p class="ddnote">출처: ${esc(src.publisher)} (${esc(src.updated||"기준일 모름")} 기준) · 가기 전에 가게에 확인해 주세요</p>`;
}
function bindDiscounts(){
  if(!window.DISCOUNTS) return;
  const upd=patch=>{ S.discount={...discountState(), ...patch}; dcShow=DC_PAGE; save(); renderDcTab(); };
  if($("dcSrc")) $("dcSrc").onchange=e=>{ dcQuery=""; upd({src:e.target.value, cat:"전체"}); };
  const bindChips=()=>document.querySelectorAll("[data-dccat]").forEach(b=>b.onclick=()=>upd({cat:b.dataset.dccat}));
  bindChips();
  // 검색: 글자를 칠 때마다 아래 목록만 다시 그려요 (칸 전체를 다시 그리면 키보드가 닫혀요)
  const drawList=()=>{
    const D=window.DISCOUNTS, src=$("dcSrc").value, on=document.querySelector("[data-dccat].on"), cat=on?on.dataset.dccat:"전체";
    $("dcList").innerHTML=dcListHtml(discountsFilter(D,{src, cat, q:dcQuery, today:iso(today())}), src, cat);
    if($("dcChips")){ $("dcChips").innerHTML=dcChipsHtml(discountsFilter(D,{src, cat:"전체", q:dcQuery, today:iso(today())}), cat); bindChips(); }
    bindDcList();
  };
  if($("dcQ")) $("dcQ").oninput=e=>{ dcQuery=e.target.value; dcShow=DC_PAGE; drawList(); };
  const bindDcList=()=>{
    if($("dcMore")) $("dcMore").onclick=()=>{ dcShow+=DC_PAGE; drawList(); };
    // 찾은 가게가 없을 때 버튼 (dcEmptyHtml). [전체 분류]는 data-dccat이라 bindChips가 같이 묶어요
    if($("dcClearQ")) $("dcClearQ").onclick=()=>{ dcQuery=""; $("dcQ").value=""; dcShow=DC_PAGE; drawList(); };
    document.querySelectorAll("[data-dcgo]").forEach(b=>b.onclick=()=>upd({src:b.dataset.dcgo, cat:"전체"}));   // 검색어는 그대로 두고 지역만
    document.querySelectorAll("[data-dcmap]").forEach(b=>b.onclick=()=>{ const p=dcShown[+b.dataset.dcmap]; if(p) openMap(p); });
    // "낼 카드": 카드 추천 탭 입력 칸에 가게 이름을 넣고 금액만 붙이게 해요 ("두리치킨 2만원" → 한 장 추천)
    //   예전엔 분류 낱말("식당")로 바로 검색해서, 그 동네 가게와 상관없는 "아웃백 20%"가 나왔어요 (2026-11 사용 후기 2).
    //   대부분의 동네 가게는 카드 혜택이 없어서 "혜택 없음" + 카드마다 이번 달 실적 게이지(ui.js perfGaugeRows)가 나와요
    document.querySelectorAll("[data-dccard]").forEach(b=>b.onclick=()=>{
      showTab("reco"); window.scrollTo(0,0);
      const name=b.dataset.dccard;
      $("q").value=name+" "; if(typeof syncClr==="function") syncClr();
      if(typeof renderResult==="function") renderResult(null);
      hint(`금액을 붙여 주세요. 예: ${name} 2만원`);
      $("q").focus();
    });
  };
  bindDcList();
}
