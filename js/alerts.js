// 어떤 카드 낼까 — 짧은 경고 · 확인 · 팁
// 원칙(프로젝트 문서 "정보표시원칙_v1"): 상황이 생겼을 때만, 한 줄로, 한 화면에 경고 1개 + 팁 1개까지.
//   ⚠️ 경고: 이 결제에서 손해 볼 수 있음   ✓ 확인: 좋은 소식   💡 팁: 원래 쓸 돈을 어느 카드로 낼지
// 과소비를 부추기지 않아요. "더 쓰세요"가 아니라 "쓸 일이 있으면 이 카드로"만 말해요.

// 조사 붙이기: 받침 있으면 a, 없으면 b ("버스는", "첵첵으로"). 영문·숫자로 끝나면 읽는 소리로 대충 판단해요.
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
const PERF_EXCLUDE = {
  "KB국민 나라사랑": {cats:["대중교통"], src:"KB-06 비고: 후불교통 이용액은 전월실적에서 제외"},
};
function perfExcluded(cardName, cat){ const e=PERF_EXCLUDE[cardName]; return !!(e && e.cats.includes(cat)); }

// ---------- 이번 달 실적 ----------
// 다음 달 혜택을 정하는 기준 금액들 (예: 첵첵 30만·60만, 통합한도 구간)
function perfThresholds(cardName){
  const c=CARDS.find(x=>x.name===cardName); const set=new Set();
  DATA.benefits.filter(b=>b.card===cardName && (!b.pack || b.pack===packOf(cardName))).forEach(b=>{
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
  // 1) 결제 방법 조건 (KB Pay, 자동이체만 등)
  for(const x of w.combo){
    const app=appOf(x.b), p=String(x.b.pay||"");
    if(app){ warns.push(`${app.name}로 결제해야 받아요`); break; }
    if(/만$/.test(p) && p.length<=16){ warns.push(p.replace(/만$/,"")+"만 혜택이 돼요"); break; }
  }
  // 2) 실적 제외
  if(!w.counts) warns.push(`${josa(res.label,"은","는")} ${c.short} 실적에 안 들어가요`);
  // 3) 이번 결제로 한도가 끝남
  if(res.limitEnd){ const L=res.limitEnd;
    warns.push(`이번 결제로 ${c.short} ${L.what} 혜택이 ${L.when} 끝나요${L.next?` · 다음엔 ${L.next.short}`:""}`); }
  // 4) 조건 확인 필요
  const chk=w.combo.find(x=>x.b.check); if(chk) warns.push(`확인 필요: ${chk.b.check}`);
  out.warn=warns[0]||null;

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

// ---------- 💡 팁 (추천 탭 맨 위, 한 번에 1개) ----------
function tipsList(){
  const d=today(), day=d.getDate(), mine=myCards(), T=[];
  const ym=iso(d).slice(0,7);
  // ① 오늘 날짜 혜택 (매월 10일, 기념일, 주말)
  for(const c of mine){
    const b=DATA.benefits.find(b=>b.card===c.name && b.date && !/외$/.test(b.date) && b.date!=="평일" && checkDate(b,d) && stateOf(b).ok);
    if(b) T.push({k:"date:"+b.id, t:`오늘은 ${dateLabel(b.date)} · ${c.short} ${targetOf(b)} ${valueText([b])}`});
  }
  const st=mine.map(c=>({c, s:perfStatus(c.name,d)})).filter(x=>x.s);
  const data=hasMonthData(d);
  // ② 실적이 조금 모자람 (다음 기준의 70% 이상) — 가장 가까운 카드 1장
  if(data){
    const near=st.filter(x=>!x.s.done && x.s.spend>=x.s.next*0.7).sort((a,b)=>a.s.gap-b.s.gap)[0];
    if(near) T.push({k:"near:"+near.c.name+":"+near.s.next, t:`${near.c.short} 실적 ${man(near.s.next)}까지 약 ${man(near.s.gap)} · 쓸 일이 있으면 ${josa(near.c.short,"으로","로")}`});
  }
  // ③ 실적을 다 채운 카드가 있고, 아직 못 채운 카드가 있음
  if(data){
    const full=st.find(x=>x.s.done && x.s.spend>0), todo=st.filter(x=>!x.s.done).sort((a,b)=>a.s.gap-b.s.gap)[0];
    if(full && todo) T.push({k:"full:"+full.c.name, t:`${josa(full.c.short,"은","는")} 이번 달 실적을 다 채웠어요 · 이제 ${josa(todo.c.short,"으로","로")}`});
  }
  // ④ 실적이 많이 모자람 (20일 이후, 첫 기준의 30% 미만) — 무리해서 채우지 않게
  if(data && day>=20){
    const far=st.find(x=>x.s.spend < x.s.th[0]*0.3 && x.s.spend>0);
    if(far) T.push({k:"far:"+far.c.name, t:`${far.c.short} 실적 ${josa(man(far.s.th[0]),"은","는")} 이번 달 어려워 보여요 · 원래 쓸 돈은 다른 카드로`});
  }
  // ⑤ 혜택 종료 예정 (30일 안)
  const soon=new Date(d); soon.setDate(soon.getDate()+30); const soonS=iso(soon), todayS=iso(d);
  for(const c of mine){
    const ends=DATA.benefits.filter(b=>b.card===c.name && b.until && b.until>=todayS && b.until<=soonS && (!b.pack || b.pack===packOf(c.name)));
    if(!ends.length) continue;
    const u=ends.map(b=>b.until).sort()[0];
    T.push({k:"end:"+c.name+":"+u, t: ends.length===1 ? `${c.short} ${targetOf(ends[0])} 혜택 ${md(u)} 종료` : `${c.short} 혜택 ${ends.length}개 ${md(u)} 종료`});
  }
  const off=(S.tipOff||{})[ym]||[];
  return T.filter(x=>!off.includes(x.k));
}
let tipIdx=0;
function renderTip(){
  const el=$("tip"); if(!el) return;
  const T=tipsList();
  if(!T.length){ el.hidden=true; el.innerHTML=""; return; }
  tipIdx%=T.length; const x=T[tipIdx];
  el.hidden=false;
  el.innerHTML=`<span class="tipi" aria-hidden="true">💡</span><span class="tipt">${esc(x.t)}</span>
    ${T.length>1?`<button type="button" class="tipb" id="tipNext" aria-label="다음 팁">${tipIdx+1}/${T.length} ›</button>`:""}
    <button type="button" class="tipb" id="tipOff" aria-label="이 팁 닫기">×</button>`;
  if($("tipNext")) $("tipNext").onclick=()=>{ tipIdx++; renderTip(); };
  $("tipOff").onclick=()=>{ const ym=iso(today()).slice(0,7); S.tipOff={[ym]:[...(((S.tipOff||{})[ym])||[]), x.k]}; save(); renderTip(); };
}
