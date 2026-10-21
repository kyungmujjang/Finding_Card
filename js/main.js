// 어떤 카드 낼까 — 시작
// 버튼 연결과 앱 시작. 이 파일은 항상 마지막에 불러와야 해요.

// 예시 버튼
["스벅 1만5천원","CU 5천원","주유 5만원","넷플릭스 13500원","이마트 8만원","어제 편의점 4천원 현금으로 썼어"].forEach(t=>{
  const b=document.createElement("button"); b.type="button"; b.textContent=t; b.onclick=()=>{ $("q").value=t; syncClr(); hint(""); run(t,false); }; $("chips").appendChild(b);
});
$("speakToggle").onclick=()=>{ S.speak=!S.speak; save(); renderSettings(); };
// 탭은 두 개: "카드 추천"(검색 + 내 카드) · "가계부". 예전 "내 카드" 탭은 카드 추천에 합쳤어요.
function showTab(n){
  if(n==="cards") n="reco";
  ["reco","book"].forEach(k=>{ $("tab-"+k).hidden = k!==n; $("t-"+k).setAttribute("aria-selected", String(k===n)); });
  if(n==="book") renderBook();
}
$("t-reco").onclick=()=>showTab("reco");
$("t-book").onclick=()=>showTab("book");
$("mprev").onclick=()=>shiftMonth(-1);
$("mnext").onclick=()=>shiftMonth(1);
$("addEntry").onclick=()=>openEntry(null);
$("legalBtn").onclick=()=>openOnboard("docs");   // 설정의 약관 보기
$("reset").onclick=()=>{ if(confirm("결제 기록을 모두 지울까요? 한도와 실적 계산이 처음으로 돌아가요.")){ S.usage=[]; S.baseMonth=null; save(); renderAll(); renderResult(null);} };

fixIds();
checkRollover();
recalcAll(); save();
renderAll();
// 약관 동의 전이면(처음 쓰는 사람, 또는 약관이 바뀐 뒤) 처음 화면을 띄워요
if(!hasConsent()) openOnboard();
connectDb();
