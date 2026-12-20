/**
 * CodingKida Desktop — Video Player
 * HLS/direct video playback, lesson tab switching, video opening, streak tracking.
 */

// Lazy load state for lesson tabs
var _currentLessonForTabs = null;
var _tabDataLoaded = { quiz: false, exercise: false, streak: false, rate: false };

// ─── HLS / Video Player ───────────────────────────────────────────────────────
var _hlsInstance = null; // not used anymore — kept for compatibility
var _currentVideoData = null;
let _currentLessonContext = null;
let _pendingLessonComplete = null;
let _lessonMarkedComplete = false;

/** Pause the lesson video. */
function _vpPauseLesson() {
  try {
    var v = document.getElementById('video-player');
    if (v && !v.paused) v.pause();
  } catch (e) {}
}

// The lesson video pauses when the student STARTS the quiz or an exercise (first
// answer picked, typing, Run / Submit) — opening the tab alone does not pause it —
// and plays again once the quiz is completed or the exercise is passed, but only
// if it was this that paused it.
var _vpPausedByPractice = null; // the video source that was playing when we paused it
function _vpPauseForPractice() {
  try {
    var v = document.getElementById('video-player');
    if (v && !v.paused) { v.pause(); _vpPausedByPractice = v.currentSrc || v.src || 'video'; }
  } catch (e) {}
}
function _vpResumeAfterPractice() {
  var was = _vpPausedByPractice;
  if (!was) return;
  _vpPausedByPractice = null;
  try {
    var v = document.getElementById('video-player');
    var sameVideo = v && (v.currentSrc || v.src || 'video') === was; // never start another lesson's video
    var onVideoPage = typeof getCurrentActivePage !== 'function' || getCurrentActivePage() === 'video';
    if (sameVideo && v.paused && !v.ended && onVideoPage) v.play().catch(function () {});
  } catch (e) {}
}
// Typing in an exercise (plain answer box or the coding editor) counts as starting it.
document.addEventListener('input', function (e) {
  try {
    var t = e.target;
    if (t && t.closest && t.closest('#vp-exercise') && !t._ckPracticeStarted) {
      t._ckPracticeStarted = true;
      _vpPauseForPractice();
    }
  } catch (err) {}
}, true);

// Window minimised: Codo stops talking and the lesson video pauses; the video
// carries on when the student comes back (same as the mobile app going to background).
var _vpPausedByHide = false;
document.addEventListener('visibilitychange', function () {
  try {
    var v = document.getElementById('video-player');
    if (document.hidden) {
      if (typeof _codoStopAll === 'function') _codoStopAll();
      if (v && !v.paused) { v.pause(); _vpPausedByHide = true; }
    } else if (_vpPausedByHide) {
      _vpPausedByHide = false;
      var onVideoPage = typeof getCurrentActivePage === 'function' && getCurrentActivePage() === 'video';
      var quizOpen = (document.getElementById('quiz-fullscreen-modal') || {}).style;
      if (v && v.paused && onVideoPage && !(quizOpen && quizOpen.display === 'flex')) v.play().catch(function () {});
    }
  } catch (e) {}
});

function switchVpTab(el, panelId) {
  // Changing tabs stops Codo's voice (it never keeps talking on another tab).
  // Opening Quiz / Exercise does not pause the video; starting to answer does.
  try { if (typeof _codoStopAll === 'function') _codoStopAll(); } catch (e) {}
  el.closest('.vp-tabs').querySelectorAll('.vp-tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  document.querySelectorAll('.vp-tab-panel').forEach(p => p.classList.remove('active'));
  const panel = document.getElementById(panelId);
  if (panel) panel.classList.add('active');

  // Clicking the Quiz tab auto-opens the full-screen quiz overlay (mobile-like).
  // Guarded so a manual Close stays closed until the tab is re-opened.
  if (panelId === 'vp-quiz') {
    setTimeout(function () {
      try {
        if (typeof openQuizFullscreen === 'function' &&
            !_quizFullscreenManuallyClosed &&
            document.querySelector('#vp-quiz .quiz-question-card')) {
          openQuizFullscreen();
        }
      } catch (e) {}
    }, 350); // small delay so the quiz DOM is rendered first
  } else {
    // Leaving the quiz tab — allow auto-open again next time it's clicked.
    _quizFullscreenManuallyClosed = false;
  }

  // Lazy load: fetch data on first tab click
  if (_currentLessonForTabs) {
    const lessonId = _currentLessonForTabs.lessonId;
    const token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
    if (panelId === 'vp-quiz' && !_tabDataLoaded.quiz) {
      _tabDataLoaded.quiz = true;
      _lazyLoadQuiz(lessonId, token);
    } else if (panelId === 'vp-exercise' && !_tabDataLoaded.exercise) {
      _tabDataLoaded.exercise = true;
      _lazyLoadExercise(lessonId, token);
    } else if (panelId === 'vp-rate' && !_tabDataLoaded.rate) {
      // Guard so reviews only fetch once per lesson — not on every tab click.
      _tabDataLoaded.rate = true;
      _initLessonRateTab();
    } else if (panelId === 'vp-doubts') {
      // Lazy-init the lesson Q&A doubt chat (loads history + opens live stream).
      if (typeof initLessonChat === 'function') initLessonChat(lessonId);
    }
  }
}

// Backend-provided "has the user attempted this lesson's quiz" flag (persistent,
// from the QuizAttempt table). Used by renderQuizTab so it survives reinstalls.
var _vpQuizAttempted = false;

// Prefetch a lesson's signed "play" data into the 45-min cache (warm-up only).
// Skips the network call if a FRESH cached entry already exists. Never throws.
// HLS auth (CloudFront signed cookies) cache. The server issues cookies valid
// for 4h; reusing them for 3h is safe. Lets "Next lesson" skip the /hls-auth
// round trip because it was fetched in the background while the current lesson
// played. IMPORTANT: this only CACHES the cookies — it never calls
// setCfCookies. The main process holds one cookie set at a time, so applying a
// prefetched lesson's cookies would break the video currently playing.
var _hlsAuthCache = {};
var HLS_AUTH_TTL_MS = 3 * 60 * 60 * 1000;
async function _getHlsAuth(lessonId) {
  var k = (typeof getCurrentUserId === 'function' ? getCurrentUserId() : '') + ':' + lessonId;
  var hit = _hlsAuthCache[k];
  if (hit && Date.now() - hit.at < HLS_AUTH_TTL_MS) return hit.data;
  var res = await CoursesAPI.getLessonHlsAuth(lessonId);
  if (res && res.success && res.hlsReady && res.masterUrl && res.cookies) {
    _hlsAuthCache[k] = { at: Date.now(), data: res };
  }
  return res;
}

async function _prefetchLessonPlay(lessonId) {
  if (!lessonId) return;
  var key = '/api/lessons/' + lessonId + '/play';
  try {
    var res = ckCacheGet(key);
    var fresh = res && res.success && res._cachedAt && (Date.now() - res._cachedAt < 45 * 60 * 1000);
    if (!fresh) {
      res = await CoursesAPI.getLessonPlay(lessonId);
      if (res && res.success) {
        res._cachedAt = Date.now();
        ckCacheSet(key, res);
      }
    }
    // HLS lesson → also warm its cookies so the click-to-play has no auth wait.
    if (res && res.success && res.lesson && res.lesson.hlsMasterUrl) {
      await _getHlsAuth(lessonId);
    }
  } catch { /* prefetch is best-effort — never surface errors */ }
}

/**
 * Warm the signed "play" URLs for ALL playable lessons in a module, in
 * parallel, the moment the user expands that module. A module has only ~3-4
 * lessons, so this is a small, safe burst — and it makes the subsequent click
 * on any lesson in the module play (near-)instantly, since the signed URL is
 * already in the 45-min cache that openVideoFromBackend reads.
 *
 * - Only prefetches accessible lessons (enrolled OR free; skips locked ones).
 * - _prefetchLessonPlay already de-dupes against a fresh cache, so re-expanding
 *   a module costs nothing.
 * - Guarded against double-prefetch per module within this view.
 *
 * @param mod       a module object: { id, lessons: [{ id, isFree, hasVideo }] }
 * @param isEnrolled whether the viewer is enrolled in the course
 */
function _prefetchModuleLessons(mod, isEnrolled) {
  if (!mod || !mod.id) return;
  var lessons = (mod.lessons || []).filter(function (l) {
    return l && l.id && (isEnrolled || l.isFree || l.hasVideo || l.videoUrl);
  });
  // Fire in parallel — tiny count (~3-4), best-effort, never blocks the UI.
  // _prefetchLessonPlay self-skips when the cache is still fresh and re-fetches
  // when stale, so repeated expands are cheap and self-healing (no extra guard).
  lessons.forEach(function (l) { _prefetchLessonPlay(l.id); });
}

async function _lazyLoadQuiz(lessonId, token) {
  const el = document.getElementById('vp-quiz');
  // Cache-first: show cached quiz data instantly
  var cacheKey = '/api/quiz?lessonId=' + lessonId;
  var cached = ckCacheGet(cacheKey);
  if (cached && cached.success && cached.quizzes && cached.quizzes.length > 0) {
    _vpQuizAttempted = !!cached.attempted;
    // Keep Codo's quiz-done flag in sync with the cached attempted state.
    if (typeof _codoQuizDone !== 'undefined') {
      if (_vpQuizAttempted) _codoQuizDone = true;
      // else leave _codoQuizDone as set by _codoResetLessonState (localStorage check)
    }
    renderQuizTab(cached.quizzes);
    // If cache is fresh, skip API call
    if (ckCacheIsFresh(cacheKey)) return;
  } else {
    _vpQuizAttempted = false;
    if (el) el.innerHTML = '<div class="tab-card" style="text-align:center;padding:30px 20px;">' +
      '<i class="fas fa-spinner fa-spin" style="font-size:1.5rem;color:rgba(167,139,250,0.6);margin-bottom:14px;display:block;"></i>' +
      '<div style="color:var(--muted);font-size:0.85rem;font-weight:600;">Loading quiz...</div>' +
      '<div style="margin-top:16px;"><div class="skeleton-shimmer" style="width:80%;height:12px;margin:0 auto 8px;border-radius:6px;"></div><div class="skeleton-shimmer" style="width:60%;height:12px;margin:0 auto 8px;border-radius:6px;"></div><div class="skeleton-shimmer" style="width:70%;height:12px;margin:0 auto;border-radius:6px;"></div></div>' +
      '</div>';
  }
  try {
    const quizRes = await fetch(BASE_URL + '/api/quiz?lessonId=' + lessonId, {
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    });
    const quizData = await quizRes.json();
    if (quizData.success && quizData.quizzes && quizData.quizzes.length > 0) {
      ckCacheSet(cacheKey, quizData);
      _vpQuizAttempted = !!quizData.attempted; // persistent flag from backend
      // If the backend confirms this quiz was already attempted, mark Codo as
      // done so it never prompts the student to take it again.
      if (_vpQuizAttempted && typeof _codoQuizDone !== 'undefined') _codoQuizDone = true;
      renderQuizTab(quizData.quizzes);
    } else {
      renderQuizTab(null);
    }
  } catch { if (!cached) renderQuizTab(null); }
}

async function _lazyLoadExercise(lessonId, token) {
  const el = document.getElementById('vp-exercise');
  // Cache-first: show cached exercise data instantly
  var cacheKey = '/api/exercise?lessonId=' + lessonId;
  var cached = ckCacheGet(cacheKey);
  if (cached && cached.success && cached.exercises && cached.exercises.length > 0) {
    renderExerciseTab(cached.exercises);
    if (ckCacheIsFresh(cacheKey)) return;
  } else {
    if (el) el.innerHTML = '<div class="tab-card" style="text-align:center;padding:30px 20px;">' +
      '<i class="fas fa-spinner fa-spin" style="font-size:1.5rem;color:rgba(167,139,250,0.6);margin-bottom:14px;display:block;"></i>' +
      '<div style="color:var(--muted);font-size:0.85rem;font-weight:600;">Loading exercise...</div>' +
      '<div style="margin-top:16px;"><div class="skeleton-shimmer" style="width:80%;height:12px;margin:0 auto 8px;border-radius:6px;"></div><div class="skeleton-shimmer" style="width:60%;height:12px;margin:0 auto 8px;border-radius:6px;"></div><div class="skeleton-shimmer" style="width:70%;height:12px;margin:0 auto;border-radius:6px;"></div></div>' +
      '</div>';
  }
  try {
    const exRes = await fetch(BASE_URL + '/api/exercise?lessonId=' + lessonId, {
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    });
    const exData = await exRes.json();
    if (exData.success && exData.exercises && exData.exercises.length > 0) {
      ckCacheSet(cacheKey, exData);
      renderExerciseTab(exData.exercises);
    } else {
      renderExerciseTab(null);
    }
  } catch { if (!cached) renderExerciseTab(null); }
}

function _destroyHls() {
  if (_hlsInstance) {
    try { _hlsInstance.destroy(); } catch {}
    _hlsInstance = null;
  }
}

function _setHlsStatus(msg) {
  var el = document.getElementById('video-hls-status');
  if (!el) return;
  if (msg) { el.textContent = msg; el.style.display = 'block'; }
  else { el.style.display = 'none'; el.textContent = ''; }
}

// ─── Custom Video Player ────────────────────────────────────────────────────
var _vpCurrentUrl = '';
var _vpCurrentQuality = 'Original';
var _vpQualityUrls = {};
var _vpQualityMenuOpen = false;
var _vpIdleTimer = null;
var _vpHlsQualities = []; // HLS variant names (e.g. ['720p','480p','360p'])

function _vpGetEl() { return document.getElementById('video-player'); }
function _vpFmt(s) { if(!s||isNaN(s))return'0:00'; var m=Math.floor(s/60),ss=Math.floor(s%60); return m+':'+(ss<10?'0':'')+ss; }
// Show/hide the video loading spinner overlay.
function _vpShowLoading(show) { var el=document.getElementById('vp-loading'); if(el) el.style.display = show ? 'flex' : 'none'; }

function _vpClickVideo(e) {
  if (e.target.closest('#vp-controls') || e.target.closest('button') || e.target.closest('input')) return;
  _vpTogglePlay(e);
}
function _vpTogglePlay(e) { if(e)e.stopPropagation(); var v=_vpGetEl();if(!v)return; if(v.paused)v.play().catch(function(){});else v.pause(); }
function _vpSkip(e,s) { if(e)e.stopPropagation(); var v=_vpGetEl();if(!v)return; v.currentTime=Math.max(0,Math.min(v.duration||0,v.currentTime+s)); }
function _vpMute(e) { if(e)e.stopPropagation(); var v=_vpGetEl();if(!v)return; v.muted=!v.muted; document.getElementById('vp-vol-range').value=v.muted?0:v.volume; _vpUpdVolIcon(); }
function _vpVolChange(val) { var v=_vpGetEl();if(!v)return; v.volume=parseFloat(val); v.muted=(val==0); _vpUpdVolIcon(); }
function _vpUpdVolIcon() { var v=_vpGetEl();if(!v)return; var i=document.getElementById('vp-vol-icon');if(!i)return; i.className='fas '+(v.muted||v.volume===0?'fa-volume-mute':v.volume<0.5?'fa-volume-down':'fa-volume-up'); }
function _vpPiP(e) { if(e)e.stopPropagation(); var v=_vpGetEl();if(!v)return; if(document.pictureInPictureElement)document.exitPictureInPicture().catch(function(){});else if(v.requestPictureInPicture)v.requestPictureInPicture().catch(function(){}); }
function _vpFS(e) { if(e)e.stopPropagation(); var w=document.getElementById('custom-video-player');if(!w)return; if(document.fullscreenElement)document.exitFullscreen();else w.requestFullscreen().catch(function(){}); }

function _vpSeek(e) {
  e.stopPropagation();
  var v=_vpGetEl(),bar=document.getElementById('vp-progress-bar-wrap');if(!v||!v.duration||!bar)return;
  var r=bar.getBoundingClientRect(),pct=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));
  v.currentTime=pct*v.duration;
}
function _vpHoverProgress(e) {
  var v=_vpGetEl(),bar=document.getElementById('vp-progress-bar-wrap'),tt=document.getElementById('vp-hover-time');
  if(!v||!v.duration||!bar||!tt)return;
  var r=bar.getBoundingClientRect(),pct=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));
  tt.style.display='block'; tt.style.left=(pct*100)+'%'; tt.textContent=_vpFmt(pct*v.duration);
}
function _vpLeaveProgress() { var tt=document.getElementById('vp-hover-time');if(tt)tt.style.display='none'; }

function _vpToggleQualityMenu(e) { if(e)e.stopPropagation(); var m=document.getElementById('vp-quality-menu');if(!m)return; _vpQualityMenuOpen=!_vpQualityMenuOpen; m.style.display=_vpQualityMenuOpen?'block':'none'; }

// ─── Playback Speed ──────────────────────────────────────────────────────────
var _vpSpeedMenuOpen = false;
var _vpCurrentSpeed = 1;
var VP_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function _vpToggleSpeedMenu(e) {
  if (e) e.stopPropagation();
  var m = document.getElementById('vp-speed-menu'); if (!m) return;
  _vpSpeedMenuOpen = !_vpSpeedMenuOpen;
  if (_vpSpeedMenuOpen) { _vpBuildSpeedMenu(); m.style.display = 'block'; }
  else m.style.display = 'none';
}

function _vpBuildSpeedMenu() {
  var menu = document.getElementById('vp-speed-menu'); if (!menu) return;
  menu.innerHTML = '<div style="font-size:0.65rem;color:rgba(255,255,255,0.4);padding:3px 12px 6px;font-weight:700;text-transform:uppercase;">Speed</div>';
  VP_SPEEDS.forEach(function(s) {
    var isA = s === _vpCurrentSpeed;
    var item = document.createElement('div');
    item.style.cssText = 'padding:8px 14px;font-size:0.82rem;cursor:pointer;color:'+(isA?'#4ade80':'#fff')+';font-weight:'+(isA?'700':'400')+';display:flex;align-items:center;justify-content:space-between;';
    item.innerHTML = (s === 1 ? '1x (Normal)' : s + 'x') + (isA ? ' <i class="fas fa-check" style="color:#4ade80;font-size:0.7rem;"></i>' : '');
    item.onmouseover = function(){ item.style.background='rgba(255,255,255,0.08)'; };
    item.onmouseout  = function(){ item.style.background='none'; };
    item.onclick = function(ev){ ev.stopPropagation(); _vpSetSpeed(s); };
    menu.appendChild(item);
  });
}

function _vpSetSpeed(s) {
  var v = _vpGetEl(); if (!v) return;
  _vpCurrentSpeed = s;
  v.playbackRate = s;
  var lbl = document.getElementById('vp-speed-label');
  if (lbl) lbl.textContent = s === 1 ? '1x' : s + 'x';
  var menu = document.getElementById('vp-speed-menu');
  if (menu) menu.style.display = 'none';
  _vpSpeedMenuOpen = false;
}

// Close speed menu when clicking outside
document.addEventListener('click', function(e) {
  if (_vpSpeedMenuOpen && !e.target.closest('#vp-speed-wrap')) {
    var m = document.getElementById('vp-speed-menu');
    if (m) m.style.display = 'none';
    _vpSpeedMenuOpen = false;
  }
});

function _vpSetQuality(label, url) {
  var v = _vpGetEl(); if (!v) return;
  var t = v.currentTime, p = !v.paused;
  _vpShowLoading(true);
  _vpCurrentQuality = label;
  document.getElementById('vp-quality-label').textContent = label === 'Auto' ? '⚡ Auto' : label;
  document.getElementById('vp-quality-menu').style.display = 'none';
  _vpQualityMenuOpen = false;

  if (_hlsInstance) {
    // HLS mode — lock to a specific rendition level, or -1 for Auto (adaptive).
    if (label === 'Auto') {
      _hlsInstance.currentLevel = -1;
      _hlsInstance.nextLevel = -1;
    } else {
      // hls.js sorts levels by bandwidth ASCENDING (lowest first):
      //   level 0 = 360p (800k), level 1 = 480p (1400k), level 2 = 720p (2800k)
      // _vpHlsQualities is server order DESCENDING: ['720p','480p','360p']
      // So we reverse the index: 720p→last level, 360p→first level.
      var levels = _hlsInstance.levels || [];
      var idx = -1;
      if (levels.length > 0) {
        // Sort levels by bandwidth desc to match our quality name order
        var sorted = levels.slice().sort(function(a,b){ return b.bitrate - a.bitrate; });
        var nameIdx = _vpHlsQualities ? _vpHlsQualities.indexOf(label) : -1;
        if (nameIdx !== -1 && nameIdx < sorted.length) {
          // Find this sorted level's real index in hls.levels
          idx = levels.indexOf(sorted[nameIdx]);
        }
      }
      if (idx === -1) idx = levels.length - 1; // fallback: highest level
      _hlsInstance.currentLevel = idx;
      _hlsInstance.nextLevel = idx;
    }
    _vpShowLoading(false);
  } else {
    // MP4 fallback mode — swap src as before.
    _vpCurrentUrl = url;
    v.src = url; v.currentTime = t;
    if (p) v.play().catch(function(){});
  }
  _vpBuildQualityMenu();
}

function _vpBuildQualityMenu() {
  var menu = document.getElementById('vp-quality-menu'); if (!menu) return;
  menu.innerHTML = '<div style="font-size:0.65rem;color:rgba(255,255,255,0.4);padding:3px 12px 6px;font-weight:700;text-transform:uppercase;">Quality</div>';
  var entries = [];

  if (_hlsInstance) {
    // HLS mode: Auto + each quality name from the server ladder.
    // We use _vpHlsQualities (set from the /play response, e.g. ['720p','480p','360p'])
    // rather than hls.levels[i].height because fMP4 variant heights may be 0
    // until the variant playlists are fetched — _vpHlsQualities is always correct.
    entries.push({ label: 'Auto' });
    var qNames = _vpHlsQualities && _vpHlsQualities.length
      ? _vpHlsQualities
      : ['720p', '480p', '360p']; // safe fallback if server didn't send names
    qNames.forEach(function(q) { entries.push({ label: q }); });
  } else {
    // MP4 fallback mode — same as original
    var qKeys = Object.keys(_vpQualityUrls || {});
    if (qKeys.length) {
      var mpOrder = ['720p','480p','360p'];
      mpOrder.forEach(function(q){ if(_vpQualityUrls[q]) entries.push({label:q, url:_vpQualityUrls[q]}); });
      qKeys.forEach(function(q){ if(mpOrder.indexOf(q)===-1) entries.push({label:q, url:_vpQualityUrls[q]}); });
    } else {
      entries.push({ label:'Original', url:window._vpOriginalUrl||_vpCurrentUrl });
    }
  }

  entries.forEach(function(en) {
    var isA = en.label === _vpCurrentQuality;
    var displayLabel = en.label === 'Auto' ? '⚡ Auto' : en.label;
    var subText = en.label === 'Auto' ? '<div style="font-size:0.7rem;color:rgba(255,255,255,0.35);margin-top:1px;">Adjusts to your network</div>' : '';
    var item = document.createElement('div');
    item.style.cssText = 'padding:8px 14px;font-size:0.82rem;cursor:pointer;color:'+(isA?'#4ade80':'#fff')+';font-weight:'+(isA?'700':'400')+';display:flex;align-items:center;justify-content:space-between;';
    item.innerHTML = '<div>' + displayLabel + subText + '</div>' + (isA ? '<i class="fas fa-check" style="color:#4ade80;font-size:0.7rem;"></i>' : '');
    item.onmouseover = function(){ item.style.background='rgba(255,255,255,0.08)'; };
    item.onmouseout  = function(){ item.style.background='none'; };
    item.onclick = function(e){ e.stopPropagation(); _vpSetQuality(en.label, en.url || ''); };
    menu.appendChild(item);
  });
}

function _vpInitPlayer(videoEl) {
  if (videoEl._vpInit) return;
  videoEl._vpInit = true;
  videoEl.addEventListener('play', function(){ document.getElementById('vp-play-icon').className='fas fa-pause'; });
  videoEl.addEventListener('pause', function(){ document.getElementById('vp-play-icon').className='fas fa-play'; });
  // Loading spinner lifecycle — hide once playable, show while buffering.
  videoEl.addEventListener('canplay', function(){ _vpShowLoading(false); });
  videoEl.addEventListener('playing', function(){ _vpShowLoading(false); });
  videoEl.addEventListener('loadeddata', function(){ _vpShowLoading(false); });
  videoEl.addEventListener('waiting', function(){ _vpShowLoading(true); });   // re-buffering mid-play
  videoEl.addEventListener('error', function(){ _vpShowLoading(false); });     // don't spin forever on failure
  videoEl.addEventListener('timeupdate', function(){
    // XP: award lesson-watch (+10) once when ~80% watched (frontend-only, anti-farm via action key)
    if(_pendingLessonComplete&&videoEl.duration&&videoEl.currentTime/videoEl.duration>=0.8&&typeof awardXP==='function'){
      var _wc=(_currentLessonContext&&_currentLessonContext.courseId)?_currentLessonContext.courseId:'x';
      awardXP('lesson-watch:'+_wc+':'+_pendingLessonComplete, XP_REWARDS.lessonWatch80);
    }
    if(!_lessonMarkedComplete&&_pendingLessonComplete&&videoEl.duration&&videoEl.currentTime/videoEl.duration>=0.9){_lessonMarkedComplete=true;markLessonComplete(_pendingLessonComplete);if(typeof codoMarkLessonComplete==='function')codoMarkLessonComplete();}
    var pct=videoEl.duration?(videoEl.currentTime/videoEl.duration)*100:0;
    var pb=document.getElementById('vp-prog-bar');if(pb)pb.style.width=pct+'%';
    var tm=document.getElementById('vp-time');if(tm)tm.textContent=_vpFmt(videoEl.currentTime)+' / '+_vpFmt(videoEl.duration);
  });
  videoEl.addEventListener('progress', function(){
    if(videoEl.buffered.length>0&&videoEl.duration){var bp=(videoEl.buffered.end(videoEl.buffered.length-1)/videoEl.duration)*100;var bb=document.getElementById('vp-buf-bar');if(bb)bb.style.width=bp+'%';}
  });
  document.addEventListener('fullscreenchange', function(){var i=document.getElementById('vp-fs-icon');if(i)i.className=document.fullscreenElement?'fas fa-compress':'fas fa-expand';});
  document.addEventListener('click', function(e){if(_vpQualityMenuOpen&&!e.target.closest('#vp-quality-wrap')){document.getElementById('vp-quality-menu').style.display='none';_vpQualityMenuOpen=false;}});
  // Auto-hide controls after 3s of no mouse movement
  var wrap=document.getElementById('custom-video-player');
  wrap.addEventListener('mousemove',function(){wrap.classList.remove('vp-idle');clearTimeout(_vpIdleTimer);_vpIdleTimer=setTimeout(function(){if(!videoEl.paused)wrap.classList.add('vp-idle');},3000);});
  wrap.addEventListener('mouseleave',function(){if(!videoEl.paused)wrap.classList.add('vp-idle');});
  // Keyboard
  document.addEventListener('keydown',function(e){
    var w=document.getElementById('custom-video-player');if(!w||w.style.display==='none')return;
    if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA')return;
    if(e.code==='Space'){e.preventDefault();_vpTogglePlay();}
    else if(e.code==='ArrowRight')_vpSkip(null,10);
    else if(e.code==='ArrowLeft')_vpSkip(null,-10);
    else if(e.code==='KeyF')_vpFS();
    else if(e.code==='KeyM')_vpMute();
  });
}

// Backward compat no-op
function _renderQualityControls(qualityUrls, directUrl) {}

async function loadVideo(url, hlsMasterUrl, hlsQualities) {
  var iframe = document.getElementById('video-iframe');
  var customPlayer = document.getElementById('custom-video-player');
  var videoEl = document.getElementById('video-player');
  if (!iframe || !videoEl || !customPlayer) return;

  _setHlsStatus(null);
  _destroyHls(); // clean up any prior hls.js instance
  // Clear any stale MP4 src so hls.js starts clean (prevents old source
  // from playing briefly while hls.js loads the new manifest).
  videoEl.src = ''; videoEl.load(); videoEl.playbackRate = 1;

  if (!url && !hlsMasterUrl) {
    iframe.src = ''; iframe.style.display = 'block';
    customPlayer.style.display = 'none';
    return;
  }

  // YouTube — iframe only
  if (url && (url.includes('youtube') || url.includes('youtu.be'))) {
    iframe.src = url.includes('?') ? url + '&rel=0' : url + '?rel=0';
    iframe.style.display = 'block';
    customPlayer.style.display = 'none';
    videoEl.src = '';
    return;
  }

  iframe.style.display = 'none';
  iframe.src = '';
  customPlayer.style.display = 'block';

  _vpQualityUrls = (_currentVideoData && _currentVideoData.qualityUrls) ? _currentVideoData.qualityUrls : {};
  _vpHlsQualities = hlsQualities || [];
  _lessonMarkedComplete = false;
  _vpShowLoading(true);

  // Init custom player events (once)
  _vpInitPlayer(videoEl);

  // Reset UI
  var pi = document.getElementById('vp-play-icon'); if(pi) pi.className = 'fas fa-play';
  var pb = document.getElementById('vp-prog-bar'); if(pb) pb.style.width = '0%';
  var bb = document.getElementById('vp-buf-bar'); if(bb) bb.style.width = '0%';
  var tm = document.getElementById('vp-time'); if(tm) tm.textContent = '0:00 / 0:00';
  var vr = document.getElementById('vp-vol-range'); if(vr) vr.value = 1;
  // Reset speed to 1x for every new video (don't carry speed between lessons)
  _vpCurrentSpeed = 1;
  var sl = document.getElementById('vp-speed-label'); if(sl) sl.textContent = '1x';

  // ── HLS path (CloudFront signed cookies + hls.js) ───────────────────────
  var _hlsReady = false;
  if (hlsMasterUrl && typeof Hls !== 'undefined' && Hls.isSupported()) {
    // Detect offline playback: local HTTP server URL needs no cookie auth.
    var _isOffline = hlsMasterUrl.startsWith('http://127.0.0.1');
    try {
      var _lessonId = _currentVideoData && _currentVideoData.lessonId;
      var _canProceed = _isOffline; // offline: proceed immediately, no auth needed
      var _masterToPlay = hlsMasterUrl;

      if (!_isOffline && _lessonId) {
        var _hlsAuthRes = await _getHlsAuth(_lessonId);
        if (_hlsAuthRes && _hlsAuthRes.success && _hlsAuthRes.hlsReady && _hlsAuthRes.masterUrl && _hlsAuthRes.cookies) {
          var _cfDomain = '';
          try { _cfDomain = new URL(_hlsAuthRes.masterUrl).hostname; } catch {}
          if (_cfDomain && window.electron && window.electron.setCfCookies) {
            await window.electron.setCfCookies(_hlsAuthRes.cookies, _cfDomain);
          }
          _masterToPlay = _hlsAuthRes.masterUrl;
          _canProceed = true;
        }
      }

      if (_canProceed) {
        _hlsInstance = new Hls({ startLevel: -1, debug: false });
        _hlsInstance.loadSource(_masterToPlay);
        _hlsInstance.attachMedia(videoEl);
        _vpCurrentQuality = 'Auto';
        _vpCurrentUrl = _masterToPlay;
        window._vpOriginalUrl = null;

        _hlsInstance.on(Hls.Events.MANIFEST_PARSED, function() {
          _vpBuildQualityMenu();
          var ql = document.getElementById('vp-quality-label');
          if (ql) ql.textContent = _isOffline ? '⚡ Offline' : '⚡ Auto';
          _vpShowLoading(false);
          var p = videoEl.play();
          if (p && typeof p.then === 'function') {
            p.catch(function() {
              try { videoEl.muted = true; if (typeof _vpUpdVolIcon === 'function') _vpUpdVolIcon(); videoEl.play().catch(function(){}); } catch(e) {}
            });
          }
        });

        _hlsInstance.on(Hls.Events.ERROR, function(event, data) {
          if (data.fatal) {
            console.error('[HLS] fatal error', data.type, data.details);
            _destroyHls();
            _loadMp4Fallback(url, videoEl);
          }
        });
        _hlsReady = true;
      }
    } catch (hlsErr) {
      console.warn('[HLS] auth/setup failed, falling back to MP4:', hlsErr);
      _destroyHls();
    }
  }

  // ── MP4 fallback (or when HLS not available) ─────────────────────────────
  if (!_hlsReady) {
    _loadMp4Fallback(url, videoEl);
  }

  // Build quality menu (shows MP4 qualities in fallback mode, or will be
  // rebuilt by MANIFEST_PARSED in HLS mode above).
  if (!_hlsReady) {
    var _hasQualities = _vpQualityUrls && Object.keys(_vpQualityUrls).length > 0;
    var _defQ = (_currentVideoData && _currentVideoData.defaultQuality) ? _currentVideoData.defaultQuality : null;
    if (_hasQualities) {
      window._vpOriginalUrl = null;
      _vpCurrentQuality = _defQ || Object.keys(_vpQualityUrls)[0];
    } else {
      window._vpOriginalUrl = url;
      _vpCurrentQuality = 'Original';
    }
    _vpBuildQualityMenu();
    var ql2 = document.getElementById('vp-quality-label');
    if (ql2) ql2.textContent = _vpCurrentQuality;
  }
}

// ── MP4 source + autoplay (shared by fallback and direct MP4 path) ─────────
function _loadMp4Fallback(url, videoEl) {
  _vpCurrentUrl = url;
  videoEl.src = url;
  videoEl.volume = 1;
  videoEl.muted = false;
  _vpShowLoading(true);

  var _autoplayDone = false;
  var _tryAutoplay = function () {
    if (_autoplayDone) return;
    var p = videoEl.play();
    if (p && typeof p.then === 'function') {
      p.then(function () {
        _autoplayDone = true;
        var pi = document.getElementById('vp-play-icon'); if (pi) pi.className = 'fas fa-pause';
      }).catch(function () {
        try {
          videoEl.muted = true;
          if (typeof _vpUpdVolIcon === 'function') _vpUpdVolIcon();
          var p2 = videoEl.play();
          if (p2 && typeof p2.then === 'function') {
            p2.then(function () {
              _autoplayDone = true;
              var pi2 = document.getElementById('vp-play-icon'); if (pi2) pi2.className = 'fas fa-pause';
            }).catch(function () {});
          }
        } catch (e) {}
      });
    }
  };
  videoEl.addEventListener('loadeddata', _tryAutoplay, { once: true });
  videoEl.addEventListener('canplay', _tryAutoplay, { once: true });
  videoEl.addEventListener('canplaythrough', _tryAutoplay, { once: true });
  setTimeout(_tryAutoplay, 250);
  setTimeout(_tryAutoplay, 800);
}

// ─── Engagement: Like/Dislike/Views ─────────────────────────────────────────
var _vpCurrentReaction = null; // 'like', 'dislike', or null

async function _vpLoadReactions(lessonId) {
  var bar = document.getElementById('vp-engagement-bar');
  if (bar) bar.style.display = 'flex';
  var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  try {
    var res = await fetch(BASE_URL + '/api/lessons/' + lessonId + '/reaction', {
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    });
    var data = await res.json();
    if (data.success) {
      var likeEl = document.getElementById('vp-like-count');
      var dislikeEl = document.getElementById('vp-dislike-count');
      var viewEl = document.getElementById('vp-view-count');
      if (likeEl) likeEl.textContent = data.likes || 0;
      if (dislikeEl) dislikeEl.textContent = data.dislikes || 0;
      if (viewEl) viewEl.textContent = data.views || 0;
      _vpCurrentReaction = data.userReaction;
      _vpUpdateReactionUI();
    }
  } catch {}
}

function _vpUpdateReactionUI() {
  var likeBtn = document.getElementById('vp-like-btn');
  var dislikeBtn = document.getElementById('vp-dislike-btn');
  if (likeBtn) {
    if (_vpCurrentReaction === 'like') {
      likeBtn.style.background = 'rgba(34,197,94,0.2)';
      likeBtn.style.borderColor = 'rgba(34,197,94,0.5)';
      likeBtn.style.color = '#4ade80';
      likeBtn.classList.add('active');
    } else {
      likeBtn.style.background = 'rgba(255,255,255,0.05)';
      likeBtn.style.borderColor = 'rgba(255,255,255,0.1)';
      likeBtn.style.color = '#fff';
      likeBtn.classList.remove('active');
    }
  }
  if (dislikeBtn) {
    if (_vpCurrentReaction === 'dislike') {
      dislikeBtn.style.background = 'rgba(239,68,68,0.2)';
      dislikeBtn.style.borderColor = 'rgba(239,68,68,0.5)';
      dislikeBtn.style.color = '#f87171';
      dislikeBtn.classList.add('active');
    } else {
      dislikeBtn.style.background = 'rgba(255,255,255,0.05)';
      dislikeBtn.style.borderColor = 'rgba(255,255,255,0.1)';
      dislikeBtn.style.color = '#fff';
      dislikeBtn.classList.remove('active');
    }
  }
}

async function _vpReact(type) {
  var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  if (!token || !_currentVideoData || !_currentVideoData.lessonId) return;
  try {
    var res = await fetch(BASE_URL + '/api/lessons/' + _currentVideoData.lessonId + '/reaction', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ type: type }),
    });
    var data = await res.json();
    if (data.success) {
      document.getElementById('vp-like-count').textContent = data.likes || 0;
      document.getElementById('vp-dislike-count').textContent = data.dislikes || 0;
      _vpCurrentReaction = data.userReaction;
      _vpUpdateReactionUI();
    }
  } catch {}
}

async function _vpRecordView(lessonId) {
  // Count view after 30 seconds of watch time (like YouTube)
  var videoEl = document.getElementById('video-player');
  if (!videoEl) return;
  var _viewRecorded = false;
  var _watchStart = 0;
  var _totalWatched = 0;
  var _checkInterval = setInterval(function() {
    if (_viewRecorded) { clearInterval(_checkInterval); return; }
    if (!videoEl.paused && videoEl.currentTime > 0) {
      _totalWatched++;
      if (_totalWatched >= 30) {
        _viewRecorded = true;
        clearInterval(_checkInterval);
        fetch(BASE_URL + '/api/lessons/' + lessonId + '/view', { method: 'POST' }).catch(function(){});
      }
    }
  }, 1000);
  // Cleanup if user navigates away
  videoEl._viewInterval = _checkInterval;
}

async function openVideoFromBackend(courseId, moduleId, lessonId) {
  // Restore online UI (in case we came from offline playback)
  _restoreOnlineVideoUI();
  try {
    // Cache signed course data for 45 minutes (signed URLs valid for 1 hour)
    var signedCacheKey = '/api/courses/' + courseId + '_signed';
    var cachedSigned = ckCacheGet(signedCacheKey);
    var data;
    // Use cached if less than 45 min old (signed URLs valid for 60 min)
    if (cachedSigned && cachedSigned.success && cachedSigned._cachedAt && (Date.now() - cachedSigned._cachedAt < 45 * 60 * 1000)) {
      data = cachedSigned;
    } else {
      data = await CoursesAPI.getByIdSigned(courseId);
      if (data && data.success) {
        data._cachedAt = Date.now();
        ckCacheSet(signedCacheKey, data);
      }
    }
    if (!data.success) return;
    const course = data.course;
    // Resolve the module by id; if the caller didn't know the moduleId (e.g. a
    // notification deep-link only carries lessonId), fall back to finding the
    // module that contains this lesson. Keeps a single code path (no dup logic).
    let mod = (course.modules || []).find(m => m.id === moduleId);
    if (!mod) {
      mod = (course.modules || []).find(m => (m.lessons || []).some(l => l.id === lessonId));
    }
    if (!mod) return;
    const lesson = (mod.lessons || []).find(l => l.id === lessonId);
    if (!lesson) return;

    // "Sign on play": the course response no longer carries signed video/quality
    // URLs (they're signed on demand to keep course-open fast). Fetch the signed,
    // ready-to-stream data for THIS lesson now, and merge it onto the lesson.
    //
    // Cache the signed play data per lesson for 45 minutes. Presigned S3 URLs are
    // valid for 60 min, so 45 min stays comfortably within their lifetime (with a
    // 15-min safety buffer) — re-opening the same lesson replays instantly without
    // another signing call. NEVER cache longer than the URL expiry or the link 404s.
    try {
      var _playCacheKey = '/api/lessons/' + lessonId + '/play';
      var _playCached = ckCacheGet(_playCacheKey);
      var _playRes;
      if (_playCached && _playCached.success && _playCached._cachedAt && (Date.now() - _playCached._cachedAt < 45 * 60 * 1000)) {
        _playRes = _playCached;
      } else {
        _playRes = await CoursesAPI.getLessonPlay(lessonId);
        if (_playRes && _playRes.success) {
          _playRes._cachedAt = Date.now();
          ckCacheSet(_playCacheKey, _playRes);
        }
      }
      if (_playRes && _playRes.success && _playRes.lesson) {
        lesson.videoUrl = _playRes.lesson.videoUrl || '';
        lesson.qualityUrls = _playRes.lesson.qualityUrls || {};
        lesson.hlsQualities = _playRes.lesson.hlsQualities || [];
        lesson.hlsMasterUrl = _playRes.lesson.hlsMasterUrl || null;
        lesson.hlsStatus = _playRes.lesson.hlsStatus || 'none';
        lesson.mediaId = _playRes.lesson.mediaId || null;
        if (_playRes.lesson.notes) lesson.notes = _playRes.lesson.notes;
      }
    } catch { /* fall through — locked check below handles no URL */ }

    // Client-side quality selection (same approach as the mobile app):
    // the play endpoint returns the original videoUrl and qualityUrls (720/480/360).
    // If qualities exist → play the highest (720 default); else play the original.
    var _qUrls = lesson.qualityUrls || {};
    var _qKeys = Object.keys(_qUrls);
    var _qOrder = ['720p', '480p', '360p'];
    var _bestQ = null;
    for (var _qi = 0; _qi < _qOrder.length; _qi++) { if (_qUrls[_qOrder[_qi]]) { _bestQ = _qOrder[_qi]; break; } }
    if (!_bestQ && _qKeys.length) _bestQ = _qKeys[0];
    var _playUrl = _bestQ ? _qUrls[_bestQ] : (lesson.videoUrl || '');

    // Locked = no playable source at all (no MP4 AND no HLS stream). HLS-only
    // lessons (server sends no MP4 links when the stream is ready) still play.
    if (!_playUrl && !lesson.hlsMasterUrl) {
      alert('This lesson is locked. Please enroll in the course to access it.');
      openPaymentPage(courseId);
      return;
    }

    document.getElementById('video-title').textContent = lesson.title || '';
    // Duration from the DB (instant). Only fall back to network detection when
    // the stored duration is missing — avoids a needless metadata download.
    var _metaSecs = (typeof _parseLessonDuration === 'function') ? _parseLessonDuration(lesson.duration) : 0;
    document.getElementById('video-meta').textContent = _metaSecs > 0
      ? mod.title + ' - ' + formatDuration(_metaSecs)
      : mod.title;
    if(_playUrl && _metaSecs <= 0) {
      detectVideoDuration(_playUrl).then(function(sec) {
        var metaEl = document.getElementById('video-meta');
        if(metaEl && sec > 0) metaEl.textContent = mod.title + ' - ' + formatDuration(sec);
      });
    }
    _currentVideoData = { lessonId: lesson.id, title: lesson.title, courseTitle: course.title || '', moduleTitle: mod.title, videoUrl: lesson.videoUrl || _playUrl, notesUrl: lesson.notes || '', qualityUrls: lesson.qualityUrls || null, defaultQuality: _bestQ || null };

    // Load the best available source (top quality, or original if none processed).
    await loadVideo(_playUrl, lesson.hlsMasterUrl || null, lesson.hlsQualities || []);
    // Record view + load reactions (non-blocking)
    _vpRecordView(lesson.id);
    _vpLoadReactions(lesson.id);
    // Video completion: mark complete only when 90%+ watched (handled by video player event)
    _pendingLessonComplete = lesson.id;
    // Reset Codo's "lesson complete → take a quiz?" nudge state for the new
    // lesson. Pass the NEW lesson id explicitly — _currentLessonForTabs is still
    // the previous lesson at this point (it's updated further below).
    if (typeof _codoResetLessonState === 'function') _codoResetLessonState(lesson.id);
    // Auto-load rate tab reviews
    _initLessonRateTab();
    // Reset the doubt-chat for the new lesson (closes any prior live stream).
    if (typeof resetLessonChat === 'function') resetLessonChat();
    // Track last opened lesson for continue learning
    const token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
    if (token) {
      const lastLesson = { courseId: course.id, courseTitle: course.title, moduleId: mod.id, moduleTitle: mod.title, lessonId: lesson.id, lessonTitle: lesson.title, videoUrl: lesson.videoUrl };
      localStorage.setItem('ck_last_lesson', JSON.stringify(lastLesson));
    }
    // Sync save-to-watchlist button state for this lesson
    const userId2 = getCurrentUserId();
    const wlKey = userId2 ? 'ck_downloads_' + userId2 : 'ck_downloads';
    const wlSaved = JSON.parse(localStorage.getItem(wlKey) || '[]').find(d => d.lessonId === lesson.id);
    _updateSaveBtn(!!wlSaved);

    // Reset download button state for this lesson — check if already downloaded
    const dlBtn = document.getElementById('offline-download-btn');
    if (dlBtn) {
      if (window.electron && window.electron.getDownloads) {
        const userId = getCurrentUserId();
        window.electron.getDownloads({ userId }).then(result => {
          if (result.success) {
            const alreadyDownloaded = result.downloads.find(d => d.lessonId === lesson.id && (d.type === 'video' || d.type === 'hls'));
            if (alreadyDownloaded) {
              dlBtn.disabled = true;
              dlBtn.innerHTML = '<i class="fas fa-check"></i> Downloaded (' + alreadyDownloaded.daysLeft + 'd left)';
              dlBtn.style.background = 'var(--success)';
            } else {
              dlBtn.disabled = false;
              dlBtn.innerHTML = '<i class="fas fa-download"></i> Download Lesson';
              dlBtn.style.background = 'linear-gradient(135deg,#6c47ff,#ec4899)';
            }
          } else {
            dlBtn.disabled = false;
            dlBtn.innerHTML = '<i class="fas fa-download"></i> Download Lesson';
            dlBtn.style.background = 'linear-gradient(135deg,#6c47ff,#ec4899)';
          }
        }).catch(() => {
          dlBtn.disabled = false;
          dlBtn.innerHTML = '<i class="fas fa-download"></i> Download Lesson';
          dlBtn.style.background = 'linear-gradient(135deg,#6c47ff,#ec4899)';
        });
      } else {
        dlBtn.disabled = false;
        dlBtn.innerHTML = '<i class="fas fa-download"></i> Download Lesson';
        dlBtn.style.background = 'linear-gradient(135deg,#6c47ff,#ec4899)';
      }
    }

    // Update progress tracker — count completed lessons across ALL modules
    const allLessons = (course.modules || []).flatMap(m => m.lessons || []);
    const completedLessons = course.completedLessons || [];
    const completedCount = allLessons.filter(l => completedLessons.includes(l.id)).length;
    updateVideoProgressBar(completedCount, allLessons.length);

    // Build a COURSE-WIDE ordered sequence of all lessons (across every module),
    // each tagged with its moduleId. "Next lesson" then flows continuously — the
    // last lesson of a module advances to the first lesson of the next module.
    var _courseSeq = [];
    (course.modules || []).forEach(function (mm) {
      (mm.lessons || []).forEach(function (ll) {
        _courseSeq.push({ id: ll.id, moduleId: mm.id, isFree: ll.isFree, hasVideo: ll.hasVideo, videoUrl: ll.videoUrl, qualityUrls: ll.qualityUrls });
      });
    });

    // Store context for the next-lesson CTA. Keep `lessons` (this module) for
    // backward compat, and add `seq` (whole course) for continuous navigation.
    _currentLessonContext = { courseId, moduleId, lessons: mod.lessons, seq: _courseSeq, currentLessonId: lessonId };

    // Prefetch the NEXT lesson's signed play URL into the 45-min cache, so that
    // when the user hits "Next" it opens instantly (no signing wait). Fires a few
    // seconds AFTER the current video is on screen, so it never competes with the
    // current video's initial load. Uses the course-wide sequence, so it also
    // prefetches the next module's first lesson. Only the tiny signed URL is
    // fetched — never the actual video bytes.
    try {
      var _seqIdx = _courseSeq.findIndex(function (l) { return l.id === lessonId; }) + 1;
      var _nextL = _seqIdx > 0 ? _courseSeq[_seqIdx] : null;
      if (_nextL && (course.isEnrolled || _nextL.isFree || _nextL.hasVideo)) {
        setTimeout(function () { _prefetchLessonPlay(_nextL.id); }, 4000);
      }
    } catch {}

    // Mark lesson as started in localStorage for Watchlist "In Progress" tracking
    var _startedKey = getCurrentUserId() ? 'ck_started_' + getCurrentUserId() : 'ck_started';
    var _startedSet = JSON.parse(localStorage.getItem(_startedKey) || '[]');
    if(_startedSet.indexOf(lessonId) === -1) { _startedSet.push(lessonId); localStorage.setItem(_startedKey, JSON.stringify(_startedSet)); }
    // Next lesson from the COURSE-WIDE sequence (crosses module boundaries), so
    // the "Next" button shows even on a module's last lesson if another module
    // follows. _courseSeq was built above.
    const _seqIdxN = _courseSeq.findIndex(l => l.id === lessonId);
    const nextLesson = _seqIdxN >= 0 ? _courseSeq[_seqIdxN + 1] : null;
    const floatBtn = document.getElementById('next-lesson-float');
    var _nextQ = nextLesson && nextLesson.qualityUrls && Object.keys(nextLesson.qualityUrls).length > 0;
    // videoUrl is empty now (signed on play) — use hasVideo / enrollment.
    if (floatBtn) floatBtn.style.display = (nextLesson && (course.isEnrolled || nextLesson.isFree || !!nextLesson.hasVideo || !!nextLesson.videoUrl || _nextQ)) ? 'flex' : 'none';

    // Notes now come from the MODULE's study material (signed in the course
    // response), not a per-lesson PDF. Show the single file whose title/name
    // ends with the literal text "ppt" (e.g. "Module4-ppt.pdf") — the naming
    // convention that marks "this is the lesson notes to display". Falls back to
    // any legacy per-lesson notes so older content still works.
    var _notesUrl = '';
    try {
      var _mats = (mod && mod.materials) || [];
      var _endsPpt = function (s) { return /ppt$/i.test(String(s || '').replace(/\.[^.]+$/, '').trim()); };
      var _notesMat = _mats.find(function (m) { return _endsPpt(m.title); });
      _notesUrl = (_notesMat && _notesMat.fileUrl) || lesson.notes || '';
    } catch { _notesUrl = lesson.notes || ''; }
    renderNotesTab(_notesUrl, []);

    // Lazy load: quiz and exercise are fetched only when user clicks the tab
    // Store lesson context for lazy fetch
    _currentLessonForTabs = { lessonId: lesson.id, courseId: courseId };
    _tabDataLoaded = { quiz: false, exercise: false, streak: false };

    // Cleanup any previous Monaco editor instances
    if (typeof codingCleanupEditors === 'function') codingCleanupEditors();

    navigate('video');
    const oldStreakTab = document.getElementById('streak-tab-btn');
    if (oldStreakTab) oldStreakTab.remove();
    const oldStreakPanel = document.getElementById('vp-streak');
    if (oldStreakPanel) oldStreakPanel.remove();

    // Streak: fetch in background (non-blocking) to decide if tab should appear
    const _lessonToken = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
    (async () => {
      try {
        const streakRes = await fetch(BASE_URL + '/api/weekly-streak?lessonId=' + lesson.id, {
          headers: _lessonToken ? { Authorization: 'Bearer ' + _lessonToken } : {},
        });
        const streakData = await streakRes.json();
        if (streakData.success && streakData.streak) {
          _tabDataLoaded.streak = true;
          renderWeeklyStreakSection(streakData.streak);
        }
      } catch {}
    })();

    // Render ALL modules and their lessons in playlist
    const playlist = document.getElementById('video-playlist');
    playlist.innerHTML = '';
    (course.modules || []).forEach(m => {
      // Module header
      const modHeader = document.createElement('div');
      modHeader.style.cssText = 'padding:10px 10px 6px;font-size:0.75rem;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:0.6px;border-top:1px solid var(--border);margin-top:4px;';
      modHeader.textContent = m.title;
      playlist.appendChild(modHeader);
      // Lessons
      (m.lessons || []).forEach(l => {
        const isActive = l.id === lessonId;
        const isCompleted = completedLessons.includes(l.id);
        // videoUrl is empty now (signed on play) — use the hasVideo flag the
        // course route provides, with a fallback to videoUrl for old cache.
        const canAccess = course.isEnrolled || l.isFree || !!l.hasVideo || !!l.videoUrl;
        const item = document.createElement('div');
        item.className = 'playlist-item' + (isActive ? ' active' : '') + (canAccess ? '' : ' locked');
        if (canAccess) item.onclick = () => openVideoFromBackend(courseId, m.id, l.id);
        // Duration straight from the DB (stored seconds / MM:SS) — instant, no
        // network. Previously this called detectVideoDuration() per lesson,
        // which downloaded each video's metadata over the network; for courses
        // with many lessons that fired dozens of simultaneous requests and made
        // opening a lesson very slow. The stored duration is authoritative.
        var _plSecs = (typeof _parseLessonDuration === 'function') ? _parseLessonDuration(l.duration) : 0;
        var _plDur = _plSecs > 0 ? formatDuration(_plSecs) : '--';
        item.innerHTML =
          '<i class="fas ' + (isCompleted ? 'fa-check-circle' : (canAccess ? 'fa-play-circle' : 'fa-lock')) + '" style="color:' + (isCompleted ? 'var(--success)' : (canAccess ? (isActive ? '#a78bfa' : 'var(--muted)') : 'var(--danger)')) + ';font-size:0.8rem;flex-shrink:0;"></i>' +
          '<span class="item-title">' + sanitize(l.title) + '</span>' +
          '<span class="item-duration" data-vp-lesson-id="' + l.id + '">' + _plDur + '</span>';
        if (isActive) item.setAttribute('data-vp-active-item', '1');
        playlist.appendChild(item);
      });
    });

    // Scroll the currently-playing lesson into view within the playlist, so the
    // user immediately sees which lesson is selected without having to scroll.
    setTimeout(function () {
      var activeItem = playlist.querySelector('[data-vp-active-item="1"]');
      if (activeItem && activeItem.scrollIntoView) {
        try { activeItem.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
      }
    }, 100);

    // Reset to notes tab
    document.querySelectorAll('.vp-tab').forEach((t, i) => t.classList.toggle('active', i === 0));
    document.querySelectorAll('.vp-tab-panel').forEach((p, i) => p.classList.toggle('active', i === 0));

    navigate('video');

    // Load ALL tabs in parallel immediately after the video page is in the DOM.
    // Using setTimeout(0) defers to the next event-loop tick so the page has
    // painted before we touch the tab panel elements — prevents the "DOM not
    // ready yet" race that caused quiz/exercise to silently fail to render.
    // Quiz, Exercise, Rate, and AskNow all fire together; none waits for another.
    const _allTabsToken = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
    const _allTabsLessonId = lesson.id;
    setTimeout(function () {
      if (!_currentLessonForTabs || _currentLessonForTabs.lessonId !== _allTabsLessonId) return;
      if (!_tabDataLoaded.quiz) {
        _tabDataLoaded.quiz = true;
        _lazyLoadQuiz(_allTabsLessonId, _allTabsToken);
      }
      if (!_tabDataLoaded.exercise) {
        _tabDataLoaded.exercise = true;
        _lazyLoadExercise(_allTabsLessonId, _allTabsToken);
      }
      if (!_tabDataLoaded.rate) {
        _tabDataLoaded.rate = true;
        // Seed a spinner so the Rate tab shows "Loading..." immediately
        // while _initLessonRateTab fetches the reviews in the background.
        var _ratePanel = document.getElementById('vp-rate');
        if (_ratePanel) {
          var _existing = _ratePanel.querySelector('.tab-card');
          if (_existing) {
            var _rateSpinner = document.createElement('div');
            _rateSpinner.id = 'vp-rate-loading';
            _rateSpinner.style.cssText = 'text-align:center;padding:14px 0 6px;';
            _rateSpinner.innerHTML = '<i class="fas fa-spinner fa-spin" style="font-size:1.1rem;color:rgba(167,139,250,0.6);"></i>' +
              '<span style="margin-left:8px;color:var(--muted);font-size:0.82rem;">Loading reviews...</span>';
            _existing.insertBefore(_rateSpinner, _existing.querySelector('#vp-rate-stars')
              ? _existing.querySelector('#vp-rate-stars').parentElement : _existing.firstChild);
          }
        }
        _initLessonRateTab();
      }
      if (typeof initLessonChat === 'function') {
        // Seed "Loading discussion…" so AskNow shows a spinner immediately.
        var _msgs = document.getElementById('vp-doubts-messages');
        if (_msgs && !_chatLoaded) {
          _msgs.innerHTML = '<div style="color:var(--muted);font-size:0.85rem;text-align:center;padding:20px 0;">' +
            '<i class="fas fa-spinner fa-spin" style="margin-right:6px;"></i>Loading discussion...</div>';
        }
        initLessonChat(_allTabsLessonId);
      }
    }, 0);

  } catch {}
}

// Open video from mockData
function openVideo(courseId, moduleId, videoId) {
  const course = MOCK_COURSES.find(c => c.id === courseId);
  if (!course) return;
  const mod = course.modules.find(m => m.id === moduleId);
  if (!mod) return;
  const video = mod.videos.find(v => v.id === videoId);
  if (!video) return;

  document.getElementById('video-iframe').src = 'https://www.youtube.com/embed/' + video.youtubeId + '?rel=0';
  document.getElementById('video-title').textContent = video.title;
  document.getElementById('video-meta').textContent = mod.title + ' - ' + video.duration;
  loadVideo('https://www.youtube.com/embed/' + video.youtubeId);

  _currentVideoData = { lessonId: String(video.id), title: video.title, courseTitle: course.title || '', moduleTitle: mod.title, videoUrl: 'https://www.youtube.com/embed/' + video.youtubeId };
  const _uid = getCurrentUserId();
  const _sk = _uid ? 'ck_downloads_' + _uid : 'ck_downloads';
  const _saved = JSON.parse(localStorage.getItem(_sk) || '[]').find(d => d.lessonId === String(video.id));
  _updateSaveBtn(!!_saved);

  // Use new data-driven renderers with mock data
  renderNotesTab('', video.notes || []);
  renderQuizTab(video.quiz || null);
  renderExerciseTab(video.exercise || null);

  const playlist = document.getElementById('video-playlist');
  if (playlist) {
    playlist.innerHTML = mod.videos.map(v => `
      <div class="playlist-item ${v.id === videoId ? 'active' : ''} ${v.free ? '' : 'locked'}" 
           style="display: flex; align-items: center; gap: 12px; padding: 12px 16px; background: ${v.id === videoId ? 'rgba(108,71,255,0.1)' : 'rgba(255,255,255,0.02)'}; border: 1px solid ${v.id === videoId ? 'var(--primary)' : 'rgba(255,255,255,0.05)'}; border-radius: 12px; cursor: pointer; transition: all 0.2s;"
           onmouseover="this.style.background='rgba(255,255,255,0.05)'"
           onmouseout="this.style.background='${v.id === videoId ? 'rgba(108,71,255,0.1)' : 'rgba(255,255,255,0.02)'}'"
           onclick="${v.free ? 'openVideo(' + courseId + ',' + moduleId + ',' + v.id + ')' : 'void(0)'}">
        <i class="fas ${v.free ? (v.id === videoId ? 'fa-play-circle' : 'fa-play-circle') : 'fa-lock'}" style="color: ${v.free ? 'var(--primary)' : 'var(--muted)'}"></i>
        <span class="item-title" style="font-size: 0.9rem; font-weight: ${v.id === videoId ? '700' : '500'}; color: #fff; flex: 1;">${sanitize(v.title)}</span>
        <span class="item-duration" style="font-size: 0.75rem; color: var(--muted);">${v.duration}</span>
      </div>`).join('');
  }

  const mockChatContainer = document.querySelector('#tab-chat .video-chat-messages');
  if (mockChatContainer) mockChatContainer.innerHTML = '';

  document.getElementById('tab-quiz').style.display = 'none';
  document.getElementById('tab-exercise').style.display = 'none';
  document.getElementById('tab-chat').style.display = 'none';
  document.getElementById('tab-notes').style.display = 'block';
  
  // Set summary preview
  const summary = document.getElementById('video-notes-summary');
  if (summary) summary.innerHTML = video.notes || 'No summary available for this lesson.';

  // Reset tabs UI
  const firstTab = document.querySelector('.panel-tab');
  if (firstTab) switchTab(firstTab, 'tab-notes');

  navigate('video');
}

function updateDailyStreak() {
  const userId = getCurrentUserId();
  const key = 'ck_streak_' + userId;
  const today = new Date().toDateString();
  let streakData = JSON.parse(localStorage.getItem(key) || '{"count":0,"lastDate":""}');
  const yesterday = new Date(Date.now() - 86400000).toDateString();
  if (streakData.lastDate === today) {
    return streakData.count;
  } else if (streakData.lastDate === yesterday) {
    streakData.count += 1;
  } else {
    streakData.count = 1;
  }
  streakData.lastDate = today;
  localStorage.setItem(key, JSON.stringify(streakData));
  return streakData.count;
}

// Mark lesson as complete when video is opened
async function markLessonComplete(lessonId) {
  const token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  if (!token || !lessonId) return;
  // XP: award lesson-complete (+25) once per lesson (frontend-only)
  if (typeof awardXP === 'function') {
    var _cc = (_currentLessonContext && _currentLessonContext.courseId) ? _currentLessonContext.courseId : 'x';
    // Confetti only the first time a lesson is finished (same as the mobile app).
    if (awardXP('lesson-complete:' + _cc + ':' + lessonId, XP_REWARDS.lessonComplete) && typeof ckCelebrate === 'function') ckCelebrate('small');
  }
  apiRequest('/api/lessons/' + lessonId + '/progress', {
    method: 'POST',
    body: JSON.stringify({ completed: true }),
  }).then(() => {
    // Refresh dashboard cache so completed videos count stays accurate
    StudentAPI.getDashboard().then(data => _applyDashboardData(data, false)).catch(() => {});
  }).catch(() => {});
}
