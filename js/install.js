// 어떤 카드 낼까 — 홈 화면에 추가 안내
// 사파리에서 그냥 쓰면 7일 동안 안 열었을 때 기록이 지워질 수 있어요. 홈 화면 앱으로 쓰면 안전해요.

let installEvent=null;
window.addEventListener("beforeinstallprompt", e=>{ e.preventDefault(); installEvent=e; renderInstall(); });
window.addEventListener("appinstalled", ()=>{ installEvent=null; renderInstall(); });

function isStandalone(){ return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone===true; }
function platformOf(){
  const ua=navigator.userAgent;
  if(/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints>1)) return "ios";
  if(/Android/.test(ua)) return "android";
  return "desktop";
}
function renderInstall(){
  const box=$("install");
  const p=platformOf();
  if(isStandalone()){
    // 홈 화면 앱인데 기록이 비어 있으면 옮겨오기 안내 (한 번만)
    const show = !S.usage.length && !S.migrateHintSeen;
    box.hidden=!show;
    if(show){
      box.innerHTML=`<b>홈 화면 앱으로 열었어요 👍</b><p>사파리에서 쓰던 기록이 있다면, 사파리에서 <b>백업 파일 저장</b> 후 여기서 <b>백업 불러오기</b>로 옮겨 주세요.</p>
        <div class="ib"><button type="button" id="in-import">백업 불러오기</button><button type="button" class="ghost" id="in-close">괜찮아요</button></div>`;
      $("in-import").onclick=()=>{ S.migrateHintSeen=true; save(); openImport(); renderInstall(); };
      $("in-close").onclick=()=>{ S.migrateHintSeen=true; save(); renderInstall(); };
    }
    return;
  }
  const snoozed = S.installSnooze && daysSince(S.installSnooze)<7;
  if(p==="desktop" || snoozed){ box.hidden=true; return; }
  const how = installEvent ? `아래 <b>앱 설치</b>를 누르면 돼요.`
    : p==="ios" ? `<b>공유 버튼</b>(네모에 위쪽 화살표) → <b>홈 화면에 추가</b>를 눌러요. 아이폰은 화면 아래, 아이패드는 주소창 오른쪽에 있어요.`
    : `크롬은 오른쪽 위 <b>⋮</b> → <b>홈 화면에 추가</b>(또는 <b>앱 설치</b>), 삼성 인터넷은 오른쪽 아래 <b>≡</b> → <b>현재 페이지 추가</b> → <b>홈 화면</b>을 눌러요.`;
  // 아이폰·아이패드만 홈 화면 앱이 사파리와 저장 공간이 달라요 (안드로이드 크롬은 같은 기록을 그대로 써요)
  const move = (p==="ios" && S.usage.length) ? `<p class="warn">홈 화면 앱은 기록을 따로 보관해요. 추가하기 전에 먼저 <b>백업 파일 저장</b>을 해 두고, 홈 화면 앱에서 <b>백업 불러오기</b>로 옮겨 주세요.</p>` : "";
  box.innerHTML=`<b>홈 화면에 추가하고 앱처럼 쓰세요</b>
    <p>${p==="ios" ? "사파리에서 그냥 쓰면, 7일 동안 열지 않거나 방문 기록을 지울 때 가계부가 사라질 수 있어요. 홈 화면에 추가하면 안전하고 더 빨리 열려요." : "홈 화면에 추가하면 앱처럼 바로 열 수 있어요. 기록은 브라우저 데이터를 지우면 사라질 수 있으니 가끔 백업도 해 두세요."}</p>
    <p>${how}</p>${move}
    <div class="ib">${installEvent?`<button type="button" id="in-go">앱 설치</button>`:""}${(p==="ios" && S.usage.length)?`<button type="button" id="in-backup">백업 파일 저장</button>`:""}<button type="button" class="ghost" id="in-later">다음에</button></div>`;
  box.hidden=false;
  if($("in-go")) $("in-go").onclick=async()=>{ installEvent.prompt(); await installEvent.userChoice; installEvent=null; renderInstall(); };
  if($("in-backup")) $("in-backup").onclick=exportBackup;
  $("in-later").onclick=()=>{ S.installSnooze=iso(today()); save(); renderInstall(); };
}
