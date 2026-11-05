// 맞후임 — 기록 백업
// 가계부와 설정을 파일로 저장하고 다시 불러와요. 폰을 바꾸거나, 사파리에서 홈 화면 앱으로 옮길 때 써요.

const BACKUP_REMIND_DAYS = 14;

// 파일 이름은 앱 이름으로 (2026-11, 예전 "card-for-me"는 옛 앱 이름이라 폰 다운로드 폴더에서 찾기 어려웠어요)
//   "matuim"은 맞후임의 소리(마투임)를 영문으로 적은 거예요. 한글 파일 이름은 브라우저에 따라 "download"로 바뀌어서(크롬에서 확인) 영문으로 둬요
//   파일 안의 app:"card-for-me" 표시는 예전 백업을 그대로 불러오려고 바꾸지 않아요
function backupName(ext){ return `matuim-${iso(today()).replace(/-/g,"")}.${ext}`; }
function backupText(){ return JSON.stringify({app:"card-for-me", v:1, at:new Date().toISOString(), data:S}); }

// 공유 시트(파일에 저장·카톡 등) → 안 되면 바로 다운로드
async function saveFile(text, name, type){
  const file = new File([text], name, {type});
  try{
    if(navigator.canShare && navigator.canShare({files:[file]})){
      await navigator.share({files:[file], title:name});
      return true;
    }
  }catch(e){ if(e && e.name==="AbortError") return false; }
  const a=document.createElement("a");
  a.href=URL.createObjectURL(file); a.download=name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href), 5000);
  return true;
}
function markBackedUp(){ S.lastBackup=iso(today()); save(); renderBackup(); }

async function exportBackup(){
  if(await saveFile(backupText(), backupName("json"), "application/json")){ markBackedUp(); hint("백업 파일을 만들었어요. '파일에 저장'으로 보관해 두세요."); }
}
async function copyBackup(){
  try{ await navigator.clipboard.writeText(backupText()); markBackedUp(); hint("백업 내용을 복사했어요. 메모나 카톡 나와의 채팅에 붙여넣어 보관하세요."); }
  catch(e){ hint("복사하지 못했어요. '백업 파일 저장'을 써 주세요."); }
}
async function exportCSV(){
  const q=v=>`"${String(v??"").replace(/"/g,'""')}"`;
  const rows=[["날짜","사용처","분류","결제 수단","금액","받은 혜택","메모"]]
    .concat([...S.usage].sort((a,b)=>a.date.localeCompare(b.date)).map(u=>[u.date,u.place,u.cat,u.card,u.amount,u.value||0,u.memo||""]));
  const csv="\uFEFF"+rows.map(r=>r.map(q).join(",")).join("\r\n");   // \uFEFF: 엑셀에서 한글 안 깨지게
  await saveFile(csv, backupName("csv"), "text/csv");
}

// ---------- 불러오기 ----------
let pendingImport=null;
function parseBackup(text){
  const o=JSON.parse(text);
  const d = o && o.app==="card-for-me" ? o.data : o;
  if(!d || !Array.isArray(d.usage)) throw new Error("백업 파일이 아니에요");
  return d;
}
function previewImport(text){
  const box=$("b-preview");
  try{
    const d=parseBackup(text.trim()); pendingImport=d;
    const dates=d.usage.map(u=>u.date).sort();
    const have=new Set(S.usage.map(u=>u.id)), fresh=d.usage.filter(u=>!have.has(u.id)).length;
    box.textContent = d.usage.length
      ? `기록 ${d.usage.length}건 (${md(dates[0])} ~ ${md(dates[dates.length-1])}), 이 기기에 없는 기록 ${fresh}건`
      : "기록은 없고 설정만 들어 있어요.";
    $("b-merge").disabled=false; $("b-replace").disabled=false;
  }catch(e){
    pendingImport=null; box.textContent = text.trim() ? "백업 내용을 읽지 못했어요. 파일이나 붙여넣은 내용을 확인해 주세요." : "";
    $("b-merge").disabled=true; $("b-replace").disabled=true;
  }
}
function applyImport(mode){
  const d=pendingImport; if(!d) return;
  if(mode==="replace"){
    if(!confirm("지금 이 기기의 기록과 설정을 백업 내용으로 바꿀까요?")) return;
    S={...DEFAULT, ...d};
  } else {
    const have=new Set(S.usage.map(u=>u.id));
    const add=d.usage.filter(u=>!have.has(u.id));
    S.usage=[...S.usage, ...add];
    if(S.baseMonth==null && d.baseMonth!=null) S.baseMonth=d.baseMonth;
  }
  fixIds(); checkRollover(); recalcAll(); save(); renderAll();
  $("bdlg").close();
  hint(mode==="replace" ? "백업으로 바꿨어요." : "백업 기록을 합쳤어요.");
}
function openImport(){
  pendingImport=null; $("b-text").value=""; $("b-preview").textContent="";
  $("b-merge").disabled=true; $("b-replace").disabled=true;
  $("bdlg").showModal();
}

// ---------- 화면 ----------
// 백업을 얼마나 챙기라고 할지 (2026-11): 기록은 이 폰에만 있어서 폰을 잃어버리면 같이 사라져요
//   "miss": 기록 BACKUP_MISS_MIN건 이상 + 백업한 지 BACKUP_MISS_DAYS일 넘음(또는 한 번도 안 함) → 💸 놓치면 손해 (miss.js)
//   "tip" : 기록 10건 이상 + 2주 넘음 → 💡 TIP (alerts.js lifeTips). 같은 말이 두 곳에 안 나오게 하나만 돌려줘요
//   null  : 괜찮아요
const BACKUP_MISS_MIN = 20, BACKUP_MISS_DAYS = 30;
function backupDue(){
  const n=(S.usage||[]).length, ago=daysSince(S.lastBackup);
  if(n>=BACKUP_MISS_MIN && ago>=BACKUP_MISS_DAYS) return "miss";
  if(n>=10 && ago>=14) return "tip";
  return null;
}
function daysSince(dateStr){ return dateStr ? Math.floor((D(iso(today()))-D(dateStr))/864e5) : Infinity; }
function renderBackup(){
  const n=S.usage.length, ago=daysSince(S.lastBackup);
  $("b-status").textContent = S.lastBackup ? `마지막 백업: ${md(S.lastBackup)} (${ago===0?"오늘":ago+"일 전"})` : "아직 백업한 적이 없어요.";
  // 설정 탭 "💾 기록 백업" 접힌 줄 오른쪽에 보일 한 마디
  if($("b-sum")) $("b-sum").innerHTML = S.lastBackup ? (ago===0?"오늘 백업":`${ago}일 전`) : `<em class="warnc">백업 전</em>`;
  const remind = n>=5 && ago>=BACKUP_REMIND_DAYS;
  $("b-remind").hidden=!remind;
  if(remind) $("b-remind").innerHTML = `기록 ${n}건이 이 기기에만 있어요. ${S.lastBackup?`마지막 백업이 ${ago}일 전이에요.`:"아직 백업하지 않았어요."} <button type="button" class="link" id="b-remind-go">지금 백업</button>`;
  if(remind) $("b-remind-go").onclick=exportBackup;
}
$("b-export").onclick=exportBackup;
$("b-copy").onclick=copyBackup;
$("b-csv").onclick=exportCSV;
$("b-import").onclick=openImport;
$("b-file").onchange=async e=>{ const f=e.target.files[0]; if(!f) return; const t=await f.text(); $("b-text").value=t.slice(0,2000)+(t.length>2000?"…":""); previewImport(t); e.target.value=""; };
$("b-pick").onclick=()=>$("b-file").click();
$("b-text").addEventListener("input",()=>previewImport($("b-text").value));
$("b-merge").onclick=()=>applyImport("merge");
$("b-replace").onclick=()=>applyImport("replace");
$("b-cancel").onclick=()=>$("bdlg").close();
