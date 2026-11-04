/* =====================================================================
 * 맞후임 — 🍚 부대 식단 (meals.js, 2026-11)
 * ---------------------------------------------------------------------
 * 군 생활 탭 맨 위(D-day 상자 바로 아래)의 "🍚 식단" 칸이에요.
 *   - 접혀 있어도 머리줄에 "점심 · 제육볶음"처럼 다음 끼니 대표 음식이 보여요
 *   - 펼치면 그날 아침·점심·저녁 전체, ‹ › 로 다른 날
 *   - 처음엔 부대 번호를 골라요 (S.meal.unit). 고른 부대는 이 기기에만 저장해요
 *
 * 데이터: 국방부 공공데이터 "부대별 식단" (모두에게 같은 공개 정보)
 *   GitHub Actions(.github/workflows/meals-update.yml)가 매주 받아서 → data/meals/raw/ → tools/build_meals.py →
 *   js/meals/index.js(부대 목록·기간) + js/meals/<부대 번호>.js(날짜별 [아침, 점심, 저녁] 음식 목록)
 *   앱은 국방부 서버를 직접 부르지 않아요 (인증키가 보이면 안 돼서). 고른 부대 파일 하나만 받아요.
 *
 * 입대 전·전역 뒤엔 칸을 안 보여줘요 (입대 전엔 놓치면 손해도 숨기는 것과 같은 이유, 2026-11 사용자 결정)
 * ===================================================================== */

const MEAL_NAMES = ["아침", "점심", "저녁"];
// 이 시각(시) 전이면 그 끼니가 "다음 끼니"예요. 저녁 7시가 지나면 내일 아침을 보여줘요
//   (부대마다 밥 먹는 시각이 조금씩 달라서 대략 잡았어요)
const MEAL_END = [9, 14, 19];
let mealView = null;          // 보고 있는 날짜 "YYYY-MM-DD" (null이면 다음 끼니가 있는 날)
const mealLoading = {};       // 불러오는 중인 파일 (같은 파일을 두 번 안 부르게)
const mealFailed = {};        // 못 불러온 파일 (인터넷이 끊겼을 때 계속 다시 부르지 않게)

function mealState(){ return S.meal || {}; }

// ---------- 순수 함수 (tests/check_service.js가 확인해요) ----------
// 다음 끼니: d(오늘 날짜), hour(지금 몇 시) → {date, i(0 아침·1 점심·2 저녁)}
function mealNext(d, hour){
  for(let i=0;i<3;i++) if(hour<MEAL_END[i]) return {date:iso(d), i};
  return {date:iso(new Date(d.getFullYear(), d.getMonth(), d.getDate()+1, 12)), i:0};
}
// 대표 음식: 늘 나오는 밥·김치·우유 말고 첫 번째 음식 (없으면 맨 앞). "김치볶음밥"·"카레라이스"는 대표로 쳐요
const MEAL_PLAIN = /^(쌀밥|백미밥|잡곡밥|보리밥|흑미밥|현미밥|기장밥|찰밥|밥)$|(배추|포기|열무|총각|백)?김치$|깍두기$|^(우유|두유|요구르트|요플레|주스)$/;
function mealMain(list){ return (list||[]).find(n=>!MEAL_PLAIN.test(n)) || (list||[])[0] || ""; }
// 날짜 하루 옮기기 ("YYYY-MM-DD", n일)
function mealShift(day, n){ const d=new Date(day+"T12:00:00"); d.setDate(d.getDate()+n); return iso(d); }

// ---------- 파일 불러오기 ----------
// 할인업소(discounts.js)와 같은 방법: <script>로 불러요 (index.html을 파일로 열어도 되게).
// 앱(iOS·안드로이드)으로 감쌌을 땐 서버의 최신 파일을 먼저, 안 되면 앱에 넣은 파일을 써요 (boot.js apiUrl)
function mealScript(path, done){
  if(mealLoading[path] || mealFailed[path]) return;
  mealLoading[path]=true;
  const urls = typeof apiUrl==="function" && typeof isNativeApp==="function" && isNativeApp() ? [apiUrl("/"+path), path] : [path];
  const tryLoad=i=>{
    const s=document.createElement("script");
    s.src=urls[i];
    s.onload=()=>{ mealLoading[path]=false; done(); };
    s.onerror=()=>{ s.remove(); if(i+1<urls.length) return tryLoad(i+1); mealLoading[path]=false; mealFailed[path]=true; done(); };
    document.body.appendChild(s);
  };
  tryLoad(0);
}
const mealRedraw = ()=>{ if(typeof renderSvcTab==="function") renderSvcTab(); };

// ---------- 군 생활 탭 칸 ----------
function mealHtml(){
  const info=typeof svcInfo==="function" ? svcInfo(today()) : null;
  if(!info || info.before || info.done) return "";
  const I=window.MEALS_INDEX;
  if(!I){ mealScript("js/meals/index.js", mealRedraw); return ""; }   // 다 불러오면 다시 그려요
  // 아직 어느 부대도 식단을 안 받았으면(인증키를 넣고 "식단 받기"가 한 번 돌기 전) 칸째 숨겨요
  if(!I.units.some(x=>x.to)) return "";
  const st=mealState(), u=I.units.find(x=>x.id===st.unit);
  const pick=`<label class="mlunit">부대 번호<select id="mlUnit"><option value="">고르기</option>${I.units.map(x=>`<option value="${esc(x.id)}" ${x.id===st.unit?"selected":""}>${esc(x.label)}${x.to?"":" (식단 없음)"}</option>`).join("")}</select></label>`;
  const head=t=>`<div class="ddh"><b>🍚 식단</b><span class="ddd sm">${t}</span></div>`;
  if(!u) return head("부대 고르기")+pick+`<p class="ddnote">목록에 없는 부대는 아직 식단이 공개되지 않았어요.</p>`;
  if(!u.to) return head("식단 없음")+`<p class="ddsub">${esc(u.label)} 식단이 아직 안 올라왔어요.</p>`+pick;
  const M=(window.MEALS||{})[u.id];
  if(!M){
    const path=`js/meals/${u.id}.js`;
    if(mealFailed[path]) return head("못 불러옴")+`<p class="ddsub">식단을 못 불러왔어요. 인터넷 연결을 확인해 주세요.</p>`+pick;
    mealScript(path, mealRedraw);
    return head("불러오는 중")+pick;
  }
  const now=new Date(), nx=mealNext(today(), now.getHours());
  const day=mealView||nx.date, list=M[day];
  const nxList=M[nx.date];
  const top = nxList && nxList[nx.i] && nxList[nx.i].length ? `${MEAL_NAMES[nx.i]} · ${esc(mealMain(nxList[nx.i]))}` : "식단 없음";
  const d=new Date(day+"T12:00:00"), wd="일월화수목금토"[d.getDay()];
  const label = day===iso(today()) ? "오늘" : day===mealShift(iso(today()),1) ? "내일" : day===mealShift(iso(today()),-1) ? "어제" : "";
  const rows = list ? MEAL_NAMES.map((n,i)=>`<div class="mlrow${day===nx.date&&i===nx.i?" now":""}"><b>${n}</b><span>${list[i].length?list[i].map(esc).join(" · "):"-"}</span></div>`).join("")
    : `<p class="ddsub">${day>u.to?"이 날 식단은 아직 안 올라왔어요.":"이 날 식단이 없어요."}</p>`;
  return head(top)+`<div class="mlnav"><button type="button" class="dpnav" data-mlday="-1" aria-label="앞 날" ${day<=u.from?"disabled":""}>‹</button>
      <b>${d.getMonth()+1}/${d.getDate()} (${wd})${label?` · ${label}`:""}</b>
      <button type="button" class="dpnav" data-mlday="1" aria-label="다음 날" ${day>=u.to?"disabled":""}>›</button></div>
    <div class="mllist">${rows}</div>${pick}`;
}
function bindMeal(){
  const sel=$("mlUnit");
  if(sel) sel.onchange=()=>{ S.meal={...mealState(), unit:sel.value}; mealView=null; save(); mealRedraw(); };
  document.querySelectorAll("[data-mlday]").forEach(b=>b.onclick=()=>{
    const nx=mealNext(today(), new Date().getHours());
    mealView=mealShift(mealView||nx.date, +b.dataset.mlday); mealRedraw();
  });
}
