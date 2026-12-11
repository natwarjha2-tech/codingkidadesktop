/**
 * CodingKida Desktop — Live Class Recordings library (ISOLATED feature, P11)
 *
 * A "Recordings" button on the Live page opens this panel: the user's recorded
 * live classes, grouped Course → Class → Recording (a clean hierarchy, like the
 * downloads section). Scope is resolved server-side from the JWT:
 *   • student → recordings from their enrolled courses' classes
 *   • host    → recordings from the classes they host
 * Backend: GET /api/live/classes/recordings/mine (already built) returns the
 * grouped tree with time-limited signed playback URLs.
 *
 * Playback is PLAY-ONLY (no download, per product decision): clicking a
 * recording opens a self-contained overlay with a native <video controls>
 * element and the signed URL — isolated from the course video player so this
 * feature can never affect course playback.
 *
 * Fully self-contained: everything lives in this file + the #live-recordings-*
 * markup in index.html. Reuses existing globals only — BASE_URL (config),
 * sanitize (utils), ckCacheGet/Set (cache), and the 'ck_token' convention.
 */

var _lrecOpen = false;       // is the panel currently shown?
var _lrecLoading = false;    // in-flight guard
var _lrecLoaded = false;     // fetched at least once this session?

function _lrecToken() {
  return localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
}

// Toggle the recordings panel. Opening hides the class list + loads the library
// (instant paint from cache, then a silent refresh). Closing restores the list.
function lrecToggle() {
  var panel = document.getElementById('live-recordings-panel');
  var list = document.getElementById('live-list');
  var empty = document.getElementById('live-empty');
  var chips = document.getElementById('live-chips');
  var loadingEl = document.getElementById('live-loading');
  var tabC = document.getElementById('live-tab-classes');
  var tabR = document.getElementById('live-tab-recs');
  if (!panel) return;

  _lrecOpen = !_lrecOpen;

  if (tabC) tabC.classList.toggle('active', !_lrecOpen);
  if (tabR) tabR.classList.toggle('active', _lrecOpen);

  if (_lrecOpen) {
    if (list) list.style.display = 'none';
    if (empty) empty.style.display = 'none';
    if (chips) chips.style.display = 'none';
    if (loadingEl) loadingEl.style.display = 'none';
    panel.style.display = 'block';
    _lrecRender();
  } else {
    panel.style.display = 'none';
    if (list) list.style.display = '';
    // Re-draw the class list so the empty state / chips come back correctly.
    if (typeof _liveRepaint === 'function') _liveRepaint();
  }
}

// Tab buttons: open (true) or close (false) the recordings panel.
function lrecSet(open) {
  if (!!open !== !!_lrecOpen) lrecToggle();
}

// Render the library: instant paint from cache if present, then refresh from
// the network. Single render path (no duplicated DOM building).
async function _lrecRender() {
  var panel = document.getElementById('live-recordings-panel');
  if (!panel) return;

  var token = _lrecToken();
  if (!token) {
    panel.innerHTML = _lrecMsg('Please log in to see your recordings.');
    return;
  }

  // Instant paint from cache (stale-while-revalidate), like the class list.
  var cached = (typeof ckCacheGet === 'function') ? ckCacheGet('/api/live/classes/recordings/mine') : null;
  var hasCache = !!(cached && cached.success && Array.isArray(cached.courses));
  if (hasCache) {
    _lrecRenderTree(cached.courses);
  } else {
    panel.innerHTML =
      '<div class="lv-loading"><div class="lv-spin-wrap" style="width:48px;height:48px;"><div class="lv-spin" style="width:48px;height:48px;"></div></div><p>Loading recordings…</p></div>';
  }

  if (_lrecLoading) return;
  _lrecLoading = true;
  try {
    var res = await fetch(BASE_URL + '/api/live/classes/recordings/mine', {
      headers: { Authorization: 'Bearer ' + token },
    });
    if (res.status === 503) {
      panel.innerHTML = _lrecMsg('Your teacher hasn\'t set up live classes. Check back soon!', 'Live classes not enabled yet');
      return;
    }
    var data = await res.json().catch(function () { return {}; });
    if (data && data.success && Array.isArray(data.courses)) {
      if (typeof ckCacheSet === 'function') ckCacheSet('/api/live/classes/recordings/mine', data);
      _lrecLoaded = true;
      // Only repaint if the panel is still open (user may have toggled away).
      if (_lrecOpen) _lrecRenderTree(data.courses);
    } else if (!hasCache) {
      panel.innerHTML = _lrecMsg('Could not load recordings. Please try again.');
    }
  } catch (e) {
    if (!hasCache) panel.innerHTML = _lrecMsg('Could not load recordings. Please try again.');
  } finally {
    _lrecLoading = false;
  }
}

// Build the Course → Class → Recording tree into the panel. Courses are
// collapsible; each recording is a play-only row.
function _lrecRenderTree(courses) {
  var panel = document.getElementById('live-recordings-panel');
  if (!panel) return;

  if (!courses || courses.length === 0) {
    panel.innerHTML = _lrecMsg('Recorded classes will appear here once your teacher saves them.', 'No recordings yet');
    return;
  }

  var html = '';
  courses.forEach(function (course, ci) {
    var classes = Array.isArray(course.classes) ? course.classes : [];
    var recCount = 0;
    classes.forEach(function (c) { recCount += (c.recordings ? c.recordings.length : 0); });

    html +=
      '<div class="lrec-course lv-rec-course">' +
        '<div class="lrec-course-head lv-rec-head">' +
          '<span class="lv-rec-folder">📁</span>' +
          '<b>' + sanitize(course.courseTitle || 'Course') + '</b>' +
        '</div>' +
        '<div class="lrec-course-body" id="lrec-body-' + ci + '">';

    classes.forEach(function (c) {
      var recs = Array.isArray(c.recordings) ? c.recordings : [];
      if (recs.length === 0) return;
      html +=
        '<div class="lrec-class">' +
          '<div class="lrec-class-title">🧑‍🏫 ' + sanitize(c.title || 'Live Class') +
            (c.endedAt ? ' <span class="lrec-class-date">· ' + sanitize(_lrecFmtDate(c.endedAt)) + '</span>' : '') +
          '</div>';
      recs.forEach(function (r, ri) {
        var label = 'Recording' + (recs.length > 1 ? ' ' + (ri + 1) : '');
        var dur = (typeof r.duration === 'number' && r.duration > 0) ? _lrecFmtDuration(r.duration) : '';
        // Stash the signed URL on a data-attr and play via a delegated click so
        // we never inject the (long, quoted) URL into an inline onclick.
        // Playable = HLS stream ready, or a full-length MP4 exists. Otherwise
        // it is still being prepared (stitched + converted on the server).
        var playable = r.hlsStatus === 'ready' || !!r.url;
        var preparing = !playable;
        html += '<div class="lrec-row">';
        html +=
          '<button type="button" class="lrec-item' + (preparing ? ' lrec-item-processing' : '') + '" ' +
            'data-url="' + encodeURIComponent(r.url || '') + '" ' +
            'data-rec-id="' + encodeURIComponent(r.id || '') + '" ' +
            'data-class-id="' + encodeURIComponent(c.classId || r.liveClassId || '') + '" ' +
            'data-hls="' + encodeURIComponent(r.hlsStatus || '') + '" ' +
            'data-title="' + encodeURIComponent((c.title || 'Live Class') + ' — ' + label) + '"' +
            (preparing ? ' title="This recording is being prepared. Please check back in a few minutes."' : '') + '>' +
            '<span class="lv-rec-tile">' + (preparing ? '⏳' : '<i class="fas fa-play"></i>') + '</span>' +
            '<span class="lv-rec-txt"><span class="lv-rec-label">' + label + '</span>' +
              (preparing ? '<span class="lv-rec-sub">Processing…</span>' : (dur ? '<span class="lv-rec-sub">⏱ ' + dur + '</span>' : '')) +
            '</span>' +
          '</button>';
        // Host only: delete this recording.
        if (c.canDelete && r.id) {
          html +=
            '<button type="button" class="lrec-del" title="Delete recording" ' +
              'data-rec-id="' + encodeURIComponent(r.id) + '" ' +
              'data-class-id="' + encodeURIComponent(c.classId || r.liveClassId || '') + '" ' +
              'data-title="' + encodeURIComponent((c.title || 'Live Class') + ' — ' + label) + '">' +
              '<i class="fas fa-trash"></i></button>';
        }
        html += '</div>';
      });
      html += '</div>';
    });

    html += '</div></div>';
  });

  panel.innerHTML = html;

  // Delegate play clicks (single listener, no per-item closures/duplication).
  panel.querySelectorAll('.lrec-item').forEach(function (btn) {
    btn.onclick = function () {
      _lrecPlay({
        url: decodeURIComponent(btn.getAttribute('data-url') || ''),
        recId: decodeURIComponent(btn.getAttribute('data-rec-id') || ''),
        classId: decodeURIComponent(btn.getAttribute('data-class-id') || ''),
        hlsStatus: decodeURIComponent(btn.getAttribute('data-hls') || ''),
        title: decodeURIComponent(btn.getAttribute('data-title') || 'Recording'),
      });
    };
  });

  // Host-only delete buttons.
  panel.querySelectorAll('.lrec-del').forEach(function (btn) {
    btn.onclick = function (e) {
      e.stopPropagation();
      _lrecDelete(
        btn,
        decodeURIComponent(btn.getAttribute('data-class-id') || ''),
        decodeURIComponent(btn.getAttribute('data-rec-id') || ''),
        decodeURIComponent(btn.getAttribute('data-title') || 'this recording')
      );
    };
  });

  // Anything still being prepared → refresh the list in a bit so it becomes
  // playable by itself (no manual refresh needed).
  _lrecScheduleProcessingRefresh(panel.querySelector('.lrec-item-processing') != null);
}

var _lrecRefreshTimer = null;
function _lrecScheduleProcessingRefresh(hasProcessing) {
  if (_lrecRefreshTimer) { clearTimeout(_lrecRefreshTimer); _lrecRefreshTimer = null; }
  if (!hasProcessing) return;
  _lrecRefreshTimer = setTimeout(function () {
    _lrecRefreshTimer = null;
    if (!_lrecOpen) return;
    if (typeof ckCacheRemove === 'function') ckCacheRemove('/api/live/classes/recordings/mine');
    _lrecRender();
  }, 60 * 1000);
}

// Host: permanently delete a recording (confirm first), then refresh the list.
async function _lrecDelete(btn, classId, recId, title) {
  if (!classId || !recId) return;
  if (!confirm('Delete "' + title + '"?\n\nThis permanently removes the recording for everyone. It cannot be undone.')) return;
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
  try {
    var res = await fetch(
      BASE_URL + '/api/live/classes/' + encodeURIComponent(classId) + '/recordings/' + encodeURIComponent(recId),
      { method: 'DELETE', headers: { Authorization: 'Bearer ' + _lrecToken() } }
    );
    var data = await res.json().catch(function () { return {}; });
    if (!data || !data.success) {
      alert('⚠️ ' + ((data && data.message) || 'Could not delete the recording.'));
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-trash"></i>';
      return;
    }
    if (typeof ckCacheRemove === 'function') ckCacheRemove('/api/live/classes/recordings/mine');
    _lrecRender();
  } catch (e) {
    alert('⚠️ Could not delete the recording. Please try again.');
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-trash"></i>';
  }
}

// Ask the server for HLS playback auth (CloudFront cookies), exactly like lessons.
async function _lrecGetHlsAuth(classId, recId) {
  try {
    var res = await fetch(
      BASE_URL + '/api/live/classes/' + encodeURIComponent(classId) +
        '/recordings/' + encodeURIComponent(recId) + '/hls-auth',
      { headers: { Authorization: 'Bearer ' + _lrecToken() } }
    );
    return await res.json().catch(function () { return {}; });
  } catch (e) {
    return {};
  }
}

// Collapse/expand a course bucket.
function lrecToggleCourse(ci) {
  var body = document.getElementById('lrec-body-' + ci);
  var caret = document.getElementById('lrec-caret-' + ci);
  if (!body) return;
  var hidden = body.style.display === 'none';
  body.style.display = hidden ? 'block' : 'none';
  if (caret) caret.style.transform = hidden ? '' : 'rotate(-90deg)';
}

// ── Play-only overlay (self-contained; isolated from the course player) ───────

// The hls.js instance of the open recording player (destroyed on close).
var _lrecHls = null;

// Open a full-screen overlay and stream the recording. Same delivery as course
// videos: HLS from CloudFront with signed cookies — hls.js loads the first
// segment, playback starts, then it keeps fetching the next segments (adaptive
// 720/480/360). Falls back to the full MP4 when only that exists.
async function _lrecPlay(rec) {
  var title = rec.title || 'Recording';
  var url = rec.url || '';

  // HLS first (or when the list still says processing — it may be ready now).
  if (rec.recId && rec.classId && typeof Hls !== 'undefined' && Hls.isSupported()) {
    var auth = await _lrecGetHlsAuth(rec.classId, rec.recId);
    if (auth && auth.success && auth.hlsReady && auth.masterUrl && auth.cookies) {
      var cfDomain = '';
      try { cfDomain = new URL(auth.masterUrl).hostname; } catch (e) {}
      if (cfDomain && window.electron && window.electron.setCfCookies) {
        await window.electron.setCfCookies(auth.cookies, cfDomain);
      }
      _lrecOpenPlayer(title, rec, function (video) {
        _lrecHls = new Hls({ startLevel: -1, debug: false });
        _lrecHls.loadSource(auth.masterUrl);
        _lrecHls.attachMedia(video);
        _lrecHls.on(Hls.Events.MANIFEST_PARSED, function () {
          var p = video.play();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        });
        _lrecHls.on(Hls.Events.ERROR, function (_e, data) {
          if (!data || !data.fatal) return;
          console.error('[recordings] HLS fatal error', data.type, data.details);
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) { try { _lrecHls.startLoad(); } catch (e2) {} }
          else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) { try { _lrecHls.recoverMediaError(); } catch (e3) {} }
          else if (url) { _lrecDestroyHls(); video.src = url; video.play().catch(function () {}); }
        });
      });
      return;
    }
    if (!url) {
      alert('⏳ This recording is still being prepared. Please check back in a few minutes.');
      return;
    }
  }

  if (url) {
    _lrecOpenPlayer(title, rec, function (video) { video.src = url; });
  } else {
    alert('⏳ This recording is still being prepared. Please check back in a few minutes.');
  }
}

function _lrecDestroyHls() {
  if (_lrecHls) { try { _lrecHls.destroy(); } catch (e) {} _lrecHls = null; }
}

// Build the overlay: video (with floating reactions) + a "Class chat" panel that
// replays the chat in sync with playback. Then `attach(video)` wires the source.
function _lrecOpenPlayer(title, rec, attach) {
  _lrecClosePlayer(); // never stack two players

  var overlay = document.createElement('div');
  overlay.id = 'lrec-player-overlay';
  overlay.className = 'lrec-player-overlay';
  overlay.onclick = function (e) { if (e.target === overlay) _lrecClosePlayer(); };

  var box = document.createElement('div');
  box.className = 'lrec-player-box';

  var head = document.createElement('div');
  head.className = 'lrec-player-head';
  head.innerHTML = '<span class="lrec-player-title">' + sanitize(title) + '</span>';

  var actions = document.createElement('div');
  actions.className = 'lrec-player-actions';

  var chatBtn = document.createElement('button');
  chatBtn.type = 'button';
  chatBtn.className = 'lrec-player-close';
  chatBtn.title = 'Show / hide chat';
  chatBtn.innerHTML = '<i class="fas fa-comments"></i>';

  var fsBtn = document.createElement('button');
  fsBtn.type = 'button';
  fsBtn.className = 'lrec-player-close';
  fsBtn.title = 'Full screen (video + chat)';
  fsBtn.innerHTML = '<i class="fas fa-expand"></i>';
  fsBtn.onclick = function () {
    if (document.fullscreenElement) { document.exitFullscreen().catch(function () {}); }
    else if (box.requestFullscreen) { box.requestFullscreen().catch(function () {}); }
  };

  var closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'lrec-player-close';
  closeBtn.title = 'Close';
  closeBtn.innerHTML = '<i class="fas fa-times"></i>';
  closeBtn.onclick = _lrecClosePlayer;

  actions.appendChild(chatBtn);
  actions.appendChild(fsBtn);
  actions.appendChild(closeBtn);
  head.appendChild(actions);

  var body = document.createElement('div');
  body.className = 'lrec-player-body';

  var stage = document.createElement('div');
  stage.className = 'lrec-player-stage';

  var video = document.createElement('video');
  video.className = 'lrec-player-video';
  video.controls = true;
  video.autoplay = true;
  video.setAttribute('controlslist', 'nodownload'); // play-only (no download)
  video.setAttribute('disablepictureinpicture', '');

  var reactLayer = document.createElement('div');
  reactLayer.className = 'lrec-react-layer';

  stage.appendChild(video);
  stage.appendChild(reactLayer);

  var chat = document.createElement('div');
  chat.className = 'lrec-chat';
  chat.innerHTML =
    '<div class="lrec-chat-head"><i class="fas fa-comments"></i> Class chat</div>' +
    '<div class="lrec-chat-list"><div class="lrec-chat-empty">Loading chat…</div></div>';
  chatBtn.onclick = function () { chat.classList.toggle('hidden'); };

  body.appendChild(stage);
  body.appendChild(chat);
  box.appendChild(head);
  box.appendChild(body);
  overlay.appendChild(box);
  document.body.appendChild(overlay);

  // Wire the source (HLS via hls.js, or a plain MP4 URL) now the element is live.
  try { attach(video); } catch (e) { console.error('[recordings] could not start playback', e); }

  // Chat + reactions replay (best-effort — playback never depends on it).
  _lrecStartReplay(rec, video, chat.querySelector('.lrec-chat-list'), reactLayer);

  // Esc closes the player (when not in full screen — there Esc just exits it).
  document.addEventListener('keydown', _lrecPlayerKeydown, true);
}

function _lrecPlayerKeydown(e) {
  if (e.key === 'Escape' && !document.fullscreenElement) _lrecClosePlayer();
}

// ── Chat + reaction replay, synced to the video time ──────────────────────────
var _lrecReplay = null; // { video, onTime, onSeek }

async function _lrecStartReplay(rec, video, list, reactLayer) {
  if (!rec || !rec.classId || !rec.recId || !list) return;
  var data = null;
  try {
    var res = await fetch(
      BASE_URL + '/api/live/classes/' + encodeURIComponent(rec.classId) +
        '/recordings/' + encodeURIComponent(rec.recId) + '/replay',
      { headers: { Authorization: 'Bearer ' + _lrecToken() } }
    );
    data = await res.json().catch(function () { return null; });
  } catch (e) { data = null; }
  if (!document.body.contains(list)) return; // player closed meanwhile

  var chat = (data && data.success && Array.isArray(data.chat)) ? data.chat : [];
  var reactions = (data && data.success && Array.isArray(data.reactions)) ? data.reactions : [];
  if (!data || !data.success) {
    list.innerHTML = '<div class="lrec-chat-empty">Chat is not available for this recording.</div>';
  } else if (chat.length === 0) {
    list.innerHTML = '<div class="lrec-chat-empty">No chat messages in this class.</div>';
  } else {
    list.innerHTML = '<div class="lrec-chat-empty">Messages appear here as the video plays.</div>';
  }

  var shown = 0;      // how many chat messages are currently rendered
  var lastT = 0;      // last seen playback time (for reaction triggering)

  function render(upto) {
    // Show every message whose time has come (re-render from scratch on seek back).
    var n = 0;
    while (n < chat.length && chat[n].offsetSec <= upto) n++;
    if (n === shown) return;
    if (n < shown || shown === 0) {
      list.innerHTML = '';
      shown = 0;
      if (n === 0) {
        list.innerHTML = '<div class="lrec-chat-empty">Messages appear here as the video plays.</div>';
        return;
      }
    }
    for (var i = shown; i < n; i++) list.appendChild(_lrecChatRow(chat[i]));
    shown = n;
    list.scrollTop = list.scrollHeight;
  }

  function onTime() {
    var t = video.currentTime || 0;
    render(t);
    // Float reactions crossed during NORMAL playback (not on big seeks).
    if (t > lastT && t - lastT < 2) {
      for (var i = 0; i < reactions.length; i++) {
        var r = reactions[i];
        if (r.offsetSec > lastT && r.offsetSec <= t) _lrecFloat(reactLayer, r.emoji);
      }
    }
    lastT = t;
  }
  function onSeek() { lastT = video.currentTime || 0; render(lastT); }

  video.addEventListener('timeupdate', onTime);
  video.addEventListener('seeked', onSeek);
  _lrecReplay = { video: video, onTime: onTime, onSeek: onSeek };
  onSeek();
}

function _lrecChatRow(m) {
  var row = document.createElement('div');
  row.className = 'lrec-chat-msg';
  var who = sanitize(m.senderName || 'User') + (m.senderRole === 'teacher' ? ' · Teacher' : '');
  row.innerHTML =
    '<div class="lrec-chat-who">' + who +
      '<span class="lrec-chat-time">' + _lrecFmtDuration(m.offsetSec || 0) + '</span></div>' +
    '<div class="lrec-chat-text">' + sanitize(m.message || '') + '</div>';
  return row;
}

function _lrecFloat(layer, emoji) {
  if (!layer || !emoji) return;
  var el = document.createElement('div');
  el.className = 'lrec-react-float';
  el.textContent = emoji;
  el.style.left = (40 + Math.floor(Math.random() * 30)) + '%';
  layer.appendChild(el);
  setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2200);
}

function _lrecStopReplay() {
  if (_lrecReplay && _lrecReplay.video) {
    try { _lrecReplay.video.removeEventListener('timeupdate', _lrecReplay.onTime); } catch (e) {}
    try { _lrecReplay.video.removeEventListener('seeked', _lrecReplay.onSeek); } catch (e) {}
  }
  _lrecReplay = null;
}

function _lrecClosePlayer() {
  _lrecStopReplay();
  if (document.fullscreenElement) { try { document.exitFullscreen().catch(function () {}); } catch (e) {} }
  _lrecDestroyHls();
  var overlay = document.getElementById('lrec-player-overlay');
  if (overlay) {
    var v = overlay.querySelector('video');
    if (v) { try { v.pause(); v.src = ''; v.load(); } catch (e) {} }
    overlay.remove();
  }
  document.removeEventListener('keydown', _lrecPlayerKeydown, true);
}

// ── Small helpers ─────────────────────────────────────────────────────────────

function _lrecMsg(text, title) {
  // Website look: big emoji + title + text in a soft card.
  return '<div class="lv-state">' +
    '<div class="lv-state-ic">🎞️</div>' +
    '<h3>' + sanitize(title || 'Recordings') + '</h3>' +
    '<p>' + sanitize(text) + '</p></div>';
}

function _lrecMsgOld(text) {
  return '<div style="text-align:center;color:var(--muted);padding:40px 16px;border:1px dashed var(--border);' +
    'border-radius:12px;background:rgba(255,255,255,0.02);">' + sanitize(text) + '</div>';
}

function _lrecFmtDate(iso) {
  if (!iso) return '';
  try {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch (e) { return ''; }
}

function _lrecFmtDuration(seconds) {
  var s = Math.max(0, Math.floor(seconds));
  var m = Math.floor(s / 60);
  var sec = s % 60;
  var h = Math.floor(m / 60);
  var mm = m % 60;
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  if (h > 0) return h + ':' + pad(mm) + ':' + pad(sec);
  return m + ':' + pad(sec);
}

// NOTE: the recordings panel is deliberately NOT auto-closed on list refreshes
// or page (re)navigation. It stays open until the user explicitly presses the
// Recordings button again (lrecToggle) — so a background/list refresh can never
// dismiss it. The panel overlays the class list; the list is simply hidden while
// it is open and restored by lrecToggle on close.
