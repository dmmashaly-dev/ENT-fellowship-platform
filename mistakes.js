// Mistakes review: current mistakes + corrected-for-review lists.
// Loaded after app.js; reuses the existing quiz screen and API transport.
(function () {
  'use strict';
  var API = (window.ENT_CONFIG && window.ENT_CONFIG.API_URL) || '';
  var data = { current: [], corrected: [] };
  var loadedFor = '';
  var loading = false;
  var review = { active: false, list: 'current', questions: [], idx: 0, answered: false };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function studentName() {
    try { return (localStorage.getItem('ent_name') || '').trim(); } catch (e) { return ''; }
  }
  function api(action, extra) {
    return new Promise(function (resolve, reject) {
      var cb = 'entCb' + Date.now() + Math.floor(Math.random() * 1e6);
      var payload = Object.assign({ name: studentName() }, extra || {});
      var script = document.createElement('script');
      var timer = setTimeout(function () { cleanup(); reject(new Error('timeout')); }, 60000);
      function cleanup() { clearTimeout(timer); delete window[cb]; script.remove(); }
      window[cb] = function (res) {
        cleanup();
        if (res && res.ok) resolve(res.result || res.data);
        else reject(new Error((res && res.error) || 'API error'));
      };
      script.onerror = function () { cleanup(); reject(new Error('network')); };
      script.src = API + '?action=' + encodeURIComponent(action) +
        '&payload=' + encodeURIComponent(JSON.stringify(payload)) +
        '&callback=' + cb;
      document.body.appendChild(script);
    });
  }

  function injectUi() {
    if ($('mistakesPanel')) return;
    var style = document.createElement('style');
    style.textContent =
      '.mistakes-wrap{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:18px 0}' +
      '@media(max-width:720px){.mistakes-wrap{grid-template-columns:1fr}}' +
      '.mistakes-card{border:1px solid #e2e8f0;border-radius:14px;padding:16px;background:#fff}' +
      '.mistakes-card.current{border-top:4px solid #dc2626}' +
      '.mistakes-card.corrected{border-top:4px solid #16a34a}' +
      '.mistakes-card h3{margin:0 0 6px;font-size:18px}' +
      '.mistakes-count{font-size:30px;font-weight:800;line-height:1.1}' +
      '.mistakes-list{margin:10px 0;padding-inline-start:18px;color:#475569;font-size:14px}' +
      '.mistakes-list li{margin:4px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.mistakes-btn{width:100%;padding:11px;border:0;border-radius:10px;font-weight:700;cursor:pointer;color:#fff}' +
      '.mistakes-btn.current{background:#dc2626}.mistakes-btn.corrected{background:#16a34a}' +
      '.mistakes-btn[disabled]{background:#cbd5e1;cursor:not-allowed}' +
      '.mistakes-note{margin-top:10px;padding:10px 12px;border-radius:10px;background:#f0fdf4;color:#166534;font-weight:600}' +
      '.mistakes-note.bad{background:#fef2f2;color:#991b1b}';
    document.head.appendChild(style);

    var panel = document.createElement('section');
    panel.id = 'mistakesPanel';
    panel.innerHTML =
      '<div class="mistakes-wrap">' +
        '<div class="mistakes-card current">' +
          '<h3>❌ أخطاء حالية</h3>' +
          '<div class="mistakes-count" id="mistakesCurrentCount">–</div>' +
          '<ul class="mistakes-list" id="mistakesCurrentList"></ul>' +
          '<button type="button" class="mistakes-btn current" id="mistakesReviewBtn">مراجعة الأخطاء</button>' +
        '</div>' +
        '<div class="mistakes-card corrected">' +
          '<h3>✅ تم تصحيحها / للمراجعة</h3>' +
          '<div class="mistakes-count" id="mistakesCorrectedCount">–</div>' +
          '<ul class="mistakes-list" id="mistakesCorrectedList"></ul>' +
          '<button type="button" class="mistakes-btn corrected" id="mistakesCorrectedBtn">مراجعتها ثانيًا</button>' +
        '</div>' +
      '</div>';
    var dash = $('dashboard');
    var grid = dash ? dash.querySelector('.dashboard-grid') : null;
    if (dash && grid) dash.insertBefore(panel, grid);
    else if (dash) dash.appendChild(panel);
    $('mistakesReviewBtn').addEventListener('click', function () { startReview('current'); });
    $('mistakesCorrectedBtn').addEventListener('click', function () { startReview('corrected'); });

    var actions = document.querySelector('.header-actions');
    if (actions && !$('mistakesHeaderBtn')) {
      var hb = document.createElement('button');
      hb.type = 'button';
      hb.id = 'mistakesHeaderBtn';
      hb.className = 'btn btn-outline-light hidden';
      hb.textContent = 'مراجعة الأخطاء';
      hb.addEventListener('click', function () {
        if (data.current.length) startReview('current');
        else {
          var p = $('mistakesPanel');
          if (p) p.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
      var saveBtn = $('saveExitBtn');
      if (saveBtn) actions.insertBefore(hb, saveBtn); else actions.appendChild(hb);
    }
  }

  function preview(el, list, emptyText) {
    if (!el) return;
    if (!list.length) { el.innerHTML = '<li>' + esc(emptyText) + '</li>'; return; }
    el.innerHTML = list.slice(0, 5).map(function (q) {
      var label = q.topic || q.question_text || q.question_id;
      return '<li>' + esc(label) + '</li>';
    }).join('') + (list.length > 5 ? '<li>… و' + (list.length - 5) + ' سؤال آخر</li>' : '');
  }

  function render() {
    injectUi();
    var cur = data.current.length;
    var cor = data.corrected.length;
    if ($('mistakesCurrentCount')) $('mistakesCurrentCount').textContent = cur;
    if ($('mistakesCorrectedCount')) $('mistakesCorrectedCount').textContent = cor;
    preview($('mistakesCurrentList'), data.current, 'لا توجد أخطاء حالية 🎉');
    preview($('mistakesCorrectedList'), data.corrected, 'لسه مفيش أسئلة اتصححت');
    var rb = $('mistakesReviewBtn');
    if (rb) { rb.disabled = !cur; rb.textContent = 'مراجعة الأخطاء (' + cur + ')'; }
    var cb = $('mistakesCorrectedBtn');
    if (cb) { cb.disabled = !cor; cb.textContent = 'مراجعتها ثانيًا (' + cor + ')'; }
    var hb = $('mistakesHeaderBtn');
    if (hb) {
      hb.textContent = 'مراجعة الأخطاء (' + cur + ')';
      hb.classList.toggle('hidden', !studentName());
    }
  }

  function refresh(force) {
    var name = studentName();
    if (!name || !API || loading) return;
    if (!force && loadedFor === name) { render(); return; }
    loading = true;
    api('getMistakes').then(function (res) {
      data = { current: res.current || [], corrected: res.corrected || [] };
      loadedFor = name;
      loading = false;
      render();
    }).catch(function () { loading = false; });
  }

  function optionEntries(q) {
    var o = q.options;
    if (Array.isArray(o)) return o.map(function (t, i) { return (t && typeof t === 'object') ? [t.key, t.text] : ['ABCDE'[i] || String(i + 1), t]; });
    if (o && typeof o === 'object') return Object.keys(o).sort().map(function (k) { return [k, o[k]]; });
    return [];
  }

  function feedbackBox() {
    var fb = $('mistakesFeedback');
    if (!fb) {
      fb = document.createElement('div');
      fb.id = 'mistakesFeedback';
      var opts = $('options');
      if (opts && opts.parentNode) opts.parentNode.insertBefore(fb, opts.nextSibling);
    }
    return fb;
  }

  function startReview(list) {
    var qs = (list === 'corrected' ? data.corrected : data.current).slice();
    if (!qs.length) return;
    review = { active: true, list: list, questions: qs, idx: 0, answered: false };
    var lc = $('loginCard'); if (lc) lc.classList.add('hidden');
    $('dashboard').classList.add('hidden');
    $('quiz').classList.remove('hidden');
    $('quizTitle').textContent = list === 'corrected' ? 'تم تصحيحها / للمراجعة' : 'مراجعة الأخطاء';
    renderQuestion();
    window.scrollTo(0, 0);
  }

  function endReview() {
    review.active = false;
    $('quiz').classList.add('hidden');
    $('dashboard').classList.remove('hidden');
    refresh(true);
    window.scrollTo(0, 0);
  }

  function renderQuestion() {
    var q = review.questions[review.idx];
    review.answered = false;
    $('quizCounter').textContent = (review.idx + 1) + ' / ' + review.questions.length; var ofb = $('feedback'); if (ofb) { ofb.classList.add('hidden'); ofb.innerHTML = ''; } $('questionMeta').textContent = q.topic || ''; $('quizMsg').textContent = 'سؤال ' + (review.idx + 1) + ' من ' + review.questions.length +
      (q.topic ? ' • ' + q.topic : '');
    $('questionText').textContent = q.question_text || '';
    var fb = feedbackBox();
    fb.innerHTML = '';
    fb.className = '';
    var oldImgs = $('mistakesImages');
    if (oldImgs) oldImgs.remove();
    var urls = String(q.image_urls || '').split(/[\s,;]+/).filter(function (u) { return /^https?:\/\//.test(u); });
    if (urls.length) {
      var box = document.createElement('div');
      box.id = 'mistakesImages';
      urls.forEach(function (u) {
        var img = document.createElement('img');
        img.src = u; img.alt = '';
        img.style.maxWidth = '100%'; img.style.borderRadius = '10px'; img.style.margin = '8px 0';
        box.appendChild(img);
      });
      var qt = $('questionText');
      qt.parentNode.insertBefore(box, qt.nextSibling);
    }
    var box2 = $('options');
    box2.innerHTML = '';
    optionEntries(q).forEach(function (pair) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-btn';
      btn.dataset.letter = pair[0];
      btn.innerHTML = '<strong>' + esc(pair[0]) + '.</strong> ' + esc(pair[1]);
      btn.addEventListener('click', function () { answer(pair[0], btn); });
      box2.appendChild(btn);
    });
    var next = $('nextBtn');
    if (next) { next.classList.add('hidden'); next.textContent = 'التالي'; }
  }

  function moveQuestion(q, toCorrected) {
    data.current = data.current.filter(function (x) { return x.question_id !== q.question_id; });
    data.corrected = data.corrected.filter(function (x) { return x.question_id !== q.question_id; });
    (toCorrected ? data.corrected : data.current).push(q);
    render();
  }

  function answer(letter, btn) {
    if (review.answered) return;
    review.answered = true;
    var q = review.questions[review.idx];
    var buttons = Array.prototype.slice.call(document.querySelectorAll('#options .option-btn'));
    buttons.forEach(function (b) { b.disabled = true; });
    api('submitReviewAnswer', { question_id: q.question_id, selected_option: letter })
      .then(function (res) {
        buttons.forEach(function (b) {
          if (b.dataset.letter === res.correct_option) b.classList.add('correct');
          else if (b === btn) b.classList.add('wrong');
        });
        moveQuestion(q, !!res.is_correct);
        var note;
        if (res.is_correct && review.list === 'current') note = '✅ أحسنت! انتقل السؤال إلى قائمة «تم تصحيحها / للمراجعة» وتقدر تراجعه ثانيًا وقت ما تحب.';
        else if (res.is_correct) note = '✅ صح! السؤال باقي في قائمة «تم تصحيحها / للمراجعة».';
        else if (review.list === 'corrected') note = '❌ رجع السؤال إلى قائمة «أخطاء حالية» لحد ما تصححه.';
        else note = '❌ لسه غلط، السؤال باقي في قائمة «أخطاء حالية».';
        var fb = feedbackBox();
        fb.innerHTML =
          '<div class="mistakes-note' + (res.is_correct ? '' : ' bad') + '">' + esc(note) + '</div>' +
          (res.explanation ? '<p><strong>التفسير:</strong> ' + esc(res.explanation) + '</p>' : '');
        var next = $('nextBtn');
        if (next) {
          next.classList.remove('hidden');
          next.textContent = review.idx + 1 >= review.questions.length ? 'إنهاء المراجعة' : 'التالي';
        }
      })
      .catch(function () {
        review.answered = false;
        buttons.forEach(function (b) { b.disabled = false; });
        feedbackBox().innerHTML = '<div class="mistakes-note bad">حصلت مشكلة في الحفظ، حاول ثاني.</div>';
      });
  }

  document.addEventListener('DOMContentLoaded', function () {
    injectUi();
    render();
    refresh(false);
    var next = $('nextBtn');
    if (next) next.addEventListener('click', function (e) {
      if (!review.active) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (review.idx + 1 >= review.questions.length) endReview();
      else { review.idx++; renderQuestion(); }
    }, true);
    var back = $('backBtn');
    if (back) back.addEventListener('click', function (e) {
      if (!review.active) return;
      e.preventDefault(); e.stopImmediatePropagation();
      endReview();
    }, true);
    var save = $('saveExitBtn');
    if (save) save.addEventListener('click', function () { review.active = false; });
    var dashVisible = false; var ticks = 0;
    setInterval(function () {
      var name = studentName();
      var dash = $('dashboard');
      var visible = !!(dash && !dash.classList.contains('hidden'));
      if (name && name !== loadedFor) refresh(false);
      else if (!review.active && ((visible && !dashVisible) || (++ticks % 20 === 0))) refresh(true);
      dashVisible = visible;
      var hb = $('mistakesHeaderBtn');
      if (hb) hb.classList.toggle('hidden', !name);
    }, 1500);
  });
})();
