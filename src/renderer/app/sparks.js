// Codo Sparks page — same as the website classroom (/my/sparks).
// Balance, today's free questions, packs (paid in the in-app payment window) and history.
(function () {
  function token() { return localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || ''; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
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
  function fmtDateTime(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  var _s = null;
  var _poll = null;

  function msg(ok, text) {
    var el = document.getElementById('sparks-msg');
    if (!el) return;
    if (!text) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    el.style.cssText += ';border:1px solid ' + (ok ? 'rgba(52,211,153,0.3)' : 'rgba(248,113,113,0.3)') + ';background:' + (ok ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)') + ';color:' + (ok ? '#a7f3d0' : '#fecaca') + ';';
    el.textContent = text;
  }

  window.loadSparksPage = function () {
    msg(true, '');
    var root = document.getElementById('sparks-root');
    if (root && !_s) root.innerHTML = '<div style="padding:56px 0;text-align:center;color:#94a3b8;">⏳ Loading…</div>';
    return api('/api/sparks?history=1').then(function (d) {
      _s = d;
      render();
      if (typeof aiRenderSparks === 'function') aiRenderSparks(d);
      return d;
    }).catch(function () {
      if (root) root.innerHTML = '<div style="padding:60px;text-align:center;color:#94a3b8;">Could not load your Codo Sparks. <a href="#" style="color:#c4b5fd;font-weight:700;" onclick="loadSparksPage();return false;">Retry</a></div>';
    });
  };

  function render() {
    var root = document.getElementById('sparks-root');
    var s = _s;
    if (!root || !s) return;
    var h = '';
    h += '<section style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px;">';
    h += '<div style="border:1px solid rgba(251,191,36,0.25);background:linear-gradient(135deg,rgba(245,158,11,0.2),rgba(249,115,22,0.1),transparent);border-radius:24px;padding:24px;">' +
      '<div style="font-size:0.875rem;font-weight:700;color:rgba(253,230,138,0.8);">Your sparks</div>' +
      '<div style="margin-top:4px;font-size:3rem;line-height:1;font-weight:900;color:#fcd34d;">' + esc(s.balance) + ' <span style="font-size:1.875rem;">⚡</span></div>' +
      '<div style="margin-top:8px;font-size:0.75rem;color:#cbd5e1;">1 spark = 1 question to Codo</div></div>';
    h += '<div style="border:1px solid rgba(167,139,250,0.25);background:linear-gradient(135deg,rgba(124,58,237,0.25),rgba(192,38,211,0.1),transparent);border-radius:24px;padding:24px;">' +
      '<div style="font-size:0.875rem;font-weight:700;color:rgba(221,214,254,0.8);">Free questions today</div>' +
      '<div style="margin-top:4px;font-size:3rem;line-height:1;font-weight:900;color:#ddd6fe;">' + esc(s.freeLeftToday) + '<span style="font-size:1.5rem;color:rgba(196,181,253,0.7);"> / ' + esc(s.dailyFree || 0) + '</span></div>' +
      '<div style="margin-top:8px;font-size:0.75rem;color:#cbd5e1;">' + (s.guest ? 'Guests don’t get daily free questions.' : 'Used first, before your sparks. Refills every night at 12 (India time).') + '</div></div>';
    h += '</section>';

    var tile = function (ic, title) {
      return '<div style="display:flex;align-items:center;gap:10px;margin-bottom:16px;"><span style="width:32px;height:32px;border-radius:8px;background:rgba(139,92,246,0.1);display:flex;align-items:center;justify-content:center;font-size:0.875rem;">' + ic + '</span><div style="font-weight:700;color:#f1f5f9;font-size:1rem;">' + title + '</div></div>';
    };
    h += '<section style="border:1px solid rgba(255,255,255,0.1);background:rgba(22,22,38,0.75);border-radius:16px;padding:20px;margin-bottom:20px;">';
    if (s.guest) {
      h += tile('✨', 'Want more questions?') +
        '<p style="margin:0;font-size:0.875rem;color:#cbd5e1;">Sign up for free to get 100 Codo Sparks and 5 free questions every day.</p>' +
        '<button onclick="navigate(\'signup\')" style="margin-top:12px;border:none;border-radius:12px;background:linear-gradient(90deg,#7c3aed,#ec4899);color:#fff;font-weight:700;font-size:0.875rem;padding:10px 20px;cursor:pointer;">Sign up free</button>';
    } else {
      h += tile('🛒', 'Get more sparks') + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">';
      (s.packs || []).forEach(function (p) {
        h += '<div style="position:relative;border-radius:16px;padding:20px;border:1px solid ' + (p.tag ? 'rgba(251,191,36,0.5);background:rgba(245,158,11,0.07)' : 'rgba(255,255,255,0.1);background:rgba(255,255,255,0.03)') + ';">' +
          (p.tag ? '<span style="position:absolute;top:-10px;right:16px;border-radius:999px;background:linear-gradient(90deg,#fbbf24,#f97316);padding:2px 10px;font-size:0.68rem;font-weight:900;color:#431407;">' + esc(p.tag) + '</span>' : '') +
          '<div style="font-size:0.85rem;font-weight:700;color:#cbd5e1;">' + esc(p.label) + '</div>' +
          '<div style="margin-top:4px;font-size:1.875rem;line-height:2.25rem;font-weight:900;color:#fcd34d;">' + esc(p.sparks) + ' ⚡</div>' +
          '<div style="font-size:0.75rem;color:#94a3b8;">' + esc(p.sparks) + ' questions to Codo · ₹' + (p.price / p.sparks).toFixed(2) + ' each</div>' +
          '<button data-pack="' + esc(p.id) + '" class="sparks-buy" style="margin-top:16px;width:100%;border:none;border-radius:12px;background:linear-gradient(90deg,#7c3aed,#ec4899);color:#fff;font-weight:800;font-size:0.875rem;padding:10px 16px;cursor:pointer;">Buy for ₹' + esc(p.price) + '</button></div>';
      });
      h += '</div><p style="margin:12px 0 0;font-size:0.75rem;color:#94a3b8;">Sparks never expire. They can only be used to ask Codo and are separate from your CK coins. Please ask a parent before buying.</p>';
    }
    h += '</section>';

    h += '<section style="border:1px solid rgba(255,255,255,0.1);background:rgba(22,22,38,0.75);border-radius:16px;padding:20px;">' +
      tile('🧾', 'Spark history');
    if (!s.history || !s.history.length) {
      h += '<p style="margin:0;font-size:0.875rem;color:#94a3b8;">No spark activity yet.</p>';
    } else {
      s.history.forEach(function (t) {
        var icon = t.type === 'PURCHASE' ? '🛒' : t.type === 'BONUS' ? '🎁' : t.type === 'REFUND' ? '↩️' : '💬';
        h += '<div style="display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.06);">' +
          '<span style="font-size:1.125rem;">' + icon + '</span>' +
          '<span style="flex:1;min-width:0;"><span style="display:block;font-size:0.875rem;font-weight:600;color:#f1f5f9;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(t.reason) + '</span>' +
          '<span style="display:block;font-size:0.75rem;color:#94a3b8;">' + esc(fmtDateTime(t.createdAt)) + '</span></span>' +
          '<span style="font-weight:900;color:' + (t.sparks > 0 ? '#6ee7b7' : '#cbd5e1') + ';">' + (t.sparks > 0 ? '+' + esc(t.sparks) : esc(t.sparks)) + ' ⚡</span></div>';
      });
    }
    h += '</section>';
    root.innerHTML = h;
    Array.prototype.forEach.call(root.querySelectorAll('.sparks-buy'), function (b) {
      b.onclick = function () { buy(b.getAttribute('data-pack')); };
    });
  }

  /** The website's Sparks page runs Razorpay; open it in the in-app payment window (signed in) and start this pack. */
  async function buy(packId) {
    if (!_s) return;
    msg(true, '');
    var before = _s.balance;
    var next = '/my/sparks?buy=' + encodeURIComponent(packId);
    var url = 'https://www.codingkida.com' + next;
    try {
      var r = await api('/api/auth/web-handoff', { method: 'POST', body: JSON.stringify({ next: next }) });
      var u = r && (r.url || (r.data && r.data.url));
      if (u) url = u;
    } catch (e) { /* the page asks to sign in */ }

    if (window.electron && window.electron.openPaymentWindow) {
      window.electron.onPaymentWindowClosed(function () { waitForSparks(before); });
      var res = await window.electron.openPaymentWindow(url).catch(function () { return null; });
      if (res && res.success) return;
    }
    if (window.electron && window.electron.ipcRenderer) window.electron.ipcRenderer.invoke('open-external', url);
    else window.open(url, '_blank');
    var onFocus = function () { window.removeEventListener('focus', onFocus); waitForSparks(before); };
    window.addEventListener('focus', onFocus);
  }

  /** After payment the webhook adds the sparks; check a few times until they arrive. */
  function waitForSparks(before) {
    if (_poll) clearTimeout(_poll);
    var tries = 0;
    var tick = function () {
      tries++;
      api('/api/sparks?history=1').then(function (d) {
        _s = d; render();
        if (typeof aiRenderSparks === 'function') aiRenderSparks(d);
        if (d.balance > before) { msg(true, '🎉 Your Codo Sparks have been added!'); return; }
        next();
      }).catch(next);
    };
    // Same as the website: check for about a minute, then say the sparks are on their way.
    var next = function () {
      if (tries < 20) { _poll = setTimeout(tick, 3000); return; }
      msg(true, 'If you paid, your sparks will appear in a minute or two. You don’t need to pay again.');
    };
    _poll = setTimeout(tick, 2000);
  }
})();
