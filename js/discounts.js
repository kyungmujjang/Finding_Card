/* =====================================================================
 * 어떤 카드 낼까 — 장병 할인업소 (discounts.js)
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
  const cats={}; live.forEach(p=>{ cats[p.c]=(cats[p.c]||0)+1; });
  const list=live.filter(p=>(!opt.cat || opt.cat==="전체" || p.c===opt.cat)
    && (!q || [p.n,p.m,p.area,p.a,p.d,p.k].join(" ").replace(/\s+/g,"").toLowerCase().includes(q)));
  return {list, cats, total:live.length};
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
function dcRow(p, i){
  const word=DC_CARD_WORD[p.c];
  const tel=(p.t||"").split("/")[0].replace(/[^0-9]/g,"");
  const who=p.w ? (p.w.includes("병사") ? `대상: ${p.w}` : `⚠ 간부만 (${p.w})`) : "";
  return `<div class="dcrow">
    <div class="dch"><b>${esc(p.n)}</b><small class="muted">${esc([p.c, p.area].filter(Boolean).join(" · "))}</small></div>
    <p class="dcd">${esc(p.d)}</p>
    ${who||p.m?`<p class="ddnote">${esc([who, p.m?`주메뉴: ${p.m}`:""].filter(Boolean).join(" · "))}</p>`:""}
    ${p.to?`<p class="ddnote">${esc(p.to)}까지</p>`:""}
    <div class="svbtns">${tel?`<a class="ddx" href="tel:${tel}" data-ext>📞 전화</a>`:""}
      ${p.url?`<a class="ddx" href="${esc(p.url)}" target="_blank" rel="noopener" data-ext>🔗 안내 페이지</a>`:`<button type="button" class="ddx" data-dcmap="${i}">🗺️ 지도</button>`}
      ${word?`<button type="button" class="ddx" data-dccard="${esc(word)}">💳 낼 카드</button>`:""}</div></div>`;
}
function dcListHtml(r){
  if(!r.list.length) return `<p class="ddsub">${dcQuery?`"${esc(dcQuery)}"(으)로 찾은 가게가 없어요.`:"이 분류에는 가게가 없어요."}</p>`;
  dcShown=r.list.slice(0,dcShow);
  return dcShown.map((p,i)=>dcRow(p,i)).join("")
    + (r.list.length>dcShow ? `<button type="button" class="ddlink" id="dcMore">${r.list.length-dcShow}곳 더 보기</button>` : "");
}
function discountsHtml(){
  const head=`<div class="ddh"><b>🏷️ 장병 할인업소</b></div>
    <p class="ddsub">외출·외박·휴가 때 갈 수 있는 군장병 할인 가게예요. 위치 권한 없이 지역으로 찾아요.</p>`;
  if(!window.DISCOUNTS){ loadDiscounts(); return head+`<div id="dcList"><p class="ddsub">목록을 불러오는 중이에요…</p></div>`; }
  const D=window.DISCOUNTS, st=discountState();
  const src=D.sources.find(s=>s.id===st.src) || D.sources[0];
  // 저장된 분류가 이 지역에 없으면(지역을 바꾼 경우 등) "전체"로 보여줘요
  const all=discountsFilter(D, {src:src.id, cat:"전체", q:dcQuery, today:iso(today())});
  const cat = st.cat && all.cats[st.cat] ? st.cat : "전체";
  const r = cat==="전체" ? all : discountsFilter(D, {src:src.id, cat, q:dcQuery, today:iso(today())});
  const cats=Object.entries(r.cats).sort((a,b)=>b[1]-a[1]);
  return head+`<div class="svform"><label>지역<select id="dcSrc">${D.sources.map(s=>`<option value="${s.id}" ${s.id===src.id?"selected":""}>${esc(s.label)} (${s.count}곳)</option>`).join("")}</select></label>
      <label>검색 <small>가게 이름·메뉴·동네</small><input type="search" id="dcQ" value="${esc(dcQuery)}" placeholder="예: 짜장, 미용실, 문산" autocomplete="off"></label>
      <label>지도 앱<select id="dcMapApp">${MAP_APPS.map(([v,l])=>`<option value="${v}" ${(S.mapApp||"naver")===v?"selected":""}>${l}</option>`).join("")}</select></label></div>
    <div class="dcchips swipe-no">${[["전체",r.total], ...cats].map(([c,n])=>`<button type="button" class="${c===cat?"on":""}" data-dccat="${esc(c)}">${esc(c)} ${n}</button>`).join("")}</div>
    <div id="dcList">${dcListHtml(r)}</div>
    <p class="ddnote">출처: ${esc(src.publisher)} 공개 데이터 (${esc(src.updated||"기준일 모름")} 기준). 할인 내용은 가게 사정에 따라 바뀔 수 있어요. 가기 전에 가게에 확인해 주세요.</p>`;
}
function bindDiscounts(){
  if(!window.DISCOUNTS) return;
  const upd=patch=>{ S.discount={...discountState(), ...patch}; dcShow=DC_PAGE; save(); renderDcTab(); };
  if($("dcSrc")) $("dcSrc").onchange=e=>{ dcQuery=""; upd({src:e.target.value, cat:"전체"}); };
  if($("dcMapApp")) $("dcMapApp").onchange=e=>{ S.mapApp=e.target.value; save(); };   // 다시 그릴 필요 없어요 (누를 때 읽어요)
  document.querySelectorAll("[data-dccat]").forEach(b=>b.onclick=()=>upd({cat:b.dataset.dccat}));
  // 검색: 글자를 칠 때마다 아래 목록만 다시 그려요 (칸 전체를 다시 그리면 키보드가 닫혀요)
  const drawList=()=>{
    const D=window.DISCOUNTS, src=$("dcSrc").value, on=document.querySelector("[data-dccat].on");
    $("dcList").innerHTML=dcListHtml(discountsFilter(D,{src, cat:on?on.dataset.dccat:"전체", q:dcQuery, today:iso(today())}));
    bindDcList();
  };
  if($("dcQ")) $("dcQ").oninput=e=>{ dcQuery=e.target.value; dcShow=DC_PAGE; drawList(); };
  const bindDcList=()=>{
    if($("dcMore")) $("dcMore").onclick=()=>{ dcShow+=DC_PAGE; drawList(); };
    document.querySelectorAll("[data-dcmap]").forEach(b=>b.onclick=()=>{ const p=dcShown[+b.dataset.dcmap]; if(p) openMap(p); });
    // "낼 카드": 카드 추천 탭에서 그 분류의 내 카드 혜택을 보여줘요 (금액을 넣으면 한 장 골라 줘요)
    document.querySelectorAll("[data-dccard]").forEach(b=>b.onclick=()=>{
      showTab("reco"); window.scrollTo(0,0);
      $("q").value=b.dataset.dccard; if(typeof syncClr==="function") syncClr(); run(b.dataset.dccard,false);
    });
  };
  bindDcList();
}
