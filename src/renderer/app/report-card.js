// Weekly report as a picture (PNG) for parents — same as the website's My Report card
// (app/my/reportCard.ts). Drawn on a canvas; the student can preview it, save it
// (also copied to the clipboard) and open WhatsApp to send it.
(function () {
  var W = 1080, PAD = 64;
  var FONT = "'Nunito', 'Segoe UI', Arial, sans-serif";
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  function token() { return localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || ''; }
  function api(path) {
    return fetch(BASE_URL + path, { headers: { Authorization: 'Bearer ' + token() } })
      .then(function (r) { return r.json().catch(function () { return {}; }); });
  }
  function dayKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function fmtMins(m) { return m < 60 ? m + ' min' : (m % 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : Math.floor(m / 60) + 'h'); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function weekKeys() {
    var now = new Date();
    var back = now.getDay() === 0 ? 6 : now.getDay() - 1;
    var out = [];
    for (var i = 0; i < 7; i++) out.push(dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back + i)));
    return out;
  }
  function weekLabel() {
    var now = new Date();
    var back = now.getDay() === 0 ? 6 : now.getDay() - 1;
    var mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
    var sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    var f = function (d) { return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); };
    return f(mon) + ' – ' + f(sun);
  }
  function normalizeWhatsApp(raw) {
    if (!raw) return null;
    var d = String(raw).replace(/\D/g, '');
    if (d.indexOf('00') === 0) d = d.slice(2);
    if (d.length === 10) return '91' + d;
    if (d.length === 11 && d.charAt(0) === '0') return '91' + d.slice(1);
    if (d.length >= 11 && d.length <= 15) return d;
    return null;
  }

  // ── Gather everything the card needs ──────────────────────────
  async function gather() {
    var keys = weekKeys();
    var res = await Promise.all([
      api('/api/student/dashboard'),
      api('/api/student/activity?from=' + keys[0] + '&to=' + keys[6]),
      api('/api/coins'),
      api('/api/achievements'),
      api('/api/attendance'),
      api('/api/student')
    ]);
    var dash = res[0] || {}, act = res[1] || {}, coins = res[2] || {}, ach = res[3] || {}, att = res[4] || {}, stu = res[5] || {};
    var courses = dash.enrolledCourses || [];
    var student = stu.student || {};
    var cached = {};
    try { cached = JSON.parse(localStorage.getItem('ck_user') || sessionStorage.getItem('ck_user') || '{}'); } catch (e) {}
    var studentName = (student.studentName || student.name || cached.name || 'Student').trim();

    var byDate = {};
    (att.days || []).forEach(function (d) { byDate[d.date] = d; });
    var weekAct = act.days || [];

    var streakCounts = await Promise.all(courses.map(function (c) {
      return api('/api/weekly-streak?courseId=' + encodeURIComponent(c.id)).then(function (r) { return (r && r.completedCount) || 0; }).catch(function () { return 0; });
    }));
    var streak = streakCounts.reduce(function (a, b) { return a + b; }, 0);

    var lessons = 0, quizzes = 0, scoreSum = 0, coinsEarned = 0, badges = 0, weekMins = 0, weekDays = 0;
    var passed = {}, activeNames = [], daily = [];
    keys.forEach(function (k, i) {
      var a = weekAct.filter(function (x) { return x.date === k; })[0];
      var mins = (a && a.minutes) || (byDate[k] && byDate[k].minutes) || 0;
      weekMins += mins; if (mins > 0) weekDays++;
      if (mins > 0 || (a && ((a.lessons || []).length || (a.quizzes || []).length || (a.exercises || []).length))) activeNames.push(NAMES[i]);
      if (!a) return;
      lessons += (a.lessons || []).length;
      quizzes += (a.quizzes || []).length;
      (a.quizzes || []).forEach(function (q) { scoreSum += q.total ? (q.correct / q.total) * 100 : 0; });
      (a.exercises || []).forEach(function (e) { if (e.passed) passed[e.course + '|' + e.lesson + '|' + e.title] = 1; });
      var dayCoins = (a.coins || []).filter(function (c) { return c.type === 'EARNED'; }).reduce(function (s, c) { return s + Math.abs(c.coins); }, 0);
      coinsEarned += dayCoins;
      badges += (a.badges || []).length;
      var p = k.split('-').map(Number);
      var parts = [
        mins > 0 ? fmtMins(mins) : '',
        (a.lessons || []).length ? plural(a.lessons.length, 'lesson') : '',
        (a.quizzes || []).length ? plural(a.quizzes.length, 'quiz').replace('quizs', 'quizzes') : '',
        (a.exercises || []).length ? plural(a.exercises.length, 'exercise') : '',
        dayCoins ? '+' + dayCoins + ' coins' : ''
      ].filter(Boolean);
      if (parts.length) daily.push('• ' + NAMES[i] + ' ' + p[2] + ' ' + MONTHS[p[1] - 1].slice(0, 3) + ' — ' + parts.join(' · '));
    });

    // Motivation: this week vs last week vs best week in the last 30 days.
    var now = new Date();
    var off = now.getDay() === 0 ? 6 : now.getDay() - 1;
    var last30 = [];
    for (var i = 0; i < 30; i++) {
      var dk = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (29 - i)));
      last30.push(((byDate[dk] && byDate[dk].minutes) || 0) > 0);
    }
    var cnt = function (arr) { return arr.filter(Boolean).length; };
    var thisW = cnt(last30.slice(-(off + 1)));
    var lastW = cnt(last30.slice(-(off + 8), -(off + 1)));
    var best = 0; for (var j = 0; j < 30; j += 7) best = Math.max(best, cnt(last30.slice(j, j + 7)));
    var title = 'Ready for this week’s mission?', text = 'Start a coding session and keep your journey moving!';
    if (thisW > 0 && thisW <= 2) { title = 'You’re getting started!'; text = 'You\'ve coded ' + thisW + ' day' + (thisW > 1 ? 's' : '') + ' this week. Keep the momentum going!'; }
    else if (thisW >= 3 && thisW <= 4) { title = 'You’re on a roll!'; text = thisW + ' coding days this week! You\'re crushing it!'; }
    else if (thisW >= 5) { title = 'Coding superstar!'; text = thisW + ' days of coding this week — incredible consistency!'; }
    if (thisW > 0 && thisW > lastW && thisW >= best) { title = 'NEW RECORD!'; text = 'You just had your strongest learning week! ' + thisW + ' days of pure coding! 🚀'; }

    return {
      studentName: studentName, weekLabel: weekLabel(),
      learningTime: weekMins ? fmtMins(weekMins) : '0 min',
      activeDays: weekDays, lessons: lessons, quizzes: quizzes, avgScore: quizzes ? Math.round(scoreSum / quizzes) : 0,
      solved: Object.keys(passed).length, coinsWeek: coinsEarned, badgesWeek: badges, weeklyChallenges: streak,
      coinBalance: coins.totalCoins || 0,
      lessonsTotal: courses.reduce(function (s, c) { return s + (c.completedLessons || 0); }, 0),
      achievementsTotal: (ach.achievements || []).length,
      daily: daily,
      courses: courses.map(function (c) { return { title: c.title, pct: Math.round(c.progressPercent || 0), done: c.completedLessons || 0, total: c.totalLessons || 0 }; }),
      motivation: title + ' ' + text,
      parentNum: normalizeWhatsApp(student.parentContact)
    };
  }

  // ── Canvas drawing (same layout as the website) ───────────────
  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function fit(c, text, max) {
    if (c.measureText(text).width <= max) return text;
    var t = text;
    while (t.length > 1 && c.measureText(t + '…').width > max) t = t.slice(0, -1);
    return t + '…';
  }

  function draw(d) {
    var daily = d.daily.slice(0, 7);
    var courses = d.courses.slice(0, 5);
    var H = 340 + (2 * 166 + 24 + 34) + 160 +
      (daily.length ? 70 + daily.length * 52 + 70 : 0) +
      (courses.length ? 70 + courses.length * 86 + 24 : 0) + 120 + 90;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var c = cv.getContext('2d');

    c.fillStyle = '#F7F5FF'; c.fillRect(0, 0, W, H);
    var g = c.createLinearGradient(0, 0, W, 300);
    g.addColorStop(0, '#5B21B6'); g.addColorStop(0.55, '#7C3AED'); g.addColorStop(1, '#DB2777');
    c.fillStyle = g; c.fillRect(0, 0, W, 300);
    c.fillStyle = 'rgba(255,255,255,0.10)';
    c.beginPath(); c.arc(W - 90, 40, 170, 0, Math.PI * 2); c.fill();

    c.fillStyle = '#FDE68A'; c.font = '800 30px ' + FONT;
    c.fillText('📊  WEEKLY LEARNING REPORT', PAD, 88);
    c.fillStyle = '#FFFFFF'; c.font = '900 64px ' + FONT;
    c.fillText(fit(c, d.studentName, W - PAD * 2), PAD, 172);
    c.font = '700 32px ' + FONT; c.fillStyle = 'rgba(255,255,255,0.88)';
    c.fillText('🗓  ' + d.weekLabel, PAD, 230);
    c.font = '800 28px ' + FONT; c.fillStyle = 'rgba(255,255,255,0.95)';
    c.textAlign = 'right'; c.fillText('CodingKida', W - PAD, 230); c.textAlign = 'left';

    var y = 340, gap = 24, tw = (W - PAD * 2 - gap * 2) / 3, th = 166;
    var tiles = [
      { e: '⏱', v: d.learningTime, l: 'Learning time', col: '#7C3AED' },
      { e: '📅', v: d.activeDays + ' / 7', l: 'Active days', col: '#DB2777' },
      { e: '✅', v: String(d.lessons), l: 'Lessons done', col: '#16A34A' },
      { e: '📝', v: d.quizzes ? d.quizzes + ' · ' + d.avgScore + '%' : '0', l: 'Quizzes · avg', col: '#2563EB' },
      { e: '💻', v: String(d.solved), l: 'Exercises solved', col: '#0891B2' },
      { e: '🪙', v: '+' + d.coinsWeek, l: 'Coins earned', col: '#D97706' }
    ];
    tiles.forEach(function (t, i) {
      var x = PAD + (i % 3) * (tw + gap);
      var ty = y + Math.floor(i / 3) * (th + gap);
      c.fillStyle = '#FFFFFF'; roundRect(c, x, ty, tw, th, 26); c.fill();
      c.fillStyle = t.col; roundRect(c, x, ty, 10, th, 5); c.fill();
      c.font = '400 38px ' + FONT; c.fillText(t.e, x + 30, ty + 56);
      c.fillStyle = '#1E1B4B'; c.font = '900 46px ' + FONT; c.fillText(fit(c, t.v, tw - 60), x + 30, ty + 112);
      c.fillStyle = '#6B7280'; c.font = '700 25px ' + FONT; c.fillText(t.l, x + 30, ty + 146);
    });
    y += 2 * th + gap + 34;

    c.fillStyle = '#EDE9FE'; roundRect(c, PAD, y, W - PAD * 2, 120, 26); c.fill();
    var overall = [
      '🏅 ' + d.badgesWeek + ' badge' + (d.badgesWeek === 1 ? '' : 's') + ' this week',
      '🔥 ' + d.weeklyChallenges + ' challenges (total)',
      '🪙 ' + d.coinBalance + ' coins balance'
    ];
    c.fillStyle = '#4C1D95'; c.font = '800 27px ' + FONT;
    var ow = (W - PAD * 2) / 3;
    overall.forEach(function (t, i) { c.textAlign = 'center'; c.fillText(fit(c, t, ow - 20), PAD + ow * i + ow / 2, y + 72); });
    c.textAlign = 'left';
    y += 120 + 40;

    var section = function (title) {
      c.fillStyle = '#1E1B4B'; c.font = '900 36px ' + FONT; c.fillText(title, PAD, y + 40); y += 70;
    };

    if (daily.length) {
      section('🗓  Day by day');
      c.fillStyle = '#FFFFFF'; roundRect(c, PAD, y, W - PAD * 2, daily.length * 52 + 30, 24); c.fill();
      c.font = '700 28px ' + FONT;
      daily.forEach(function (line, i) {
        var clean = line.replace(/^•\s*/, '');
        var parts = clean.split(' — ');
        var ly = y + 52 + i * 52;
        c.fillStyle = '#7C3AED'; c.fillText(parts[0] || '', PAD + 28, ly);
        c.fillStyle = '#374151'; c.font = '600 27px ' + FONT;
        c.fillText(fit(c, parts[1] || '', W - PAD * 2 - 260), PAD + 230, ly);
        c.font = '700 28px ' + FONT;
      });
      y += daily.length * 52 + 30 + 40;
    }

    if (courses.length) {
      section('📚  Course progress');
      courses.forEach(function (co) {
        c.fillStyle = '#1E1B4B'; c.font = '800 29px ' + FONT;
        c.fillText(fit(c, co.title, W - PAD * 2 - 260), PAD, y + 30);
        c.textAlign = 'right'; c.fillStyle = '#6B7280'; c.font = '700 25px ' + FONT;
        c.fillText(co.done + '/' + co.total + ' lessons · ' + co.pct + '%', W - PAD, y + 30);
        c.textAlign = 'left';
        c.fillStyle = '#E5E1F8'; roundRect(c, PAD, y + 46, W - PAD * 2, 18, 9); c.fill();
        var bg = c.createLinearGradient(PAD, 0, W - PAD, 0);
        bg.addColorStop(0, '#7C3AED'); bg.addColorStop(1, '#EC4899');
        c.fillStyle = bg;
        roundRect(c, PAD, y + 46, Math.max(18, ((W - PAD * 2) * Math.min(100, co.pct)) / 100), 18, 9); c.fill();
        y += 86;
      });
      y += 24;
    }

    c.fillStyle = '#FFF7E6'; roundRect(c, PAD, y, W - PAD * 2, 120, 26); c.fill();
    c.fillStyle = '#92400E'; c.font = '800 27px ' + FONT;
    c.fillText(fit(c, '💬 ' + d.motivation, W - PAD * 2 - 56), PAD + 28, y + 52);
    c.font = '600 24px ' + FONT; c.fillStyle = '#B45309';
    c.fillText('Lessons completed so far: ' + d.lessonsTotal + ' · Achievements: ' + d.achievementsTotal, PAD + 28, y + 92);
    c.fillStyle = '#9CA3AF'; c.font = '700 22px ' + FONT; c.textAlign = 'center';
    c.fillText('Team CodingKida · www.codingkida.com', W / 2, H - 34);
    c.textAlign = 'left';

    return new Promise(function (resolve, reject) {
      cv.toBlob(function (b) { b ? resolve(b) : reject(new Error('Could not create the image.')); }, 'image/png');
    });
  }

  // ── UI wiring ─────────────────────────────────────────────────
  var _busy = false;
  function setMsg(t) { var el = document.getElementById('pr-card-msg'); if (el) el.textContent = t || ''; }
  function setBusy(b, label) {
    _busy = b;
    var btn = document.getElementById('pr-card-send');
    if (btn) { btn.disabled = b; btn.textContent = b ? '⏳ Making the report card…' : '🖼️ Send report card on WhatsApp'; }
    var pv = document.getElementById('pr-card-preview');
    if (pv) pv.disabled = b;
  }

  async function make() {
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) {}
    var data = await gather();
    var blob = await draw(data);
    return { data: data, blob: blob };
  }

  function showPreview(blob, onSend) {
    var old = document.getElementById('pr-card-modal'); if (old) old.remove();
    var url = URL.createObjectURL(blob);
    var ov = document.createElement('div');
    ov.id = 'pr-card-modal';
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,0.8);display:flex;align-items:center;justify-content:center;padding:16px;';
    ov.innerHTML = '<div style="max-height:92vh;width:100%;max-width:440px;overflow-y:auto;background:#16162a;border-radius:16px;padding:12px;">' +
      '<img src="' + url + '" alt="Weekly report card" style="width:100%;border-radius:12px;display:block;">' +
      '<div style="display:flex;gap:8px;margin-top:12px;"><button id="pr-card-m-send" style="flex:1;border:none;border-radius:12px;background:#25D366;color:#fff;font-weight:900;font-size:0.85rem;padding:10px;cursor:pointer;">Send on WhatsApp</button>' +
      '<button id="pr-card-m-close" style="border:none;border-radius:12px;background:rgba(255,255,255,0.1);color:#fff;font-weight:700;font-size:0.85rem;padding:10px 16px;cursor:pointer;">Close</button></div></div>';
    document.body.appendChild(ov);
    var close = function () { ov.remove(); URL.revokeObjectURL(url); };
    ov.onclick = function (e) { if (e.target === ov) close(); };
    document.getElementById('pr-card-m-close').onclick = close;
    document.getElementById('pr-card-m-send').onclick = function () { close(); onSend(); };
  }

  window.ckReportCardPreview = async function () {
    if (_busy) return;
    setBusy(true); setMsg('');
    try {
      var r = await make();
      setBusy(false);
      showPreview(r.blob, window.ckReportCardSend);
    } catch (e) { setBusy(false); setMsg('Could not create the picture.'); }
  };

  window.ckReportCardSend = async function () {
    if (_busy) return;
    setBusy(true); setMsg('');
    try {
      var r = await make();
      var name = 'CodingKida-report-' + r.data.studentName.replace(/\s+/g, '-') + '.png';
      // Copy the picture so it can be pasted straight into WhatsApp.
      var copied = false;
      try {
        if (navigator.clipboard && window.ClipboardItem) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': r.blob })]);
          copied = true;
        }
      } catch (e) {}
      // Also save it as a file.
      var a = document.createElement('a');
      a.href = URL.createObjectURL(r.blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      var caption = '📊 Weekly Learning Report · ' + r.data.studentName + ' · ' + r.data.weekLabel + '\n— Team CodingKida';
      var url = 'https://wa.me/' + (r.data.parentNum || '') + '?text=' + encodeURIComponent(caption + '\n(Report picture attached 📎)');
      if (window.electron && window.electron.ipcRenderer) window.electron.ipcRenderer.invoke('open-external', url);
      else window.open(url, '_blank');
      setMsg(copied ? 'Picture saved and copied — paste it in WhatsApp (Ctrl+V).' : 'Picture saved — attach it in WhatsApp with 📎.');
    } catch (e) { setMsg('Could not share the picture. Try again.'); }
    setBusy(false);
  };
})();
