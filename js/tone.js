/* =====================================================================
 * 맞후임 — 계급 따라 바뀌는 말투 (tone.js)
 * ---------------------------------------------------------------------
 * 2026-11 아이디어: 앱이 군대 말투로 말해요.
 *   - 이병       → 앱이 "선임"이에요. 반말로 말해요        ("민수 이병, 전역까지 D-500이야", "카드 골라 줄게")
 *   - 일병부터   → 앱이 "후임"이에요. 다나까로 보고해요      ("민수 일병님, 이 카드가 가장 이득입니다")
 *     (처음엔 상병부터였는데, 2026-11 사용자 의견으로 "이병 → 일병 될 때"로 바꿨어요)
 *   - 전역 후    → 예비역님께 다나까 (후임처럼)
 *   - 입대일이 없거나 입대 전·사회복무요원(계급을 모를 때)  → 다나까 ("민수님")
 *   - 설정에서 "해요체"를 고르면 → 원래 해요체 그대로
 *
 * 어떻게 바꾸나요?
 *   화면 문구는 모두 해요체로 적어 둬요 (코드 곳곳에 있는 문구를 두 벌씩 쓰지 않으려고).
 *   화면이 그려지면 이 파일이 글자만 훑어서 문장 끝말(~있어요 → ~있습니다 / ~있어)을 바꿔요.
 *     - 바꾸는 규칙: toneWord() (순수 함수, tests/check_service.js가 검사해요)
 *     - 원래 글은 기억해 두고(node.__tone0), 말투가 바뀌면 원래 글에서 다시 바꿔요
 *     - 가게 이름·메모처럼 사용자가 넣은 글, 약관은 안 바꿔요 (TONE_SKIP)
 *   음성 읽기(voice.js)는 바꾸지 않아요 (해요체가 듣기에 자연스러워서).
 *
 * 저장: S.nick = 부를 이름 (처음 화면·설정), S.toneMode = "rank"(계급 따라, 기본) | "plain"(해요체)
 * ===================================================================== */

// ---------- 한글 글자 쪼개기·붙이기 (받침 다루기) ----------
// 한글 한 글자 = 0xAC00 + (초성×21 + 중성)×28 + 종성. 종성 0은 받침 없음, 8은 ㄹ, 17은 ㅂ
const H0 = 0xAC00;
const isHan = c => c && c.charCodeAt(0)>=H0 && c.charCodeAt(0)<=0xD7A3;
const jong = c => isHan(c) ? (c.charCodeAt(0)-H0)%28 : -1;
const jung = c => isHan(c) ? Math.floor(((c.charCodeAt(0)-H0)%588)/28) : -1;
const setJong = (c,j) => String.fromCharCode(c.charCodeAt(0) - jong(c) + j);
const setJung = (c,v) => { const k=c.charCodeAt(0)-H0, cho=Math.floor(k/588); return String.fromCharCode(H0 + (cho*21+v)*28 + (k%28)); };

// 끝말이 "요"로 끝나도 문장 끝이 아닌 낱말·가게 이름 (안 바꿔요)
const TONE_KEEP = new Set(["주요","중요","필요","요기요","개요","수요","강요","월요","토요","일요","금요","목요","화요","수요"]);

// 다나까(후임 → 상관)로: 따로 외워 둔 말
const TONE_UP_EXACT = {
  "어려워요":"어렵습니다", "쉬워요":"쉽습니다", "지워요":"지웁니다", "나아요":"낫습니다", "아니에요":"아닙니다",
  "모르겠어요":"모르겠습니다", "할게요":"하겠습니다", "드릴게요":"드리겠습니다", "볼게요":"보겠습니다", "넣을게요":"넣겠습니다",
  // 2026-11 말투 점검: 앱 코드의 해요체 낱말 194개를 모두 바꿔 보니 아래가 틀리게 바뀌었어요 (불규칙 동사·"~나요?" 물음·"~서요")
  //   "바꿔요"→"바꿥니다", "모아요"→"몹니다"(결제 알림 켜기 안내), "떠요"→"떱니다", "이끌어요"→"이끌습니다",
  //   "동작하나요"→"동작하납니다", "만들었나요"→"만들었납니다", "있어서요"→"있어섭니다"
  "바꿔요":"바꿉니다", "모아요":"모읍니다", "떠요":"뜹니다", "이끌어요":"이끕니다",
  "동작하나요":"동작합니까", "만들었나요":"만들었습니까", "있어서요":"있어서입니다",
};
// 반말(선임 → 후임)로: 따로 외워 둔 말
const TONE_DOWN_EXACT = {
  "아니에요":"아니야", "주세요":"줘", "알려주세요":"알려줘", "드려요":"줄게", "알려드려요":"알려줄게", "보여드려요":"보여줄게",
  "챙겨 드려요":"챙겨 줄게",
};

// 낱말 하나 바꾸기. w: "있어요", "넣어 주세요?"처럼 끝에 ?·.·! 가 붙어 있을 수 있어요. mode: "up" | "down"
function toneWord(w, mode){
  const m=w.match(/^(.*?요)([?!.]*)$/); if(!m) return w;
  let [, body, punct]=m;
  if(TONE_KEEP.has(body) || body.length<2) return w;
  const q = punct.includes("?");
  let r = mode==="up" ? toneUp(body, q) : toneDown(body, q);
  if(mode==="up" && q && r.endsWith("니다")) r=r.slice(0,-2)+"니까";        // 있어요? → 있습니까?
  return r + punct;
}

// ---- 다나까 (하십시오체) ----
function toneUp(w, q){
  if(TONE_UP_EXACT[w]) return TONE_UP_EXACT[w];
  const stem=w.slice(0,-1);                   // "요"를 뗀 앞부분
  const last=stem.slice(-1), pre=stem.slice(0,-1);
  // 물어보는 말: ~세요? → ~시겠습니까 / ~(ㄹ)까요 → ~겠습니까 / ~나요 → ~ㅂ니까 / ~(ㄹ)래요 → ~겠습니까
  if(q && last==="세") return pre+"시겠습니까";
  if(last==="까" || last==="래"){ const p=pre.slice(-1); return pre.slice(0,-1)+(jong(p)===8?setJong(p,0):p)+"겠습니까"; }
  if(last==="나" && q){ const p=pre.slice(-1); return pre.slice(0,-1)+setJong(p,17)+"니까"; }
  if(last==="게"){ const p=pre.slice(-1); return pre.slice(0,-1)+(jong(p)===8?setJong(p,0):p)+"겠습니다"; }     // 할게요 → 하겠습니다
  if(last==="세") return pre+"십시오";                                      // 넣어 주세요 → 넣어 주십시오
  if(last==="에" && pre.endsWith("이")) return pre.slice(0,-1)+"입니다";      // ~이에요 → ~입니다
  if(last==="예") return pre+"입니다";                                       // 카드예요 → 카드입니다
  // ~어요/~아요 (따로 떨어진 어·아): 앞 글자에 받침이 있으면 ~습니다, 없으면 앞 글자에 ㅂ 받침 + 니다
  if(last==="어" || last==="아"){ const p=pre.slice(-1);
    if(jong(p)>0) return pre+"습니다";
    return pre.slice(0,-1)+setJong(p,17)+"니다"; }                         // 바뀌어요 → 바뀝니다
  // 줄어든 모양: 해요→합니다, 돼요→됩니다, 와요→옵니다, 워요→웁니다, 줘요→줍니다, 써요→씁니다, 봐요→봅니다,
  //             져요→집니다, 려요→립니다, 겨요→깁니다, 껴요→낍니다, 여요→입니다
  const CONTR={"해":"합","돼":"됩","와":"옵","워":"웁","줘":"줍","둬":"둡","써":"씁","봐":"봅","져":"집","려":"립","겨":"깁","껴":"낍","여":"입","쳐":"칩","펴":"핍"};
  // ~르 불규칙: 눌러요 → 누릅니다, 달라요 → 다릅니다 (앞 글자 받침 ㄹ + 러/라)
  if((last==="러"||last==="라") && jong(pre.slice(-1))===8){ const p=pre.slice(-1); return pre.slice(0,-1)+setJong(p,0)+"릅니다"; }
  if(CONTR[last]) return pre+CONTR[last]+"니다";
  // 그 밖의 받침 없는 끝 글자 (끝나요 → 끝납니다, 빼요 → 뺍니다, 사요 → 삽니다)
  if(isHan(last) && jong(last)===0) return pre+setJong(last,17)+"니다";
  return w;
}

// ---- 반말 (해체) ----
function toneDown(w, q){
  if(TONE_DOWN_EXACT[w]) return TONE_DOWN_EXACT[w];
  const stem=w.slice(0,-1), last=stem.slice(-1), pre=stem.slice(0,-1);
  if(last==="에" && pre.endsWith("이")) return pre+"야";                      // ~이에요 → ~이야
  if(last==="예") return pre+"야";                                           // 카드예요 → 카드야
  // ~세요 → 줄인 반말: 쓰세요 → 써, 보세요 → 봐, 하세요 → 해, 두세요 → 둬, 넣어 주세요 → 넣어 줘, 꺼내세요 → 꺼내
  if(last==="세"){ const p=pre.slice(-1); if(!isHan(p)) return stem;
    const v=jung(p), base=pre.slice(0,-1);
    if(p==="하") return base+"해";
    if(jong(p)>0) return pre+"어";                                           // 넣으세요 같은 꼴 (드물어요)
    const map={18:4, 8:9, 13:14, 20:6};                                     // ㅡ→ㅓ, ㅗ→ㅘ, ㅜ→ㅝ, ㅣ→ㅕ
    return base+(map[v]!=null?setJung(p,map[v]):p); }
  return stem;                                                               // 그 밖엔 "요"만 떼요 (있어요 → 있어)
}

// ---------- 지금 말투 ----------
// 돌려주는 값: "up"(다나까) | "down"(반말) | "plain"(해요체 그대로)
function toneMode(){
  if(S.toneMode==="plain") return "plain";
  // 계급을 모를 때(처음 화면·입대일 넣기 전·입대 전·사회복무요원)도 다나까로 (2026-11 "말투 다나까로")
  const i=typeof svcInfo==="function" ? svcInfo(today()) : null;
  if(!i || i.before || !i.br.ranks) return "up";
  // 앱은 처음부터 끝까지 후임이에요 (2026-11 사용자 결정). 예전엔 이병일 때만 앱이 선임(반말, 앱 이름 "맞선임")이었어요.
  //   반말 규칙("down")은 버튼 글자(사용자가 하는 말)에만 써요 (toneUserMode)
  return "up";
}
// 부르는 말: "민수 상병님" (다나까) / "민수 일병" (반말) / "" (해요체)
function toneAddr(){
  const mode=toneMode(); if(mode==="plain") return "";
  const i=typeof svcInfo==="function" ? svcInfo(today()) : null, nick=String(S.nick||"").trim();
  if(!i || i.before || !i.br.ranks) return nick ? `${nick}님` : "";     // 계급을 모르면 "민수님"
  const rank=i.done ? "예비역" : i.rank;
  return mode==="up" ? `${nick?nick+" ":""}${rank}님` : `${nick?nick+" ":""}${rank}`;
}

// ---------- 앱 이름: 늘 "맞후임" ----------
// 예전(2026-11 잠깐)엔 이병일 때 앱이 선임처럼 말해서 "맞선임"으로 바꿨는데, 앱은 처음부터 끝까지 후임으로 하기로 했어요 (2026-11 사용자 결정).
//   진급 때는 대신 계급마다 축하 상자가 떠요 (service.js svcPromoNote)
function toneAppName(){ return "맞후임"; }
function toneNameRefresh(){
  const n=toneAppName();
  if(typeof document!=="undefined"){ document.title=n; const el=document.getElementById("appname"); if(el) el.textContent=n; }
}

// ---------- 화면 글자 바꾸기 ----------
// 사용자가 넣은 글(가게 이름·기록·메모), 약관, 입력 칸은 안 바꿔요.
const TONE_SKIP = ".ob-doc, .dcrow, .entry, #list, .lvgl, .why, [data-notone], script, style, textarea, input, select, option";
// 버튼 글자("결제했어요", "다 했어요", 설문 답 "포인트로 모아도 괜찮아요")는 **사용자가 하는 말**이에요 (2026-11).
//   그래서 앱과 반대 말투: 앱이 선임(반말)이면 사용자는 다나까("결제했습니다"),
//                        앱이 후임(다나까)이면 사용자는 반말("결제했어"). 해요체면 그대로.
//   (앱이 알려주는 줄을 버튼으로 만든 💸 놓치면 손해(.miss)·👋 시작하기(.gstep)는 앱 말이라 앱 말투)
//   꺼진 버튼(:disabled, 예: 처음 화면 "카드를 골라 주세요")은 사용자가 누를 수 없는 앱의 안내라서 앱 말투예요 (2026-11)
//   → 예전엔 일병 이상이면 "카드를 골라 줘"처럼 사용자가 시키는 말로 바뀌었어요
const TONE_USER = "button:not(.miss):not(.gstep):not(:disabled), label.chk";   // 체크 칸 글("포인트는 잘 안 써요")도 사용자가 하는 말
//   계급을 모를 때(처음 화면 등)는 앱도 사용자도 다나까예요 (처음 만난 사이라 서로 존대, 2026-11)
const toneUserMode = (m, unknown) => unknown && m!=="plain" ? "up" : m==="up" ? "down" : m==="down" ? "up" : "plain";
function toneRankUnknown(){ const i=typeof svcInfo==="function" ? svcInfo(today()) : null; return !i || i.before || !i.br.ranks; }
const TONE_WORD_RE = /[가-힣]+요[?!.]*(?=[\s,·)\]"'’”…]|$)/g;
let toneNow = null;   // 지금 화면에 쓴 말투 (바뀌면 원래 글에서 다시 바꿔요)
function toneText(t, mode){ return mode==="plain" ? t : t.replace(TONE_WORD_RE, w=>toneWord(w, mode)); }
function toneApply(root, force){
  const mode=toneMode(), userMode=toneUserMode(mode, toneRankUnknown());
  if(!root) return;
  const host = root.nodeType===3 ? root.parentElement : root;
  if(!host || (host.closest && host.closest(TONE_SKIP))) return;
  const walk=document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode:n=>{
    const p=n.parentElement; if(!p || p.closest(TONE_SKIP)) return NodeFilter.FILTER_REJECT;
    return /요/.test(n.__tone0 ?? n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP; }});
  const list=[]; for(let n=walk.nextNode(); n; n=walk.nextNode()) list.push(n);
  if(root.nodeType===3 && /요/.test(root.__tone0 ?? root.nodeValue)) list.push(root);
  for(const n of list){
    // 이 앱이 바꾼 뒤의 글이면(같은 글) 원래 글에서 다시, 새로 들어온 글이면 그게 원래 글
    if(n.__tone0==null || (n.nodeValue!==n.__toneV)) n.__tone0=n.nodeValue;
    const v=toneText(n.__tone0, n.parentElement.closest(TONE_USER) ? userMode : mode);
    if(v!==n.nodeValue || force){ n.__toneV=v; if(v!==n.nodeValue) n.nodeValue=v; } else n.__toneV=v;
  }
}
// 말투가 바뀌었을 수 있을 때(계급·설정이 바뀜) 화면 전체 다시
function toneRefresh(){ const m=toneMode()+(toneRankUnknown()?"?":""); if(m!==toneNow){ toneNow=m; toneApply(document.body, true); } }

if(typeof document!=="undefined" && document.body && typeof MutationObserver!=="undefined"){
  toneNow=toneMode()+(toneRankUnknown()?"?":""); toneApply(document.body);
  new MutationObserver(ms=>{
    for(const m of ms){
      if(m.type==="characterData"){ if(m.target.nodeValue!==m.target.__toneV) toneApply(m.target); }
      else m.addedNodes.forEach(n=>{ if(n.nodeType===1 || n.nodeType===3) toneApply(n); });
    }
  }).observe(document.body, {childList:true, subtree:true, characterData:true});
}
