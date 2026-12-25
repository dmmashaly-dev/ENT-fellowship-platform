(() => {
  const cfg = window.ENT_CONFIG || {};
  const state = {lang: cfg.DEFAULT_LANGUAGE || "ar", token:null, user:null, specialties:[], questions:[], index:0, answers:{}, currentSpecialty:null, sessionId:"", admin:false};
  const $ = id => document.getElementById(id);
  const sections = ["welcome","dashboard","quiz","results","admin"];
  let bridgeFrame = null, pending = new Map(), callId = 0;

  function t(ar,en){ return state.lang==="ar" ? ar : en; }
  function show(name){ sections.forEach(id => $(id).classList.toggle("hidden", id!==name)); $("loading").classList.add("hidden"); $("errorBox").classList.add("hidden"); }
  function loading(on){ $("loading").classList.toggle("hidden",!on); }
  function fail(message){ $("errorBox").textContent=message; $("errorBox").classList.remove("hidden"); loading(false); }
  function setLanguage(lang){ state.lang=lang; document.documentElement.lang=lang; document.documentElement.dir=lang==="ar"?"rtl":"ltr"; $("langBtn").textContent=lang==="ar"?"English":"العربية"; document.querySelectorAll("[data-ar]").forEach(el=>el.textContent=el.dataset[lang]); if(state.user) renderDashboard(); }
  $("langBtn").addEventListener("click",()=>setLanguage(state.lang==="ar"?"en":"ar"));

  function ensureBridge(){
    if(bridgeFrame) return;
    bridgeFrame=document.createElement("iframe");
    bridgeFrame.title="Secure Apps Script bridge"; bridgeFrame.style.display="none";
    bridgeFrame.src=cfg.API_URL+"?bridge=1";
    document.body.appendChild(bridgeFrame);
  }
  window.addEventListener("message", ev=>{
    if(ev.source!==bridgeFrame?.contentWindow || !ev.data || ev.data.channel!=="ENT_BRIDGE_RESULT") return;
    const item=pending.get(ev.data.id); if(!item) return;
    pending.delete(ev.data.id); ev.data.ok?item.resolve(ev.data.data):item.reject(new Error(ev.data.error||"API error"));
  });
  function api(action,payload={}){
    return new Promise((resolve,reject)=>{
      if(!cfg.API_URL || cfg.API_URL.includes("YOUR_")) return reject(new Error("يرجى إعداد رابط Apps Script في config.js."));
      ensureBridge(); const id=++callId; pending.set(id,{resolve,reject});
      const send=()=>bridgeFrame.contentWindow.postMessage({channel:"ENT_BRIDGE_REQUEST",id,request:{action,token:state.token,...payload}}, "*");
      if(bridgeFrame.contentWindow) send(); else setTimeout(send,3000);
      setTimeout(()=>{if(pending.has(id)){pending.delete(id);reject(new Error("انتهت مهلة الاتصال بالخادم."));}},20000);
    });
  }
  function initGoogle(){
    if(!window.google?.accounts?.id) return setTimeout(initGoogle,250);
    if(!cfg.GOOGLE_CLIENT_ID || cfg.GOOGLE_CLIENT_ID.includes("YOUR_")) { fail("أضف Google OAuth Client ID في frontend/config.js قبل تسجيل الدخول."); return; }
    google.accounts.id.initialize({client_id:cfg.GOOGLE_CLIENT_ID,callback:async r=>{
      state.token=r.credential; loading(true);
      try{
        const res=await api("bootstrap");
        state.user=res.user; state.specialties=res.specialties||[];
        $("userChip").textContent=state.user.name||state.user.email; $("userChip").classList.remove("hidden");
        renderDashboard(); show("dashboard");
        if(location.hash==="#/admin") await openAdmin();
      }catch(e){fail(e.message);}
    }});
    google.accounts.id.renderButton($("googleButton"),{theme:"outline",size:"large",shape:"pill",text:"signin_with",locale:state.lang});
  }
  function renderDashboard(){
    $("welcomeName").textContent=t("مرحبًا، ","Welcome, ")+(state.user?.name||"");
    $("specialties").innerHTML="";
    state.specialties.forEach((s,i)=>{
      const card=document.createElement("button"); card.className="specialty-card";
      card.innerHTML=`<span class="num">SPECIALTY ${String(i+1).padStart(2,"0")}</span><h3>${esc(state.lang==="ar"?s.name_ar:s.name_en)}</h3><p>${esc(s.question_count||0)} ${t("سؤال متاح","questions available")}</p><span class="start">${t("ابدأ التدريب ←","Start practice →")}</span>`;
      card.addEventListener("click",()=>startQuiz(s)); $("specialties").appendChild(card);
    });
    api("progressSummary").then(r=>{
      $("summaryStats").innerHTML=stat(t("أسئلة تمت إجابتها","Questions attempted"),r.attempted||0)+stat(t("إجابات صحيحة","Correct answers"),r.correct||0)+stat(t("نسبة الدقة","Accuracy"),(r.accuracy||0)+"%");
    }).catch(()=>{});
  }
  function stat(label,value){return `<div class="stat"><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`;}
  async function startQuiz(s){
    loading(true); state.currentSpecialty=s; state.index=0; state.answers={}; state.sessionId=crypto.randomUUID?crypto.randomUUID():String(Date.now());
    try{const r=await api("getQuestions",{specialtyId:s.specialty_id,limit:50});state.questions=r.questions||[];if(!state.questions.length)throw new Error(t("لا توجد أسئلة منشورة لهذا التخصص حتى الآن.","No published questions are available for this specialty yet."));show("quiz");renderQuestion();}
    catch(e){fail(e.message);}
  }
  function renderQuestion(){
    const q=state.questions[state.index]; if(!q)return;
    $("quizSpecialty").textContent=state.lang==="ar"?state.currentSpecialty.name_ar:state.currentSpecialty.name_en;
    $("questionCounter").textContent=t("السؤال ","Question ")+(state.index+1)+t(" من "," of ")+state.questions.length;
    $("remaining").textContent=t("متبقي ","Remaining ")+(state.questions.length-state.index-1);
    $("progressFill").style.width=((state.index+1)/state.questions.length*100)+"%";
    $("questionText").textContent=q.question_text;
    $("sourceRef").textContent=q.source_page?t("صفحة المصدر ","Source page ")+q.source_page:"";
    $("questionImages").innerHTML=(q.image_urls||[]).map(u=>`<img src="${esc(u)}" alt="Question image" loading="lazy" onclick="window.open(this.src,'_blank')">`).join("");
    const opts=Array.isArray(q.options)?q.options:JSON.parse(q.options_json||"[]");
    $("options").innerHTML=opts.map((o,i)=>`<button class="option ${state.answers[q.question_id]?.selected===i?"selected":""}" data-i="${i}"><span class="letter">${String.fromCharCode(65+i)}</span><span>${esc(o)}</span></button>`).join("");
    $("options").querySelectorAll(".option").forEach(b=>b.addEventListener("click",()=>selectAnswer(q,Number(b.dataset.i))));
    $("feedback").classList.add("hidden"); $("prevBtn").disabled=state.index===0;
    $("nextBtn").textContent=state.index===state.questions.length-1?t("إنهاء الجلسة","Finish session"):t("التالي","Next");
  }
  async function selectAnswer(q,i){
    if(state.answers[q.question_id])return;
    const correct=String(q.correct_option).toUpperCase()===String.fromCharCode(65+i);
    state.answers[q.question_id]={selected:i,correct};
    $("options").querySelectorAll(".option")[i].classList.add(correct?"correct":"wrong");
    $("options").querySelectorAll(".option").forEach(b=>b.disabled=true);
    const fb=$("feedback");fb.className="feedback "+(correct?"good":"bad");fb.textContent=correct?t("إجابة صحيحة","Correct answer"):t("إجابة غير صحيحة. راجع التفسير بعد الإجابة.","Incorrect answer. Review the explanation."); if(q.explanation)fb.textContent+=" "+q.explanation;
    fb.classList.remove("hidden");
    try{await api("submitAnswer",{questionId:q.question_id,selectedOption:String.fromCharCode(65+i),sessionId:state.sessionId});}catch(e){fail(t("تعذر حفظ الإجابة: ","Could not save answer: ")+e.message);}
  }
  $("prevBtn").addEventListener("click",()=>{if(state.index>0){state.index--;renderQuestion();}});
  $("nextBtn").addEventListener("click",()=>{if(state.index<state.questions.length-1){state.index++;renderQuestion();}else finishQuiz();});
  async function finishQuiz(){
    const vals=Object.values(state.answers), correct=vals.filter(x=>x.correct).length, attempted=vals.length, score=attempted?Math.round(correct/attempted*100):0;
    $("scoreValue").textContent=score+"%";$("scoreRing").style.setProperty("--score",score+"%");
    $("scoreCaption").textContent=t("أجبت عن ","You answered ")+attempted+t(" سؤالًا، منها "," questions, including ")+correct+t(" إجابة صحيحة."," correct answers.");
    const wrong=state.questions.filter(q=>state.answers[q.question_id]&&!state.answers[q.question_id].correct);
    const topicCounts={}; wrong.forEach(q=>{const topic=q.topic||t("موضوع غير مصنف","Unclassified topic");topicCounts[topic]=(topicCounts[topic]||0)+1;});
    const topics=Object.entries(topicCounts).sort((a,b)=>b[1]-a[1]);
    $("weakAreas").innerHTML=`<h3>${t("الأجزاء التي تحتاج إلى تركيز","Areas to focus on")}</h3><p>${wrong.length?t("هذه الموضوعات تحتوي على إجابات خاطئة في جلستك:","These topics contain incorrect answers in this session:"):t("رائع، لم تسجل أخطاء في هذه الجلسة.","Great, no incorrect answers in this session.")}</p>`+(topics.length?topics.map(([name,count])=>`<div class="focus-row"><b>${esc(name)}</b><span>${count} ${t("أخطاء","incorrect")}</span></div>`).join(""):"");
    $("wrongAnswers").innerHTML=`<h3>${t("الأسئلة التي تحتاج إلى مراجعة","Questions to review")}</h3>`+(wrong.length?wrong.map(q=>`<p>• ${esc(q.question_text.slice(0,180))}</p>`).join(""):`<p>${t("لا توجد أخطاء.","No incorrect answers.")}</p>`);
    show("results");
  }
  $("backBtn").addEventListener("click",()=>{show("dashboard");renderDashboard();});
  $("homeBtn").addEventListener("click",()=>{show("dashboard");renderDashboard();});
  async function openAdmin(){
    loading(true);
    try{const r=await api("adminStats");$("adminStats").innerHTML=stat(t("إجمالي المستخدمين","Total users"),r.users)+stat(t("مستخدمون نشطون","Active users"),r.active)+stat(t("إجمالي الإجابات","Total answers"),r.answers);
      $("adminTable").innerHTML=`<table><thead><tr><th>${t("البريد الإلكتروني","Email")}</th><th>${t("الاسم","Name")}</th><th>${t("الإجابات","Answers")}</th><th>${t("الصحيحة","Correct")}</th><th>${t("آخر نشاط","Last activity")}</th></tr></thead><tbody>${(r.students||[]).map(s=>`<tr><td>${esc(s.email)}</td><td>${esc(s.name)}</td><td>${s.attempted}</td><td>${s.correct}</td><td>${esc(s.last_activity||"")}</td></tr>`).join("")}</tbody></table>`;
      show("admin");
    }catch(e){show("dashboard");fail(t("لا تملك صلاحية الوصول إلى لوحة المتابعة: ","No permission to access admin dashboard: ")+e.message);}
  }
  function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  window.addEventListener("hashchange",()=>{if(location.hash==="#/admin"&&state.token)openAdmin();else if(location.hash!=="#/admin"&&state.user)show("dashboard");});
  show("welcome"); initGoogle();
})();