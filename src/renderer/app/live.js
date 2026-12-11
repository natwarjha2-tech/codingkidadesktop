/**
 * CodingKida Desktop — Live Classes (ISOLATED feature)
 *
 * Phase B1: lifecycle UI only (list + join) — NO audio/video yet. Lists the
 * scheduled/live classes across the student's enrolled courses and lets them
 * join (records attendance via the backend). The actual A/V classroom arrives
 * in B2 (live-room.js); this file deliberately stops at the lifecycle so the
 * flow can be tested first.
 *
 * Fully self-contained: everything lives in live*.js + the #page-live block.
 * Reuses existing globals — BASE_URL (config.js), sanitize (utils.js), and the
 * 'ck_token' bearer convention used across the app. No existing file's logic is
 * changed beyond a one-line init hook in navigation.js.
 *
 * Backend (isolated /api/live/*):
 *   GET  /api/live/classes/enrolled      → scheduled+live classes for the user
 *   POST /api/live/classes/:id/join      → join (returns Chime meeting+attendee)
 */

var _liveLoaded = false;      // list fetched at least once this session?
var _liveLoading = false;     // in-flight guard
var _liveJoiningId = null;    // class id currently being joined
var _liveCountdownInterval = null; // setInterval handle for the shared 1s countdown ticker

// P9 (Option B — client-side session memory): the set of class ids this user
// has opened the room for during this app session. Used purely for the button
// LABEL so a returning user sees "Rejoin" instead of "Join Now". Safe because a
// user can only have ONE active session per class (backend enforces a unique
// (liveClassId, userId) participant row — a rejoin updates the same row, never
// duplicates). Session-scoped on purpose: a fresh app launch starts clean.
var _liveJoinedIds = {};

// Mark a class as "joined this session" + refresh the list so its button label
// updates immediately (Join Now → Ongoing/Rejoin). Called from live-room.js
// when the room opens. Idempotent.
function liveMarkJoined(classId) {
  if (!classId) return;
  _liveJoinedIds[classId] = true;
}

// Is the user CURRENTLY inside this class's room (connected)? Reads the
// live-room.js globals (single source of truth — no duplicated state here).
function _liveIsCurrentlyInRoom(classId) {
  return !!(typeof _lrClassId !== 'undefined' && _lrClassId === classId &&
            typeof _lrConnected !== 'undefined' && _lrConnected);
}

// Has the user joined this class earlier this session (and is not currently in
// the room)? Drives the "Rejoin" label.
function _liveHasJoinedBefore(classId) {
  return !!_liveJoinedIds[classId] && !_liveIsCurrentlyInRoom(classId);
}

function _liveToken() {
  return localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
}

// Lazy entry — called by navigation.js when the Live page opens.
//
// Freshness model (event-driven, matching the rest of the app — courses, quiz,
// exercise, video): the live list is fetched ONLY on the three real triggers —
//   1) login/signup (background prefetch in cache.js),
//   2) opening the Live page (here),
//   3) the manual Refresh button (cache.js refreshAllData).
// There is deliberately NO background polling/interval and NO focus/visibility
// auto-refresh, so there are zero wasteful requests. renderLiveClasses() is
// cache-backed + stale-while-revalidate, so each trigger paints instantly then
// updates silently.
function initLivePage() {
  renderLiveClasses();
}

// Fetch + render both the teacher's hosted classes AND the student's joinable
// classes. A user can be both (an instructor who also enrols elsewhere), so we
// show a "Your Classes (Host)" section when hosting is non-empty, followed by
// the joinable list.
async function renderLiveClasses() {
  var list = document.getElementById('live-list');
  var empty = document.getElementById('live-empty');
  var loading = document.getElementById('live-loading');
  if (!list) return;

  // NOTE: the recordings panel is intentionally NOT closed here. It stays open
  // until the user explicitly closes it with its own close button — a list
  // (re)render / background refresh must never dismiss it. While it is open the
  // class list stays hidden (the panel overlays it); this function only rebuilds
  // the hidden list's contents, so an open panel is unaffected.

  var token = _liveToken();
  if (!token) {
    if (loading) loading.style.display = 'none';
    _liveSetEmpty('msg', 'Please log in to see your live classes.');
    return;
  }

  // ── Instant paint from cache (stale-while-revalidate), like other pages ──
  // Show cached classes immediately (no spinner) if we have them, then refresh
  // silently in the background. Only show the spinner on a true cold start.
  var cachedHosting = (typeof ckCacheGet === 'function') ? ckCacheGet('/api/live/classes/hosting') : null;
  var cachedEnrolled = (typeof ckCacheGet === 'function') ? ckCacheGet('/api/live/classes/enrolled') : null;
  var hasCache = !!(cachedHosting || cachedEnrolled);

  if (hasCache) {
    _liveRenderLists(
      (cachedHosting && cachedHosting.success && Array.isArray(cachedHosting.classes)) ? cachedHosting.classes : [],
      (cachedEnrolled && cachedEnrolled.success && Array.isArray(cachedEnrolled.classes)) ? cachedEnrolled.classes : []
    );
  } else {
    if (loading) loading.style.display = 'flex';
    if (empty) empty.style.display = 'none';
    list.innerHTML = '';
  }

  // Guard against overlapping network refreshes (but cache paint above always runs).
  if (_liveLoading) return;
  _liveLoading = true;

  try {
    // Fetch hosting + enrolled in parallel. 503 from either = feature off.
    var headers = { Authorization: 'Bearer ' + token };
    var results = await Promise.all([
      fetch(BASE_URL + '/api/live/classes/hosting', { headers: headers }),
      fetch(BASE_URL + '/api/live/classes/enrolled', { headers: headers }),
    ]);

    if (results[0].status === 503 || results[1].status === 503) {
      _liveShowUnavailable();
      return;
    }

    var hostingData = await results[0].json().catch(function () { return {}; });
    var enrolledData = await results[1].json().catch(function () { return {}; });

    // Cache the fresh responses for the next instant paint.
    if (typeof ckCacheSet === 'function') {
      if (hostingData && hostingData.success) ckCacheSet('/api/live/classes/hosting', hostingData);
      if (enrolledData && enrolledData.success) ckCacheSet('/api/live/classes/enrolled', enrolledData);
    }

    var hosting = (hostingData && hostingData.success && Array.isArray(hostingData.classes)) ? hostingData.classes : [];
    var enrolled = (enrolledData && enrolledData.success && Array.isArray(enrolledData.classes)) ? enrolledData.classes : [];

    _liveLoaded = true;
    _liveRenderLists(hosting, enrolled);
  } catch (e) {
    // On a network error, keep any cached list already painted; only show the
    // error message if we had nothing to show.
    if (!hasCache) {
      if (loading) loading.style.display = 'none';
      _liveSetEmpty('msg', 'Could not load live classes. Please try again.');
    }
  } finally {
    _liveLoading = false;
  }
}

// Render the hosting + enrolled lists into the page (shared by the instant
// cache paint and the fresh network response — single source of render truth).
function _liveRenderLists(hosting, enrolled) {
  var list = document.getElementById('live-list');
  var empty = document.getElementById('live-empty');
  var loading = document.getElementById('live-loading');
  if (!list) return;

  _liveHosting = hosting || [];
  _liveEnrolled = enrolled || [];
  if (loading) loading.style.display = 'none';
  _liveDraw();
}

// Last lists that were rendered (so subject chips / tabs can redraw without refetching).
var _liveHosting = [];
var _liveEnrolled = [];
var _liveSubject = 'All';

// Re-draw from the last data (used by the tabs and subject chips).
function _liveRepaint() { _liveDraw(); }

function _liveSelectSubject(name) { _liveSubject = name; _liveDraw(); }

// Website-style empty / info states.
//   kind 'empty'       → "No live classes scheduled" card with a "Keep learning" button
//   kind 'unavailable' → "Live classes not enabled yet"
//   kind 'msg'         → plain message (login / network errors) in the same card style
function _liveSetEmpty(kind, text) {
  var empty = document.getElementById('live-empty');
  var chips = document.getElementById('live-chips');
  var list = document.getElementById('live-list');
  var loading = document.getElementById('live-loading');
  if (!empty) return;
  if (loading) loading.style.display = 'none';
  if (chips) chips.style.display = 'none';
  if (list && kind !== 'msg') list.innerHTML = '';
  if (typeof _lrecOpen !== 'undefined' && _lrecOpen) { empty.style.display = 'none'; return; }
  if (kind === 'empty') {
    empty.className = 'lv-state lv-state-violet';
    empty.innerHTML =
      '<div class="lv-state-ic">📅</div><h3>No live classes scheduled</h3>' +
      '<p>Your teacher will notify you when the next class is ready. Check back soon!</p>' +
      '<button class="lv-state-btn" onclick="navigate(\'courses\')">Keep learning in the meantime →</button>';
  } else if (kind === 'unavailable') {
    empty.className = 'lv-state';
    empty.innerHTML =
      '<div class="lv-state-ic">📡</div><h3>Live classes not enabled yet</h3>' +
      '<p>Your teacher hasn\'t set up live classes. Check back soon!</p>';
  } else {
    empty.className = 'lv-state';
    empty.innerHTML = '<div class="lv-state-ic">📡</div><p>' + sanitize(text || '') + '</p>';
  }
  empty.style.display = 'block';
}

// One subject group: header (📚 tile, name, count pill) + a responsive card grid.
function _liveGroup(name, items, isHost) {
  var sec = document.createElement('section');
  sec.className = 'lv-group';
  var head = document.createElement('div');
  head.className = 'lv-group-head';
  head.innerHTML = '<span class="lv-group-ic">' + (isHost ? '🎓' : '📚') + '</span>' +
    '<h2>' + sanitize(name) + '</h2>' +
    '<span class="lv-count">' + items.length + ' class' + (items.length === 1 ? '' : 'es') + '</span>';
  sec.appendChild(head);
  var grid = document.createElement('div');
  grid.className = 'lv-grid';
  items.forEach(function (c) { grid.appendChild(_renderLiveCard(c, isHost)); });
  sec.appendChild(grid);
  return sec;
}

// Draw the class list: host section, then the joinable classes grouped by subject
// (live first, then by start time) with subject chips — same as the website.
function _liveDraw() {
  var list = document.getElementById('live-list');
  var chips = document.getElementById('live-chips');
  var empty = document.getElementById('live-empty');
  if (!list) return;
  var hosting = _liveHosting, enrolled = _liveEnrolled;

  if (hosting.length === 0 && enrolled.length === 0) { _liveSetEmpty('empty'); return; }
  if (empty) { empty.style.display = 'none'; empty.className = ''; }

  list.innerHTML = '';
  var recOpen = (typeof _lrecOpen !== 'undefined' && _lrecOpen);

  // Teacher section (only when hosting something).
  if (hosting.length > 0) list.appendChild(_liveGroup('Your Classes (Host)', hosting, true));

  // Student / joinable classes, grouped by subject (course).
  var sorted = enrolled.slice().sort(function (a, b) {
    var la = a.status === 'live' ? 0 : 1, lb = b.status === 'live' ? 0 : 1;
    if (la !== lb) return la - lb;
    var ta = a.scheduledAt ? new Date(a.scheduledAt).getTime() : 8.64e15;
    var tb = b.scheduledAt ? new Date(b.scheduledAt).getTime() : 8.64e15;
    return ta - tb;
  });
  var order = [], byName = {};
  sorted.forEach(function (c) {
    var k = c.courseTitle || 'Other';
    if (!byName[k]) { byName[k] = []; order.push(k); }
    byName[k].push(c);
  });
  var active = (_liveSubject === 'All' || byName[_liveSubject]) ? _liveSubject : 'All';

  // Subject chips (only when there is more than one subject).
  if (chips) {
    chips.innerHTML = '';
    if (order.length > 1) {
      [{ name: 'All', n: sorted.length }].concat(order.map(function (k) { return { name: k, n: byName[k].length }; })).forEach(function (s) {
        var b = document.createElement('button');
        b.className = 'lv-chip' + (active === s.name ? ' active' : '');
        b.innerHTML = sanitize(s.name) + ' <span>' + s.n + '</span>';
        b.onclick = function () { _liveSelectSubject(s.name); };
        chips.appendChild(b);
      });
      chips.style.display = recOpen ? 'none' : 'flex';
    } else {
      chips.style.display = 'none';
    }
  }

  order.forEach(function (k) {
    if (active === 'All' || active === k) list.appendChild(_liveGroup(k, byName[k], false));
  });

  // (Re)start the shared countdown ticker for any upcoming-class countdowns
  // just rendered. Idempotent + self-stops when no countdowns remain.
  _liveStartCountdownTicker();
}

// Feature-off state (backend returned 503).
function _liveShowUnavailable() {
  _liveLoading = false;
  _liveHosting = []; _liveEnrolled = [];
  _liveSetEmpty('unavailable');
}

// Build one class card. `isHost` → teacher controls (Start/Rejoin/End); else
// the student join controls.
function _renderLiveCard(c, isHost) {
  var isLive = c.status === 'live';
  var card = document.createElement('div');
  card.className = 'live-card';

  card.className = 'live-card lv-card' + (isLive ? ' is-live' : '');

  var instructor = c.instructorName ? sanitize(c.instructorName) : 'Instructor';
  var courseTitle = c.courseTitle ? sanitize(c.courseTitle) : '';

  var titleHtml = (isLive ? '<span class="lv-ping"></span>' : '') + '<span class="lv-clamp">' + sanitize(c.title || 'Live Class') + '</span>';

  // Info pills (same as the website): instructor, subject, date, length.
  var pills =
    '<span><i class="fas fa-users"></i> ' + instructor + '</span>' +
    (courseTitle ? '<span><i class="fas fa-video"></i> ' + courseTitle + '</span>' : '') +
    (!isLive && c.scheduledAt ? '<span><i class="far fa-calendar"></i> ' + sanitize(_liveFormatWhen(c.scheduledAt)) + '</span>' : '') +
    (!isLive && c.durationMinutes ? '<span><i class="far fa-clock"></i> ' + c.durationMinutes + ' min</span>' : '');

  var agendaHtml = c.agenda ? '<p class="lv-agenda">' + sanitize(c.agenda) + '</p>' : '';

  // Countdown for UPCOMING (scheduled, not-yet-live) classes with a known time.
  // A single shared ticker (_liveStartCountdownTicker) updates all such elements
  // every second, so there's no per-card timer. The element carries the target
  // time in data-countdown; the ticker reads it.
  var countdownHtml = (!isLive && c.scheduledAt)
    ? '<div class="live-countdown lv-countdown" data-countdown="' + sanitize(c.scheduledAt) + '">' + _liveCountdownText(c.scheduledAt) + '</div>'
    : '';

  // P9: the primary button's LABEL reflects the real, current instance for BOTH
  // host and student — all driven by the text (no extra badges):
  //   • currently inside the room  → "Ongoing"
  //   • joined earlier this session, now outside → "Rejoin"
  //   • live, never joined this session → "Join Now" (student) / host already in
  //   • not live yet → "Start Now" (host) / "Scheduled" (student, disabled)
  var inRoom = _liveIsCurrentlyInRoom(c.id);
  var joinedBefore = _liveHasJoinedBefore(c.id);

  var btn;
  if (isHost) {
    // Teacher controls.
    if (isLive) {
      var hostLabel = inRoom
        ? 'Ongoing <i class="fas fa-circle" style="font-size:0.5rem;vertical-align:middle;"></i>'
        : (joinedBefore ? 'Rejoin <i class="fas fa-arrow-right"></i>' : 'Join <i class="fas fa-arrow-right"></i>');
      btn =
        '<div class="lv-btn-row">' +
          '<button class="lv-btn lv-btn-join" onclick="joinLiveClass(\'' + c.id + '\', this)">' + hostLabel + '</button>' +
          '<button class="lv-btn lv-btn-end" onclick="endLiveClass(\'' + c.id + '\', this)">End</button>' +
        '</div>';
    } else {
      btn = '<button class="lv-btn lv-btn-join" onclick="startLiveClass(\'' + c.id + '\', this)">Start Now <i class="fas fa-bolt"></i></button>';
    }
  } else {
    // Student controls.
    if (isLive) {
      var stuLabel = inRoom
        ? 'Ongoing <i class="fas fa-circle" style="font-size:0.5rem;vertical-align:middle;"></i>'
        : (joinedBefore ? 'Rejoin <i class="fas fa-arrow-right"></i>' : 'Join Now <i class="fas fa-arrow-right"></i>');
      btn = '<button class="lv-btn lv-btn-join" onclick="joinLiveClass(\'' + c.id + '\', this)">' + (inRoom || joinedBefore ? stuLabel : '<i class="fas fa-play"></i> Join Now →') + '</button>';
    } else {
      btn = '<button class="lv-btn lv-btn-sched" disabled title="Starts at the scheduled time"><i class="far fa-clock"></i> Scheduled</button>';
    }
  }

  card.innerHTML =
    '<div class="lv-glow"></div>' +
    '<div class="lv-card-in">' +
      '<div class="lv-top">' +
        '<h4 class="lv-title">' + titleHtml + '</h4>' +
        '<span class="lv-badge ' + (isLive ? 'is-live' : '') + '">' + (isLive ? '● LIVE' : 'Scheduled') + '</span>' +
      '</div>' +
      '<div class="lv-pills">' + pills + '</div>' +
      agendaHtml + countdownHtml +
      '<div class="lv-cta">' + btn + '</div>' +
    '</div>';

  return card;
}

// Join a live class (B1: records attendance + fetches the Chime join payload).
// The actual A/V room opens in B2; for now we confirm a successful join so the
// lifecycle can be verified end-to-end.
async function joinLiveClass(classId, btnEl) {
  if (!classId || _liveJoiningId) return;
  _liveJoiningId = classId;

  var original = btnEl ? btnEl.innerHTML : '';
  if (btnEl) { btnEl.disabled = true; btnEl.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Joining...'; }

  try {
    var token = _liveToken();
    var res = await fetch(BASE_URL + '/api/live/classes/' + encodeURIComponent(classId) + '/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ clientType: 'STUDENT_DESKTOP' }),
    });
    var data = await res.json().catch(function () { return {}; });

    if (!data || !data.success) {
      // Phase 4: a host-removed user gets 403. Offer to request a rejoin — the
      // host then sees an Accept/Reject prompt.
      if (res.status === 403) {
        if (confirm('The host removed you from this class. Ask the host to let you back in?')) {
          try {
            await fetch(BASE_URL + '/api/live/classes/' + encodeURIComponent(classId) + '/rejoin-request', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
            });
            alert('⏳ Request sent. Please wait for the host to approve, then Join again.');
          } catch (e) {}
        }
        return;
      }
      alert('⚠️ ' + ((data && data.message) || 'Could not join the class.'));
      return;
    }

    // B1 stop point: join succeeded (attendance recorded, Chime meeting+attendee
    // returned). The live A/V room is wired in B2 (live-room.js).
    if (typeof openLiveRoom === 'function') {
      openLiveRoom(classId, data);
    } else {
      alert('✅ Joined successfully! The live video room will open here (coming in the next step).');
    }
  } catch (e) {
    alert('⚠️ Something went wrong while joining. Please try again.');
  } finally {
    _liveJoiningId = null;
    if (btnEl) { btnEl.disabled = false; btnEl.innerHTML = original; }
  }
}

// Teacher: start a scheduled class. Flow = POST /start (creates the Chime
// meeting + flips status to live) → POST /join (teacher's own attendee) →
// openLiveRoom. Keeping start+join separate means the room always receives the
// same { meeting, attendee } payload (no special host path, no backend change).
async function startLiveClass(classId, btnEl) {
  if (!classId || _liveJoiningId) return;
  _liveJoiningId = classId;

  var original = btnEl ? btnEl.innerHTML : '';
  if (btnEl) { btnEl.disabled = true; btnEl.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Starting...'; }

  try {
    var token = _liveToken();

    // 1) Start — create the Chime meeting + mark the class live.
    var startRes = await fetch(BASE_URL + '/api/live/classes/' + encodeURIComponent(classId) + '/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    });
    var startData = await startRes.json().catch(function () { return {}; });
    if (!startData || !startData.success) {
      alert('⚠️ ' + ((startData && startData.message) || 'Could not start the class.'));
      return;
    }

    // 2) Join — get the host's own attendee (token) for the room.
    var joinRes = await fetch(BASE_URL + '/api/live/classes/' + encodeURIComponent(classId) + '/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ clientType: 'TEACHER_DESKTOP' }),
    });
    var joinData = await joinRes.json().catch(function () { return {}; });
    if (!joinData || !joinData.success) {
      alert('⚠️ ' + ((joinData && joinData.message) || 'Class started, but could not open the room.'));
      return;
    }

    if (typeof openLiveRoom === 'function') {
      openLiveRoom(classId, joinData);
    }
  } catch (e) {
    alert('⚠️ Something went wrong while starting the class. Please try again.');
  } finally {
    _liveJoiningId = null;
    if (btnEl) { btnEl.disabled = false; btnEl.innerHTML = original; }
  }
}

// Teacher: end a class (stops the Chime meeting, marks it ended, closes out
// attendance). Confirms first since this ends it for everyone.
//
// `skipConfirm` (optional): skip the native confirm() — used by the in-room
// leave flow, where the host has ALREADY chosen "End for everyone" in the
// in-app modal, so a second native pop-up is both redundant AND reintroduces
// the Electron focus-freeze bug. The Live-LIST "End" button still passes no
// skipConfirm, so it keeps its own confirmation (nothing else precedes it).
async function endLiveClass(classId, btnEl, skipConfirm) {
  if (!classId) return;
  if (!skipConfirm && !confirm('End this live class for everyone?')) return;

  var original = btnEl ? btnEl.innerHTML : '';
  if (btnEl) { btnEl.disabled = true; btnEl.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Ending...'; }

  try {
    var token = _liveToken();
    var res = await fetch(BASE_URL + '/api/live/classes/' + encodeURIComponent(classId) + '/end', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    });
    var data = await res.json().catch(function () { return {}; });
    if (!data || !data.success) {
      alert('⚠️ ' + ((data && data.message) || 'Could not end the class.'));
      return;
    }
    // The class just ended — invalidate the cached lists so the refresh shows
    // the up-to-date state immediately (not a stale "live" entry).
    if (typeof ckCacheRemove === 'function') {
      ckCacheRemove('/api/live/classes/hosting');
      ckCacheRemove('/api/live/classes/enrolled');
    }
    // Refresh the list so the ended class drops off.
    renderLiveClasses();
  } catch (e) {
    alert('⚠️ Something went wrong while ending the class.');
  } finally {
    if (btnEl) { btnEl.disabled = false; btnEl.innerHTML = original; }
  }
}

// Human-friendly schedule time.
function _liveFormatWhen(iso) {
  if (!iso) return 'Time to be announced';
  try {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return 'Time to be announced';
    return d.toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  } catch (e) {
    return 'Time to be announced';
  }
}

// ── Countdown for upcoming (scheduled) classes ──────────────────────────────

// "Starts in 2d 5h" / "Starts in 4h 12m" / "Starts in 12m 08s" / "Starting now".
function _liveCountdownText(iso) {
  var target = Date.parse(iso);
  if (isNaN(target)) return '';
  var ms = target - Date.now();
  if (ms <= 0) return '⏰ Starting soon…';

  var totalSec = Math.floor(ms / 1000);
  var d = Math.floor(totalSec / 86400);
  var h = Math.floor((totalSec % 86400) / 3600);
  var m = Math.floor((totalSec % 3600) / 60);
  var s = totalSec % 60;

  // Same wording as the website.
  if (d > 0) return '⏰ Starts in ' + d + 'd ' + h + 'h';
  if (h > 0) return '⏰ Starts in ' + h + 'h ' + m + 'm';
  return '⏰ Starts in ' + m + 'm ' + s + 's';
}

// Update every visible countdown span. One shared ticker updates all of them.
function _liveTickCountdowns() {
  var spans = document.querySelectorAll('.live-countdown[data-countdown]');
  if (!spans.length) { _liveStopCountdownTicker(); return; }
  var needRefresh = false;
  spans.forEach(function (el) {
    var iso = el.getAttribute('data-countdown');
    var txt = _liveCountdownText(iso);
    el.textContent = txt;
    // Refresh ONCE per start time. Without this guard, a class whose time has
    // passed but which the teacher hasn't started yet stays "scheduled", so
    // every refresh re-rendered "Starting now" and triggered another refresh —
    // an endless ~1.2s polling loop of /hosting + /enrolled.
    if (txt.indexOf('Starting soon') !== -1 && !_liveStartRefreshed[iso]) {
      _liveStartRefreshed[iso] = true;
      needRefresh = true;
    }
  });
  // When a class reaches its start time, refresh the list once so its status
  // (and host "Start Now" / live state) can update from the server.
  if (needRefresh && typeof renderLiveClasses === 'function') {
    setTimeout(function () { try { renderLiveClasses(); } catch (e) {} }, 1200);
  }
}

// Start times (ISO) that already triggered their one-time list refresh.
var _liveStartRefreshed = {};

// Start the shared 1s ticker (idempotent). Called after rendering the list.
// NOTE: the interval HANDLE lives in _liveCountdownInterval (a separate var) —
// it must NOT share this function's name, or the second render reassigns the
// function identifier to a number and the next call throws "not a function".
function _liveStartCountdownTicker() {
  if (_liveCountdownInterval) return;
  if (!document.querySelector('.live-countdown[data-countdown]')) return;
  _liveTickCountdowns();
  _liveCountdownInterval = setInterval(_liveTickCountdowns, 1000);
}

// Stop the shared ticker (no spans left, or leaving the page).
function _liveStopCountdownTicker() {
  if (_liveCountdownInterval) { clearInterval(_liveCountdownInterval); _liveCountdownInterval = null; }
}
