(()=>{
const cfg=window.ENT_CONFIG||{};
const state={lang:cfg.DEFAULT_LANGUAGE||"ar",name:localStorage.getItem("ent_name")||"",specialties:[],questions:[],index:0,specialty:null,offset:0,total:0,answered:0};
const $=id=>document.getElementById(id);
let bridgeFrame=null,bridgeReady=false,pending=new Map(),callId=0;
const t=(ar,en)=>state.lang==="ar"?ar:en;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function toast(msg){const el=$("toast");el.textContent=msg;el.classList.remove("hidden");setTimeout(()=>el.classList.add("hidden"),6000);}
function show(id){["welcome","dashboard","quiz"].forEach(x=>$(x).classList.toggle("hidden",x!==id));window.scrollTo({top:0,behavior:"smooth"});}
function setLanguage(lang){state.lang=lang;document.documentElement.lang=lang;document.documentElement.dir=lang==="ar"?"rtl":"ltr";$("langBtn").textContent=lang==="ar"?"English":"العربية";document.querySelectorAll("[data-ar]").forEach(el=>el.textContent=el.dataset[lang]);$("nameInput").placeholder=t("اكتب اسمك للبدء","Enter your name to start");$("startBtn").textContent=t("ابدأ","Start");if(state.specialties.length)renderSpecialties();}
$("langBtn").addEventListener("click",()=>setLanguage(state.lang==="ar"?"en":"ar"));
function ensureBridge(){
  if(bridgeFrame)return;
  bridgeFrame=document.createElement("iframe");
  bridgeFrame.title="Apps Script bridge";bridgeFrame.style.display="none";
  bridgeFrame.onload=()=>{bridgeReady=true;};
  bridgeFrame.src=cfg.API_URL+"?bridge=1";
  document.body.appendChild(bridgeFrame);
}
window.addEventListener("message",ev=>{
  if(!bridgeFrame||ev.source!==bridgeFrame.contentWindow||!ev.data)return;
  if(ev.data.channel==="ENT_BRIDGE_READY"){bridgeReady=true;return;}
  if(ev.data.channel!=="ENT_BRIDGE_RESULT")return;
  const item=pending.get(ev.data.id);if(!item)return;
  pending.delete(ev.data.id);
  ev.data.ok?item.resolve(ev.data.data):item.reject(new Error(ev.data.error||"Server error"));
});
function api(action,payload={}){
  return new Promise((resolve,reject)=>{
    if(!cfg.API_URL||cfg.API_URL.includes("YOUR_"))return reject(new Error(t("يرجى إعداد رابط Apps Script في config.js","Configure the Apps Script URL in config.js")));
    ensureBridge();
    const id=++callId;pending.set(id,{resolve,reject});
    const request={action,payload:{...payload,name:state.name}};
    let tries=0;
    const send=()=>{
      if(!pending.has(id))return;
      try{bridgeFrame.contentWindow.postMessage({channel:"ENT_BRIDGE_REQUEST",id,request},"*");}catch(e){}
      if(++tries<6)setTimeout(send,2500);
    };
    send();
    setTimeout(()=>{if(pending.has(id)){pending.delete(id);reject(new Error(t("الاتصال بطيء. تحقق من الإنترنت ثم حاول مرة أخرى.","Connection is slow. Check your internet and try again.")));}},90000);
  });
}
async function loadDashboard(){
  show("dashboard");
  $("specialties").innerHTML="<div class='panel'>"+t("جارٍ تحميل التخصصات… قد يستغرق الاتصال الأول بضع ثوانٍ.","Loading specialties… the first connection may take a few seconds.")+"</div>";
  $("progressSummary").innerHTML=t("جارٍ تحميل تقدمك…","Loading your progress…");
  try{
    const data=await api("bootstrap",{});
    state.specialties=data.specialties||[];
    renderSpecialties();renderProgress(data.progress);
  }catch(e){
    $("specialties").innerHTML="<div class='panel'>"+esc(e.message)+" <button class='ghost' onclick='location.reload()'>"+t("إعادة المحاولة","Retry")+"</button></div>";
  }
}
function renderSpecialties(){
  $("specialties").innerHTML=state.specialties.map(s=>
    "<button class='specialty-card' data-id='"+esc(s.specialty_id)+"'><b>"+esc(state.lang==="ar"?(s.name_ar||s.name_en):(s.name_en||s.name_ar))+"</b><span>"+Number(s.question_count||0).toLocaleString()+" "+t("سؤال","questions")+"</span></button>"
  ).join("")||("<div class='panel'>"+t("لا توجد تخصصات بعد.","No specialties yet.")+"</div>");
  document.querySelectorAll(".specialty-card").forEach(b=>b.addEventListener("click",()=>startQuiz(b.dataset.id)));
}
function renderProgress(p){
  if(!p){$("progressSummary").textContent="—";return;}
  $("progressSummary").innerHTML="<div class='stats-row'><div><b>"+p.answered+"</b><span>"+t("تمت إجابتها","answered")+"</span></div><div><b>"+p.correct+"</b><span>"+t("صحيحة","correct")+"</span></div><div><b>"+p.accuracy+"%</b><span>"+t("الدقة","accuracy")+"</span></div></div>";
}
async function startQuiz(specialtyId,offset=0){
  state.specialty=specialtyId;state.offset=offset;state.index=0;
  show("quiz");
  const sp=state.specialties.find(s=>s.specialty_id===specialtyId);
  $("quizTitle").textContent=sp?(state.lang==="ar"?(sp.name_ar||sp.name_en):(sp.name_en||sp.name_ar)):specialtyId;
  $("questionCard").innerHTML=t("جارٍ تحميل الأسئلة…","Loading questions…");
  $("quizProgressText").textContent="";$("quizProgressBar").style.width="0%";
  try{
    const data=await api("getQuestions",{specialty_id:specialtyId,limit:20,offset});
    state.questions=data.questions||[];state.total=data.total||state.questions.length;
    if(!state.questions.length){$("questionCard").innerHTML=t("لا توجد أسئلة متاحة في هذا التخصص بعد.","No questions available in this specialty yet.");return;}
    renderQuestion();
  }catch(e){$("questionCard").innerHTML=esc(e.message)+" <button class='ghost' id='retryBtn'>"+t("إعادة المحاولة","Retry")+"</button>";$("retryBtn").addEventListener("click",()=>startQuiz(specialtyId,offset));}
}
function renderQuestion(){
  const q=state.questions[state.index];if(!q)return;
  const pos=state.offset+state.index+1;
  $("quizProgressText").textContent=pos+" / "+state.total;
  $("quizProgressBar").style.width=Math.min(100,(pos/Math.max(1,state.total))*100)+"%";
  $("questionCard").innerHTML=
    (q.topic?"<div class='eyebrow'>"+esc(q.topic)+"</div>":"")+
    "<h3 style='line-height:1.7'>"+esc(q.question_text)+"</h3>"+
    (q.image_urls&&q.image_urls.length?q.image_urls.map(u=>"<img src='"+esc(u)+"' style='max-width:100%;border-radius:12px;margin:10px 0'>").join(""):"")+
    "<div class='options'>"+q.options.map(o=>"<button class='option-btn' data-key='"+esc(o.key)+"'><b>"+esc(o.key)+".</b> "+esc(o.text)+"</button>").join("")+"</div>"+
    "<div id='feedback'></div>";
  document.querySelectorAll(".option-btn").forEach(b=>b.addEventListener("click",()=>answer(q,b.dataset.key,b)));
}
async function answer(q,key,btn){
  document.querySelectorAll(".option-btn").forEach(b=>b.disabled=true);
  $("feedback").innerHTML=t("جارٍ حفظ إجابتك…","Saving your answer…");
  try{
    const r=await api("submitAnswer",{question_id:q.question_id,selected_option:key,session_id:state.name});
    btn.style.borderColor=r.is_correct?"#0f766e":"#dc2626";
    document.querySelectorAll(".option-btn").forEach(b=>{if(b.dataset.key===r.correct_option)b.style.background="#ccfbf1";});
    const last=state.index>=state.questions.length-1;
    const more=state.offset+state.questions.length<state.total;
    $("feedback").innerHTML="<div class='panel' style='margin-top:14px'><b>"+(r.is_correct?t("إجابة صحيحة ✓","Correct ✓"):t("إجابة غير صحيحة","Incorrect"))+"</b>"+(r.explanation?"<p style='line-height:1.8'>"+esc(r.explanation)+"</p>":"")+
      "<button id='nextBtn' style='padding:12px 24px;border:0;border-radius:12px;background:#0f766e;color:#fff;font:inherit;font-weight:800;cursor:pointer'>"+(last?(more?t("الدفعة التالية","Next batch"):t("إنهاء والعودة للتخصصات","Finish")):t("السؤال التالي","Next question"))+"</button></div>";
    $("nextBtn").addEventListener("click",()=>{
      if(!last){state.index++;renderQuestion();}
      else if(more){startQuiz(state.specialty,state.offset+state.questions.length);}
      else loadDashboard();
    });
  }catch(e){
    $("feedback").innerHTML=esc(e.message);
    document.querySelectorAll(".option-btn").forEach(b=>b.disabled=false);
  }
}
$("backBtn").addEventListener("click",loadDashboard);
$("nameForm").addEventListener("submit",e=>{
  e.preventDefault();
  const name=$("nameInput").value.trim();
  if(name.length<2){toast(t("من فضلك اكتب اسمك.","Please enter your name."));return;}
  state.name=name;localStorage.setItem("ent_name",name);
  enterApp();
});
$("logoutBtn").addEventListener("click",()=>{localStorage.removeItem("ent_name");state.name="";$("userChip").classList.add("hidden");$("logoutBtn").classList.add("hidden");show("welcome");});
function enterApp(){
  $("userChip").textContent=state.name;
  $("userChip").classList.remove("hidden");
  $("logoutBtn").classList.remove("hidden");
  ensureBridge();
  loadDashboard();
}
setLanguage(state.lang);
if(state.name){$("nameInput").value=state.name;enterApp();}else{ensureBridge();show("welcome");}
})();
