/* =====================================================================
 * 맞후임 — 퀘스트 (quests.js)
 * ---------------------------------------------------------------------
 * 군 생활 중 "챙기면 받을 수 있는 것"(적금 매칭지원금, 급여이체 혜택, 자기개발비, 포상휴가, 청원휴가…)을
 * 게임 퀘스트처럼 단계별로 보여줘요. 단계를 체크하거나, 앱이 알아서 확인할 수 있는 건 자동으로 완료돼요.
 * "소비를 부추기지 않아요" 원칙에 맞게, 돈을 쓰게 만드는 퀘스트는 넣지 않아요 (받을 것·아낄 것만).
 *
 *   - QUESTS            : 퀘스트 목록 (아래 표). 새 퀘스트는 여기에 한 줄 추가
 *   - questList(d)      : 지금 보여줄 퀘스트와 상태 [{q, steps:[체크], done, auto, hidden}]
 *   - questHtml() / bindQuest() : "군 생활" 탭의 퀘스트 칸 (service.js renderSvcTab이 불러요)
 *
 * 저장: S.quests = { 퀘스트 id: { steps:[true,false,…], done:true, hide:true } }  (기기에만 저장)
 *
 * 퀘스트 한 줄의 모양
 *   id, icon, title, reward(받는 것), steps(할 일 순서), ask(어디에 물어보면 되는지)
 *   show(ctx) : 이 사람에게 보여줄지 (없으면 항상)   auto(ctx): 앱이 알 수 있는 "이미 했어요" (없으면 체크로만)
 *   check     : 확인이 필요한 내용 (화면에 "확인 필요"로 나와요)
 *   ctx = { d:오늘, info:svcInfo, sv:savingsInfo, mine:가진 카드 이름 Set, banks:급여 은행 }
 *
 * ⚠ 숫자를 지어내지 않아요. 적금 내용은 국방부 장병내일준비적금 안내(2025-01)와 2026년 매칭 100%(2026-11 확인)만 썼고,
 *   현충시설 견학 보상(국가보훈부 2025-08 발표)·구직 청원휴가(군인복무기본법 시행령)는 육·해·공군·해병대 공통이에요.
 *   자기개발비처럼 부대·해마다 다른 건 "어디에 확인하는지"만 적었어요.
 *   퀘스트 이름 옆에는 "0/3" 같은 단계 수를 안 써요 — 3번 받을 수 있는 것처럼 보여서 헷갈렸어요 (2026-11).
 *   대신 받을 수 있는 횟수(badge, 예: "휴가 1회 · 외출 1회")를 적고, 단계를 시작했으면 "진행 중"을 붙여요.
 * ===================================================================== */

const QUESTS = [
  {id:"sv-join", icon:"💰", title:"장병내일준비적금 가입하기",
   reward:"전역할 때 넣은 돈만큼 나라에서 더 줘요 (2024~2026년 납입분은 원금의 100%)",
   steps:["나라사랑포털 앱에서 '장병내일준비적금 가입신청' 누르기", "가입자격확인서 신청·발급", "'장병내일준비적금 가입하기' → 은행 고르기", "은행 앱에서 적금 가입 (서로 다른 은행 2계좌까지)", "달력·가계부 탭의 적금 칸에 한 달 납입액 넣기"],
   ask:"남은 복무 기간이 1개월 이상일 때만 새로 가입할 수 있어요. 문의: 국군재정관리단",
   show:c=>!c.info || c.info.left>30, auto:c=>!!c.sv},
  {id:"sv-first", icon:"🗓️", title:"적금 첫 달은 직접 넣기",
   reward:"첫 달을 빠뜨리지 않으면 그달 매칭지원금도 받아요",
   steps:["적금 은행 이름과 계좌번호를 메모해 두기", "이번 달 납입액을 은행 앱으로 직접 넣기"],
   ask:"가입한 첫 달은 급여에서 자동으로 빠지지 않아요 (중앙공제·자동이체 모두 다음 달부터)",
   show:c=>!!c.sv && c.sv.from===iso(c.d).slice(0,7)},
  {id:"sal-bank", icon:"🏦", title:"급여 받는 은행 넣고 급여이체 혜택 챙기기",
   reward:"급여를 받는 은행의 나라사랑카드는 실적 조건이 면제되거나 혜택 횟수가 늘어나요",
   steps:["⚙️ 설정 탭의 '군 급여 받는 은행' 고르기"],
   show:c=>c.mineBanks.length>0, auto:c=>c.banks.some(b=>c.mineBanks.includes(b))},
  // IBK 현역병 인정 퀘스트는 2026-11에 뺐어요 (지금은 체크칸도 없이 입대일·전역일로 판단해요, calc.js soldierAt).
  //   예전 설명: 처음 화면에서 "IBK 현역병 인정"을 켰으면 이미 된 거고,
  //   안 켰으면 적금을 다른 은행에 든 사람이라 챙길 게 없어요 (사용자 의견).
  // 자기개발비와 e-book 지원은 같은 제도라 하나로 합쳤어요 (2026-11 사용자 의견). 예전 "ebook" 체크 기록은 그냥 안 써요.
  {id:"selfdev", icon:"📚", title:"자기개발비 지원 받기 (e-book 포함)",
   reward:"책·e-book·강의·자격증 비용 일부를 지원받아요",
   steps:["부대 공지로 올해 한도·대상 확인", "결제하고 영수증 보관", "청구하기"],
   ask:"한도·지원 비율은 해마다 달라요. 부대 공지나 인사담당에게 확인해 주세요",
   form:"selfdev"},   // 올해 한도·청구한 금액을 넣으면 남은 금액을 보여줘요 (아래 selfdevLeft, 💸 놓치면 손해 칸에도 나와요)
  // 현충시설 견학 보상 (국가보훈부·국방부, 2025-08부터 15곳, 육·해·공군·해병대 모두):
  //   휴가를 주는 곳(독립기념관·국립대한민국임시정부기념관·서대문형무소역사관·전쟁기념관·서해수호관)에서 휴가 1회,
  //   나머지 외출을 주는 곳에서 외출 1회 — 복무 중 한 번씩 (2026-11 사용자 확인: 공군 포상휴가 1회·주말외출 1회).
  //   대상 15곳 목록은 places에 적어요 (2026-11 사용자 요청). 바뀔 수 있어서 "확인 필요"도 붙여요.
  {id:"memorial-leave", icon:"🎖️", title:"현충시설 견학하고 휴가·외출 받기",
   badge:"휴가 1회 · 외출 1회",
   reward:"휴가 주는 곳에서 포상휴가 1회, 외출 주는 곳에서 외출 1회 (여러 곳을 가도 이만큼만)",
   // 대상 15곳·휴가/외출 구분: 국가보훈부 보도자료 「'휴가 병사 견학 보상' 현충시설 기념관 8월부터 확대」(2025-07-30)
   // 받는 휴가는 포상휴가예요 (2026-11 사용자 확인).
   // 부대 단체 방문은 안 되고, 휴가 중 스스로 가서 인증받은 것만 돼요 (보도 기사).
   // how(견학 방법): 각 기념관 공식 안내 내용을 짧게 다시 쓴 것 (2026-11 정리). url은 그 공식 안내 페이지.
   //   how가 없는 곳은 2026-11 기준 인증 방법이 공개되지 않은 곳이에요 → 가기 전에 기념관에 물어봐요.
   //   (군돌이 정리글은 "무단 복제·변형 금지"라 문장·팁은 가져오지 않았어요. 공식 안내에 있는 사실만 썼어요)
   places:[
     {kind:"휴가", name:"전쟁기념관", area:"서울 용산", url:"https://www.warmemo.or.kr:8443/Home/H40000/H40200/H40201/boardView?board_key=863",
      how:["'전쟁군사박물관 스마트 전시안내' 앱 설치", "앱 '국군 휴가 인증'에 내 정보 등록", "전시실 2시간 이상 관람", "앱에서 확인증 발급"]},
     {kind:"휴가", name:"독립기념관", area:"충남 천안", url:"https://i815.or.kr/2018/tour/armyVisit.do",
      how:["'현충시설 기념관 안내' 앱 설치", "독립기념관 → '국군 휴가 인증'에 내 정보 등록", "앱을 켜고 전시관을 돌며 1시간 30분 이상 관람", "퀴즈 풀고 확인증 발급"]},
     {kind:"휴가", name:"서대문형무소역사관", area:"서울 서대문", url:"https://sphh.sscmc.or.kr/bbs/board.php?bo_table=notice&wr_id=6146",
      how:["휴가증 챙기기", "사람이 있는 매표소에서 군인용 티켓 받고 도장 받기", "안내데스크에서 퀴즈지 받아 풀기", "입장 1시간이 지나면 시간이 찍히는 앱으로 인증 사진", "만점 점수·군번·이름이 보이게 캡처해서 티켓과 함께 부대에 내기"]},
     {kind:"휴가", name:"국립대한민국임시정부기념관", area:"서울 서대문", url:"https://www.nmkpg.go.kr/main/content/view/MN01070000.do",
      how:["안내데스크에서 휴가보상 프로그램 신청 (해설 듣기 또는 활동지 받고 혼자 관람)", "2시간 이상 관람", "휴가증에 관람 도장 받기", "그 휴가증을 부대에 내기"]},
     // 서해수호관: 해군 2함대 기지 안이라 미리 신청해야 들어가요. 입장 시간·휴관일·신분증은 서해수호관 누리집(wsph.navy.mil.kr) 안내.
     //   확인증 받는 방법은 공식 안내에서 못 찾아서 "현장에서 물어봐요"로 적었어요
     {kind:"휴가", name:"서해수호관", area:"경기 평택 (해군 2함대 안)", url:"https://wsph.navy.mil.kr/", note:"미리 신청",
      how:["서해수호관 누리집에서 미리 견학 신청 (해군 기지 안이라 신청 안 하면 못 들어가요)", "입장 10시·13시·15시, 15분 전까지 도착 (일·월·공휴일 휴관)", "휴가증·신분증 챙기기 (신분증이 없으면 못 들어가요)", "해설 따라 관람 후 확인증 받기 (받는 방법은 현장에서 물어봐요)"]},
     {kind:"외출", name:"백범김구기념관", area:"서울 용산", url:"https://www.kimkoomuseum.org/mobile/inf/inf_1_view.asp?BoardDiv=Notice&Idx=4867",
      how:["'현충시설 기념관 안내' 앱 설치", "백범김구기념관 → '국군휴가인증'", "2시간 관람 후 퀴즈 풀기", "스탬프 받고 확인증 내려받기"]},
     {kind:"외출", name:"안중근의사기념관", area:"서울 중구", url:"https://www.ahnjunggeun.or.kr/kwa-47034-260?search_value=%EC%9C%A1%EA%B5%B0",
      how:["휴가증 들고 안내데스크 가기", "전시실 2시간 이상 관람", "나갈 때 확인증 받기"]},
     {kind:"외출", name:"매헌윤봉길의사기념관", area:"서울 서초", url:"http://www.yunbonggil.or.kr/_memorial_hall/bbs/board.php?bo_table=mem06_01&wr_id=519",
      how:["휴가증 들고 안내데스크 가기", "전시실 2시간 이상 관람", "나갈 때 확인증 받기"]},
     {kind:"외출", name:"해병대기념관", area:"서울 용산", url:"https://www.rokmc.mil.kr/contents/view.do?sMenuKey=250&contentKey=143", note:"3일 전까지 신청",
      how:["가려는 날 3일 전까지 견학 신청 (안 하면 관람 못 해요)", "문의 02-2225-6700"]},
     {kind:"외출", name:"공군박물관", area:"충북 청주", url:"https://rokaf.airforce.mil.kr/afa/1272/subview.do", note:"미리 신청",
      how:["가기 전에 견학 신청 (단체명: '휴가장병 현충시설 견학 (내 소속 군)')", "휴가증·신분증 챙기기", "2시간 관람 후 확인증 받기"]},
     {kind:"외출", name:"호남호국기념관", area:"전남 순천", url:"https://www.honam625.or.kr/sub/s0107",
      how:["'현충시설 기념관 안내' 앱 설치", "호남호국기념관 → '국군 휴가 인증'에 내 정보 등록", "앱을 켜고 2시간 이상 관람", "퀴즈 풀고 모바일 확인증 받기"]},
     {kind:"외출", name:"유엔평화기념관", area:"부산 남구", url:"https://unpm.or.kr/un2022/sub.php?MenuID=13",
      how:["휴가증 들고 안내데스크에서 접수", "2시간 이상 관람·교육 듣기", "담당자 확인 후 확인증 받기"]},
     // 아래 3곳은 2026-11 기준 인증 방법 공식 안내를 못 찾았어요 → unverified:true ("⚠ 확인 전" 스티커). 공식으로 확인되면 지워요
     //   · 독도의용수비대기념관: '현충시설 기념관 안내' 앱(독립기념관) 서비스 대상 시설인 건 확인 (경북매일 2022·앱스토어)
     //   · 육군박물관: 예약제·월요일 휴관(관광 안내). 사용자가 준 AI 요약은 '전쟁·군사박물관 전시안내' 앱이라 했지만
     //     그 앱은 전쟁기념관·유엔평화기념관 앱이라(앱스토어 설명) 넣지 않았어요
     //   · 해병3·4기호국관: AI 요약이 앱/현장 확인증으로 오락가락해서 둘 다 물어보게 적었어요
     {kind:"외출", name:"독도의용수비대기념관", area:"경북 울릉", unverified:true,
      how:["'현충시설 기념관 안내' 앱 설치", "독도의용수비대기념관 → '국군 휴가 인증'에 내 정보 등록", "위치·블루투스 켜고 관람", "퀴즈 풀고 모바일 확인증 받기"]},
     {kind:"외출", name:"육군박물관", area:"서울 노원 (육군사관학교 안)", note:"미리 예약", unverified:true,
      how:["가기 전에 관람 예약 (예약제, 월요일 휴관)", "휴가증·신분증 챙기기 (육군사관학교 정문에서 확인)", "관람 후 확인증 받는 방법은 박물관에 물어봐 주세요"]},
     {kind:"외출", name:"해병3·4기호국관", area:"제주 서귀포", unverified:true,
      how:["'현충시설 기념관 안내' 앱 설치", "휴가증·신분증 챙겨서 방문", "안내데스크에 휴가 장병 견학이라고 말하고 확인증 받는 방법 물어보기"]}],
   steps:["아래 목록에서 갈 곳 고르고 견학 방법 확인", "휴가 중에 휴가증 챙겨서 방문하고 확인증 받기", "확인증을 부대에 내고, 받으면 '휴가' 칸에 포상휴가로 넣기"],
   // 예전 문장 "휴가 중에 혼자 간 것만 돼요 (외출·외박 때, 부대 단체 방문은 안 돼요)"는 괄호 안이
   //   "외출·외박 때도 된다"로 읽힐 수 있어서 "안 되는 경우"를 따로 문장으로 뺐어요 (2026-11)
   ask:"휴가 중에 혼자 간 것만 돼요. 외출·외박 때 가거나 부대에서 단체로 간 건 안 돼요. 군복이 아니어도 휴가증이 있으면 돼요",
   check:"대상 시설은 국가보훈부 2025-07-30 발표, 견학 방법은 2026-11 기념관 안내 기준이에요. 바뀔 수 있어요"},
  // 구직 청원휴가 (2026-11): 의무복무기간의 절반(복무율 50%) 이상 복무한 병사가 구직활동을 하려고 2일 범위에서 받아요.
  //   군인복무기본법 시행령 기준이라 육·해·공군·해병대가 같아요 (사용자 확인: 공군 2일까지).
  //   절반은 입대할 때 정해진 복무일수 기준이라 svcInfo의 pct(복무율)로 봐요.
  {id:"job-leave", icon:"💼", title:"구직 청원휴가 받기",
   badge:"최대 2일",
   reward:"면접·시험·구직활동을 하러 갈 수 있는 청원휴가 (2일까지)",
   steps:["면접·시험 일정 증빙 준비", "인사담당에게 휴가 신청", "승인되면 '휴가' 칸에 청원휴가로 넣기"],
   ask:"복무율 50% 이상이면 받을 수 있어요",
   show:c=>!c.info || (c.info.pct>=50 && !c.info.done)},
];

function questState(){ return S.quests || {}; }
// 자기개발비 남은 금액 (2026-11): 퀘스트 칸에 사용자가 넣은 올해 한도 − 청구한 금액
//   S.quests.selfdev = {..., year, limit, claimed}. 해가 바뀌면(year가 올해가 아니면) 없는 것으로 봐요 (새로 넣어야 해요)
//   한도는 해마다·부대마다 달라서 앱이 정하지 않아요 (지어내지 않으려고)
//   돌려주는 값: null(올해 한도를 안 넣음) 또는 {year, limit, claimed, left}
function selfdevLeft(d){
  const s=questState().selfdev||{}, y=d.getFullYear();
  if(s.year!==y || !(+s.limit>0)) return null;
  const claimed=Math.max(0,+s.claimed||0);
  return {year:y, limit:+s.limit, claimed, left:Math.max(0, +s.limit-claimed)};
}
function questCtx(d){
  const info=svcInfo(d);
  const mine=new Set(myCards().map(c=>c.name));
  return {d, info, sv: typeof savingsInfo==="function" ? savingsInfo(d) : null, mine,
    banks: typeof salaryBanks==="function" ? salaryBanks() : [],
    mineBanks: [...new Set(myCards().map(c=>c.bank).filter(Boolean))]};
}

// 지금 보여줄 퀘스트. 완료는 ① 앱이 확인(auto) ② 단계를 다 체크 ③ "완료" 누름
//   입대일이 없어도 보여줘요(2026-11). 복무율·남은 기간을 몰라서 거르는 퀘스트(show)는 c.info가 없으면 그냥 보여줘요
function questList(d){
  const c=questCtx(d), st=questState();
  return QUESTS.filter(q=>!q.show || q.show(c)).map(q=>{
    const s=st[q.id]||{}, steps=q.steps.map((_,i)=>!!(s.steps||[])[i]);
    const auto=!!(q.auto && q.auto(c));
    return {q, steps, auto, done: auto || !!s.done || steps.every(Boolean), hidden:!!s.hide};
  });
}

// 퀘스트 이름 옆 작은 글자: 완료 / 받을 수 있는 횟수(badge) / 단계를 시작했으면 "진행 중"
//   "0/3" 같은 단계 수는 "3번 받을 수 있다"로 읽혀서 안 써요 (2026-11)
function questBadge(x){
  if(x.done) return "완료";
  const going=x.steps.some(Boolean)?"진행 중":"";
  return [x.q.badge, going].filter(Boolean).join(" · ");
}

// ---------- "군 생활" 탭의 퀘스트 칸 ----------
// 퀘스트 이름 앞 그림(q.icon)은 화면에 안 그려요 (2026-11 사용자 의견 "메뉴 이름 앞 그림이 별로예요")
function questHtml(){
  const L=questList(today());
  const open=L.filter(x=>!x.done && !x.hidden), done=L.filter(x=>x.done && !x.hidden), hid=L.filter(x=>x.hidden);
  const shown=open.length+done.length;
  const card=x=>{
    return `<details class="fold qst${x.done?" done":""}" data-key="q-${x.q.id}"><summary><b>${esc(x.q.title)}</b> <small class="muted">${esc(questBadge(x))}</small></summary>
      <p class="ddsub">🎁 ${esc(x.q.reward)}</p>
      <div class="cklist">${x.q.steps.map((t,i)=>`<label class="ck${x.steps[i]||x.done?" done":""}"><input type="checkbox" data-qstep="${x.q.id}:${i}" ${x.steps[i]||x.done?"checked":""} ${x.auto?"disabled":""}><span><b>${i+1}. ${esc(t)}</b></span></label>`).join("")}</div>
      ${x.q.places?questPlacesHtml(x.q.places):""}
      ${x.q.form==="selfdev"?questSelfdevForm():""}
      ${x.q.ask?`<p class="ddnote">${esc(x.q.ask)}</p>`:""}
      ${x.q.check?warnTag("확인 필요", esc(x.q.check)):""}
      <div class="svbtns">${x.done||x.auto?"":`<button type="button" class="ddx" data-qdone="${x.q.id}">다 했어요</button>`}
        ${x.done&&!x.auto?`<button type="button" class="ddx" data-qundo="${x.q.id}">다시 하기</button>`:""}
        <button type="button" class="ddx" data-qhide="${x.q.id}">관심 없어요</button></div></details>`;
  };
  return `<div class="ddh"><b>퀘스트</b><span class="ddd sm">${open.length?`${open.length}개 남음`:shown?"다 했어요":""}</span></div>
    ${shown?`<div class="bar ddbar"><i style="width:${shown?done.length/shown*100:0}%"></i></div>`:""}
    ${open.map(card).join("")}
    ${done.length?`<details class="fold" data-key="q-done"><summary>완료한 퀘스트 ${done.length}개</summary>${done.map(card).join("")}</details>`:""}
    ${hid.length?`<details class="fold" data-key="q-hid"><summary>숨긴 퀘스트 ${hid.length}개</summary><div class="ddlist">${hid.map(x=>`<div><span>${x.q.icon} ${esc(x.q.title)}</span><button type="button" class="ddx" data-qshow="${x.q.id}">다시 보기</button></div>`).join("")}</div></details>`:""}`;
}
// 현충시설 목록: 휴가 주는 곳 / 외출 주는 곳으로 나눠서, 공식 안내가 있으면 "안내 ›" 링크 (앱에선 바깥 브라우저로, data-ext)
// 현충시설 목록: 휴가 주는 곳 / 외출 주는 곳. 시설마다 한 줄로 접혀 있고, 누르면 견학 방법 + 공식 안내 링크
//   (15곳 견학 방법을 다 펼치면 너무 길어서 접어 둬요. data-key로 다시 그려도 펼친 채로)
//   링크는 앱에선 바깥 브라우저로 열어요 (data-ext)
function questPlacesHtml(list){
  const row=p=>`<details class="fold qpl" data-key="qpl-${esc(p.name)}"><summary>${esc(p.name)} <small class="muted">${esc(p.area)}${p.note?` · ${esc(p.note)}`:""}</small></summary>
    ${p.unverified?warnTag("확인 전", "공식 안내로 확인하지 못한 방법이에요. 가기 전에 기념관에 물어봐 주세요"):""}
    ${p.how?`<ol class="qhow">${p.how.map(t=>`<li>${esc(t)}</li>`).join("")}</ol>`:`<p class="ddsub">견학 방법이 아직 안 나왔어요. 가기 전에 기념관에 물어봐 주세요</p>`}
    ${p.url?`<a class="ddx" href="${esc(p.url)}" target="_blank" rel="noopener" data-ext>🔗 공식 안내</a>`:""}</details>`;
  const grp=k=>list.filter(p=>p.kind===k).map(row).join("");
  return `<div class="qplaces"><p class="ddsub"><b>포상휴가 주는 곳</b></p>${grp("휴가")}<p class="ddsub"><b>외출 주는 곳</b></p>${grp("외출")}</div>`;
}
function questSelfdevForm(){
  const y=today().getFullYear(), R=selfdevLeft(today()), s=questState().selfdev||{}, cur=s.year===y;
  return `<div class="svben"><b>올해(${y}년) 자기개발비</b>
    ${R?`<p class="ddsub">한도 ${won(R.limit)}원 중 청구 ${won(R.claimed)}원 · <b>${won(R.left)}원 남음</b> (12월 31일까지)</p>`:""}
    <div class="svform"><label>올해 한도 (원)<input type="number" inputmode="numeric" step="10000" min="0" id="qsdLimit" value="${cur&&+s.limit||""}" placeholder="부대 공지 금액"></label>
    <label>청구한 금액 (원)<input type="number" inputmode="numeric" step="1000" min="0" id="qsdClaimed" value="${cur&&+s.claimed||""}" placeholder="0"></label>
    <button type="button" class="ddok" id="qsdSave">저장</button></div></div>`;
}
function bindQuest(){
  if($("qsdSave")) $("qsdSave").onclick=()=>{
    const st={...questState()}; st.selfdev={...(st.selfdev||{}), year:today().getFullYear(), limit:Math.max(0,+$("qsdLimit").value||0), claimed:Math.max(0,+$("qsdClaimed").value||0)};
    S.quests=st; svcChanged();
  };
  const upd=(id,f)=>{ const st={...questState()}; st[id]=f({...(st[id]||{})}); S.quests=st; svcChanged(); };
  document.querySelectorAll("[data-qstep]").forEach(c=>c.onchange=()=>{
    const [id,i]=c.dataset.qstep.split(":");
    upd(id, s=>{ const steps=[...(s.steps||[])]; steps[+i]=c.checked; return {...s, steps, done: c.checked ? s.done : false}; });
  });
  document.querySelectorAll("[data-qdone]").forEach(b=>b.onclick=()=>upd(b.dataset.qdone, s=>({...s, done:true})));
  document.querySelectorAll("[data-qundo]").forEach(b=>b.onclick=()=>upd(b.dataset.qundo, s=>({...s, done:false, steps:[]})));
  document.querySelectorAll("[data-qhide]").forEach(b=>b.onclick=()=>upd(b.dataset.qhide, s=>({...s, hide:true})));
  document.querySelectorAll("[data-qshow]").forEach(b=>b.onclick=()=>upd(b.dataset.qshow, s=>({...s, hide:false})));
}
