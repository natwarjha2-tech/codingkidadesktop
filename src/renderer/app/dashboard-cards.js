/**
 * CodingKida Desktop — dashboard cards that match the mobile app:
 *  - Level & XP card (server XP from /api/xp) with "How to earn XP"
 *  - My Achievements card: latest badge emoji, total count, "Latest: <title>"
 *    (same list as mobile: /api/achievements?include=coding)
 * Cache-first (ckCacheGet), then a background refresh at most every 20 s.
 */

var _CK_BADGE_EMOJI = {
  'super-master': '🥇', master: '🥈', pro: '🥉',
  'coding-gold': '🥇', 'coding-silver': '🥈', 'coding-bronze': '🥉',
  'weekly-champion': '🏆', 'weekly-finalist': '🎖️', 'weekly-solver': '✅'
};
var _ckCardsFetchedAt = 0;
var _ckAchCount = null; // set once the coding-inclusive list is known

/** Achievements count from the full list (quiz + coding + weekly), or null if not loaded yet. */
function ckAchCount() { return _ckAchCount; }

function ckToggleXpHow() {
  var box = document.getElementById('ck-xp-how');
  var arrow = document.getElementById('ck-xp-how-arrow');
  if (!box) return;
  var open = box.style.display !== 'flex';
  box.style.display = open ? 'flex' : 'none';
  if (arrow) arrow.textContent = open ? '▲' : '▼';
}

function _ckRenderXp(xp) {
  if (!xp) return;
  window._ckServerXp = xp;
  var lv = xp.level || 1, total = xp.xp || 0, per = xp.xpPerLevel || 100;
  var into = Math.max(0, total - (xp.floor || 0));
  var pct = Math.max(4, Math.min(100, xp.progressPct || 0));
  var toNext = xp.toNext != null ? xp.toNext : per;
  var set = function (id, text) { var el = document.getElementById(id); if (el) el.textContent = text; };
  set('ck-xp-level', String(lv));
  set('ck-xp-title', xp.title || 'Starter');
  set('ck-xp-total', '⭐ ' + total + ' XP earned');
  set('ck-xp-next', into + ' / ' + per + ' XP · ' + toNext + ' more XP to reach Level ' + (lv + 1) + ' 🚀');
  var bar = document.getElementById('ck-xp-bar');
  if (bar) bar.style.width = pct + '%';
  // One level everywhere: the welcome-banner badge shows the server XP level too.
  set('user-level-badge', 'Level ' + lv + ' · ' + (xp.title || 'Starter'));
  // Top-bar Level pill + profile menu header (app/shell.js).
  if (typeof ckShellRefresh === 'function') ckShellRefresh();

  var r = xp.rewards || {};
  var chips = [
    '🎬 Watch a video +' + (r.video != null ? r.video : 10),
    '✅ Right quiz answer +' + (r.quizCorrect != null ? r.quizCorrect : 5),
    '🧠 Finish a quiz +' + (r.quizFinished != null ? r.quizFinished : 20),
    '💻 Solve an exercise +' + (r.exercise != null ? r.exercise : 30),
    '🔥 Weekly challenge +' + (r.weekly != null ? r.weekly : 50)
  ];
  var how = document.getElementById('ck-xp-how');
  if (how) {
    how.innerHTML = chips.map(function (t) {
      return '<span style="font-size:0.74rem;font-weight:800;color:#e2e8f0;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:5px 10px;">' + t + '</span>';
    }).join('');
  }
}

function _ckRenderAch(list) {
  if (!Array.isArray(list)) return;
  _ckAchCount = list.length;
  var time = function (a) { return new Date(a.earnedAt || a.createdAt || 0).getTime(); };
  var latest = list.length ? list.slice().sort(function (a, b) { return time(b) - time(a); })[0] : null;

  var countEl = document.getElementById('stat-certificates');
  if (countEl) countEl.textContent = String(list.length);
  var topbarAchEl = document.getElementById('topbar-achievements-count');
  if (topbarAchEl) topbarAchEl.textContent = String(list.length);

  var icon = document.getElementById('stat-ach-icon');
  if (icon) {
    var emoji = latest ? (_CK_BADGE_EMOJI[latest.badgeType] || '🏅') : '🏆';
    icon.innerHTML = '<span style="font-size:26px;line-height:1;">' + emoji + '</span>';
  }
  var sub = document.getElementById('stat-ach-subtext');
  if (sub) {
    var text = latest ? 'Latest: ' + (latest.title || 'Badge') : 'Earn your first badge!';
    sub.textContent = text;
    sub.title = text;
  }
  var card = document.querySelector('[data-card="achievements"]');
  if (card) { if (list.length === 0) card.classList.add('is-zero'); else card.classList.remove('is-zero'); }
}

/** Paint from cache now, then refresh from the server (throttled). */
async function ckLoadDashboardCards(force) {
  var xpCached = ckCacheGet('/api/xp');
  if (xpCached && xpCached.success) _ckRenderXp(xpCached.xp);
  var achCached = ckCacheGet('/api/achievements?include=coding');
  if (achCached && achCached.success) _ckRenderAch(achCached.achievements || []);

  if (!force && Date.now() - _ckCardsFetchedAt < 20000) return;
  var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  if (!token) return;
  _ckCardsFetchedAt = Date.now();
  var headers = { Authorization: 'Bearer ' + token };

  fetch(BASE_URL + '/api/xp', { headers: headers })
    .then(function (r) { return r.json(); })
    .then(function (d) { if (d && d.success && d.xp) { ckCacheSet('/api/xp', d); _ckRenderXp(d.xp); } })
    .catch(function () {});

  fetch(BASE_URL + '/api/achievements?include=coding', { headers: headers })
    .then(function (r) { return r.json(); })
    .then(function (d) { if (d && d.success) { ckCacheSet('/api/achievements?include=coding', d); _ckRenderAch(d.achievements || []); } })
    .catch(function () {});
}
