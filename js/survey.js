/* =====================================================================
 * 어떤 카드 낼까 — 소비 유형 설문과 개인별 가중치 (survey.js)
 * ---------------------------------------------------------------------
 * 처음 켤 때 4문항 설문을 하고, 답에 따라 score.js의 가중치를
 * 사람마다 "조금씩" 다르게 만들어요. (노션 설계 페이지 5장 참고)
 *
 * 흐름:  Q1 한 달 사용액 → Q2 혜택 받는 시점 → Q3 (Q2 답에 따라 다른 질문) → Q4 결제 습관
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

// 질문 목록. next(답) 함수가 다음 질문 id를 돌려줘요 (가지뻗기).
const SURVEY = {
  q1: {
    title: "한 달에 카드로 얼마쯤 쓰세요?",
    help: "모든 카드를 합친 대략적인 금액이면 돼요.",
    options: [
      { v:"lt20",  label:"20만원 미만",   adj:{beta:-0.10} },   // 실적 구간을 올리기 어려우니 다음 달 가치를 낮게
      { v:"20_50", label:"20~50만원",     adj:{} },
      { v:"50_100",label:"50~100만원",    adj:{beta:+0.05} },
      { v:"ge100", label:"100만원 이상",  adj:{beta:+0.10} },   // 구간을 자주 넘기니 다음 달 가치를 높게
    ],
    next: ()=>"q2",
  },
  q2: {
    title: "혜택은 언제 받는 게 좋아요?",
    options: [
      { v:"now",   label:"결제할 때 바로 깎이는 게 좋아요", adj:{point:-0.05, partner:-0.05, coupon:-0.05} },
      { v:"later", label:"모아서 나중에 받아도 괜찮아요",    adj:{point:+0.05, partner:+0.05} },
      { v:"any",   label:"잘 모르겠어요",                    adj:{} },
    ],
    // 답에 따라 다음 질문이 달라져요
    next: a => a==="now" ? "q3a" : a==="later" ? "q3b" : "q3c",
  },
  q3a: {
    title: "쿠폰 받기, 카드 등록 같은 준비를 미리 해둘 수 있어요?",
    options: [
      { v:"no",   label:"귀찮아요",              adj:{coupon:-0.15, effortOnce:-0.10, effortEach:-0.10} },
      { v:"once", label:"한 번이면 해요",        adj:{effortEach:-0.05} },
      { v:"all",  label:"혜택만 크면 다 해요",   adj:{coupon:+0.15, effortOnce:+0.05, effortEach:+0.10} },
    ],
    next: ()=>"q4",
  },
  q3b: {
    title: "포인트는 실제로 쓰세요?",
    options: [
      { v:"rarely", label:"거의 안 써요",       adj:{point:-0.15, partner:-0.15} },
      { v:"some",   label:"쓰는 곳에서만 써요", adj:{partner:-0.05} },
      { v:"active", label:"적극적으로 써요",    adj:{point:+0.07, partner:+0.10} },
    ],
    next: ()=>"q4",
  },
  q3c: {
    title: "카드 혜택, 어느 정도까지 챙길래요?",
    options: [
      { v:"auto", label:"결제만 하면 알아서",   adj:{effortOnce:-0.10, effortEach:-0.10, alpha:-0.15} },
      { v:"some", label:"가끔 추천만 확인",     adj:{} },
      { v:"max",  label:"최대한 다 챙길래요",   adj:{alpha:+0.15, coupon:+0.10} },
    ],
    next: ()=>"q4",
  },
  q4: {
    title: "결제는 보통 어떻게 하세요?",
    help: "편의점·카페에서 조금씩 자주 사는지, 장보기처럼 한 번에 몰아서 사는지예요.",
    options: [
      { v:"small", label:"적은 금액을 자주",  adj:{alpha:+0.10} },   // 월 횟수를 아끼는 게 중요
      { v:"big",   label:"큰 금액을 몰아서",  adj:{alpha:+0.05} },   // 한도를 아끼는 게 중요
      { v:"mix",   label:"반반이에요",        adj:{} },
    ],
    next: ()=>null,   // 마지막 질문
  },
};
const SURVEY_FIRST = "q1";

// 소비 유형 이름 (노션 설계의 6가지)
const TYPES = {
  instant: "⚡ 바로할인형",  hunter: "🎯 꼼꼼공략형",  points: "🪙 포인트수집형",
  perf:    "📈 실적관리형",  small:  "🔁 소액다회형",  bulk:   "📦 몰아결제형",
};

// 답 → 주 유형 + 보조 유형
function typeOf(ans){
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
