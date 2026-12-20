/**
 * CodingKida Desktop — same small extras as the mobile app:
 *  - ckCelebrate(size): confetti burst (lesson finished first time, exercise passed,
 *    quiz finished, final test passed, coding problem solved).
 *  - ckQuizDonePopup(correct, total, coins): "Quiz complete!" card for a moment.
 *  - ckCodoReportHtml(text, context): "⚑ Report answer" link under a Codo (AI) answer.
 */

var CK_CONFETTI_COLORS = ['#8B5CF6', '#EC4899', '#F59E0B', '#10B981', '#38BDF8', '#F43F5E', '#FACC15'];

function _ckReducedMotion() {
  try { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
}

function ckCelebrate(size) {
  if (_ckReducedMotion()) return;
  var count = size === 'big' ? 140 : 70;
  var layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:100000';
  for (var i = 0; i < count; i++) {
    var p = document.createElement('i');
    var w = 6 + Math.random() * 6;
    var drift = (Math.random() - 0.5) * 240;
    p.style.cssText = 'position:absolute;top:-16px;left:' + (Math.random() * 100) + '%;width:' + w + 'px;height:' + (w * (0.4 + Math.random() * 0.8)) + 'px;' +
      'background:' + CK_CONFETTI_COLORS[i % CK_CONFETTI_COLORS.length] + ';border-radius:' + (Math.random() < 0.3 ? '50%' : '2px') + ';opacity:.95';
    try {
      p.animate([
        { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
        { transform: 'translate(' + drift + 'px,' + (window.innerHeight + 40) + 'px) rotate(' + ((Math.random() - 0.5) * 1080) + 'deg)', opacity: 0.9 },
      ], { duration: 1800 + Math.random() * 1600, delay: Math.random() * 400, easing: 'cubic-bezier(.25,.6,.45,1)', fill: 'forwards' });
    } catch (e) {}
    layer.appendChild(p);
  }
  document.body.appendChild(layer);
  setTimeout(function () { layer.remove(); }, 4200);
}

/** "Quiz complete!" / "Perfect score!" card, shown for 2.5 s (tap to close). */
function ckQuizDonePopup(correct, total, coins) {
  var perfect = total > 0 && correct === total;
  var old = document.getElementById('ck-quiz-done');
  if (old) old.remove();
  var wrap = document.createElement('div');
  wrap.id = 'ck-quiz-done';
  wrap.className = 'ck-quiz-done';
  wrap.innerHTML =
    '<div class="ck-quiz-done-card">' +
      '<div class="ck-quiz-done-emoji">' + (perfect ? '🏆' : '🎉') + '</div>' +
      '<div class="ck-quiz-done-title">' + (perfect ? 'Perfect score!' : 'Quiz complete!') + '</div>' +
      '<div class="ck-quiz-done-score">You got ' + correct + '/' + total + ' correct</div>' +
      (coins > 0 ? '<div class="ck-quiz-done-coins">+' + coins + ' 🪙</div>' : '') +
    '</div>';
  wrap.onclick = function () { wrap.remove(); };
  document.body.appendChild(wrap);
  ckCelebrate(perfect ? 'big' : 'small');
  setTimeout(function () { if (wrap.parentNode) wrap.remove(); }, 2500);
}

// ── Report a Codo answer ──────────────────────────────────────────────────
// The answer text is kept in a map (not in the HTML) and looked up by id.
var _ckReportTexts = {};
var _ckReportSeq = 0;

function ckCodoReportHtml(text, context) {
  if (!text) return '';
  var id = 'ckr' + (++_ckReportSeq);
  _ckReportTexts[id] = { text: String(text), context: context || '' };
  return '<div class="ck-codo-report" id="' + id + '">' +
    '<button type="button" class="ck-codo-report-btn" onclick="ckCodoReportPick(\'' + id + '\')">⚑ Report answer</button></div>';
}

function ckCodoReportPick(id) {
  var box = document.getElementById(id);
  if (!box) return;
  box.innerHTML =
    '<span class="ck-codo-report-q">What is wrong?</span>' +
    '<button type="button" class="ck-codo-report-chip" onclick="ckCodoReportSend(\'' + id + '\',\'off_topic\')">Wrong answer</button>' +
    '<button type="button" class="ck-codo-report-chip ck-bad" onclick="ckCodoReportSend(\'' + id + '\',\'abusive\')">Harmful or inappropriate</button>' +
    '<button type="button" class="ck-codo-report-btn" onclick="ckCodoReportReset(\'' + id + '\')">Cancel</button>';
}

function ckCodoReportReset(id) {
  var box = document.getElementById(id);
  if (box) box.innerHTML = '<button type="button" class="ck-codo-report-btn" onclick="ckCodoReportPick(\'' + id + '\')">⚑ Report answer</button>';
}

async function ckCodoReportSend(id, reasonCode) {
  var box = document.getElementById(id);
  var item = _ckReportTexts[id];
  if (!box || !item) return;
  box.innerHTML = '<span class="ck-codo-report-q">Sending…</span>';
  var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  try {
    var body = { text: item.text, reasonCode: reasonCode };
    if (item.context) body.context = item.context;
    var res = await fetch(BASE_URL + '/api/codo/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body),
    });
    var data = {};
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error((data && data.message) || 'Please try again in a moment.');
    box.innerHTML = '<span class="ck-codo-report-q">✓ Reported · ' + _ckEsc((data && data.message) || 'Thanks! Our team will check this answer.') + '</span>';
  } catch (e) {
    ckCodoReportReset(id);
    var b = document.getElementById(id);
    if (b) b.insertAdjacentHTML('beforeend', '<span class="ck-codo-report-q"> Could not send: ' + _ckEsc(e.message || '') + '</span>');
  }
}

function _ckEsc(s) {
  return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}


/**
 * Pill tabs (same as the mobile app's My Report / Student Progress tabs).
 * Buttons:  <div class="ck-pill-tabs" data-tabgroup="G"><button class="ck-pill-tab" data-tab="K">
 * Panels:   any element with data-tabpanel="G" data-tab="K" (others in the group are hidden).
 */
function ckPillTab(group, key) {
  var bar = document.querySelector('.ck-pill-tabs[data-tabgroup="' + group + '"]');
  if (bar) {
    var btns = bar.querySelectorAll('.ck-pill-tab');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-tab') === key;
      btns[i].classList.toggle('active', on);
      btns[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
  }
  var panels = document.querySelectorAll('[data-tabpanel="' + group + '"]');
  for (var j = 0; j < panels.length; j++) {
    panels[j].style.display = panels[j].getAttribute('data-tab') === key ? '' : 'none';
  }
}