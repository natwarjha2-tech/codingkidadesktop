// Weekly Challenge — same as the website classroom (/my/weekly).
// APIs: GET /api/weekly-coding, POST /api/weekly-coding/submit, GET /api/weekly-coding/leaderboard
(function () {
  var JUDGE0 = { c: 50, cpp: 54, java: 62, python: 71, javascript: 63 };
  var LANG_LABEL = { c: 'C', cpp: 'C++', java: 'Java', python: 'Python' };
  var MONACO_LANG = { c: 'c', cpp: 'cpp', java: 'java', python: 'python', javascript: 'javascript' };
  var DIFF_COLOR = { easy: '#22c55e', medium: '#f59e0b', hard: '#ef4444' };
  var STARTERS = {
    java: 'import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // write your code here\n    }\n}\n',
    python: '# write your code here\n',
    c: '#include <stdio.h>\n\nint main() {\n    // write your code here\n    return 0;\n}\n',
    cpp: '#include <iostream>\nusing namespace std;\n\nint main() {\n    // write your code here\n    return 0;\n}\n',
    javascript: '// write your code here\n'
  };

  var _info = null;
  var _editor = null;
  var _busy = false;

  function token() { return localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || ''; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtDay(iso) {
    var d = new Date(iso + 'T00:00:00');
    return isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }
  function api(path, opts) {
    opts = opts || {};
    var headers = { Authorization: 'Bearer ' + token() };
    if (opts.body) headers['Content-Type'] = 'application/json';
    return fetch(BASE_URL + path, { method: opts.method || 'GET', headers: headers, body: opts.body })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) throw new Error((d && (d.error || d.message)) || 'Request failed');
          return d;
        });
      });
  }

  // ── Dashboard tile ─────────────────────────────────────────────
  window.ckLoadWeeklyTile = function () {
    if (!token()) return;
    api('/api/weekly-coding').then(function (d) {
      _info = d;
      var done = document.getElementById('stat-weekly-done');
      var icon = document.getElementById('stat-weekly-icon');
      var sub = document.getElementById('stat-weekly-sub');
      var cta = document.getElementById('stat-weekly-cta');
      if (done) done.textContent = d.completed ? '1' : '0';
      if (icon) icon.innerHTML = '<span style="font-size:26px;line-height:1;">' + (d.completed && d.medal ? esc(d.medal.icon) : '🔥') + '</span>';
      if (sub) {
        sub.textContent = d.completed
          ? ((d.medal ? d.medal.label : 'Solved') + ' · +' + (d.coinsEarned || 0) + ' coins')
          : (d.exercise ? d.exercise.title : 'New challenge every Monday');
      }
      if (cta) cta.innerHTML = (d.completed ? 'See this week’s solvers' : 'Start coding') + ' <i class="fas fa-arrow-right" style="font-size:0.6rem;"></i>';
    }).catch(function () {
      var sub = document.getElementById('stat-weekly-sub');
      if (sub && sub.textContent === 'Loading…') sub.textContent = 'New challenge every Monday';
    });
  };

  // ── Page ───────────────────────────────────────────────────────
  function root() { return document.getElementById('weekly-root'); }

  window.loadWeeklyPage = function () {
    var el = root();
    if (!el) return;
    if (_editor) { try { _editor.dispose(); } catch (e) {} _editor = null; }
    el.innerHTML = '<div style="padding:56px 0;text-align:center;color:#94a3b8;">⏳ Loading this week’s challenge...</div>';
    api('/api/weekly-coding').then(function (d) {
      _info = d;
      renderPage(d);
      loadBoard();
      window.ckLoadWeeklyTile();
    }).catch(function (e) {
      el.innerHTML = '<div style="padding:60px;text-align:center;color:#94a3b8;">' + esc(e.message || 'Couldn’t load this week’s challenge.') +
        ' <a href="#" style="color:#c4b5fd;font-weight:700;" onclick="loadWeeklyPage();return false;">Retry</a></div>';
    });
  };

  function renderPage(d) {
    var el = root();
    var ex = d.exercise;
    if (!ex) {
      el.innerHTML = '<div style="padding:56px 0;text-align:center;color:#94a3b8;background:rgba(22,22,38,0.75);border:1px solid rgba(255,255,255,0.1);border-radius:16px;">No challenge this week yet. Check back soon!</div>';
      return;
    }
    var lang = String(ex.language || 'java').toLowerCase();
    var diff = String(ex.difficulty || 'medium').toLowerCase();
    var dc = DIFF_COLOR[diff] || '#f59e0b';
    var rw = d.rewards || {};
    var h = '';
    h += '<div style="display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:20px;align-items:start;">';
    h += '<div>';
    h += '<section style="border:1px solid rgba(108,71,255,0.3);background:rgba(108,71,255,0.1);border-radius:18px;padding:20px;margin-bottom:20px;">';
    h += '<div style="font-size:0.75rem;font-weight:700;color:#94a3b8;margin-bottom:6px;">📅 ' + esc(fmtDay(d.week.start)) + ' – ' + esc(fmtDay(d.week.end)) + '</div>';
    h += '<h2 style="margin:0 0 10px;font-size:1.25rem;line-height:1.75rem;font-weight:800;color:#f1f5f9;">' + esc(ex.title) + '</h2>';
    h += '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;font-size:11.5px;font-weight:700;">';
    if (ex.language) h += '<span style="border:1px solid rgba(196,181,253,0.4);color:#c4b5fd;border-radius:10px;padding:2px 10px;">' + esc(LANG_LABEL[lang] || ex.language) + '</span>';
    h += '<span style="border:1px solid ' + dc + '66;color:' + dc + ';border-radius:10px;padding:2px 10px;text-transform:capitalize;">' + esc(diff) + '</span>';
    h += '<span style="border:1px solid rgba(251,191,36,0.5);color:#fbbf24;border-radius:10px;padding:2px 10px;">🪙 up to ' + esc(d.reward) + ' coins · +' + esc(d.xp != null ? d.xp : 50) + ' XP</span>';
    h += '</div>';
    h += '<p style="margin:0;white-space:pre-line;font-size:13.5px;line-height:1.25rem;color:#e2e8f0;">' + esc(ex.description) + '</p>';
    if (ex.inputFormat || ex.outputFormat || ex.constraints) {
      h += '<div style="margin-top:12px;font-size:12.5px;color:#cbd5e1;line-height:1.5;">';
      if (ex.inputFormat) h += '<div><b style="color:#e2e8f0;">Input:</b> ' + esc(ex.inputFormat) + '</div>';
      if (ex.outputFormat) h += '<div><b style="color:#e2e8f0;">Output:</b> ' + esc(ex.outputFormat) + '</div>';
      if (ex.constraints) h += '<div><b style="color:#e2e8f0;">Constraints:</b> ' + esc(ex.constraints) + '</div>';
      h += '</div>';
    }
    if (ex.samples && ex.samples.length) {
      h += '<div style="margin-top:12px;display:grid;grid-template-columns:1fr 1fr;gap:8px;">';
      ex.samples.slice(0, 2).forEach(function (s, i) {
        h += '<div style="background:rgba(0,0,0,0.3);border-radius:12px;padding:12px;font-family:monospace;font-size:0.75rem;">' +
          '<div style="font-family:inherit;font-weight:700;color:#94a3b8;margin-bottom:4px;">Example ' + (i + 1) + '</div>' +
          '<div style="color:#94a3b8;">Input</div><pre style="margin:0;white-space:pre-wrap;color:#ede9fe;">' + esc(s.input || '(none)') + '</pre>' +
          '<div style="color:#94a3b8;margin-top:4px;">Output</div><pre style="margin:0;white-space:pre-wrap;color:#a7f3d0;">' + esc(s.expectedOutput) + '</pre></div>';
      });
      h += '</div>';
    }
    if (d.completed) {
      h += '<div style="margin-top:16px;background:rgba(34,197,94,0.12);border-radius:12px;padding:12px;">' +
        '<div style="font-size:0.85rem;font-weight:700;color:#4ade80;">' + (d.medal ? esc(d.medal.icon + ' ' + d.medal.label) : '✅ Solved') +
        ' this week! You earned ' + esc(d.coinsEarned || 0) + ' coins and ' + esc(d.xp != null ? d.xp : 50) + ' XP.</div>' +
        '<a href="#" id="weekly-open-code" style="display:inline-block;margin-top:4px;font-size:0.82rem;font-weight:700;color:#a78bfa;text-decoration:none;">Open the code again →</a></div>';
    } else {
      h += '<button id="weekly-start" style="margin-top:16px;width:100%;border:none;border-radius:14px;background:#6C47FF;color:#fff;font-size:0.95rem;font-weight:800;padding:14px;cursor:pointer;">Start coding ▶</button>';
    }
    h += '<div style="margin-top:16px;font-size:12.5px;color:#cbd5e1;line-height:1.5;">' +
      '<div style="font-weight:700;color:#e2e8f0;">Pass every test case to win coins:</div>' +
      '<div>🥇 1st to solve · ' + esc(rw.champion != null ? rw.champion : 15) + ' coins</div>' +
      '<div>🥈 2nd–3rd to solve · ' + esc(rw.finalist != null ? rw.finalist : 10) + ' coins</div>' +
      '<div>🪙 Everyone else who solves it · ' + esc(rw.solver != null ? rw.solver : 5) + ' coins</div>' +
      '<div style="padding-top:8px;text-align:center;font-size:11.5px;color:#64748b;">A new challenge comes every Monday.</div></div>';
    h += '</section>';
    h += '<section id="weekly-editor-wrap" style="display:none;overflow:hidden;border:1px solid rgba(255,255,255,0.1);background:#000;border-radius:16px;">' +
      '<div style="display:flex;justify-content:space-between;padding:8px 16px;border-bottom:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);font-size:0.75rem;font-weight:700;color:#cbd5e1;">' +
      '<span>💻 ' + esc(LANG_LABEL[lang] || lang) + ' · Main</span><span style="color:#64748b;">Your code is saved on this device</span></div>' +
      '<div id="weekly-editor" style="height:420px;"></div>' +
      '<div style="display:flex;align-items:center;gap:12px;padding:12px 16px;border-top:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);">' +
      '<button id="weekly-submit" style="border:none;border-radius:12px;background:linear-gradient(90deg,#10b981,#14b8a6);color:#fff;font-weight:800;font-size:0.85rem;padding:10px 24px;cursor:pointer;">Submit ✓</button>' +
      '<span id="weekly-submit-err" style="color:#f87171;font-size:0.82rem;font-weight:600;"></span></div>' +
      '<div id="weekly-result"></div></section>';
    h += '</div>';
    h += '<section style="border:1px solid rgba(255,255,255,0.1);background:rgba(22,22,38,0.75);border-radius:16px;padding:16px;">' +
      '<h3 style="margin:0 0 10px;font-size:1rem;font-weight:800;color:#f8fafc;">🏆 This week\'s solvers</h3>' +
      '<div id="weekly-board" style="color:#94a3b8;font-size:0.85rem;text-align:center;padding:24px 0;">Loading…</div></section>';
    h += '</div>';
    el.innerHTML = h;

    var start = document.getElementById('weekly-start');
    if (start) start.onclick = function () { openEditor(); start.style.display = 'none'; };
    var again = document.getElementById('weekly-open-code');
    if (again) again.onclick = function (e) { e.preventDefault(); openEditor(); again.style.display = 'none'; };
    var sub = document.getElementById('weekly-submit');
    if (sub) sub.onclick = submit;
  }

  function storeKey() { return 'ck_weekly_code_' + _info.week.key + '_' + _info.exercise.id; }

  function openEditor() {
    var wrap = document.getElementById('weekly-editor-wrap');
    if (!wrap) return;
    wrap.style.display = 'block';
    var ex = _info.exercise;
    var lang = String(ex.language || 'java').toLowerCase();
    var code = '';
    try { code = localStorage.getItem(storeKey()) || ''; } catch (e) {}
    if (!code) code = ex.starterCode || STARTERS[lang] || STARTERS.java;
    loadMonacoEditor().then(function (monaco) {
      if (_editor) { try { _editor.dispose(); } catch (e) {} _editor = null; }
      _editor = monaco.editor.create(document.getElementById('weekly-editor'), {
        value: code, language: MONACO_LANG[lang] || 'java', theme: 'vs-dark',
        automaticLayout: true, fontSize: 14, minimap: { enabled: false }, scrollBeyondLastLine: false
      });
      _editor.onDidChangeModelContent(function () {
        try { localStorage.setItem(storeKey(), _editor.getValue()); } catch (e) {}
      });
    }).catch(function () {
      var box = document.getElementById('weekly-editor');
      if (box) box.innerHTML = '<div style="padding:24px;color:#f87171;">Couldn’t load the code editor. Check your internet connection.</div>';
    });
  }

  function submit() {
    if (_busy || !_editor || !_info || !_info.exercise) return;
    var err = document.getElementById('weekly-submit-err');
    var res = document.getElementById('weekly-result');
    var btn = document.getElementById('weekly-submit');
    var code = _editor.getValue() || '';
    err.textContent = ''; res.innerHTML = '';
    if (!code.trim()) { err.textContent = 'Please write your solution before submitting.'; return; }
    var lang = String(_info.exercise.language || 'java').toLowerCase();
    _busy = true; btn.disabled = true; btn.textContent = 'Running against test cases…';
    api('/api/weekly-coding/submit', {
      method: 'POST',
      body: JSON.stringify({ exerciseId: _info.exercise.id, source_code: code, language_id: JUDGE0[lang] || 62 })
    }).then(function (d) {
      var html = '<div style="border-top:1px solid rgba(255,255,255,0.1);padding:16px;">' +
        '<div style="margin-bottom:12px;border-radius:12px;padding:12px;font-size:0.85rem;font-weight:700;' +
        (d.passed ? 'background:rgba(16,185,129,0.15);color:#6ee7b7;' : 'background:rgba(245,158,11,0.15);color:#fcd34d;') + '">' + esc(d.message) + '</div>';
      (d.results || []).forEach(function (r) {
        html += '<div style="border-radius:8px;background:rgba(255,255,255,0.04);padding:8px 12px;margin-bottom:6px;font-family:monospace;font-size:0.75rem;">' +
          '<div style="font-family:sans-serif;font-weight:700;color:' + (r.passed ? '#6ee7b7' : '#fca5a5') + ';">' + (r.passed ? '✓' : '✗') + ' Test ' + esc(r.test_case) + (r.is_hidden ? ' (hidden)' : '') + '</div>';
        if (!r.is_hidden && !r.passed) {
          html += '<div style="margin-top:4px;color:#94a3b8;">In: <span style="color:#e2e8f0;">' + esc(r.input) + '</span> &nbsp; Expected: <span style="color:#a7f3d0;">' + esc(r.expected) + '</span> &nbsp; Got: <span style="color:#fecaca;">' + esc(r.actual) + '</span></div>';
        }
        html += '</div>';
      });
      res.innerHTML = html + '</div>';
      if (d.passed) {
        if (typeof ckCelebrate === 'function') ckCelebrate('big');
        if (typeof ckLoadDashboardCards === 'function') ckLoadDashboardCards(true);
        api('/api/weekly-coding').then(function (i) { _info = i; window.ckLoadWeeklyTile(); loadBoard(); }).catch(function () {});
      }
    }).catch(function (e) {
      err.textContent = e.message || 'Submission failed. Please try again.';
    }).then(function () {
      _busy = false; btn.disabled = false; btn.textContent = 'Submit ✓';
    });
  }

  function loadBoard() {
    api('/api/weekly-coding/leaderboard').catch(function () { return { leaderboard: [], currentUserRank: null, totalSolvers: 0 }; })
      .then(function (b) {
        var box = document.getElementById('weekly-board');
        if (!box) return;
        var rows = b.leaderboard || [];
        if (!rows.length) { box.textContent = 'Nobody has solved it yet. Be the first!'; return; }
        box.style.cssText = 'text-align:left;';
        var h = '';
        if (b.currentUserRank) h += '<div style="margin-bottom:8px;font-size:0.8rem;font-weight:700;color:#a78bfa;">You are #' + esc(b.currentUserRank.rank) + ' of ' + esc(b.totalSolvers) + ' solvers</div>';
        rows.forEach(function (r) {
          h += '<div style="display:flex;align-items:center;gap:12px;border-radius:12px;padding:12px;margin-bottom:6px;border:1px solid ' +
            (r.isCurrentUser ? 'rgba(167,139,250,0.6);background:rgba(108,71,255,0.12)' : 'rgba(255,255,255,0.06);background:rgba(255,255,255,0.04)') + ';">' +
            '<span style="width:36px;font-weight:800;color:#f8fafc;">' + (r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : '#' + esc(r.rank)) + '</span>' +
            '<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:0.85rem;font-weight:600;color:#f8fafc;">' + esc(r.name) + (r.isCurrentUser ? ' (You)' : '') + '</span>' +
            '<span style="font-size:0.72rem;font-weight:700;color:#94a3b8;">' + esc(r.weeksSolved) + ' wk' + (r.weeksSolved === 1 ? '' : 's') + '</span></div>';
        });
        box.innerHTML = h;
      });
  }
})();
