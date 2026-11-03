/* =====================================================================
 * 어떤 카드 낼까 — 소비 유형 설문과 개인별 가중치 (survey.js)
 * ---------------------------------------------------------------------
 * 처음 켤 때 1문항 설문(2026-11에 4문항에서 줄임)을 하고, 답에 따라 score.js의 가중치를
 * 사람마다 "조금씩" 다르게 만들어요. (노션 설계 페이지 5장 참고)
 *
 * 흐름:  Q1 혜택 받는 방식 (바로 할인 / 포인트 괜찮음 / 포인트 안 씀 / 상관없음)
 *
 * 각 선택지의 adj 는 "기본 가중치에서 얼마나 더하고 뺄지"예요.
 * 여러 답의 adj를 모두 더한 뒤, 기본값에서 ±0.15 를 넘지 않게 자르기 때문에
 * 설문 하나로 추천이 크게 뒤집히지는 않아요.
 *
 * adj 에 쓸 수 있는 키 (score.js의 SCORE와 같은 이름):
 *   point, partner, coupon   → 받는 형태별 가중치 (SCORE.form 안의 값)
 *   effortOnce, effortEach   → 미리 준비가 필요한 혜택의 수고 계수
 *   alpha                    → 횟수·한도 아끼기(기회비용)를 얼마나 반영할지
 *   beta                     → 다음 달 실적 가치를 얼마나 반영할지
 * ===================================================================== */

// 설문으로 움직일 수 있는 최대 폭
const PROFILE_LIMIT = 0.15;

// 질문 목록 (2026-11에 4문항 → 1문항으로 줄였어요).
//   카드가 나라사랑카드 4장뿐이라, 사람마다 추천이 갈리는 건 "바로 깎이는 혜택 vs 포인트로 모아도 되는지" 정도예요.
//   (예전 질문: 한 달 사용액·준비 수고·결제 습관 — 4장 사이에선 거의 차이가 없어서 뺐어요.
//    예전에 4문항으로 답한 사람의 결과(S.profile.adj)는 그대로 써요)
//   next(답) 함수가 다음 질문 id를 돌려줘요 (지금은 질문이 하나라 null)
const SURVEY = {
  q1: {
    title: "혜택은 어떻게 받는 게 좋아요?",
    options: [
      { v:"now",     label:"결제할 때 바로 깎이는 게 좋아요", adj:{point:-0.05, partner:-0.05, coupon:-0.05} },
      { v:"later",   label:"포인트로 모아도 괜찮아요",        adj:{point:+0.05, partner:+0.05} },
      { v:"nopoint", label:"포인트는 거의 안 써요",           adj:{point:-0.15, partner:-0.15} },
      { v:"any",     label:"상관없어요",                      adj:{} },
    ],
    next: ()=>null,
  },
};
const SURVEY_FIRST = "q1";

// 소비 유형 이름 (노션 설계의 6가지)
const TYPES = {
  instant: "⚡ 바로할인형",  hunter: "🎯 꼼꼼공략형",  points: "🪙 포인트수집형",
  perf:    "📈 실적관리형",  small:  "🔁 소액다회형",  bulk:   "📦 몰아결제형",
};

// 답 → 주 유형 + 보조 유형
//   새 1문항: now·nopoint → ⚡ 바로할인형, later → 🪙 포인트수집형, any → 📈 실적관리형(기본 기준)
//   예전 4문항 답(q2·q3a…가 있음)은 예전 규칙 그대로
function typeOf(ans){
  if(!ans.q2 && ans.q1 && !/^(lt20|20_50|50_100|ge100)$/.test(ans.q1)){
    const main = ans.q1==="later" ? "points" : ans.q1==="any" ? "perf" : "instant";
    return {main, sub:null};
  }
  let main;
  if(ans.q3a==="all" || ans.q3c==="max") main="hunter";
  else if(ans.q2==="now") main="instant";
  else if(ans.q3b==="active" || ans.q3b==="some") main="points";
  else if(ans.q1==="ge100" || ans.q1==="50_100") main="perf";
  else main = ans.q4==="big" ? "bulk" : "small";
  const sub = ans.q4==="small" ? "small" : ans.q4==="big" ? "bulk" : (ans.q1==="ge100" ? "perf" : null);
  return { main, sub: sub!==main ? sub : null };
}

// 답 → 가중치 조정값 (모든 adj를 더하고 ±PROFILE_LIMIT로 자르기)
function adjOf(ans){
  const sum={};
  for(const [qid,v] of Object.entries(ans)){
    const opt = SURVEY[qid] && SURVEY[qid].options.find(o=>o.v===v);
    if(!opt) continue;
    for(const [k,d] of Object.entries(opt.adj)) sum[k]=(sum[k]||0)+d;
  }
  // ±PROFILE_LIMIT 로 자르고, 소수점 오차(0.0999999…)가 없게 둘째 자리에서 반올림
  for(const k in sum) sum[k]=Math.round(Math.max(-PROFILE_LIMIT, Math.min(PROFILE_LIMIT, sum[k]))*100)/100;
  return sum;
}

// 설문 결과를 S.profile 에 저장
function saveProfile(ans){
  const t=typeOf(ans);
  if(ans.q1==='nopoint') S.noPoints=true;   // 설정 "포인트는 잘 안 써요"와 같은 뜻
  S.profile = { answers:ans, type:t.main, sub:t.sub, adj:adjOf(ans), at:iso(today()) };
}

// 지금 사용자에게 적용할 가중치 (score.js에서 SCORE 대신 이걸 읽어요)
function userWeights(){
  const a=(S.profile && S.profile.adj) || {};
  const f=SCORE.form;
  return {
    form: { instant:f.instant, cash:f.cash,
            point:   f.point   + (a.point||0),
            partner: f.partner + (a.partner||0),
            coupon:  f.coupon  + (a.coupon||0) },
    effortOnce: SCORE.effortOnce + (a.effortOnce||0),
    effortEach: SCORE.effortEach + (a.effortEach||0),
    alpha: SCORE.alpha + (a.alpha||0),
    beta:  SCORE.beta  + (a.beta||0),
  };
}

// 화면에 보여줄 유형 이름 ("⚡ 바로할인형 + 🔁 소액다회형")
function profileLabel(){
  const p=S.profile; if(!p) return "아직 설문 전이에요";
  return TYPES[p.type] + (p.sub ? ` + ${TYPES[p.sub]}` : "");
}
