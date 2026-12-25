function doGet(e) {
  if (e && e.parameter && e.parameter.bridge === '1') {
    var origin = PropertiesService.getScriptProperties().getProperty('BRIDGE_ALLOWED_ORIGIN') || '';
    var html = HtmlService.createHtmlOutputFromFile('Bridge').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
    return html.setContent(html.getContent().replace('%%ALLOWED_PARENT_ORIGIN%%', origin));
  }
  return ContentService.createTextOutput(JSON.stringify({service:'ENT Fellowship API',status:'ok'})).setMimeType(ContentService.MimeType.JSON);
}

function api(req) {
  if (!req || !req.action) throw new Error('Invalid request');
  var user = verifyGoogleToken_(req.token);
  touchStudent_(user);
  switch (req.action) {
    case 'bootstrap': return {user:user, specialties:getSpecialties_()};
    case 'getQuestions': return {questions:getQuestions_(String(req.specialtyId || ''), Math.min(Number(req.limit || 50), 100))};
    case 'submitAnswer': return submitAnswer_(user, req);
    case 'progressSummary': return progressSummary_(user.email);
    case 'adminStats': requireAdmin_(user.email); return adminStats_();
    default: throw new Error('Unknown action');
  }
}

function verifyGoogleToken_(token) {
  if (!token) throw new Error('Google sign-in required');
  var url = 'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token);
  var res = UrlFetchApp.fetch(url, {muteHttpExceptions:true});
  var data = JSON.parse(res.getContentText() || '{}');
  var expected = PropertiesService.getScriptProperties().getProperty('GOOGLE_CLIENT_ID');
  if (res.getResponseCode() !== 200 || data.aud !== expected || data.email_verified !== 'true') throw new Error('Google token validation failed');
  return {email:String(data.email || '').toLowerCase(), name:data.name || data.given_name || '', picture:data.picture || ''};
}
function ss_(){var id=PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');if(!id)throw new Error('SPREADSHEET_ID is missing');return SpreadsheetApp.openById(id);}
function rows_(name){var sh=ss_().getSheetByName(name);if(!sh)throw new Error('Missing sheet: '+name);var v=sh.getDataRange().getValues();if(v.length<2)return [];var h=v.shift().map(String);return v.filter(r=>r.some(x=>x!=='')).map(r=>{var o={};h.forEach((k,i)=>o[k]=r[i]);return o;});}
function getSpecialties_(){var qs=rows_('Questions').filter(q=>String(q.active).toLowerCase()!=='false');var map={};rows_('Specialties').filter(s=>String(s.active).toLowerCase()!=='false').forEach(s=>map[s.specialty_id]={specialty_id:String(s.specialty_id),name_en:s.name_en,name_ar:s.name_ar,question_count:0});qs.forEach(q=>{if(map[String(q.specialty_id)])map[String(q.specialty_id)].question_count++;});return Object.keys(map).map(k=>map[k]).sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0));}
function getQuestions_(specialtyId, limit){var qs=rows_('Questions').filter(q=>String(q.specialty_id)===specialtyId && String(q.active).toLowerCase()==='true' && String(q.answer_status).toLowerCase()==='verified');shuffle_(qs);return qs.slice(0,limit).map(q=>({question_id:String(q.question_id),question_text:String(q.question_text||''),options_json:String(q.options_json||'[]'),correct_option:String(q.correct_option||''),explanation:String(q.explanation||''),topic:String(q.topic||''),source_page:q.source_page||'',image_urls:parseArray_(q.image_urls)}));}
function parseArray_(v){if(!v)return [];try{return Array.isArray(v)?v:JSON.parse(String(v));}catch(e){return String(v).split(',').map(s=>s.trim()).filter(Boolean);}}
function shuffle_(a){for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;}}
function touchStudent_(u){var sh=ss_().getSheetByName('Students');if(!sh)throw new Error('Missing Students sheet');var data=sh.getDataRange().getValues(),h=data[0].map(String),ix=h.indexOf('email'),found=-1;for(var i=1;i<data.length;i++)if(String(data[i][ix]).toLowerCase()===u.email){found=i+1;break;}var now=new Date();if(found<0){sh.appendRow([u.email,u.name,u.picture,now,now,true]);}else{var ni=h.indexOf('name'),pi=h.indexOf('picture'),li=h.indexOf('last_seen');if(ni>=0)sh.getRange(found,ni+1).setValue(u.name);if(pi>=0)sh.getRange(found,pi+1).setValue(u.picture);if(li>=0)sh.getRange(found,li+1).setValue(now);}}
function submitAnswer_(u,req){var qid=String(req.questionId||''),sel=String(req.selectedOption||'').toUpperCase();var q=rows_('Questions').find(x=>String(x.question_id)===qid);if(!q)throw new Error('Question not found');var correct=String(q.correct_option||'').toUpperCase()===sel;var sh=ss_().getSheetByName('Student_Answers');sh.appendRow([Utilities.getUuid(),u.email,qid,sel,correct,new Date(),String(req.sessionId||'')]);return {saved:true,isCorrect:correct};}
function progressSummary_(email){var a=rows_('Student_Answers').filter(x=>String(x.email).toLowerCase()===email);var c=a.filter(x=>x.is_correct===true||String(x.is_correct).toLowerCase()==='true').length;return {attempted:a.length,correct:c,accuracy:a.length?Math.round(c/a.length*100):0};}
function requireAdmin_(email){var prop=(PropertiesService.getScriptProperties().getProperty('ADMIN_EMAILS')||'').toLowerCase().split(',').map(x=>x.trim());var sheet=rows_('Admins').filter(x=>String(x.active).toLowerCase()!=='false').map(x=>String(x.email).toLowerCase());if(prop.indexOf(email)<0&&sheet.indexOf(email)<0)throw new Error('Admin access denied');}
function adminStats_(){var students=rows_('Students'),answers=rows_('Student_Answers'),now=Date.now(),active=students.filter(s=>s.last_seen&&now-new Date(s.last_seen).getTime()<7*86400000).length;var out=students.map(s=>{var a=answers.filter(x=>String(x.email).toLowerCase()===String(s.email).toLowerCase());return {email:s.email,name:s.name,attempted:a.length,correct:a.filter(x=>x.is_correct===true||String(x.is_correct).toLowerCase()==='true').length,last_activity:s.last_seen ? Utilities.formatDate(new Date(s.last_seen), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm') : ''};});return {users:students.length,active:active,answers:answers.length,students:out};}
