// 맞후임 — 음성 입력과 입력창
// 말하기 창(꾹 누르기), 입력이 멈추면 자동 추천, 지우기 버튼이에요.

// ---------- 음성 입력: "카드 추천" 탭 이름을 꾹 누르면 말하기 창 ----------
// 2026-11 사용자 의견 "음성인식 입력 칸 없애고, 버튼 하나를 꾹 누르면 그 창이 뜨게": 입력 칸 옆 큰 마이크 버튼을 뺐어요.
//   - 맨 위 "카드 추천" 탭 이름을 0.5초 꾹 누르면(VOICE_HOLD_MS) 화면 가운데 말하기 창(#vdlg)이 뜨고 바로 듣기 시작해요.
//     어느 탭에 있든 탭 줄은 늘 보여서 바로 쓸 수 있어요. 짧게 누르면 예전처럼 탭만 바뀌어요
//   - 다 말하면 창이 닫히고 카드 추천 탭에서 결과를 보여줘요(run(글, true) → 소리로 읽기 S.speak)
//   - 음성 인식이 안 되는 브라우저·막힌 곳에선 창에 "키보드의 마이크 버튼으로 말해 주세요" 안내만
//   - 말한 소리는 기기·브라우저의 음성 인식(애플·구글)이 글자로 바꿔요. 앱은 소리를 저장하지 않아요 (legal.js 개인정보 3번)
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const VOICE_HOLD_MS = 500;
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
  d=document.createElement("dialog"); d.id="vdlg"; d.className="vdlg";
  d.innerHTML=`<button type="button" class="vmic" id="vMic" aria-label="다시 말하기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>
    <p class="vst" id="vSt" aria-live="polite"></p><p class="vtx" id="vTx"></p>
    <div class="btns"><button type="button" id="vClose">닫기</button></div>`;
  document.body.appendChild(d);
  d.addEventListener("click", e=>{ if(e.target===d) voiceClose(); });
  d.addEventListener("cancel", ()=>releaseMic());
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
// 꾹 누르기: 누른 채 0.5초 → 말하기 창. 손가락이 10px 넘게 움직이면(탭 스와이프·스크롤) 취소.
//   창이 뜬 뒤 손을 떼면 오는 click은 막아요 (탭이 같이 바뀌지 않게 — 결과는 어차피 카드 추천 탭에 나와요)
(function bindVoiceHold(){
  const b=$("t-reco"); if(!b) return;
  let t=null, x0=0, y0=0, fired=false;
  const cancel=()=>{ clearTimeout(t); t=null; b.classList.remove("holding"); };
  b.addEventListener("pointerdown", e=>{ if(e.pointerType==="mouse" && e.button!==0) return; fired=false; x0=e.clientX; y0=e.clientY;
    b.classList.add("holding");
    t=setTimeout(()=>{ t=null; fired=true; b.classList.remove("holding"); if(navigator.vibrate) try{ navigator.vibrate(15); }catch(_){} voiceOpen(); }, VOICE_HOLD_MS); });
  b.addEventListener("pointermove", e=>{ if(t && Math.hypot(e.clientX-x0, e.clientY-y0)>10) cancel(); });
  ["pointerup","pointercancel","pointerleave"].forEach(k=>b.addEventListener(k, cancel));
  b.addEventListener("click", e=>{ if(fired){ fired=false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  b.addEventListener("contextmenu", e=>e.preventDefault());   // 꾹 누를 때 폰의 "복사·공유" 메뉴가 안 뜨게
})();
// 키보드 받아쓰기·타이핑: 입력이 멈추면 자동으로 추천 (기록은 엔터를 눌러야 저장)
let typeTimer=null;
function syncClr(){ $("clr").hidden=!$("q").value; }
$("clr").onclick=()=>{ clearTimeout(typeTimer); $("q").value=""; syncClr(); hint(""); $("q").focus(); };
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
