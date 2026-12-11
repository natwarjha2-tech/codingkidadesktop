// Classroom extras — same as the website classroom:
//   • My Certificates page      (GET /api/certificates)
//   • Homework page             (GET /api/student/progress + /api/homework?lessonId=)
//   • Lesson "🏠 Homework" tab  (GET /api/homework?lessonId=)
//   • Lesson 🏆 leaderboard     (GET /api/leaderboard/lesson?lessonId=&type=quiz|exercise)
(function () {
  function token() { return localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || ''; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function api(path) {
    return fetch(BASE_URL + path, { headers: { Authorization: 'Bearer ' + token() } })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) throw new Error((d && (d.error || d.message)) || 'Request failed');
          return d;
        });
      });
  }
  function fmtDate(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  var DIFF = { easy: '#22c55e', medium: '#f59e0b', hard: '#ef4444' };
  function pageEmpty(icon, title, text) {
    return '<div style="text-align:center;padding:60px 20px;border:1px solid rgba(255,255,255,0.1);background:rgba(22,22,38,0.75);border-radius:20px;">' +
      '<div style="font-size:3rem;">' + icon + '</div><div style="margin-top:8px;font-size:1.1rem;font-weight:800;color:#f8fafc;">' + esc(title) + '</div>' +
      '<div style="margin-top:4px;font-size:0.85rem;color:#94a3b8;max-width:420px;margin-left:auto;margin-right:auto;">' + esc(text) + '</div></div>';
  }

  // ── My Certificates page ───────────────────────────────────────
  window.loadCertificatesPage = function () {
    var root = document.getElementById('certificates-root');
    if (!root) return;
    root.innerHTML = '<div style="padding:60px;text-align:center;color:#94a3b8;">Loading…</div>';
    api('/api/certificates').then(function (d) {
      var list = d.certificates || [];
      if (!list.length) {
        root.innerHTML = pageEmpty('📜', 'No certificates yet', 'Finish all lessons of a course, then pass its Final Test to get your certificate.') +
          '<div style="text-align:center;margin-top:16px;"><button onclick="navigate(\'courses\')" style="border:none;border-radius:12px;background:#7c3aed;color:#fff;font-weight:700;font-size:0.85rem;padding:10px 20px;cursor:pointer;">Go to my courses</button></div>';
        return;
      }
      var h = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">';
      list.forEach(function (c, i) {
        h += '<div style="border:1px solid rgba(251,191,36,0.25);background:linear-gradient(135deg,rgba(251,191,36,0.1),rgba(139,92,246,0.05));border-radius:16px;padding:20px;">' +
          '<div style="font-size:2rem;">🎓</div>' +
          '<div style="margin-top:4px;font-weight:800;color:#f8fafc;">' + esc(c.courseTitle) + '</div>' +
          '<div style="font-size:0.85rem;color:#94a3b8;">' + (c.studentName ? esc(c.studentName) + ' · ' : '') + 'Score ' + esc(c.percent) + '% · ' + esc(c.issuedAt ? fmtDate(c.issuedAt) : '') + '</div>' +
          '<div style="margin-top:4px;font-family:monospace;font-size:0.72rem;color:#64748b;">ID: ' + esc(c.code) + '</div>' +
          '<button data-i="' + i + '" class="ck-cert-view" style="margin-top:12px;border:none;border-radius:12px;background:linear-gradient(90deg,#7c3aed,#ec4899);color:#fff;font-weight:700;font-size:0.85rem;padding:9px 16px;cursor:pointer;">📜 View Certificate</button></div>';
      });
      h += '</div>';
      root.innerHTML = h;
      Array.prototype.forEach.call(root.querySelectorAll('.ck-cert-view'), function (b) {
        b.onclick = function () {
          var c = list[Number(b.getAttribute('data-i'))];
          if (typeof window.viewCertificate === 'function') window.viewCertificate(c.code, { courseTitle: c.courseTitle, percent: c.percent });
        };
      });
    }).catch(function () {
      root.innerHTML = pageEmpty('📜', 'No certificates yet', 'Finish all lessons of a course, then pass its Final Test to get your certificate.');
    });
  };

  // ── Lesson 🏆 leaderboard (Quiz / Coding) ──────────────────────
  var AVATAR = ['#8b5cf6', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#6366f1'];
  function avatar(name, size) {
    var n = String(name || '?'), sum = 0;
    for (var i = 0; i < n.length; i++) sum += n.charCodeAt(i);
    return '<span style="display:inline-flex;align-items:center;justify-content:center;width:' + size + 'px;height:' + size + 'px;border-radius:50%;background:' + AVATAR[sum % AVATAR.length] + ';color:#fff;font-weight:800;font-size:' + Math.round(size * 0.42) + 'px;flex-shrink:0;">' + esc(n.trim().charAt(0).toUpperCase()) + '</span>';
  }
  function boardHtml(b) {
    if (!b) return '<div style="padding:40px;text-align:center;color:#94a3b8;">⏳ Loading…</div>';
    var list = b.leaderboard || [];
    if (!list.length) return '<div style="padding:40px;text-align:center;"><div style="font-size:3rem;">🏁</div><div style="font-weight:800;color:#f8fafc;margin-top:8px;">No one is on the board yet</div><div style="font-size:0.85rem;color:#94a3b8;">Finish a quiz and be the first champion!</div></div>';
    var top = [2, 1, 3].map(function (r) { return list.filter(function (e) { return e.rank === r; })[0]; });
    var crown = { 1: '👑', 2: '🥈', 3: '🥉' };
    var h = '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;align-items:end;margin-bottom:16px;padding:16px 8px 0;border-radius:16px;background:linear-gradient(180deg,rgba(124,58,237,0.2),transparent);">';
    top.forEach(function (e) {
      if (!e) { h += '<div></div>'; return; }
      h += '<div style="text-align:center;"><div style="font-size:1.2rem;">' + crown[e.rank] + '</div>' + avatar(e.name, e.rank === 1 ? 56 : 44) +
        '<div style="margin-top:6px;font-size:0.75rem;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:' + (e.isCurrentUser ? '#ddd6fe' : '#f8fafc') + ';">' + (e.isCurrentUser ? 'You 🎉' : esc(e.name)) + '</div>' +
        '<div style="font-size:0.85rem;font-weight:900;color:#fcd34d;">' + esc(e.score) + '%</div>' +
        '<div style="height:' + (e.rank === 1 ? 70 : e.rank === 2 ? 48 : 36) + 'px;margin-top:6px;border-radius:10px 10px 0 0;background:rgba(251,191,36,0.15);"></div></div>';
    });
    h += '</div>';
    var me = b.currentUserRank;
    if (me) {
      var beat = me.totalStudents > 1 ? Math.round(((me.totalStudents - me.rank) / (me.totalStudents - 1)) * 100) : 100;
      h += '<div style="margin-bottom:12px;border:1px solid rgba(167,139,250,0.4);background:rgba(108,71,255,0.12);border-radius:14px;padding:12px;text-align:center;font-size:0.85rem;font-weight:700;color:#ddd6fe;">You are #' + esc(me.rank) + ' of ' + esc(me.totalStudents) + ' · ahead of ' + beat + '% of students</div>';
    }
    list.filter(function (e) { return e.rank > 3; }).forEach(function (e) {
      h += '<div style="display:flex;align-items:center;gap:12px;border-radius:12px;padding:10px 12px;margin-bottom:6px;border:1px solid ' + (e.isCurrentUser ? 'rgba(167,139,250,0.6);background:rgba(108,71,255,0.12)' : 'rgba(255,255,255,0.06);background:rgba(255,255,255,0.04)') + ';">' +
        '<span style="width:32px;font-weight:800;color:#94a3b8;">#' + esc(e.rank) + '</span>' + avatar(e.name, 32) +
        '<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:0.85rem;font-weight:600;color:#f8fafc;">' + esc(e.name) + (e.isCurrentUser ? ' (You)' : '') + '</span>' +
        '<span style="font-weight:900;color:#fcd34d;">' + esc(e.score) + '%</span></div>';
    });
    return h;
  }

  var _lbType = 'quiz';
  window.ckOpenLessonLeaderboard = function () {
    if (!_currentLessonForTabs || !_currentLessonForTabs.lessonId) return;
    var lessonId = _currentLessonForTabs.lessonId;
    var ov = document.getElementById('ck-lesson-lb');
    if (ov) ov.remove();
    ov = document.createElement('div');
    ov.id = 'ck-lesson-lb';
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,0.7);display:flex;align-items:center;justify-content:center;padding:20px;';
    ov.innerHTML = '<div style="width:100%;max-width:520px;max-height:85vh;overflow:auto;background:#161626;border:1px solid rgba(255,255,255,0.12);border-radius:20px;padding:20px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;"><h3 style="margin:0;font-size:1.1rem;font-weight:800;color:#f8fafc;">🏆 Lesson Leaderboard</h3>' +
      '<button id="ck-lb-close" style="background:rgba(255,255,255,0.08);border:none;color:#fff;border-radius:50%;width:30px;height:30px;cursor:pointer;">✕</button></div>' +
      '<div style="display:flex;gap:8px;margin-bottom:14px;"><button data-t="quiz" class="ck-lb-tab"></button><button data-t="exercise" class="ck-lb-tab"></button></div>' +
      '<div id="ck-lb-body"></div></div>';
    document.body.appendChild(ov);
    ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
    document.getElementById('ck-lb-close').onclick = function () { ov.remove(); };
    var tabs = ov.querySelectorAll('.ck-lb-tab');
    function paintTabs() {
      Array.prototype.forEach.call(tabs, function (b) {
        var on = b.getAttribute('data-t') === _lbType;
        b.textContent = b.getAttribute('data-t') === 'quiz' ? '📝 Quiz' : '💻 Coding';
        b.style.cssText = 'flex:1;border-radius:999px;padding:8px 16px;font-size:0.85rem;font-weight:700;cursor:pointer;border:1px solid ' + (on ? '#fcd34d;background:linear-gradient(90deg,#fbbf24,#f97316);color:#431407;' : 'rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);color:rgba(255,255,255,0.6);');
      });
    }
    function load() {
      paintTabs();
      var body = document.getElementById('ck-lb-body');
      body.innerHTML = boardHtml(null);
      api('/api/leaderboard/lesson?lessonId=' + encodeURIComponent(lessonId) + '&type=' + _lbType)
        .catch(function () { return { leaderboard: [], currentUserRank: null, totalStudents: 0 }; })
        .then(function (b) { var el = document.getElementById('ck-lb-body'); if (el) el.innerHTML = boardHtml(b); });
    }
    Array.prototype.forEach.call(tabs, function (b) { b.onclick = function () { _lbType = b.getAttribute('data-t'); load(); }; });
    load();
  };
})();
