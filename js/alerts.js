// 맞후임 — 짧은 경고 · 확인 · 팁
// 원칙(프로젝트 문서 "정보표시원칙_v1"): 상황이 생겼을 때만, 한 줄로, 한 화면에 경고 1개 + 팁 1개까지.
//   ⚠️ 경고: 이 결제에서 손해 볼 수 있음   ✓ 확인: 좋은 소식   💡 팁: 원래 쓸 돈을 어느 카드로 낼지
// 과소비를 부추기지 않아요. "더 쓰세요"가 아니라 "쓸 일이 있으면 이 카드로"만 말해요.

// 조사 붙이기: 받침 있으면 a, 없으면 b ("버스는", "신한으로"). 영문·숫자로 끝나면 읽는 소리로 대충 판단해요.
function josa(w, a, b){
  const s=String(w).trim(), ch=s[s.length-1]||"", code=ch.charCodeAt(0)-0xAC00;
  let jong;
  if(code>=0 && code<11172) jong=code%28;
  else jong = /[lmnr136780]$/i.test(ch) ? 1 : 0;   // L·M·N·R, 1·3·6·7·8·0 은 받침 소리
  if(a==="으로" && jong===8) return s+b;            // ㄹ 받침 + 로
  return s+(jong?a:b);
}

// ---------- 실적에서 빠지는 결제 ----------
// 카드별로 실적에 안 들어가는 분류(cat). 데이터에 근거가 있는 것만 적어요.
// 새 카드의 상품설명서에 "실적 제외" 항목이 있으면 여기에 추가해요.
// 카드별 규칙은 data/cards/의 각 카드 파일(perf_exclude)에 있고, data.js의 CARD_PERF_EXCLUDE로 들어와요.
//   cats : 실적에서 빠지는 분류   re : 사용처·가맹점 이름으로 판단하는 규칙 (문자열 → 여기서 정규식으로 바꿔요)
const PERF_EXCLUDE = Object.fromEntries(Object.entries(CARD_PERF_EXCLUDE).map(([name,e])=>
  [name, {cats:e.cats||[], re:e.re ? new RegExp(e.re,"i") : null, src:e.why||""}]));
// text: 사용처나 가맹점 이름 (re가 있는 카드만 써요)
function perfExcluded(cardName, cat, text){ const e=PERF_EXCLUDE[cardName];
  return !!(e && (e.cats.includes(cat) || (e.re && text && e.re.test(text)))); }

// ---------- 이번 달 실적 ----------
// 다음 달 혜택을 정하는 기준 금액들 (예: 나라사랑 "지난달 10만원 이상", 통합한도 구간)
function perfThresholds(cardName){
  const c=CARDS.find(x=>x.name===cardName); const set=new Set();
  DATA.benefits.filter(b=>b.card===cardName).forEach(b=>{
    const m=String(b.perf||"").match(/^(\d+)만원 이상/); if(m) set.add(+m[1]*10000); });
  if(c && c.pool) (DATA.pools[c.pool]||[]).forEach(([lo])=>{ if(lo>0) set.add(lo); });
  return [...set].sort((a,b)=>a-b);
}
// 지금 이번 달 실적(기록 기준 추정)과 다음 기준까지
function perfStatus(cardName, d){
  const th=perfThresholds(cardName); if(!th.length) return null;
  const spend=monthSpend(cardName, d||today());
  const next=th.find(t=>t>spend) ?? null;
  return {spend, th, next, gap: next!=null ? next-spend : 0, max: th[th.length-1], done: next==null};
}
// 이번 달에 기록이 있는지 (기록이 하나도 없으면 실적 팁을 띄우지 않아요. 기록을 안 했을 뿐일 수 있어서)
function hasMonthData(d){ const m=iso(d).slice(0,7); return S.usage.some(u=>u.date.startsWith(m)) || Object.values(S.base||{}).some(v=>v>0); }

// ---------- 결제 결과: 경고 1줄 + 확인 1줄 ----------
function resultAlerts(res){
  const w=res.rank[0], c=w.card, out={warn:null, ok:null};
  const warns=[];
  // 1) 결제 방법 조건 ("자동이체만", "오프라인 매장만" 등)
  for(const x of w.combo){
    const p=String(x.b.pay||"");
    if(/만$/.test(p) && p.length<=16){ warns.push({tag:"결제 조건", t:p.replace(/만$/,"")+"만 혜택이 돼요"}); break; }
  }
  // 2) 실적 제외
  if(!w.counts) warns.push({tag:"실적 제외", t:`${josa(res.label,"은","는")} ${c.short} 실적에 안 들어가요`});
  // 3) 이번 결제로 한도가 끝남
  //   스티커에 "오늘 한도 끝"·"이번 달 한도 끝"처럼 언제까지인지 적어요. 예전엔 모두 "이번 결제로 한도 끝"이라
  //   신한 PX(하루 1번)처럼 내일 다시 생기는 한도도 이번 달이 끝난 것처럼 보였어요 (2026-11)
  if(res.limitEnd){ const L=res.limitEnd;
    warns.push(L.left>0
      ? {tag:"한도 거의 다 씀", t:`이번 결제 후 ${c.short} ${L.what} 혜택은 ${L.when} ${won(L.left)}원어치만 남아요${L.next?` · 다음엔 ${josa(L.next.short,"이","가")} 나아요`:""}`}
      : {tag:`${L.when} 한도 끝`, t:`이번 결제로 ${c.short} ${L.what} 혜택이 ${L.when} 끝나요 (${md(iso(L.reset))} 다시)${L.next?` · 다음엔 ${L.next.short}`:""}`}); }
  // 4) 조건 확인 필요
  const chk=w.combo.find(x=>x.b.check); if(chk) warns.push({tag:"확인 필요", t:chk.b.check});
  // warn: 첫 번째 경고 글, warnTag: 스티커에 쓸 짧은 이름 (ui.js가 스티커로 보여주고 누르면 글이 펼쳐져요)
  out.warn=warns[0] ? warns[0].t : null; out.warnTag=warns[0] ? warns[0].tag : null;

  // ✓ 1) 이번 결제로 실적 기준을 넘음
  if(w.counts){
    const st=perfStatus(c.name, res.d);
    if(st){ const after=st.spend+res.amount, hit=[...st.th].reverse().find(t=>st.spend<t && t<=after);
      if(hit) out.ok=`이번 결제로 ${c.short} 이번 달 실적 ${man(hit)} 달성 · 다음 달 혜택이 열려요`; }
  }
  // ✓ 2) 오늘만 있는 날짜 혜택
  if(!out.ok){ const x=w.combo.find(x=>x.b.date && !/외$/.test(x.b.date) && x.b.date!=="평일");
    if(x) out.ok=`오늘은 ${dateLabel(x.b.date)} 혜택일이에요`; }
  return out;
}
const dateLabel = t => String(t).replace(/\(.*?\)/g,"").trim();

// ---------- 💡 팁: 중요도 계산 ----------
// 중요도(0~100) = 금액 점수 × 긴급도 × 확실도
//  - 금액 점수: 이 팁을 따르면 얻는(또는 지키는) 돈. 10배마다 25점 (100원 25 · 1천원 50 · 1만원 75 · 10만원 100)
//    금액은 log로 줄여요. 그래야 큰 금액 팁 하나가 늘 1등이 되지 않고, 오늘만 있는 혜택 같은 급한 팁도 올라와요.
//  - 긴급도 1.0~1.6: 오늘만(1.5), 월말이 가까울수록(마지막 10일 동안 1.0→1.6), 종료일이 가까울수록
//  - 확실도 0.6~1.0: 추정이 많이 들어갈수록 낮게 (예: 실적까지 70% 왔으면 0.85, 다 왔으면 1.0)
// 결과: 70점 이상 "중요", 45점 이상 "알아두기", 그 아래 "참고"
// 가정: 혜택 금액 추정은 그 업종에서 내가 평소 쓴 금액(최근 90일 중간값, 없으면 1만5천원) 기준이에요.
const TIP_LEVELS=[[70,"중요","hi"],[45,"알아두기","mid"],[0,"참고","lo"]];
function tipScore(impact, urgency, certainty){
  const money=Math.max(0,(Math.log10(Math.max(impact,1))-1)*25);
  return Math.max(0, Math.min(100, Math.round(money*urgency*certainty)));
}
const levelOf = s => TIP_LEVELS.find(([min])=>s>=min);
function daysLeftInMonth(d){ return new Date(d.getFullYear(), d.getMonth()+1, 0).getDate()-d.getDate()+1; }
const monthUrgency = d => 1 + Math.max(0, 10-daysLeftInMonth(d))/10*0.6;
// 이 업종에서 평소 한 번에 쓰는 금액 (최근 90일 중간값)
function typicalAmount(cat, d){
  const from=new Date(d); from.setDate(from.getDate()-90); const f=iso(from);
  const a=S.usage.filter(u=>u.cat===cat && u.date>=f).map(u=>u.amount).sort((x,y)=>x-y);
  return a.length ? a[Math.floor(a.length/2)] : 15000;
}
// 혜택 한 번 받을 때 대략 얼마인지
function oneUseValue(b, d){
  const amt=Math.max(typicalAmount(b.cat,d), b.min||0);
  let v = b.rate ? amt*b.rate : (b.fixed||0);
  if(b.per_max) v=Math.min(v,b.per_max);
  if(b.mon_lim) v=Math.min(v,b.mon_lim);
  return v;
}
// 이번 달 실적 t를 넘기면 다음 달에 더 받을 수 있는 금액 (추정)
//  = 통합한도가 오르는 만큼 + 그 실적이 조건인 혜택들(한 달 2번 쓴다고 가정)
//  × 평소 한도를 쓰는 비율(score.js poolUseRate, 기록이 없으면 0.6)
function thresholdValue(cardName, t, d){
  const c=CARDS.find(x=>x.name===cardName); let v=0;
  if(c && c.pool) v += Math.max(0, poolLimit(c.pool,t)-poolLimit(c.pool,t-1));
  const need=DATA.benefits.filter(b=>b.card===cardName && !b.pool && String(b.perf||"").startsWith(t/10000+"만원 이상"));
  for(const g of groupBenefits(need)) v += Math.min(Math.max(...g.map(b=>oneUseValue(b,d)))*2, g[0].mon_lim||Infinity);
  return v*poolUseRate(cardName,d);
}

// ---------- 💡 팁 목록 (중요도 순) ----------
// 각 팁: {k: 고유키, t: 한 줄 문구, why: 중요도 근거 한 줄, impact, score, level}
function tipsList(withHidden){
  const d=today(), mine=myCards(), T=[];
  const ym=iso(d).slice(0,7), left=daysLeftInMonth(d), mu=monthUrgency(d);
  const add=(k,t,impact,urg,cert,why)=>{ const score=tipScore(impact,urg,cert); T.push({k,t,why,impact,score,level:levelOf(score)}); };
  // ① 오늘만 있는 날짜 혜택 (매월 10일, 기념일, 주말)
  for(const c of mine){
    const b=DATA.benefits.find(b=>b.card===c.name && b.date && !/외$/.test(b.date) && b.date!=="평일" && checkDate(b,d) && stateOf(b).ok);
    if(b){ const v=oneUseValue(b,d);
      add("date:"+b.id, `오늘은 ${dateLabel(b.date)} · ${c.short} ${targetOf(b)} ${valueText([b])}`, v, 1.5, 0.9, `오늘만 · 한 번에 약 ${won(v)}원`); }
  }
  const st=mine.map(c=>({c, s:perfStatus(c.name,d)})).filter(x=>x.s);
  const data=hasMonthData(d);
  // 이번 달 예산에서 남은 돈 (book.js budgetFor: 직접 넣은 예산만). 예산을 안 넣었으면 null → 팁은 그대로
  //   예산을 넣은 사람에겐, 예산을 다 썼거나 남은 돈보다 많이 써야 하는 "쓸 일이 있으면 ○○로" 팁을 안 띄워요 (2026-11)
  //   → "소비를 부추기지 않아요"(CLAUDE.md): 예산을 거의 다 쓴 사람에게 "18만원 더 쓰면 6천원"처럼 읽혔어요
  const bg=typeof budgetFor==="function" ? budgetFor(d) : null;
  const budLeft = bg ? bg.amount-monthSpent(d) : null;
  const affordable = need => budLeft==null || budLeft >= need;
  if(data){
    // ② 실적이 조금 모자람 (다음 기준의 60% 이상) — 카드마다
    for(const x of st.filter(x=>!x.s.done && x.s.spend>=x.s.next*0.6 && affordable(x.s.gap))){
      const v=thresholdValue(x.c.name,x.s.next,d), p=x.s.spend/x.s.next;
      add("near:"+x.c.name+":"+x.s.next, `${x.c.short} 실적 ${man(x.s.next)}까지 약 ${man(x.s.gap)} · 쓸 일이 있으면 ${josa(x.c.short,"으로","로")}`,
        v, mu, 0.5+0.5*p, `다음 달 혜택 약 ${won(v)}원 · 이번 달 ${left}일 남음`);
    }
    // ③ 실적을 다 채운 카드 → 아직 못 채운 카드로 넘기기
    const full=st.find(x=>x.s.done && x.s.spend>0), todo=st.filter(x=>!x.s.done).sort((a,b)=>a.s.gap-b.s.gap)[0];
    if(full && todo){ const v=thresholdValue(todo.c.name,todo.s.next,d)*0.5;
      add("full:"+full.c.name, `${josa(full.c.short,"은","는")} 이번 달 실적을 다 채웠어요 · 이제 ${josa(todo.c.short,"으로","로")}`, v, mu, 0.8, `${todo.c.short} 실적 ${man(todo.s.gap)} 남음`); }
    // ④ 실적이 많이 모자람 (20일 이후, 첫 기준의 30% 미만) — 무리해서 채우지 않게
    if(d.getDate()>=20) for(const x of st.filter(x=>x.s.spend < x.s.th[0]*0.3 && x.s.spend>0)){
      const v=thresholdValue(x.c.name,x.s.th[0],d)*0.5;
      add("far:"+x.c.name, `${x.c.short} 실적 ${josa(man(x.s.th[0]),"은","는")} 이번 달 어려워 보여요 · 원래 쓸 돈은 다른 카드로`, v, mu, 0.7, `${left}일 동안 ${man(x.s.th[0]-x.s.spend)} 더 써야 해요`);
    }
    // ⑤ 이번 달 통합한도가 남은 채 월말 (마지막 10일, 이번 달에 그 카드를 쓴 경우만)
    if(left<=10) for(const c of mine.filter(c=>c.pool)){
      const lim=poolLimit(c.pool, S.last[c.name]||0), used=usedOf("pool",c.pool,"month",d)[0], rest=lim-used;
      if(used>0 && rest>0 && affordable(1)) add("pool:"+c.name+":"+ym, `${c.short} 이번 달 한도 ${won(rest)}원 남음 · 쓸 일이 있으면 ${josa(c.short,"으로","로")}`, rest*0.5, mu, 0.7, `말일이 지나면 사라져요 · ${left}일 남음`);
    }
  }
  // ⑥ 혜택 종료 예정 (30일 안)
  const soon=new Date(d); soon.setDate(soon.getDate()+30); const soonS=iso(soon), todayS=iso(d);
  for(const c of mine){
    const ends=DATA.benefits.filter(b=>b.card===c.name && b.until && b.until>=todayS && b.until<=soonS);
    if(!ends.length) continue;
    const u=ends.map(b=>b.until).sort()[0], dd=Math.round((D(u)-D(todayS))/864e5);
    const v=Math.min(ends.reduce((t,b)=>t+oneUseValue(b,d),0), 20000);
    add("end:"+c.name+":"+u, ends.length===1 ? `${c.short} ${targetOf(ends[0])} 혜택 ${md(u)} 종료` : `${c.short} 혜택 ${ends.length}개 ${md(u)} 종료`,
      v, 1+Math.max(0,14-dd)/14*0.6, 1, `${dd}일 남음 · 그 전에 쓰면 약 ${won(v)}원`);
  }
  // ⑦ 지난달 실적이 추정치라 추천이 틀릴 수 있음 (실적 조건 혜택이 있는 카드만, 1개로 묶어서)
  const est=mine.filter(c=>perfThresholds(c.name).length && !lastConfirmed(c.name));
  if(est.length) add("last:"+ym, `${est.length===1?est[0].short:`${est[0].short} 외 ${est.length-1}장`} 지난달 실적을 카드사 앱 숫자로 넣으면 추천이 정확해져요`,
    1000, 1, 0.8, `지금은 ${lastBadge(est[0].name)} 값으로 계산 중`);

  const off=(S.tipOff||{})[ym]||[];
  T.forEach(x=>x.off=off.includes(x.k));
  T.sort((a,b)=>b.score-a.score || b.impact-a.impact);
  return withHidden ? T : T.filter(x=>!x.off);
}

// ---------- 💡 TIP 버튼 · 팁 카드 · 전체 목록 ----------
// TIP 버튼을 누를 때마다 중요도 순서로 다음 팁을 보여줘요. (처음 누르면 1등)
// 앱을 열었을 때 "중요" 팁이 있으면 하루에 한 번만 저절로 보여줘요.
let tipIdx=-1;
function updateTipButton(){
  const b=$("tipBtn"); if(!b) return;
  const T=tipsList(), hi=T.some(x=>x.level[2]==="hi");
  // 띄울 팁도 없고 다시 볼 "처음 시작하기"도 없으면 TIP 버튼을 숨겨요 (눌러도 "없어요"만 나와서, 2026-11)
  const guide = typeof guideCanReopen==="function" && guideCanReopen();
  b.hidden = !T.length && !guide;
  if(b.hidden){ $("tip").hidden=true; return; }
  b.innerHTML=`💡 TIP${T.length?` <b>${T.length}</b>`:""}`;
  b.classList.toggle("hi", hi);
  b.setAttribute("aria-label", T.length ? `팁 ${T.length}개 보기` : "팁 없음");
  if(!$("tip").hidden) showTip(tipIdx);   // 열려 있으면 내용 갱신
  const t=iso(today());
  if(hi && S.tipAuto!==t && $("tip").hidden){ S.tipAuto=t; save(); showTip(0); }
}
// 👋 처음 시작하기를 숨겼는데 아직 할 일이 남았으면, TIP 카드에서 다시 열 수 있어요 (guide.js, 2026-11)
const tipGuideBtn = () => typeof guideCanReopen==="function" && guideCanReopen() ? `<button type="button" class="tipb tipguide" id="tipGuide">👋 시작하기</button>` : "";
function showTip(i){
  const el=$("tip"), T=tipsList();
  // 팁이 없으면 "처음 시작하기" 한 줄만 (팁이 없다는 말과 시작하기 버튼이 같이 있으면 헷갈려서)
  if(!T.length){
    if(!(typeof guideCanReopen==="function" && guideCanReopen())){ el.hidden=true; return; }
    const st=guideSteps(), n=st.filter(x=>x.done).length;
    el.hidden=false;
    el.innerHTML=`<span class="tipt">👋 처음 시작하기 ${n}/${st.length}</span><button type="button" class="tipb tipguide" id="tipGuide">다시 보기</button><button type="button" class="tipb" id="tipClose" aria-label="닫기">×</button>`;
    bindTip(); return; }
  tipIdx=((i%T.length)+T.length)%T.length; const x=T[tipIdx];
  el.hidden=false;
  el.innerHTML=`<span class="lv ${x.level[2]}">${x.level[1]}</span>
    <span class="tipt">${esc(x.t)}<small>${esc(x.why)}</small></span>
    <span class="tipnav">${tipGuideBtn()}<button type="button" class="tipb" id="tipNext" aria-label="다음 팁">${tipIdx+1}/${T.length} ›</button>
    <button type="button" class="tipb" id="tipAll">전체 보기</button></span>
    <button type="button" class="tipb" id="tipClose" aria-label="닫기">×</button>`;
  bindTip();
}
function bindTip(){
  if($("tipNext")) $("tipNext").onclick=()=>showTip(tipIdx+1);
  if($("tipAll")) $("tipAll").onclick=openTipList;
  $("tipClose").onclick=()=>{ $("tip").hidden=true; };
  if($("tipGuide")) $("tipGuide").onclick=()=>{ $("tip").hidden=true; guideReopen(); };
}
function openTipList(){
  const all=tipsList(true), on=all.filter(x=>!x.off), off=all.filter(x=>x.off);
  const item=(x,i)=>`<li class="tli${x.off?" off":""}"><span class="lv ${x.level[2]}">${x.level[1]}</span>
    <div><p>${esc(x.t)}</p><small>${esc(x.why)} · 중요도 ${x.score}</small></div>
    <button type="button" class="tipb" data-tipk="${esc(x.k)}">${x.off?"다시 보기":"그만 보기"}</button></li>`;
  $("tiplist").innerHTML = (on.length ? `<ol class="tl">${on.map(item).join("")}</ol>` : `<p class="bs">지금은 알려드릴 팁이 없어요.</p>`)+
    (off.length ? `<details class="fold"><summary>이번 달 그만 본 팁 ${off.length}개</summary><ol class="tl">${off.map(item).join("")}</ol></details>` : "");
  $("tiplist").querySelectorAll("[data-tipk]").forEach(b=>b.onclick=()=>{
    const ym=iso(today()).slice(0,7), k=b.dataset.tipk, cur=((S.tipOff||{})[ym])||[];
    S.tipOff={[ym]: cur.includes(k) ? cur.filter(x=>x!==k) : [...cur,k]}; save(); openTipList(); updateTipButton(); });
  if(!$("tipdlg").open) $("tipdlg").showModal();
}
$("tipBtn").onclick=()=>showTip($("tip").hidden ? 0 : tipIdx+1);
$("tipdlgClose").onclick=()=>$("tipdlg").close();
