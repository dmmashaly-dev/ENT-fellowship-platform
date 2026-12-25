(()=>{
const cfg=window.ENT_CONFIG||{};
const $=id=>document.getElementById(id);
const state={name:localStorage.getItem('ent_name')||'',specialties:[],progress:null,questions:[],index:0,totalRemaining:0,offset:0,specialty:null,answered:false};
const icons={OTO:'👂',RHINO:'👃',LARYNX:'🗣️',HN:'🧑‍⚕️',PED:'👶',FACIAL:'✨',ALLERGY_SLEEP:'😴',GENERAL:'🩺'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let callId=0;
function api(action,payload={}){
  return new Promise((resolve,reject)=>{
    if(!cfg.API_URL){reject(new Error('API_URL is not configured'));return;}
    const cb='entCb'+(++callId)+'_'+Date.now();
    const script=document.createElement('script');
    const timer=setTimeout(()=>{cleanup();reject(new Error('انتهت مهلة الاتصال بالخادم، حاول مرة أخرى'));},90000);
    function cleanup(){clearTimeout(timer);delete window[cb];script.remove();}
    window[cb]=data=>{cleanup();if(data&&data.ok)resolve(data.result);else reject(new Error((data&&data.error)||'Server error'));};
    script.onerror=()=>{cleanup();reject(new Error('تعذر الاتصال بالخادم'));};
    script.src=cfg.API_URL+'?action='+encodeURIComponent(action)+'&payload='+encodeURIComponent(JSON.stringify(payload))+'&callback='+cb;
    document.body.appendChild(script);
  });
}
function progressFor(id){
  const rows=(state.progress&&state.progress.by_specialty)||[];
  return rows.find(x=>x.specialty_id===id)||{answered:0,correct:0,mistakes:0,unique:0,accuracy:0};
}
function renderStats(){
  const total=state.specialties.reduce((s,x)=>s+Number(x.question_count||0),0);
  const p=state.progress||{answered:0,accuracy:0};
  if(total){$('statTotal').textContent=total.toLocaleString();$('heroTotal').textContent=total.toLocaleString();}
  if(state.specialties.length)$('statSpecialties').textContent=state.specialties.length;
  $('statSolved').textContent=Number(p.answered||0).toLocaleString();
  $('statAccuracy').textContent=p.answered?Number(p.accuracy||0)+'%':'—';
}
function renderDashboard(){
  const p=state.progress||{answered:0,correct:0,mistakes:0,accuracy:0,by_specialty:[],weakest_topics:[]};
  const total=state.specialties.reduce((s,x)=>s+Number(x.question_count||0),0);
  const unique=(p.by_specialty||[]).reduce((s,x)=>s+Number(x.unique||0),0);
  $('welcomeTitle').textContent='أهلًا، '+state.name+' 👋';
  $('progressSummary').innerHTML=[
    ['✅ حلّيت',Number(p.answered||0).toLocaleString()+' سؤال'],
    ['🏁 خلصت',unique.toLocaleString()+' من '+total.toLocaleString()],
    ['⏳ فاضل',Math.max(total-unique,0).toLocaleString()+' سؤال'],
    ['❌ أخطاء',Number(p.mistakes||0).toLocaleString()],
    ['🎯 الدقة',(p.answered?Number(p.accuracy||0):0)+'%']
  ].map(x=>'<article class="summary-card"><span>'+x[0]+'</span><strong>'+esc(x[1])+'</strong></article>').join('');
  $('specialtyProgress').innerHTML=state.specialties.map(sp=>{
    const pr=progressFor(sp.specialty_id);
    const done=Math.min(Number(pr.unique||0),Number(sp.question_count||0));
    const pct=sp.question_count?Math.round(done*100/sp.question_count):0;
    return '<div class="progress-row"><div class="progress-row-head"><span>'+(icons[sp.specialty_id]||'🩺')+' '+esc(sp.name_en)+'</span><span>'+done+' / '+sp.question_count+' ('+pct+'%)</span></div><div class="progress-track"><div class="progress-fill" style="width:'+pct+'%"></div></div><small>حلّيت '+Number(pr.answered||0)+' • صح '+Number(pr.correct||0)+' • أخطاء '+Number(pr.mistakes||0)+' • دقة '+Number(pr.accuracy||0)+'% • فاضل '+Math.max(Number(sp.question_count||0)-done,0)+'</small></div>';
  }).join('');
  const attempted=state.specialties.map(sp=>({sp,pr:progressFor(sp.specialty_id)})).filter(x=>x.pr.answered>0).sort((a,b)=>a.pr.accuracy-b.pr.accuracy||b.pr.mistakes-a.pr.mistakes);
  const untouched=state.specialties.filter(sp=>progressFor(sp.specialty_id).answered===0);
  let focus='';
  if(attempted.length)focus+=attempted.slice(0,3).map(x=>'<div class="focus-item"><span>'+(icons[x.sp.specialty_id]||'🩺')+' '+esc(x.sp.name_en)+'</span><strong>دقة '+x.pr.accuracy+'% • '+x.pr.mistakes+' خطأ</strong></div>').join('');
  if(untouched.length)focus+='<div class="focus-item"><span>🚀 لسه ما بدأتش</span><strong>'+untouched.map(x=>esc(x.name_en)).join('، ')+'</strong></div>';
  $('focusAreas').innerHTML=focus||'<p>ابدأ أول تخصص وهنحسب لك نقاط التركيز تلقائيًا.</p>';
  const topics=p.weakest_topics||[];
  $('weakTopics').innerHTML=topics.length?topics.map(x=>'<div class="topic-item"><span>'+esc(x.topic)+'</span><strong>'+x.mistakes+' خطأ • دقة '+x.accuracy+'%</strong></div>').join(''):'<p>لا توجد أخطاء مسجلة حتى الآن 🎉</p>';
}
function renderSpecialties(){
  $('specialtyGrid').innerHTML=state.specialties.map(sp=>{
    const pr=progressFor(sp.specialty_id);
    const done=Math.min(Number(pr.unique||0),Number(sp.question_count||0));
    const remaining=Math.max(Number(sp.question_count||0)-done,0);
    const pct=sp.question_count?Math.round(done*100/sp.question_count):0;
    return '<article class="specialty-card"><span class="specialty-icon">'+(icons[sp.specialty_id]||'🩺')+'</span><h3>'+esc(sp.name_en)+'</h3><p>'+esc(sp.name_ar||'')+'</p><span class="count">'+Number(sp.question_count||0).toLocaleString()+' Questions</span><p>✅ حلّيت '+done+' • ⏳ فاضل '+remaining+' • 🎯 '+Number(pr.accuracy||0)+'%</p><div class="progress-track"><div class="progress-fill" style="width:'+pct+'%"></div></div><button class="btn btn-teal" data-specialty="'+esc(sp.specialty_id)+'">'+(done?'▶ أكمل التدريب':'▶ Start Practice')+'</button></article>';
  }).join('');
  document.querySelectorAll('[data-specialty]').forEach(btn=>btn.addEventListener('click',()=>startQuiz(btn.dataset.specialty)));
}
async function bootstrap(){
  $('loginMsg').textContent='جارٍ تحميل التخصصات واسترجاع تقدمك…';
  const data=await api('bootstrap',{name:state.name});
  state.specialties=data.specialties||[];
  state.progress=data.progress||null;
  localStorage.setItem('ent_name',state.name);
  localStorage.setItem('ent_last_name',state.name);
  $('userChip').textContent='👤 '+state.name;
  $('userChip').classList.remove('hidden');
  $('saveExitBtn').classList.remove('hidden');
  $('dashboard').classList.remove('hidden');
  $('loginMsg').textContent='✅ تم استرجاع تقدمك. حلّيت حتى الآن '+Number((state.progress||{}).answered||0)+' سؤال.';
  $('specialtyMsg').textContent='اختر تخصصًا؛ الأسئلة المحلولة لن تتكرر.';
  renderStats();renderDashboard();renderSpecialties();
}
async function startQuiz(specialtyId){
  state.specialty=state.specialties.find(x=>x.specialty_id===specialtyId);
  state.offset=0;state.index=0;
  $('quiz').classList.remove('hidden');
  $('quizTitle').textContent=(icons[specialtyId]||'')+' '+(state.specialty?state.specialty.name_en:specialtyId);
  $('quizMsg').textContent='جارٍ تحميل أسئلة جديدة لم تحلها بعد…';
  $('questionText').textContent='';$('options').innerHTML='';
  $('quiz').scrollIntoView({behavior:'smooth'});
  await loadBatch();
}
async function loadBatch(){
  try{
    const data=await api('getQuestions',{name:state.name,specialty_id:state.specialty.specialty_id,limit:20,offset:state.offset});
    state.questions=data.questions||[];
    state.totalRemaining=Number(data.total||0);
    state.index=0;
    if(!state.questions.length){
      $('questionText').textContent='🎉 خلصت كل أسئلة هذا التخصص!';
      $('quizCounter').textContent='0 remaining';
      $('quizProgress').style.width='100%';
      $('quizMsg').textContent='تقدمك محفوظ. ارجع للداشبورد واختر تخصصًا آخر.';
      return;
    }
    $('quizMsg').textContent='';
    renderQuestion();
  }catch(e){$('quizMsg').textContent='⚠️ '+e.message;}
}
function renderQuestion(){
  const q=state.questions[state.index];
  if(!q)return;
  state.answered=false;
  const pr=progressFor(state.specialty.specialty_id);
  const done=Number(pr.unique||0);
  const total=Number(state.specialty.question_count||0);
  $('quizCounter').textContent='✅ حلّيت '+done+' / '+total+' • فاضل '+state.totalRemaining;
  $('quizProgress').style.width=(total?Math.round(done*100/total):0)+'%';
  $('questionMeta').textContent=(q.topic||state.specialty.name_en)+' • '+q.question_id;
  $('questionText').textContent=q.question_text;
  $('feedback').classList.add('hidden');
  $('nextBtn').classList.add('hidden');
  const opts=Array.isArray(q.options)?q.options:[];
  $('options').innerHTML=opts.map((o,i)=>{
    const key=String.fromCharCode(65+i);
    const text=typeof o==='string'?o:(o.text||o.label||'');
    return '<button class="option" data-key="'+key+'"><strong>'+key+'.</strong> '+esc(text)+'</button>';
  }).join('');
  document.querySelectorAll('.option').forEach(btn=>btn.addEventListener('click',()=>answer(btn.dataset.key,btn)));
}
async function answer(key,btn){
  if(state.answered)return;
  state.answered=true;
  const q=state.questions[state.index];
  document.querySelectorAll('.option').forEach(x=>x.disabled=true);
  $('quizMsg').textContent='جارٍ حفظ إجابتك…';
  try{
    const res=await api('submitAnswer',{name:state.name,question_id:q.question_id,selected_option:key,session_id:'web'});
    document.querySelectorAll('.option').forEach(x=>{
      if(x.dataset.key===res.correct_option)x.classList.add('correct');
      else if(x===btn)x.classList.add('wrong');
    });
    $('feedback').innerHTML='<strong>'+(res.is_correct?'✅ إجابة صحيحة':'❌ إجابة غير صحيحة — الصحيحة '+esc(res.correct_option))+'</strong>'+(res.explanation?'<br>'+esc(res.explanation):'')+'<br>💾 تم الحفظ تلقائيًا.';
    $('feedback').classList.remove('hidden');
    $('nextBtn').classList.remove('hidden');
    $('quizMsg').textContent='';
    const progress=await api('progressSummary',{name:state.name});
    state.progress=progress;
    renderStats();renderDashboard();renderSpecialties();
    const pr=progressFor(state.specialty.specialty_id);
    $('quizCounter').textContent='✅ حلّيت '+Number(pr.unique||0)+' / '+Number(state.specialty.question_count||0)+' • فاضل '+Math.max(state.totalRemaining-1,0);
  }catch(e){
    state.answered=false;
    document.querySelectorAll('.option').forEach(x=>x.disabled=false);
    $('quizMsg').textContent='⚠️ لم تُحفظ الإجابة: '+e.message;
  }
}
async function nextQuestion(){
  state.index++;
  if(state.index<state.questions.length){renderQuestion();return;}
  state.offset=0;
  $('quizMsg').textContent='جارٍ تحميل الدفعة التالية من الأسئلة غير المحلولة…';
  await loadBatch();
}
async function saveAndExit(){
  const name=state.name;
  try{
    if(name){
      const progress=await api('progressSummary',{name});
      state.progress=progress;
    }
  }catch(e){}
  localStorage.removeItem('ent_name');
  if(name)localStorage.setItem('ent_last_name',name);
  state.name='';state.questions=[];state.specialty=null;
  $('dashboard').classList.add('hidden');
  $('quiz').classList.add('hidden');
  $('userChip').classList.add('hidden');
  $('saveExitBtn').classList.add('hidden');
  $('nameInput').value=name;
  $('loginMsg').textContent='💾 تم حفظ تقدمك يا '+name+'. ارجع بنفس الاسم في أي وقت وهتكمل من حيث وقفت.';
  $('specialtyMsg').textContent='تقدمك محفوظ بالاسم. سجّل بنفس الاسم لاسترجاعه.';
  window.scrollTo({top:0,behavior:'smooth'});
}
$('startBtn').addEventListener('click',async()=>{
  const name=$('nameInput').value.trim();
  if(!name){$('loginMsg').textContent='اكتب اسمك أولًا.';$('nameInput').focus();return;}
  state.name=name;
  $('startBtn').disabled=true;
  try{await bootstrap();$('dashboard').scrollIntoView({behavior:'smooth'});}
  catch(e){$('loginMsg').textContent='⚠️ '+e.message;}
  finally{$('startBtn').disabled=false;}
});
$('nameInput').addEventListener('keydown',e=>{if(e.key==='Enter')$('startBtn').click();});
$('nextBtn').addEventListener('click',nextQuestion);
$('backBtn').addEventListener('click',async()=>{
  $('quiz').classList.add('hidden');
  try{state.progress=await api('progressSummary',{name:state.name});renderStats();renderDashboard();renderSpecialties();}catch(e){}
  $('dashboard').scrollIntoView({behavior:'smooth'});
});
['saveExitBtn','saveExitBtn2','saveExitBtn3'].forEach(id=>$(id).addEventListener('click',saveAndExit));
const last=localStorage.getItem('ent_last_name')||'';
if(state.name){
  $('nameInput').value=state.name;
  bootstrap().catch(e=>{$('loginMsg').textContent='⚠️ '+e.message;});
}else if(last){
  $('nameInput').value=last;
  $('loginMsg').textContent='أهلًا بعودتك يا '+last+' — اضغط Start Practice لاسترجاع تقدمك.';
}
})();
