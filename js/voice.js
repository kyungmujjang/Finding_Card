// 맞후임 — 음성 입력과 입력창
// 말하기 창(입력 칸 안 🎤), 입력이 멈추면 자동 추천, 지우기 버튼이에요.

// ---------- 음성 입력: 입력 칸 안 🎤를 누르면 말하기 창 ----------
// 2026-11 사용자 의견: 입력 칸 옆 큰 마이크 칸은 없애고(→ 입력 칸 안 작은 아이콘), "카드 추천 탭 꾹 누르기"도 해 봤는데 별로라 없앴어요.
//   - 🎤를 누르면 화면 가운데 말하기 창(#vdlg)이 뜨고 바로 듣기 시작해요
//   - 다 말하면 창이 닫히고 카드 추천 탭에서 결과를 보여줘요(run(글, true) → 소리로 읽기 S.speak)
//   - 음성 인식이 안 되는 브라우저·막힌 곳에선 창에 "키보드의 마이크 버튼으로 말해 주세요" 안내만
//   - 말한 소리는 기기·브라우저의 음성 인식(애플·구글)이 글자로 바꿔요. 앱은 소리를 저장하지 않아요 (legal.js 개인정보 3번)
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec=null, listening=false, micBlocked=false, micTimer=null;
function hint(t,err){ const h=$("hint"); h.textContent=t; h.classList.toggle("err",!!err); }
// 마이크를 확실히 놓아 주기 (아이패드에서 마이크 표시가 계속 켜져 있던 문제)
function releaseMic(){
  clearTimeout(micTimer); micTimer=null;
  if(rec){ const r=rec; rec=null; r.onstart=r.onresult=r.onerror=r.onend=null; try{ r.abort(); }catch(e){} }
  listening=false; const d=$("vdlg"); if(d) d.classList.remove("on");
}
document.addEventListener("visibilitychange",()=>{ if(document.hidden){ releaseMic(); voiceClose(); } });
window.addEventListener("pagehide",releaseMic);

function voiceDialog(){
  let d=$("vdlg"); if(d) return d;
  d=document.createElement("dialog"); d.id="vdlg"; d.className="vdlg sheet";   // 바텀시트 (util.js sheetHead). 손잡이를 끌어내려 닫아도 close 이벤트로 마이크를 꺼요
  d.innerHTML=`${sheetHead("")}<button type="button" class="vmic" id="vMic" aria-label="다시 말하기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>
    <p class="vst" id="vSt" aria-live="polite"></p><p class="vtx" id="vTx"></p>
    <div class="sfoot"><button type="button" id="vClose">닫기</button></div>`;
  document.body.appendChild(d);
  d.addEventListener("click", e=>{ if(e.target===d) voiceClose(); });
  d.addEventListener("cancel", ()=>releaseMic());
  d.addEventListener("close", ()=>releaseMic());   // 끌어내려 닫기·Esc·닫기 버튼 모두 마이크를 꺼요
  d.querySelector("#vClose").onclick=voiceClose;
  d.querySelector("#vMic").onclick=()=>{ if(listening){ try{ rec && rec.stop(); }catch(e){} } else voiceListen(); };
  return d;
}
function voiceSay(st, tx, err){ const a=$("vSt"), b=$("vTx"); if(a){ a.textContent=st; a.classList.toggle("err",!!err); } if(b && tx!=null) b.textContent=tx; }
function voiceClose(){ releaseMic(); const d=$("vdlg"); if(d && d.open) d.close(); }
function voiceOpen(){
  const d=voiceDialog(); if(!d.open) d.showModal();
  voiceSay("", "");
  voiceListen();
}
function voiceListen(){
  if(!SR){ voiceSay("이 브라우저는 음성 인식이 안 돼요. 휴대폰 키보드의 마이크 버튼으로 말해 주세요.", "", true); return; }
  if(micBlocked){ voiceSay("이 화면에서는 마이크가 막혀 있어요. 키보드의 마이크 버튼으로 말해 주세요.", "", true); return; }
  releaseMic();
  voiceSay("말해 주세요 · 예: \"PX 2만원\"", "");
  rec=new SR(); rec.lang="ko-KR"; rec.interimResults=true; rec.continuous=false; rec.maxAlternatives=1;
  let finalText="", heard="";
  rec.onstart=()=>{ listening=true; $("vdlg").classList.add("on"); voiceSay("듣고 있어요… \"스벅 1만원\"처럼 말해 주세요", "");
    micTimer=setTimeout(()=>{ if(rec) try{ rec.stop(); }catch(e){} },8000); };
  rec.onresult=e=>{ let t=""; for(const r of e.results){ t+=r[0].transcript; if(r.isFinal) finalText=t; } heard=fixSpeech(t); voiceSay("듣고 있어요…", heard);
    if(finalText && rec) try{ rec.stop(); }catch(e){} };
  let failed=false;
  rec.onerror=e=>{
    failed=true;
    const m={"not-allowed":"이 화면에서는 마이크가 막혀 있어요. 키보드의 마이크 버튼으로 말해 주세요.",
      "service-not-allowed":"이 화면에서는 마이크가 막혀 있어요. 키보드의 마이크 버튼으로 말해 주세요.",
      "no-speech":"소리가 들리지 않았어요. 가운데 마이크를 누르고 다시 말해 주세요.",
      "audio-capture":"마이크를 찾지 못했어요.","network":"음성 인식에 인터넷 연결이 필요해요."}[e.error] || "음성 인식이 멈췄어요. 가운데 마이크를 눌러 다시 말해 주세요.";
    voiceSay(m, null, true);
    if(e.error==="not-allowed"||e.error==="service-not-allowed") micBlocked=true;
  };
  rec.onend=()=>{ releaseMic();
    const t=fixSpeech(finalText) || heard;
    if(t && !failed){ voiceClose(); showTab("reco"); $("q").value=t; syncClr(); hint(`"${t}"`); run(t,true); }
    else if(!failed) voiceSay("소리가 들리지 않았어요. 가운데 마이크를 누르고 다시 말해 주세요.", null, true); };
  try{ rec.start(); }catch(e){ voiceSay("음성 인식을 시작하지 못했어요. 가운데 마이크를 눌러 주세요.", null, true); }
}
// 입력 칸 안 오른쪽 작은 마이크를 누르면 말하기 창 (2026-11: "카드 추천 탭 꾹 누르기"는 사용자 의견 "너무 별로"로 없앴어요)
$("mic").onclick=voiceOpen;
// 🎤를 보여줄지 (2026-11 사용자 결정 "앱에서는 키보드 마이크로"):
//   안드로이드 앱 화면(웹뷰)엔 브라우저 음성 인식이 없거나 있어도 잘 안 돼서, 앱에서는 🎤를 숨기고
//   폰 키보드(Gboard·삼성 키보드)의 마이크로 말해요. 웹에서도 음성 인식이 없는 브라우저(파이어폭스 등)면 숨겨요
//   (예전엔 눌러야 "이 브라우저는 음성 인식이 안 돼요" 안내가 떴어요). 앱에서도 🎤를 쓰려면 네이티브 음성 인식 플러그인이 필요해요
function voiceOk(){ return !!SR && !(typeof isNativeApp==="function" && isNativeApp()); }
// 키보드 받아쓰기·타이핑: 입력이 멈추면 자동으로 추천 (기록은 엔터를 눌러야 저장)
let typeTimer=null;
function syncClr(){ const has=!!$("q").value; $("clr").hidden=!has; $("mic").hidden=has || !voiceOk(); }   // 글자가 있으면 ×, 없으면 🎤 (같은 자리)
$("clr").onclick=()=>{ clearTimeout(typeTimer); $("q").value=""; syncClr(); hint(""); $("q").focus(); };
syncClr();   // 켤 때 한 번: 앱이면 처음부터 🎤를 숨겨요
$("q").addEventListener("input",()=>{
  syncClr();
  clearTimeout(typeTimer);
  typeTimer=setTimeout(()=>{
    const v=$("q").value.trim();
    if(!v || parseQuery(parseDate(v,today()).rest).amount==null) return;
    lastSearch=null; const res=recommend(v); renderResult(res);
    hint(intentOf(v).record ? "검색(엔터)을 누르면 가계부에 기록돼요." : "");
  },1200);
});
$("ask").onsubmit=e=>{ e.preventDefault(); clearTimeout(typeTimer); hint(""); run($("q").value,false); $("q").blur(); };
