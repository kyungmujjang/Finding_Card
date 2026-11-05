// 맞후임 — 음성 입력과 입력창
// 마이크로 듣기, 입력이 멈추면 자동 추천, 지우기 버튼이에요.

// ---------- 음성 입력 ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec=null, listening=false, micBlocked=false, micTimer=null;
// 음성 인식을 못 쓰는 곳(안드로이드 앱 화면 WebView, 일부 브라우저)에선 🎤 버튼을 숨겨요 (2026-11 안드로이드 앱 준비).
//   누를 때마다 "지원하지 않아요"가 뜨면 고장 난 것처럼 보여서요. 키보드의 마이크(구글 음성 입력)로 말하면
//   입력이 멈춘 뒤 자동으로 추천돼서(아래 typeTimer) 기능은 그대로예요. 💡 TIP의 🎤 안내도 같이 빠져요 (alerts.js refTips)
if(!SR && $("mic")) $("mic").hidden=true;
// 마이크를 확실히 놓아 주기 (아이패드에서 마이크 표시가 계속 켜져 있던 문제)
function releaseMic(){
  clearTimeout(micTimer); micTimer=null;
  if(rec){ const r=rec; rec=null; r.onstart=r.onresult=r.onerror=r.onend=null; try{ r.abort(); }catch(e){} }
  listening=false; $("mic").classList.remove("on"); $("mic").setAttribute("aria-label","말로 입력하기");
}
document.addEventListener("visibilitychange",()=>{ if(document.hidden) releaseMic(); });
window.addEventListener("pagehide",releaseMic);
function hint(t,err){ const h=$("hint"); h.textContent=t; h.classList.toggle("err",!!err); }
$("mic").onclick=()=>{
  if(!SR){ hint("이 브라우저는 음성 인식을 지원하지 않아요. 휴대폰 키보드의 마이크 버튼으로 말해도 돼요.",true); $("q").focus(); return; }
  if(micBlocked){ $("q").focus(); hint("이 화면에서는 마이크가 막혀 있어요. 키보드의 마이크 버튼으로 말하면 잠시 뒤 자동으로 추천해요."); return; }
  if(listening){ try{ rec && rec.stop(); }catch(e){} clearTimeout(micTimer); micTimer=setTimeout(releaseMic,1500); return; }
  releaseMic();
  rec=new SR(); rec.lang="ko-KR"; rec.interimResults=true; rec.continuous=false; rec.maxAlternatives=1;
  let finalText="";
  rec.onstart=()=>{ listening=true; $("mic").classList.add("on"); $("mic").setAttribute("aria-label","듣는 중. 누르면 멈춤"); hint("듣고 있어요…");
    micTimer=setTimeout(()=>{ if(rec) try{ rec.stop(); }catch(e){} micTimer=setTimeout(releaseMic,1500); },8000); };
  rec.onresult=e=>{ let t=""; for(const r of e.results){ t+=r[0].transcript; if(r.isFinal) finalText=t; } $("q").value=fixSpeech(t); syncClr();
    if(finalText && rec) try{ rec.stop(); }catch(e){} };
  rec.onerror=e=>{
    const m={"not-allowed":"이 화면에서는 마이크가 막혀 있어요. 키보드의 마이크 버튼으로 말하면 잠시 뒤 자동으로 추천해요.",
      "service-not-allowed":"이 화면에서는 마이크가 막혀 있어요. 키보드의 마이크 버튼으로 말하면 잠시 뒤 자동으로 추천해요.",
      "no-speech":"소리가 들리지 않았어요. 마이크를 누르고 다시 말해 주세요.",
      "audio-capture":"마이크를 찾지 못했어요.","network":"음성 인식에 인터넷 연결이 필요해요."}[e.error] || "음성 인식이 멈췄어요. 다시 눌러 주세요.";
    hint(m,true);
    if(e.error==="not-allowed"||e.error==="service-not-allowed"){ micBlocked=true; $("mic").style.opacity=".55"; $("q").focus(); }
  };
  rec.onend=()=>{ releaseMic();
    const t=finalText || $("q").value; if(t && !$("hint").classList.contains("err")){ hint(`"${t}"`); showTab("reco"); run(t,true); } };
  try{ rec.start(); }catch(e){ hint("음성 인식을 시작하지 못했어요. 다시 눌러 주세요.",true); }
};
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
