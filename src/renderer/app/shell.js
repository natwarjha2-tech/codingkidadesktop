/**
 * CodingKida Desktop — app shell, same as the website classroom:
 *  - top-bar Level pill (info only) + profile-menu header (name, email, level)
 *  - 🎁 Rewards dropdown (CK Mall · Refer & Earn · Codo Sparks)
 *  - menus close on outside click / Esc
 * Level data comes from window._ckServerXp (set by app/dashboard-cards.js from /api/xp).
 */

(function injectShellCss() {
  var css =
    '.ck-menu-item{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;cursor:pointer;color:#fff;font-size:0.82rem;transition:background 0.15s;}' +
    '.ck-menu-item:hover{background:rgba(255,255,255,0.06);}' +
    '.ck-menu-item b{display:block;font-weight:700;}' +
    '.ck-menu-item small{display:block;font-size:0.68rem;color:#94a3b8;margin-top:1px;}' +
    '.ck-menu-ic{width:32px;height:32px;min-width:32px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;font-size:0.8rem;}';
  var s = document.createElement('style');
  s.textContent = css;
  document.head.appendChild(s);
})();

function ckCloseMenus() {
  var r = document.getElementById('ck-rewards-menu');
  if (r) r.style.display = 'none';
  if (typeof hideAppTopbarDropdown === 'function') hideAppTopbarDropdown();
}

function ckToggleRewards(e) {
  if (e) e.stopPropagation();
  var m = document.getElementById('ck-rewards-menu');
  if (!m) return;
  var open = m.style.display !== 'block';
  if (typeof hideAppTopbarDropdown === 'function') hideAppTopbarDropdown();
  m.style.display = open ? 'block' : 'none';
}

/** Codo Sparks page (falls back to the AI page until the Sparks page exists). */
function ckOpenSparks() {
  navigate(document.getElementById('page-sparks') ? 'sparks' : 'ai');
}

document.addEventListener('click', function (e) {
  var wrap = document.getElementById('ck-rewards-wrap');
  var m = document.getElementById('ck-rewards-menu');
  if (m && m.style.display === 'block' && wrap && !wrap.contains(e.target)) m.style.display = 'none';
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') ckCloseMenus(); });

/** Paint the Level pill + profile-menu header from the latest data. */
function ckShellRefresh() {
  var xp = window._ckServerXp || null;
  var set = function (id, t) { var el = document.getElementById(id); if (el) el.textContent = t; };
  if (xp) {
    var lv = xp.level || 1, title = xp.title || 'Starter', total = xp.xp || 0;
    var pct = Math.max(4, Math.min(100, xp.progressPct || 0)) + '%';
    var pill = document.getElementById('ck-topbar-level');
    if (pill) { pill.style.display = 'flex'; pill.title = 'Level ' + lv + ' · ' + title + ' · ' + total + ' XP'; }
    set('ck-topbar-level-num', String(lv));
    set('ck-topbar-level-title', title);
    var bar = document.getElementById('ck-topbar-level-bar'); if (bar) bar.style.width = pct;
    var box = document.getElementById('ck-menu-level'); if (box) box.style.display = 'block';
    set('ck-menu-level-text', '⭐ Level ' + lv + ' · ' + title);
    set('ck-menu-level-xp', total + ' XP');
    var mbar = document.getElementById('ck-menu-level-bar'); if (mbar) mbar.style.width = pct;
  }
  try {
    var u = JSON.parse(localStorage.getItem('ck_user') || sessionStorage.getItem('ck_user') || '{}');
    var name = (u.name || '').trim() || 'Student';
    set('ck-menu-name', name);
    set('ck-menu-email', u.email || '');
    var av = document.getElementById('ck-menu-avatar');
    if (av) {
      var img = document.getElementById('topbar-profile-avatar-img');
      if (img && img.src && img.style.display !== 'none') {
        av.innerHTML = '<img src="' + img.src + '" alt="" style="width:100%;height:100%;border-radius:50%;object-fit:cover;"/>';
      } else {
        av.textContent = name.charAt(0).toUpperCase();
      }
    }
  } catch (e) {}
}

// Refresh the menu header every time the avatar menu opens.
document.addEventListener('click', function (e) {
  if (e.target.closest && e.target.closest('#app-topbar-profile-btn')) {
    var r = document.getElementById('ck-rewards-menu');
    if (r) r.style.display = 'none';
    ckShellRefresh();
  }
}, true);

// Load the level once after start-up (so the pill shows on every page, not only
// after the dashboard has been opened), then keep it fresh every 5 minutes.
window.addEventListener('load', function () {
  setTimeout(function () {
    if (typeof ckLoadWeeklyTile === 'function') ckLoadWeeklyTile();
    if (typeof ckLoadDashboardCards === 'function') ckLoadDashboardCards(true);
    setTimeout(ckShellRefresh, 2500);
  }, 1500);
  setInterval(function () {
    if (typeof ckLoadDashboardCards === 'function') ckLoadDashboardCards(true);
    setTimeout(ckShellRefresh, 2500);
  }, 5 * 60 * 1000);
});
