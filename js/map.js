/* =====================================================================
 * 어떤 카드 낼까 — 근처 가게 지도 (map.js)
 * ---------------------------------------------------------------------
 * "근처 가게" 탭을 열면 (main.js showTab → onNearTab)
 *   1) (처음 한 번) 위치를 어떻게 쓰는지 안내하고 동의를 받아요
 *      이미 찾은 목록이 있으면 위치를 다시 묻지 않고 그대로 보여줘요 ("다시 찾기"로 새로 찾기)
 *   2) 브라우저에게 지금 위치를 한 번 물어봐요 (navigator.geolocation)
 *   3) 카카오 지도 API로 주변 300m 안의 카페·편의점·음식점·마트·주유소·약국을 찾아요
 *   4) 지도에 핀을 찍고, 아래 목록에 "1만원 낸다면 어떤 카드가 얼마"를 붙여요
 *   5) 가게를 누르면 입력창에 가게 이름이 들어가고, 기존 "혜택 모아 보기"(run)로 이어져요
 *
 * 왜 이렇게 했나요?
 *   - 지도를 직접 만들 수는 없어서 카카오 지도(국내 가게 정보가 가장 많음)를 빌려 써요.
 *   - 이 앱은 "서버 없음, 개인정보를 밖으로 안 보냄"이 원칙이에요. 그런데 근처 가게를 찾으려면
 *     위치를 카카오로 보내야 해요. 그래서
 *       · 근처 가게 탭을 열었을 때만 위치를 써요 (앱을 켜자마자 위치를 묻지 않아요)
 *         탭을 여는 것 자체가 "내 주변을 보고 싶다"는 뜻이라, 버튼을 한 번 더 누르게 하지 않아요
 *       · 위치는 화면을 그리는 동안 변수에만 두고, 저장(localStorage·백업)하지 않아요
 *       · 처음 쓸 때 무엇이 어디로 가는지 안내해요 (S.locOK에 "안내를 봤어요"만 저장)
 *   - 위치를 이용한 서비스는 위치정보법(위치기반서비스사업 신고 등) 검토가 필요할 수 있어요.
 *     실제로 공개하기 전에 꼭 확인해야 해요. (PR 설명에도 적어 둠)
 *
 * 카카오 키(JavaScript 키) 넣는 법
 *   1) https://developers.kakao.com → 내 애플리케이션 → 앱 만들기
 *   2) 앱 → 플랫폼 키 → JavaScript 키 → JavaScript SDK 도메인에 배포 주소를 등록
 *      (https://card-for-me.sam030216.workers.dev, 필요하면 PR 미리보기 주소,
 *       로컬 테스트면 http://localhost:8787 (wrangler dev) 또는 http://localhost:8000 등)
 *   3) 카카오맵 사용 설정을 켜요 (콘솔의 "카카오맵" 메뉴)
 *   4) "JavaScript 키"를 아래 KAKAO_JS_KEY에 넣어요
 *   - JavaScript 키는 웹 코드에 그대로 보이는 게 정상이에요. 대신 2)의 도메인 등록 때문에
 *     다른 사이트에서는 쓸 수 없어요. (REST API 키·Admin 키는 절대 넣지 마세요)
 *   - 키가 비어 있으면 버튼이 안 보여요. 테스트할 때는 설정 맨 아래 "지도 키 (개발용)"에
 *     넣으면 이 기기에서만 써요.
 * ===================================================================== */

// 팀 카카오 앱("어떤 카드 낼까", 민서 계정)의 JavaScript 키.
// 등록된 도메인(카카오 콘솔 > 플랫폼 키 > JavaScript SDK 도메인)에서만 동작해요.
// 새 배포 주소(PR 미리보기 등)에서 지도가 안 뜨면 그 주소를 콘솔에 추가해 주세요.
// 비워 두면 설정의 개발용 키(이 기기에만 저장)를 써요.
const KAKAO_JS_KEY = "fd9d76c7893f4560970c578e0931f0a6";
const MAP_DEV_KEY = "card-reco-kakao-key";   // 개발용 키를 저장하는 localStorage 이름 (S와 따로 둬서 백업에 안 들어가요)

// 찾을 가게 종류. code는 카카오가 정한 업종 코드, word는 우리 사전(data/dictionary.json)에 있는 단어예요.
// word는 브랜드를 못 알아봤을 때 "업종"으로 계산하는 데 써요. (예: 동네 카페 → "카페" 업종 혜택)
const NEAR_KINDS = [
  {code:"CE7", label:"카페",   word:"카페"},
  {code:"CS2", label:"편의점", word:"편의점"},
  {code:"FD6", label:"음식점", word:"음식점"},
  {code:"MT1", label:"마트",   word:"대형마트"},
  {code:"OL7", label:"주유소", word:"주유소"},
  {code:"PM9", label:"약국",   word:"약국"},
];
const NEAR_RADIUS = 300;    // 몇 m 안을 찾을지. 걸어서 3~4분 거리
const NEAR_MAX = 30;        // 목록에 보여줄 최대 가게 수
const NEAR_AMOUNT = 10000;  // "이 금액을 낸다면" 기준 금액. 많이 쓰라는 뜻이 아니라 비교용이에요

// 화면에서 쓰는 값들 (저장하지 않아요. 지도를 닫으면 지워요)
let nearMap=null, nearMarkers=[], nearPlaces=[], nearKind="", nearMe=null, kakaoLoading=null;

function kakaoKey(){
  if(KAKAO_JS_KEY) return KAKAO_JS_KEY;
  try{ return localStorage.getItem(MAP_DEV_KEY)||""; }catch(e){ return ""; }
}
// 버튼을 보여줄지: 키가 있고, 브라우저가 위치 기능을 지원할 때만
// 근처 가게 탭(t-near)도 같은 조건일 때만 보여요. 못 쓰는 기기에서 빈 탭이 보이지 않게요.
// 버튼은 "다시 시도"용이라, 찾는 중이거나 목록을 보여주는 중에는 숨겨요.
// (안내를 취소했을 때, 위치·지도를 못 불러왔을 때, 목록을 닫았을 때 보여요)
function nearAvailable(){ return !!(kakaoKey() && "geolocation" in navigator); }
function renderNearBtn(){
  const b=$("nearBtn"); if(!b) return;
  const ok = nearAvailable();
  b.hidden = !ok || nearBusy || nearPlaces.length>0;
  const t=$("t-near"); if(t){ t.hidden = !ok; if(!ok && !$("tab-near").hidden) showTab("reco"); }
}

// 카카오 지도 스크립트를 한 번만 불러와요. (autoload=false → kakao.maps.load로 준비가 끝난 뒤 시작)
function loadKakao(){
  if(window.kakao && window.kakao.maps && window.kakao.maps.services) return Promise.resolve();
  if(kakaoLoading) return kakaoLoading;
  kakaoLoading = new Promise((ok,fail)=>{
    const s=document.createElement("script");
    s.src="https://dapi.kakao.com/v2/maps/sdk.js?autoload=false&libraries=services&appkey="+encodeURIComponent(kakaoKey());
    s.onload=()=>{ try{ kakao.maps.load(()=>ok()); }catch(e){ fail(e); } };
    s.onerror=()=>fail(new Error("load"));
    document.head.appendChild(s);
  }).catch(e=>{ kakaoLoading=null; throw e; });   // 실패하면 다음에 다시 시도할 수 있게
  return kakaoLoading;
}

// ---------- 테스트 위치 (디버깅용) ----------
// 실제 위치 대신 고른 곳에서 찾은 것처럼 테스트해요. 예) 군부대·집처럼 주변에 가게가 없을 때.
// 테스트 위치를 쓰면 브라우저에 위치를 묻지 않아서, 실제 위치는 어디에도 보내지 않아요.
// S(백업·동기화 대상)가 아니라 따로 저장해요 → 백업 파일에 안 들어가요.
const MAP_TEST_LOC = "card-reco-test-loc";
// 자주 쓸 만한 곳 (역 출구 근처 대략 좌표. 정확한 지점일 필요는 없어요)
const TEST_PLACES = [
  {id:"gangnam",  label:"강남역",       lat:37.4979, lng:127.0276},
  {id:"hongdae",  label:"홍대입구역",   lat:37.5572, lng:126.9245},
  {id:"snu",      label:"서울대입구역", lat:37.4812, lng:126.9527},
  {id:"myeongdong",label:"명동역",      lat:37.5609, lng:126.9863},
  {id:"seomyeon", label:"부산 서면역",  lat:35.1578, lng:129.0600},
];
// 저장된 테스트 위치 읽기: {label, lat, lng} 또는 null(실제 위치 사용)
function testLoc(){
  try{
    const v=JSON.parse(localStorage.getItem(MAP_TEST_LOC)||"null");
    if(v && isFinite(v.lat) && isFinite(v.lng)) return v;
  }catch(e){}
  return null;
}
function setTestLoc(v){ try{ v ? localStorage.setItem(MAP_TEST_LOC, JSON.stringify(v)) : localStorage.removeItem(MAP_TEST_LOC); }catch(e){} }
// "37.4979, 127.0276"처럼 붙여 넣은 글자를 좌표로. 네이버·카카오·구글 지도에서 복사한 순서(위도, 경도)와 같아요.
function parseLatLng(t){
  const m=String(t||"").match(/(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)/);
  if(!m) return null;
  let lat=+m[1], lng=+m[2];
  if(Math.abs(lat)>90 && Math.abs(lng)<=90) [lat,lng]=[lng,lat];   // 경도, 위도 순서로 넣었으면 바꿔요
  if(Math.abs(lat)>90 || Math.abs(lng)>180) return null;
  return {label:`${lat.toFixed(4)}, ${lng.toFixed(4)}`, lat, lng};
}

// 지금 위치를 한 번만 물어봐요. 정확도를 높이면(GPS) 느리고 배터리를 써서 기본 정확도로.
// 테스트 위치가 있으면 그걸 써요 (브라우저에 묻지 않아요).
function whereAmI(){
  const t=testLoc(); if(t) return Promise.resolve({lat:t.lat, lng:t.lng, test:t.label});
  return new Promise((ok,fail)=>navigator.geolocation.getCurrentPosition(
    p=>ok({lat:p.coords.latitude, lng:p.coords.longitude}),
    e=>fail(e), {enableHighAccuracy:false, timeout:10000, maximumAge:60000}));
}

// ---------- 탭 열기(또는 다시 시도 버튼) → 안내 → 위치 → 검색 ----------
// 탭을 열 때: 이미 목록이 있거나 찾는 중이면 아무것도 안 해요 (위치를 매번 다시 묻지 않게)
let nearBusy=false;
function onNearTab(){
  if(!nearAvailable() || nearBusy || nearPlaces.length) return;
  openNear();
}
function openNear(){
  if(!S.locOK){ $("neardlg").showModal(); return; }
  startNear();
}
async function startNear(){
  if(nearBusy) return;
  nearBusy=true;
  try{ await findNear(); } finally { nearBusy=false; renderNearBtn(); }
}
async function findNear(){
  const box=$("near");
  box.hidden=false; renderNearBtn();
  box.innerHTML=`<div class="nearhead"><b>📍 근처 가게</b><button type="button" class="nearx" id="nearClose" aria-label="근처 가게 닫기">닫기</button></div><p class="nearmsg">위치를 확인하고 있어요…</p>`;
  $("nearClose").onclick=closeNear;
  try{
    nearMe = await whereAmI();
  }catch(e){
    // code 1 = 사용자가 위치 권한을 거절 / 2·3 = 위치를 못 찾음·시간 초과
    nearMessage(e && e.code===1
      ? "위치 권한이 꺼져 있어요. 브라우저(또는 휴대폰) 설정에서 이 사이트의 위치 권한을 켜면 쓸 수 있어요. 가게 이름을 직접 입력해도 돼요."
      : "지금 위치를 찾지 못했어요. 잠시 뒤 다시 눌러 주세요. 가게 이름을 직접 입력해도 돼요.");
    return;
  }
  try{ await loadKakao(); }
  catch(e){ nearMessage("지도를 불러오지 못했어요. 인터넷 연결을 확인해 주세요. (지도 키가 이 주소에 등록되지 않았을 수도 있어요)"); return; }
  try{ nearPlaces = await searchNear(nearMe); }
  catch(e){ nearMessage("카카오 장소 검색이 안 됐어요. 잠시 뒤 위의 \"근처 가게 찾기\"를 눌러 주세요. 계속 안 되면 가게 이름을 직접 입력해 주세요."); return; }
  nearKind="";
  drawNear();
}
function nearMessage(t){ const m=$("near").querySelector(".nearmsg"); if(m) m.textContent=t; }
function closeNear(){
  mapFull(false);
  const box=$("near"); box.hidden=true; box.innerHTML="";
  // 위치와 가게 목록을 지워요 (저장하지 않는다는 약속)
  nearMap=null; nearMarkers=[]; nearPlaces=[]; nearMe=null;
  renderNearBtn();   // 닫으면 "다시 시도" 버튼이 보여요
}

// 카카오 "업종으로 장소 찾기"를 종류마다 한 번씩 (한 번에 최대 15곳) 부르고 거리순으로 합쳐요
function searchNear(me){
  const ps=new kakao.maps.services.Places(), at=new kakao.maps.LatLng(me.lat, me.lng);
  const St=kakao.maps.services.Status;
  // 종류마다 결과와 상태를 같이 받아요. "결과 없음"(ZERO_RESULT)과 "오류"(ERROR)를 구분해야
  // 화면에서 "근처에 가게가 없어요"와 "검색이 안 됐어요"를 다르게 알려줄 수 있어요.
  // (예전엔 둘 다 빈 목록이라, 카카오가 검색을 거절해도 "가게가 없어요"로 보였어요)
  const one=k=>new Promise(ok=>ps.categorySearch(k.code, (data,status)=>{
    ok({status, list: status===St.OK ? data.map(p=>({...p, kind:k})) : []});
  }, {location:at, radius:NEAR_RADIUS, sort:kakao.maps.services.SortBy.DISTANCE}));
  return Promise.all(NEAR_KINDS.map(one)).then(res=>{
    // 모든 종류가 오류면 검색 자체가 실패한 거예요 → 위(startNear)에서 "검색이 안 됐어요"로 안내
    if(res.every(r=>r.status!==St.OK && r.status!==St.ZERO_RESULT)) throw new Error("search "+res.map(r=>r.status).join(","));
    const all=res.map(r=>r.list);
    const seen=new Set();
    return all.flat().filter(p=>!seen.has(p.id) && seen.add(p.id))
      .sort((a,b)=>(+a.distance||0)-(+b.distance||0)).slice(0,NEAR_MAX)
      .map(p=>({...p, pick:pickFor(p)}));
  });
}

// ---------- 가게 → 우리 앱이 알아듣는 이름 ----------
// 카카오 분류는 "음식점 > 카페 > 커피전문점 > 스타벅스"처럼 마지막에 브랜드가 오는 경우가 많아요.
// 1) 분류 마지막 칸(브랜드) 2) 가게 이름("스타벅스 서울대입구역점" → 지점 이름 뺀 것) 3) 가게 이름 그대로
// 순서로 혜택 데이터에 있는 가맹점인지 보고, 없으면 업종 단어(카페·편의점…)로 계산해요.
function placeQuery(p){
  const segs=String(p.category_name||"").split(">").map(s=>s.trim()).filter(Boolean);
  const name=String(p.place_name||"").trim();
  const noBranch=name.replace(/\s+\S*점$/,"").trim();   // 마지막 "○○점" 떼기
  const tries=[segs.length>2 ? segs[segs.length-1] : "", noBranch, name].filter(Boolean);
  for(const t of tries){ const f=findBenefits(t); if(f.mode==="brand") return {q:t, brand:true}; }
  return {q:p.kind.word, brand:false};
}
// "1만원 낸다면" 내 카드 중 1위 (기존 추천 계산 recommend를 그대로 써요)
function pickFor(p){
  const pq=placeQuery(p);
  const res=recommend(`${pq.q} ${NEAR_AMOUNT}원`);
  const w=res.rank && res.rank[0];
  return {...pq, card:w && w.total>0 ? w.card : null, total:w ? w.total : 0};
}

// ---------- 그리기 ----------
function drawNear(){
  const box=$("near");
  const kinds=NEAR_KINDS.filter(k=>nearPlaces.some(p=>p.kind===k));
  const list=nearPlaces.filter(p=>!nearKind || p.kind.code===nearKind);
  box.innerHTML=`<div class="nearhead"><b>📍 근처 가게 <small>${NEAR_RADIUS}m 안</small></b>${nearMe && nearMe.test?`<span class="neartest">테스트 위치: ${esc(nearMe.test)}</span>`:""}<span class="nearbtns"><button type="button" class="nearx" id="nearAgain">다시 찾기</button><button type="button" class="nearx" id="nearClose" aria-label="근처 가게 닫기">닫기</button></span></div>
    <div class="nearmapwrap" id="nearMapWrap"><div class="nearmap" id="nearMap" role="img" aria-label="근처 가게 지도"></div>
      <button type="button" class="mapbig" id="mapBig">⤢ 크게 보기</button></div>
    <button type="button" class="mapclose" id="mapClose" hidden>✕ 작게 보기</button>
    <p class="nearmaptip">지도를 누르거나 "크게 보기"를 누르면 전체 화면으로 볼 수 있어요.</p>
    ${kinds.length>1?`<div class="chips nearkinds"><button type="button" data-kind="" aria-pressed="${!nearKind}">전체</button>${kinds.map(k=>`<button type="button" data-kind="${k.code}" aria-pressed="${nearKind===k.code}">${esc(k.label)}</button>`).join("")}</div>`:""}
    ${list.length ? `<p class="nearnote">${man(NEAR_AMOUNT)}을 낸다면 내 카드 중 가장 이득인 카드예요. 가게를 누르면 혜택을 자세히 봐요.</p>
      <ol class="nearlist">${list.map(p=>nearRow(p)).join("")}</ol>
      <p class="nearnote">가게 분류는 카카오 지도 기준이라 카드사 분류와 다를 수 있어요. <b>업종 추정</b>은 브랜드를 못 알아봐서 업종 혜택으로 계산한 거예요 (확인 필요). 위치는 이번 검색에만 쓰고 저장하지 않아요.</p>`
      : `<p class="nearmsg">${NEAR_RADIUS}m 안에서 찾은 가게가 없어요. 가게 이름을 직접 입력해 주세요.</p>`}`;
  $("nearClose").onclick=closeNear;
  $("nearAgain").onclick=()=>{ mapFull(false); nearPlaces=[]; startNear(); };   // 자리를 옮겼을 때 새로 찾기
  $("mapClose").onclick=()=>mapFull(false);
  $("mapBig").onclick=()=>mapFull(true);
  box.querySelectorAll("[data-kind]").forEach(b=>b.onclick=()=>{ nearKind=b.dataset.kind; drawNear(); });
  box.querySelectorAll("[data-pid]").forEach(b=>b.onclick=()=>choosePlace(b.dataset.pid));
  drawNearMap(list);
}
function nearRow(p){
  const k=p.pick;
  const best = k.card ? `<span class="nearbest"><span class="mcsw" style="background:${k.card.color}"></span>${esc(k.card.short)} <b>${won(k.total)}원</b></span>`
                      : `<span class="nearbest none">받는 혜택 없음</span>`;
  return `<li><button type="button" data-pid="${esc(p.id)}"><span class="nearname">${esc(p.place_name)}</span>
    <span class="nearsub">${esc(p.kind.label)} · ${won(+p.distance||0)}m${k.brand?"":` · <span class="neartag">업종 추정</span>`}</span>${best}</button></li>`;
}
function drawNearMap(list){
  const el=$("nearMap"); if(!el || !window.kakao) return;
  const center=new kakao.maps.LatLng(nearMe.lat, nearMe.lng);
  nearMap=new kakao.maps.Map(el, {center, level:3});
  // 내 위치: 파란 점 (핀과 구분되게 CustomOverlay로)
  new kakao.maps.CustomOverlay({position:center, content:'<span class="nearme" aria-label="내 위치"></span>', map:nearMap});
  const bounds=new kakao.maps.LatLngBounds(); bounds.extend(center);
  nearMarkers=list.map(p=>{
    const pos=new kakao.maps.LatLng(+p.y, +p.x);
    const m=new kakao.maps.Marker({position:pos, map:nearMap, title:p.place_name});
    kakao.maps.event.addListener(m, "click", ()=>choosePlace(p.id));
    bounds.extend(pos); return m;
  });
  if(list.length) nearMap.setBounds(bounds);
  // 지도를 누르면 전체 화면으로 (전체 화면에서는 지도를 그대로 움직이고, "작게 보기"로 돌아와요)
  kakao.maps.event.addListener(nearMap, "click", ()=>{ if(!mapIsFull()) mapFull(true); });
}

// ---------- 지도 전체 화면 ----------
// 지도를 감싼 바깥 상자(.nearmapwrap)에 .full을 붙여 화면을 꽉 채우고, 오른쪽 위에 "작게 보기" 버튼을 보여줘요.
// (안쪽 지도 칸에 걸면 카카오가 직접 넣는 style 속성 때문에 전체 화면이 안 돼요)
// 휴대폰 "뒤로 가기"로도 닫히게 기록(history)을 하나 넣어요. (안 그러면 뒤로 가기에 앱 밖으로 나가요)
// 크기가 바뀌면 카카오 지도는 relayout()을 불러야 새 크기로 다시 그려요. 보던 곳(가운데)은 그대로 둬요.
function mapIsFull(){ const el=$("nearMapWrap"); return !!(el && el.classList.contains("full")); }
function mapFull(on, fromBack){
  const el=$("nearMapWrap"), btn=$("mapClose"); if(!el || on===mapIsFull()) return;
  const c = nearMap && nearMap.getCenter ? nearMap.getCenter() : null;
  el.classList.toggle("full", on);
  if(btn) btn.hidden=!on;
  document.body.classList.toggle("mapfull", on);
  if(on) history.pushState({mapfull:1}, "");
  else if(!fromBack && history.state && history.state.mapfull) history.back();
  if(nearMap && nearMap.relayout){ nearMap.relayout(); if(c) nearMap.setCenter(c); }
}
window.addEventListener("popstate", ()=>{ if(mapIsFull()) mapFull(false, true); });
document.addEventListener("keydown", e=>{ if(e.key==="Escape" && mapIsFull()) mapFull(false); });

// 가게를 고르면: 입력창에 이름을 넣고 기존 검색(run)으로 → 금액 버튼까지 그대로 이어져요
function choosePlace(id){
  const p=nearPlaces.find(x=>String(x.id)===String(id)); if(!p) return;
  mapFull(false);   // 전체 화면에서 핀을 눌렀으면 먼저 닫고 카드 추천 탭으로
  // 브랜드를 알면 → 브랜드 이름("스타벅스")으로 혜택 모아 보기 + 금액 버튼
  // 모르면 → "카페 1만원"처럼 업종 + 기준 금액으로 바로 추천.
  //   (금액 없이 "카페"로 찾으면 테마 묶음이 열려서 스타벅스 전용 혜택까지 보이는데,
  //    동네 카페에서는 못 받는 혜택이라 헷갈려요. 금액이 있으면 업종 공통 혜택만 계산해요)
  const q=p.pick.brand ? p.pick.q : `${p.pick.q} ${man(NEAR_AMOUNT)}`;
  // 결과는 카드 추천 탭에 나와요. 근처 가게 목록은 그대로 두니 다시 근처 가게 탭으로 돌아와 다른 가게를 고를 수 있어요.
  showTab("reco");
  $("q").value=q; syncClr();
  run(q, false);
  // run이 힌트를 지우지 않게, 검색이 끝난 뒤에 안내를 적어요
  hint(p.pick.brand ? `${p.place_name} · 금액을 고르면 한 장 골라 드려요`
    : `"${p.place_name}"은(는) 브랜드를 몰라서 ${p.kind.label} 업종으로 ${man(NEAR_AMOUNT)} 기준 계산했어요. 카드사 분류와 다를 수 있어요 (확인 필요).`);
  $("result").scrollIntoView({behavior:"smooth", block:"start"});
}

// ---------- 버튼 연결 ----------
$("nearBtn").onclick=openNear;
$("nearOk").onclick=()=>{ S.locOK=true; save(); $("neardlg").close(); startNear(); };
$("nearNo").onclick=()=>$("neardlg").close();
renderNearBtn();
