/*
 * contact.js — ✉️ 문의하기 (설정 탭, 2026-11)
 *
 * 어떻게 보내나요?
 *   앱 안에서 종류·내용을 적고 버튼을 누르면, 폰의 메일 앱이 받는 사람·제목·내용이 채워진 채로 열려요 (mailto: 링크).
 *   보내는 건 사용자가 메일 앱에서 직접 해요.
 *
 * 왜 이렇게 했나요?
 *   - 이 앱은 개인정보를 서버로 보내지 않아요 (CLAUDE.md "지켜야 할 방향"). 문의 내용을 우리 서버에 저장하려면
 *     로그인·개인정보 처리 방침이 먼저 정해져야 해서, 서버 없이 사용자의 메일 앱으로 보내게 했어요.
 *   - 답장도 그 메일 주소로 바로 할 수 있어서 따로 연락처를 묻지 않아도 돼요.
 *
 * 받는 주소는 아래 CONTACT_EMAIL 한 곳에만 적어요.
 *   비어 있으면 버튼이 꺼지고 "문의 주소 준비 중"으로 보여요. 주소를 넣으면 바로 켜져요.
 *   (주소는 js/legal.js LEGAL_EMAIL에 있어요. 바꾸면 약관 연락처도 같이 바뀌어요)
 *
 * "앱 정보 같이 보내기": 오류를 고칠 때 필요한 기기·앱 정보만 붙여요 (화면 크기, 브라우저, 카드 데이터 버전, 가진 카드 수).
 *   결제 기록·이름·입대일 같은 개인 기록은 넣지 않아요. 사용자가 끌 수 있고, 메일 앱에서 보내기 전에 다 보여요.
 */

// 받는 주소는 legal.js의 LEGAL_EMAIL 한 곳에서 가져와요 (약관의 연락처와 늘 같게, 2026-11). 앱(공개 사이트)에 그대로 보여요
const CONTACT_EMAIL = typeof LEGAL_EMAIL!=="undefined" ? LEGAL_EMAIL : "";

// 문의 종류: [값, 화면 이름]. 메일 제목 앞에 [화면 이름]으로 붙어서, 받은 메일함에서 나눠 보기 쉬워요
const CONTACT_KINDS = [
  ["bug",   "오류 신고"],
  ["data",  "혜택 정보 오류"],   // 예전 "카드 혜택이 달라요"는 버튼이 되면서 말투 바꾸기(tone.js 사용자 말투)로 "카드 혜택이 달라"가 돼 뜻이 이상했어요
  ["idea",  "기능 제안"],
  ["etc",   "기타 문의"],
];

// 메일 앱 주소(mailto:) 만들기 — 순수 함수 (tests/check_service.js에서 확인해요)
//   to: 받는 주소, kind: CONTACT_KINDS 값, text: 사용자가 쓴 내용, info: 붙일 앱 정보 줄 목록(없으면 [])
//   주소가 비어 있으면 null
function contactMailto(to, kind, text, info){
  if(!to) return null;
  const k=(CONTACT_KINDS.find(([v])=>v===kind)||CONTACT_KINDS[CONTACT_KINDS.length-1])[1];
  const body=String(text||"").trim() + (info && info.length ? "\n\n---- 앱 정보 ----\n" + info.join("\n") : "");
  // 제목·내용의 한글·줄바꿈은 encodeURIComponent로 바꿔요 (공백이 "+"가 되면 메일 앱에 "+"로 보여서 URLSearchParams는 안 써요)
  return `mailto:${to}?subject=${encodeURIComponent(`[맞후임] ${k}`)}&body=${encodeURIComponent(body)}`;
}

// 붙일 앱 정보 (개인 기록은 빼고 기기·앱 정보만)
function contactInfo(){
  const ds=window.DATA_SOURCE||{};
  // 웹인지 앱인지 (앱만 생긴 오류를 가려내려고). Capacitor가 "android"·"ios"를 알려줘요
  const plat = typeof isNativeApp==="function" && isNativeApp() && window.Capacitor && window.Capacitor.getPlatform ? window.Capacitor.getPlatform() : "web";
  const out=[
    `열어 본 곳: ${plat==="android" ? "안드로이드 앱" : plat==="ios" ? "아이폰 앱" : "웹"}`,
    `카드 데이터: ${ds.from==="server" ? "서버 " + (ds.version||"") : "기본 파일"}`,
    `가진 카드: ${typeof myCards==="function" ? myCards().length : "?"}장`,
    `화면: ${window.innerWidth}×${window.innerHeight}`,
    `기기: ${navigator.userAgent}`,
  ];
  if(typeof S!=="undefined" && S.testDate) out.push(`테스트 날짜: ${S.testDate}`);
  return out;
}

function bindContact(){
  const box=$("ct-kind-box"), txt=$("ct-text"), btn=$("ct-send"), copy=$("ct-copy"), st=$("ct-status");
  if(!box) return;
  // 종류 4개는 고르기 상자 대신 큰 버튼 줄 (2026-11 통일성 점검, CLAUDE.md "몇 개 안 되는 고르기는 큰 버튼 줄").
  //   숨은 칸 id가 ct-kind라 아래에서 sel.value로 그대로 읽어요
  box.innerHTML=pickRowHtml("ct-kind","종류",CONTACT_KINDS,"bug");
  const sel=$("ct-kind");
  // 주소가 아직 없으면 버튼을 끄고, 꺼진 버튼 글자는 앱 안내라 앱 말투로 (CLAUDE.md 말투 규칙)
  if(!CONTACT_EMAIL){ btn.disabled=true; btn.textContent="문의 주소 준비 중이에요"; copy.hidden=true; }
  const info=()=>$("ct-info").checked ? contactInfo() : [];
  btn.onclick=()=>{
    if(!txt.value.trim()){ st.textContent="내용을 적어 주세요."; txt.focus(); return; }
    st.textContent="";
    const url=contactMailto(CONTACT_EMAIL, sel.value, txt.value, info());
    if(!url) return;
    // 앱(Capacitor)으로 감쌌을 때도 메일 앱이 열리게 main.js openExternal을 써요 (mailto:는 주소 이동)
    if(typeof openExternal==="function") openExternal(url); else location.href=url;
    // 눌렀는데 아무 반응이 없어 보이지 않게 한 줄 (메일 앱에서 "보내기"까지 눌러야 전달돼요. 메일 앱이 없는 컴퓨터면 [내용 복사])
    st.textContent="메일 앱에서 보내기를 눌러 주세요. 메일 앱이 안 열리면 [내용 복사]로 보내 주세요.";
  };
  // 메일 앱이 없는 기기(컴퓨터 등)를 위해: 주소와 내용을 복사해서 아무 메일로나 보낼 수 있게
  copy.onclick=async()=>{
    const k=(CONTACT_KINDS.find(([v])=>v===sel.value)||[])[1]||"";
    const t=`받는 주소: ${CONTACT_EMAIL}\n제목: [맞후임] ${k}\n\n${txt.value.trim()}` + (info().length ? "\n\n---- 앱 정보 ----\n" + info().join("\n") : "");
    try{ await navigator.clipboard.writeText(t); st.textContent="복사했어요. 메일에 붙여넣어 보내 주세요."; }
    catch(e){ st.textContent=`복사가 안 됐어요. ${CONTACT_EMAIL} 로 보내 주세요.`; }
  };
}
if(typeof document!=="undefined" && document.getElementById) bindContact();
