function doGet(e) {
  var params = (e && e.parameter) || {};
  if (params.callback) {
    var out;
    try {
      var payload = params.payload ? JSON.parse(params.payload) : {};
      out = {ok:true, result:api({action:params.action, payload:payload})};
    } catch (err) {
      out = {ok:false, error:String(err && err.message ? err.message : err)};
    }
    var cb = String(params.callback).replace(/[^A-Za-z0-9_]/g, '');
    return ContentService.createTextOutput(cb + '(' + JSON.stringify(out) + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(JSON.stringify({service:'ENT Fellowship API',status:'ok'})).setMimeType(ContentService.MimeType.JSON);
}

function api(req) {
  if (!req || !req.action) throw new Error('Invalid request');
  var p = req.payload || req;
  var user = userFromName_(p.name);
  switch (req.action) {
    case 'bootstrap':
      touchStudent_(user);
      return {user:user, specialties:getSpecialties_(), progress:progressSummary_(user.key)};
    case 'getQuestions':
      return getQuestions_(String(p.specialty_id || p.specialtyId || ''), Math.min(Number(p.limit || 20), 50), Math.max(Number(p.offset || 0), 0));
    case 'submitAnswer':
      return submitAnswer_(user, p);
    case 'progressSummary':
      return progressSummary_(user.key);
    default:
      throw new Error('Unknown action');
  }
}

function userFromName_(name) {
  var clean = String(name || '').trim().replace(/\s+/g, ' ');
  if (clean.length < 2) throw new Error('Name is required');
  return {name:clean, key:'name:' + clean.toLowerCase()};
}

function ss_() {
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('SPREADSHEET_ID is not configured');
  return SpreadsheetApp.openById(id);
}

function sheet_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('Missing sheet: ' + name);
  return sh;
}

function truthy_(v) {
  return v === true || String(v).toLowerCase() === 'true' || String(v) === '1';
}

function usableStatus_(v) {
  var s = String(v || '').toLowerCase();
  return s.indexOf('key_doubt') === -1 && s.indexOf('low_confidence') === -1;
}

function getSpecialties_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('specialties_v2');
  if (hit) return JSON.parse(hit);
  var qsh = sheet_('Questions');
  var last = qsh.getLastRow();
  var counts = {};
  if (last > 1) {
    var cols = qsh.getRange(2, 2, last - 1, 10).getValues();
    cols.forEach(function(r) {
      var specialtyId = String(r[0] || '');
      if (specialtyId && truthy_(r[9]) && usableStatus_(r[8])) counts[specialtyId] = (counts[specialtyId] || 0) + 1;
    });
  }
  var values = sheet_('Specialties').getDataRange().getValues();
  var out = values.slice(1)
    .filter(function(r) { return r[0] && truthy_(r[3]); })
    .sort(function(a, b) { return Number(a[4] || 0) - Number(b[4] || 0); })
    .map(function(r) {
      return {specialty_id:String(r[0]), name_en:String(r[1] || ''), name_ar:String(r[2] || ''), question_count:counts[String(r[0])] || 0};
    });
  cache.put('specialties_v2', JSON.stringify(out), 600);
  return out;
}

function parseOptions_(value) {
  try {
    var parsed = JSON.parse(String(value || '[]'));
    if (Array.isArray(parsed)) {
      return parsed.map(function(o, i) {
        if (typeof o === 'string') return {key:String.fromCharCode(65 + i), text:o};
        return {key:String(o.key || String.fromCharCode(65 + i)), text:String(o.text || o.label || '')};
      });
    }
    if (parsed && typeof parsed === 'object') {
      return Object.keys(parsed).sort().map(function(k) { return {key:k, text:String(parsed[k])}; });
    }
  } catch (e) {}
  return [];
}

function getQuestions_(specialtyId, limit, offset) {
  var sh = sheet_('Questions');
  var last = sh.getLastRow();
  if (last < 2) return {questions:[], total:0};
  var values = sh.getRange(2, 1, last - 1, 11).getValues();
  var matched = [];
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    if (!truthy_(r[10]) || !usableStatus_(r[9])) continue;
    if (specialtyId && String(r[1]) !== specialtyId) continue;
    matched.push(r);
  }
  var page = matched.slice(offset, offset + limit).map(function(r) {
    return {
      question_id:String(r[0]),
      specialty_id:String(r[1]),
      question_text:String(r[2] || ''),
      options:parseOptions_(r[3]),
      topic:String(r[6] || ''),
      source_page:String(r[7] || ''),
      image_urls:String(r[8] || '').split(/[,\n]/).map(function(s) { return s.trim(); }).filter(Boolean)
    };
  });
  return {questions:page, total:matched.length};
}

function touchStudent_(user) {
  var sh = sheet_('Students');
  var last = sh.getLastRow();
  var now = new Date();
  if (last > 1) {
    var keys = sh.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < keys.length; i++) {
      if (String(keys[i][0]).toLowerCase() === user.key) {
        sh.getRange(i + 2, 2).setValue(user.name);
        sh.getRange(i + 2, 5).setValue(now);
        return;
      }
    }
  }
  sh.appendRow([user.key, user.name, '', now, now, true]);
}

function submitAnswer_(user, p) {
  var questionId = String(p.question_id || p.questionId || '');
  var selected = String(p.selected_option || p.selectedOption || '');
  var sh = sheet_('Questions');
  var finder = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 1).createTextFinder(questionId).matchEntireCell(true);
  var cell = finder.findNext();
  if (!cell) throw new Error('Question not found');
  var row = sh.getRange(cell.getRow(), 1, 1, 11).getValues()[0];
  var correct = String(row[4] || '');
  var isCorrect = selected === correct;
  sheet_('Student_Answers').appendRow([Utilities.getUuid(), user.key, questionId, selected, isCorrect, new Date(), String(p.session_id || user.name)]);
  return {question_id:questionId, selected_option:selected, correct_option:correct, is_correct:isCorrect, explanation:String(row[5] || '')};
}

function progressSummary_(key) {
  var sh = sheet_('Student_Answers');
  var last = sh.getLastRow();
  var answered = 0, correct = 0;
  if (last > 1) {
    var values = sh.getRange(2, 2, last - 1, 4).getValues();
    values.forEach(function(r) {
      if (String(r[0]).toLowerCase() === key) {
        answered++;
        if (truthy_(r[3])) correct++;
      }
    });
  }
  return {answered:answered, correct:correct, accuracy:answered ? Math.round(correct * 100 / answered) : 0};
}
function progressSummary_(key) {
  var ash = sheet_('Student_Answers');
  var alast = ash.getLastRow();
  var answers = [];
  if (alast > 1) {
    ash.getRange(2, 2, alast - 1, 4).getValues().forEach(function(r) {
      if (String(r[0]).toLowerCase() === key) answers.push({question_id:String(r[1]), correct:truthy_(r[3])});
    });
  }
  var answered = answers.length;
  var correct = answers.filter(function(a) { return a.correct; }).length;
  var bySpecialty = {}, byTopic = {};
  if (answered) {
    var qsh = sheet_('Questions');
    var qlast = qsh.getLastRow();
    var qmap = {};
    qsh.getRange(2, 1, qlast - 1, 7).getValues().forEach(function(r) {
      qmap[String(r[0])] = {specialty_id:String(r[1]), topic:String(r[6] || '')};
    });
    var seen = {};
    answers.forEach(function(a) {
      var q = qmap[a.question_id];
      if (!q) return;
      if (!bySpecialty[q.specialty_id]) bySpecialty[q.specialty_id] = {specialty_id:q.specialty_id, answered:0, correct:0, unique:0};
      var s = bySpecialty[q.specialty_id];
      s.answered++;
      if (a.correct) s.correct++;
      if (!seen[a.question_id]) { seen[a.question_id] = true; s.unique++; }
      if (q.topic) {
        if (!byTopic[q.topic]) byTopic[q.topic] = {topic:q.topic, specialty_id:q.specialty_id, answered:0, correct:0};
        byTopic[q.topic].answered++;
        if (a.correct) byTopic[q.topic].correct++;
      }
    });
  }
  var specialties = Object.values(bySpecialty).map(function(s) {
    s.accuracy = s.answered ? Math.round(s.correct * 100 / s.answered) : 0;
    s.mistakes = s.answered - s.correct;
    return s;
  });
  var topics = Object.values(byTopic).map(function(x) {
    x.accuracy = x.answered ? Math.round(x.correct * 100 / x.answered) : 0;
    x.mistakes = x.answered - x.correct;
    return x;
  }).filter(function(x) { return x.mistakes > 0; })
    .sort(function(a, b) { return a.accuracy - b.accuracy || b.mistakes - a.mistakes; })
    .slice(0, 8);
  return {
    answered:answered,
    correct:correct,
    mistakes:answered - correct,
    accuracy:answered ? Math.round(correct * 100 / answered) : 0,
    by_specialty:specialties,
    weakest_topics:topics
  };
}
function answeredIds_(key) {
  var sh = sheet_('Student_Answers');
  var last = sh.getLastRow();
  var ids = {};
  if (last > 1) {
    sh.getRange(2, 2, last - 1, 2).getValues().forEach(function(r) {
      if (String(r[0]).toLowerCase() === key) ids[String(r[1])] = true;
    });
  }
  return ids;
}
function getQuestions_(specialtyId, limit, offset, key) {
  var done = key ? answeredIds_(key) : {};
  var sh = sheet_('Questions');
  var last = sh.getLastRow();
  var values = sh.getRange(2, 1, last - 1, 11).getValues();
  var matched = [];
  values.forEach(function(r) {
    var status = String(r[9] || '').toLowerCase();
    if (String(r[1]) !== specialtyId) return;
    if (!truthy_(r[10])) return;
    if (status.indexOf('key_doubt') >= 0 || status.indexOf('low_confidence') >= 0) return;
    if (done[String(r[0])]) return;
    matched.push(r);
  });
  var slice = matched.slice(offset, offset + limit);
  return {
    total:matched.length,
    offset:offset,
    questions:slice.map(function(r) {
      return {
        question_id:String(r[0]),
        specialty_id:String(r[1]),
        question_text:String(r[2] || ''),
        options:parseOptions_(r[3]),
        topic:String(r[6] || ''),
        image_urls:String(r[8] || '')
      };
    })
  };
}
function api(req) {
  if (!req || !req.action) throw new Error('Invalid request');
  var p = req.payload || req;
  var user = userFromName_(p.name);
  switch (req.action) {
    case 'bootstrap':
      touchStudent_(user);
      return {user:user, specialties:getSpecialties_(), progress:progressSummary_(user.key)};
    case 'getQuestions':
      return getQuestions_(String(p.specialty_id || p.specialtyId || ''), Math.min(Number(p.limit || 20), 50), Math.max(Number(p.offset || 0), 0), user.key);
    case 'submitAnswer':
      return submitAnswer_(user, p);
    case 'progressSummary':
      return progressSummary_(user.key);
    default:
      throw new Error('Unknown action');
  }
}

// Mistakes review (2026-12-26). Review attempts go to a separate
// Mistakes_Review sheet so Student_Answers and progress totals are untouched.
function normalizeLetter_(v) { return String(v == null ? '' : v).trim().toUpperCase().charAt(0); }
function mistakesReviewSheet_() {
  var ss = sheet_('Student_Answers').getParent();
  var sh = ss.getSheetByName('Mistakes_Review');
  if (!sh) {
    sh = ss.insertSheet('Mistakes_Review');
    sh.appendRow(['answer_id','student_key','question_id','selected_option','is_correct','answered_at']);
  }
  return sh;
}
function getMistakes_(user) {
  var state = {};
  var sh = sheet_('Student_Answers');
  var last = sh.getLastRow();
  if (last > 1) {
    sh.getRange(2, 2, last - 1, 4).getValues().forEach(function(r) {
      if (String(r[0]).toLowerCase() !== user.key) return;
      var qid = String(r[1] || '');
      if (!qid) return;
      var s = state[qid] || (state[qid] = {everWrong:false, lastCorrect:false, attempts:0});
      var ok = truthy_(r[3]);
      s.attempts++;
      if (!ok) s.everWrong = true;
      s.lastCorrect = ok;
    });
  }
  var rsh = sh.getParent().getSheetByName('Mistakes_Review');
  if (rsh && rsh.getLastRow() > 1) {
    rsh.getRange(2, 1, rsh.getLastRow() - 1, 6).getValues().forEach(function(r) {
      if (String(r[1]).toLowerCase() !== user.key) return;
      var s = state[String(r[2] || '')];
      if (!s) return;
      var ok = truthy_(r[4]);
      s.attempts++;
      if (!ok) s.everWrong = true;
      s.lastCorrect = ok;
    });
  }
  var current = [];
  var corrected = [];
  var qsh = sheet_('Questions');
  var qlast = qsh.getLastRow();
  if (qlast > 1) {
    qsh.getRange(2, 1, qlast - 1, 11).getValues().forEach(function(r) {
      var qid = String(r[0] || '');
      var s = state[qid];
      if (!s || !s.everWrong) return;
      var q = {};
      q.question_id = qid;
      q.specialty_id = String(r[1]);
      q.question_text = String(r[2] || '');
      q.options = parseOptions_(r[3]);
      q.topic = String(r[6] || '');
      q.image_urls = String(r[8] || '');
      q.attempts = s.attempts;
      if (s.lastCorrect) corrected.push(q); else current.push(q);
    });
  }
  return {current:current, corrected:corrected, current_count:current.length, corrected_count:corrected.length};
}
function submitReviewAnswer_(user, p) {
  var qid = String(p.question_id || p.questionId || '');
  var selected = normalizeLetter_(p.selected_option || p.selectedOption || p.selected_answer || '');
  var sh = sheet_('Questions');
  var last = sh.getLastRow();
  var values = sh.getRange(2, 1, last - 1, 11).getValues();
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    if (String(r[0]) !== qid) continue;
    var correct = normalizeLetter_(r[4]);
    var isCorrect = selected === correct;
    mistakesReviewSheet_().appendRow([Utilities.getUuid(), user.key, qid, selected, isCorrect, new Date()]);
    var after = getMistakes_(user);
    return {
      question_id:qid,
      selected_option:selected,
      correct_option:correct,
      is_correct:isCorrect,
      explanation:String(r[5] || ''),
      current_count:after.current_count,
      corrected_count:after.corrected_count
    };
  }
  throw new Error('Question not found: ' + qid);
}
function api(req) {
  if (!req || !req.action) throw new Error('Invalid request');
  var p = req.payload || req;
  var user = userFromName_(p.name);
  if (req.action === 'bootstrap') { touchStudent_(user); return {user:user, specialties:getSpecialties_(), progress:progressSummary_(user.key)}; }
  if (req.action === 'getQuestions') return getQuestions_(String(p.specialty_id || p.specialtyId || ''), Math.min(Number(p.limit || 20), 50), Number(p.offset || 0), user.key);
  if (req.action === 'submitAnswer') return submitAnswer_(user, p);
  if (req.action === 'progressSummary') return progressSummary_(user.key);
  if (req.action === 'getMistakes') return getMistakes_(user);
  if (req.action === 'submitReviewAnswer') return submitReviewAnswer_(user, p);
  throw new Error('Unknown action');
}
