/**
 * CodingKida Desktop — Downloads & Offline Content
 * Watchlist (localStorage), offline downloads (Electron IPC).
 */

// Format a byte count into a human-readable size (KB / MB / GB).
function _formatBytes(bytes) {
  var b = Number(bytes) || 0;
  if (b <= 0) return '';
  if (b < 1024) return b + ' B';
  if (b < 1024 * 1024) return (b / 1024).toFixed(0) + ' KB';
  if (b < 1024 * 1024 * 1024) return (b / (1024 * 1024)).toFixed(1) + ' MB';
  return (b / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

// ─── Downloads (Watchlist) ───────────────────────────────────────────────────

function _showWatchlistToast(message, isError) {
  let toast = document.getElementById('watchlist-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'watchlist-toast';
    toast.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);padding:12px 20px;border-radius:12px;font-size:0.85rem;font-weight:600;z-index:9999;transition:opacity 0.3s;pointer-events:none;';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.style.background = isError ? 'rgba(239,68,68,0.95)' : 'rgba(34,197,94,0.95)';
  toast.style.color = '#fff';
  toast.style.opacity = '1';
  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => { toast.style.opacity = '0'; }, 3000);
}

// Same bookmark icon as the mobile app: outline = not saved, filled = saved.
var _WL_ICON_OUTLINE = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true" style="vertical-align:-3px"><path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2zm0 15l-5-2.18L7 18V5h10v13z"/></svg>';
var _WL_ICON_FILLED = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true" style="vertical-align:-3px"><path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z"/></svg>';

function _updateSaveBtn(isSaved) {
  const btn = document.getElementById('save-download-btn');
  if (!btn) return;
  if (isSaved) {
    btn.innerHTML = _WL_ICON_FILLED + ' Saved';
    btn.title = 'Saved to your Watchlist';
    btn.disabled = true;
    btn.style.opacity = '1';
    btn.style.color = '#a78bfa';
    btn.style.borderColor = 'rgba(167,139,250,0.6)';
  } else {
    btn.innerHTML = _WL_ICON_OUTLINE + ' Save';
    btn.title = 'Save to Watchlist';
    btn.disabled = false;
    btn.style.opacity = '1';
    btn.style.color = '';
    btn.style.borderColor = '';
  }
}

function saveToDownloads() {
  if (!_currentVideoData) return;
  const { lessonId, title, courseTitle, moduleTitle, videoUrl } = _currentVideoData;
  if (!videoUrl) {
    _showWatchlistToast('No video available for this lesson.', true);
    return;
  }
  const userId = getCurrentUserId();
  const storageKey = userId ? 'ck_downloads_' + userId : 'ck_downloads';
  const downloads = JSON.parse(localStorage.getItem(storageKey) || '[]');
  const exists = downloads.find(d => d.lessonId === lessonId);
  if (exists) {
    _showWatchlistToast('\u2139\ufe0f This video is already saved in your Watchlist!', false);
    _updateSaveBtn(true);
    return;
  }
  downloads.push({ lessonId, title, courseTitle, moduleTitle, videoUrl: videoUrl.split('?')[0], savedAt: new Date().toISOString(), courseId: (_currentLessonContext ? _currentLessonContext.courseId : null), moduleId: (_currentLessonContext ? _currentLessonContext.moduleId : null) });
  localStorage.setItem(storageKey, JSON.stringify(downloads));
  _updateSaveBtn(true);
  _showWatchlistToast('\u2705 Saved to Watchlist: ' + (courseTitle || '') + (moduleTitle ? ' · ' + moduleTitle : '') + ' · ' + title, false);
}

var _wlFilter = 'all';
var _wlCompletedCache = {}; // courseId → Set of completed lessonIds

function setWlFilter(filter, btn) {
  _wlFilter = filter;
  document.querySelectorAll('.wl-filter').forEach(function(b){ b.classList.remove('active'); });
  if(btn) btn.classList.add('active');
  _renderWlList();
}

function renderDownloads() {
  const container = document.getElementById('downloads-list');
  if (!container) return;
  container.innerHTML = '<div style="text-align:center;padding:40px;color:var(--muted);font-size:0.82rem;"><i class="fas fa-spinner fa-spin"></i> Loading...</div>';

  const userId = getCurrentUserId();
  const storageKey = userId ? 'ck_downloads_' + userId : 'ck_downloads';
  const downloads = JSON.parse(localStorage.getItem(storageKey) || '[]');

  if(downloads.length === 0) {
    _renderWlList();
    return;
  }

  // Fetch completion data for courses that have courseId
  var courseIds = [];
  downloads.forEach(function(d) {
    if(d.courseId && courseIds.indexOf(d.courseId) === -1) courseIds.push(d.courseId);
  });

  if(courseIds.length === 0) {
    _renderWlList();
    return;
  }

  // Fetch completion for each unique course (reuse existing API)
  var fetched = 0;
  courseIds.forEach(function(cid) {
    CoursesAPI.getById(cid).then(function(data) {
      if(data.success && data.course && data.course.completedLessons) {
        _wlCompletedCache[cid] = new Set(data.course.completedLessons);
      }
    }).catch(function(){}).finally(function() {
      fetched++;
      if(fetched >= courseIds.length) _renderWlList();
    });
  });
}

function _getWlLessonStatus(d) {
  // Completed = in completedLessons from backend
  if(d.courseId && _wlCompletedCache[d.courseId]) {
    var completedSet = _wlCompletedCache[d.courseId];
    if(completedSet.has(d.lessonId)) return 'completed';
  }
  // In Progress = user opened the lesson (tracked in localStorage) but not completed
  var userId = getCurrentUserId();
  var startedKey = userId ? 'ck_started_' + userId : 'ck_started';
  var startedLessons = JSON.parse(localStorage.getItem(startedKey) || '[]');
  if(startedLessons.indexOf(d.lessonId) !== -1) return 'in-progress';
  return 'not-started';
}

function _renderWlList() {
  const container = document.getElementById('downloads-list');
  if (!container) return;
  const userId = getCurrentUserId();
  const storageKey = userId ? 'ck_downloads_' + userId : 'ck_downloads';
  const downloads = JSON.parse(localStorage.getItem(storageKey) || '[]');

  // Search
  var searchVal = (document.getElementById('wl-search') || {}).value || '';
  searchVal = searchVal.trim().toLowerCase();

  var filtered = downloads;
  if(searchVal) {
    filtered = filtered.filter(function(d) {
      return (d.title || '').toLowerCase().includes(searchVal) ||
        (d.courseTitle || '').toLowerCase().includes(searchVal) ||
        (d.moduleTitle || '').toLowerCase().includes(searchVal);
    });
  }

  // Status filter
  if(_wlFilter === 'completed') {
    filtered = filtered.filter(function(d){ return _getWlLessonStatus(d) === 'completed'; });
  } else if(_wlFilter === 'in-progress') {
    filtered = filtered.filter(function(d){ return _getWlLessonStatus(d) === 'in-progress'; });
  }

  // Empty states
  if(downloads.length === 0) {
    container.innerHTML =
      '<div class="wl-empty">' +
      '<div class="wl-empty-icon"><i class="fas fa-bookmark"></i></div>' +
      '<h3 class="wl-empty-title">Your watchlist is empty</h3>' +
      '<p class="wl-empty-desc">Open any lesson and tap <b>Save</b> under the video to bookmark it here for later.</p>' +
      '<button class="wl-empty-btn" onclick="navigate(\'courses\')"><i class="fas fa-compass"></i> Explore Courses</button>' +
      '</div>';
    return;
  }

  if(filtered.length === 0) {
    var emptyMsg = 'No lessons found';
    if(_wlFilter === 'completed') emptyMsg = 'No completed lessons yet';
    else if(_wlFilter === 'in-progress') emptyMsg = 'No lessons in progress';
    else if(searchVal) emptyMsg = 'No lessons match "' + sanitize(searchVal) + '"';
    container.innerHTML =
      '<div class="wl-empty">' +
      '<div class="wl-empty-icon"><i class="fas fa-search"></i></div>' +
      '<h3 class="wl-empty-title">' + emptyMsg + '</h3>' +
      '<p class="wl-empty-desc">Try a different search or filter.</p>' +
      '</div>';
    return;
  }

  // Group
  var grouped = {};
  filtered.forEach(function(d) {
    var course = d.courseTitle || 'Uncategorized';
    var module = d.moduleTitle || 'General';
    if (!grouped[course]) grouped[course] = {};
    if (!grouped[course][module]) grouped[course][module] = [];
    grouped[course][module].push({ data: d, index: downloads.indexOf(d) });
  });

  var html = '';
  var courseIdx = 0;
  Object.keys(grouped).forEach(function(course) {
    var lessonCount = 0;
    Object.keys(grouped[course]).forEach(function(m){ lessonCount += grouped[course][m].length; });

    // Determine course logo
    var _theme = (typeof getSubjectTheme === 'function') ? getSubjectTheme(course) : null;
    var logoSrc = _theme ? _theme.logo : '';

    var isFirst = courseIdx === 0;
    courseIdx++;

    html += '<div class="wl-course' + (isFirst ? ' wl-course-open' : '') + '">';
    // Course header with logo + expand/collapse
    html += '<div class="wl-course-header" onclick="this.parentElement.classList.toggle(\'wl-course-open\')">';
    if(logoSrc) {
      html += '<img src="' + logoSrc + '" class="wl-course-logo" draggable="false"/>';
    } else if(_theme) {
      html += '<div class="wl-course-avatar" style="background:' + _theme.gradient + ';"><i class="' + _theme.icon + '" style="color:#fff;font-size:0.9rem;"></i></div>';
    } else {
      html += '<div class="wl-course-avatar">' + sanitize(course).charAt(0) + '</div>';
    }
    html += '<div class="wl-course-info"><span class="wl-course-name">' + sanitize(course) + '</span><span class="wl-course-meta">' + lessonCount + ' saved lesson' + (lessonCount > 1 ? 's' : '') + '</span></div>';
    html += '<i class="fas fa-chevron-down wl-course-chevron"></i>';
    html += '</div>';

    // Course body (collapsible)
    html += '<div class="wl-course-body">';

    Object.keys(grouped[course]).forEach(function(module) {
      html += '<div class="wl-module">';
      html += '<div class="wl-module-header"><span class="wl-module-accent"></span><span class="wl-module-name">' + sanitize(module) + '</span><span class="wl-module-count">' + grouped[course][module].length + '</span></div>';

      grouped[course][module].forEach(function(item, lessonIdx) {
        var d = item.data;
        var idx = item.index;
        var hasFullContext = d.courseId && d.moduleId;
        var status = _getWlLessonStatus(d);

        var actionLabel, actionIcon, statusHtml, statusClass;
        if(status === 'completed') {
          actionLabel = 'Watch Again'; actionIcon = 'fa-redo';
          statusHtml = '<span class="wl-lesson-status wl-ls-done"><i class="fas fa-check-circle"></i> Completed</span>';
          statusClass = ' wl-lesson-done';
        } else if(status === 'in-progress') {
          actionLabel = 'Continue'; actionIcon = 'fa-arrow-right';
          statusHtml = '<span class="wl-lesson-status wl-ls-progress"><i class="fas fa-play-circle"></i> In Progress</span>';
          statusClass = ' wl-lesson-progress';
        } else {
          actionLabel = 'Start Learning'; actionIcon = 'fa-arrow-right';
          statusHtml = '';
          statusClass = '';
        }

        html += '<div class="wl-lesson' + statusClass + '">';
        html += '<div class="wl-lesson-body">';
        html += '<div class="wl-lesson-num">' + (lessonIdx < 9 ? '0' : '') + (lessonIdx + 1) + '</div>';
        html += '<div class="wl-lesson-content">';
        html += '<span class="wl-lesson-title">' + sanitize(d.title) + '</span>';
        html += '<span class="wl-lesson-context">' + sanitize(d.moduleTitle || module) + '</span>';
        if(statusHtml) html += statusHtml;
        html += '</div>';
        html += '</div>';
        html += '<div class="wl-lesson-actions">';
        if(hasFullContext) {
          html += '<button class="wl-action-btn' + (status === 'completed' ? ' wl-action-done' : (status === 'in-progress' ? ' wl-action-continue' : '')) + '" onclick="openVideoFromBackend(\'' + d.courseId + '\',\'' + d.moduleId + '\',\'' + d.lessonId + '\')"><span>' + actionLabel + '</span> <i class="fas ' + actionIcon + '"></i></button>';
        } else {
          html += '<button class="wl-action-btn wl-action-done" onclick="playDownloadedVideo(' + idx + ')"><span>Watch</span> <i class="fas fa-play"></i></button>';
        }
        html += '<button class="wl-bookmark-btn" onclick="removeFromWatchlist(' + idx + ')" title="Remove"><i class="fas fa-bookmark"></i></button>';
        html += '</div>';
        html += '</div>';
      });

      html += '</div>';
    });

    html += '</div>'; // wl-course-body
    html += '</div>'; // wl-course
  });

  container.innerHTML = html;
}

var _wlUndoTimer = null;
function removeFromWatchlist(index) {
  const userId = getCurrentUserId();
  const storageKey = userId ? 'ck_downloads_' + userId : 'ck_downloads';
  const downloads = JSON.parse(localStorage.getItem(storageKey) || '[]');
  var removed = downloads.splice(index, 1)[0];
  localStorage.setItem(storageKey, JSON.stringify(downloads));
  renderDownloads();
  // Show toast with undo
  var toast = document.getElementById('watchlist-toast');
  if(!toast) {
    toast = document.createElement('div');
    toast.id = 'watchlist-toast';
    toast.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);padding:12px 20px;border-radius:12px;font-size:0.85rem;font-weight:600;z-index:9999;transition:opacity 0.3s;display:flex;align-items:center;gap:12px;';
    document.body.appendChild(toast);
  }
  toast.style.background = 'rgba(15,15,35,0.95)';
  toast.style.border = '1px solid rgba(139,92,246,0.3)';
  toast.style.color = '#fff';
  toast.style.opacity = '1';
  toast.innerHTML = '<span>Removed from Watchlist</span><button onclick="undoWatchlistRemove()" style="background:rgba(139,92,246,0.2);border:1px solid rgba(139,92,246,0.4);color:#a78bfa;padding:4px 10px;border-radius:6px;font-size:0.75rem;font-weight:700;cursor:pointer;">Undo</button>';
  // Store for undo
  window._wlUndoData = { item: removed, index: index, storageKey: storageKey };
  clearTimeout(_wlUndoTimer);
  _wlUndoTimer = setTimeout(function() { toast.style.opacity = '0'; window._wlUndoData = null; }, 5000);
}

function undoWatchlistRemove() {
  if(!window._wlUndoData) return;
  var data = window._wlUndoData;
  var downloads = JSON.parse(localStorage.getItem(data.storageKey) || '[]');
  downloads.splice(data.index, 0, data.item);
  localStorage.setItem(data.storageKey, JSON.stringify(downloads));
  window._wlUndoData = null;
  renderDownloads();
  var toast = document.getElementById('watchlist-toast');
  if(toast) { toast.innerHTML = '<span>Restored!</span>'; setTimeout(function(){ toast.style.opacity = '0'; }, 1500); }
}

async function playDownloadedVideo(index) {
  const userId = getCurrentUserId();
  const storageKey = userId ? 'ck_downloads_' + userId : 'ck_downloads';
  const downloads = JSON.parse(localStorage.getItem(storageKey) || '[]');
  const d = downloads[index];
  if (!d) return;

  // If courseId and moduleId are available, use the standard course playback path
  // This loads all tabs (Notes, Quiz, Exercise, Homework) properly from the API
  if (d.courseId && d.moduleId && d.lessonId) {
    openVideoFromBackend(d.courseId, d.moduleId, d.lessonId);
    return;
  }

  // Fallback for older watchlist entries without courseId/moduleId
  try {
    // Restore online UI in case we came from offline Downloads playback
    _restoreOnlineVideoUI();
    document.getElementById('video-title').textContent = d.title || '';
    document.getElementById('video-meta').textContent = (d.courseTitle || '') + (d.moduleTitle ? ' · ' + d.moduleTitle : '');
    // Get fresh signed URL before playing — stored URL may be expired
    let playUrl = d.videoUrl || '';
    if (playUrl && (playUrl.includes('amazonaws.com') || playUrl.includes('cloudfront.net'))) {
      const token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
      try {
        const res = await fetch(BASE_URL + '/api/media/signed-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
          body: JSON.stringify({ url: playUrl }),
        });
        if (res.ok) { const data = await res.json(); if (data.signedUrl) playUrl = data.signedUrl; }
      } catch {}
    }
    await loadVideo(playUrl);
    _currentVideoData = { ...d, videoUrl: playUrl };
    _updateSaveBtn(true);
    // Load tab content from API (same as course content playback)
    const _wlToken = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
    renderNotesTab('', []);
    _lazyLoadQuiz(d.lessonId, _wlToken);
    _lazyLoadExercise(d.lessonId, _wlToken);
    document.querySelectorAll('.vp-tab').forEach((t, i) => t.classList.toggle('active', i === 0));
    document.querySelectorAll('.vp-tab-panel').forEach((p, i) => p.classList.toggle('active', i === 0));
    navigate('video');
  } catch { alert('Could not play video. Please try again.'); }
}

function removeDownload(index) {
  removeFromWatchlist(index);
}

// ─── Offline Downloads ───────────────────────────────────────────────────────────────

async function downloadOffline() {
  if (!window.electron || !window.electron.downloadHls) {
    alert('Downloads only available in the desktop app.');
    return;
  }
  if (!_currentVideoData) return;

  const userId = getCurrentUserId();
  if (!userId) { alert('Please log in to download.'); return; }

  const btn = document.getElementById('offline-download-btn');
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Downloading...'; btn.style.background = 'rgba(255,255,255,0.1)'; }

  const { lessonId, title, courseTitle, moduleTitle } = _currentVideoData;

  // HLS download: use the master URL from the current HLS session.
  // _vpCurrentUrl holds the master.m3u8 CloudFront URL when in HLS mode.
  // We also need the current signed cookies — fetch fresh from /hls-auth.
  var masterUrl = (typeof _vpCurrentUrl === 'string' && _vpCurrentUrl.includes('master.m3u8'))
    ? _vpCurrentUrl : null;

  if (!masterUrl) {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-download"></i> Download Lesson'; btn.style.background = 'linear-gradient(135deg,#6c47ff,#ec4899)'; }
    alert('HLS stream not available for this lesson. Please try again after the video loads.');
    return;
  }

  // Daily limit (3 videos a day): ask the server before downloading.
  try {
    var _tk = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
    var _claim = await fetch(BASE_URL + '/api/downloads/claim', {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, _tk ? { Authorization: 'Bearer ' + _tk } : {}),
      body: JSON.stringify({ lessonId: lessonId, platform: 'desktop' }),
    });
    if (!_claim.ok) {
      var _cd = {};
      try { _cd = await _claim.json(); } catch (e) {}
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-download"></i> Download Lesson'; btn.style.background = 'linear-gradient(135deg,#6c47ff,#ec4899)'; }
      alert(_cd.message || 'Could not start the download. Please try again.');
      return;
    }
  } catch (e) {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-download"></i> Download Lesson'; btn.style.background = 'linear-gradient(135deg,#6c47ff,#ec4899)'; }
    alert('Could not reach the server. Please check your internet and try again.');
    return;
  }

  try {
    // Get fresh signed cookies for the download (they must be valid for the
    // duration of the download — /hls-auth returns a 4-hour cookie).
    var cookieHeader = '';
    try {
      var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
      var authRes = await fetch(BASE_URL + '/api/lessons/' + lessonId + '/hls-auth', {
        headers: token ? { Authorization: 'Bearer ' + token } : {},
      });
      if (authRes.ok) {
        var authData = await authRes.json();
        if (authData.success && authData.cookies) {
          var c = authData.cookies;
          cookieHeader = [
            'CloudFront-Policy=' + c['CloudFront-Policy'],
            'CloudFront-Signature=' + c['CloudFront-Signature'],
            'CloudFront-Key-Pair-Id=' + c['CloudFront-Key-Pair-Id'],
          ].join('; ');
        }
      }
    } catch {}

    // qualityIndex: use the quality the student is currently watching.
    // _vpHlsQualities = ['720p','480p','360p'] (server order, highest first)
    // hls.js levels are bandwidth-ascending: level 0=360p, 1=480p, 2=720p
    // So: qualityIndex = (total levels - 1) - indexOf(currentQuality)
    var currentQ = (typeof _vpCurrentQuality === 'string') ? _vpCurrentQuality : 'Auto';
    var qNames = (typeof _vpHlsQualities !== 'undefined' && _vpHlsQualities.length)
      ? _vpHlsQualities : ['720p','480p','360p'];
    var qNameIdx = qNames.indexOf(currentQ); // position in server order (0=720p)
    var totalVariants = qNames.length;
    // master.m3u8 lists variants DESCENDING by bandwidth (same as server order):
    //   variantUrls[0] = v0.m3u8 = 720p (highest)
    //   variantUrls[1] = v1.m3u8 = 480p
    //   variantUrls[2] = v2.m3u8 = 360p (lowest)
    // _vpHlsQualities = ['720p','480p','360p'] — same order, direct match.
    // So qualityIndex = indexOf(currentQuality) in _vpHlsQualities — no reversal.
    var qualityIndex, dlQualityLabel;
    if (qNameIdx >= 0 && currentQ !== 'Auto') {
      qualityIndex = qNameIdx;   // 720p→0, 480p→1, 360p→2
      dlQualityLabel = currentQ;
    } else {
      // Auto → download smallest (360p = last index) to save space
      qualityIndex = totalVariants - 1;
      dlQualityLabel = qNames[totalVariants - 1] || '360p';
    }

    const result = await window.electron.downloadHls({
      masterUrl, cookies: cookieHeader,
      lessonId,
      title: title + ' (' + dlQualityLabel + ')',  // show quality in Downloads list
      userId, courseTitle, moduleTitle,
      qualityIndex,  // hls.js level index matching current watching quality
    });

    if (btn) {
      btn.disabled = result.success;
      btn.innerHTML = result.success
        ? '<i class="fas fa-check"></i> Downloaded!'
        : '<i class="fas fa-download"></i> Download Lesson';
      btn.style.background = result.success ? 'var(--success)' : 'linear-gradient(135deg,#6c47ff,#ec4899)';
    }
    if (!result.success && result.message !== 'Already downloaded.') {
      alert('Download failed: ' + result.message);
    }
  } catch (err) {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-download"></i> Download Lesson'; btn.style.background = 'linear-gradient(135deg,#6c47ff,#ec4899)'; }
    alert('Download failed: ' + (err.message || 'Please try again.'));
  }
}

// Download PDF separately for offline viewing
async function downloadPdfOffline(notesUrl) {
  if (!window.electron || !window.electron.downloadContent) {
    alert('Downloads only available in the desktop app.');
    return;
  }
  if (!notesUrl) { alert('No PDF available.'); return; }
  const userId = getCurrentUserId();
  if (!userId) { alert('Please log in to download.'); return; }
  if (!_currentVideoData) { alert('Please open a lesson first.'); return; }

  const { lessonId, title, courseTitle, moduleTitle } = _currentVideoData;
  const token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  const pdfBtn = document.getElementById('pdf-download-btn');
  if (pdfBtn) { pdfBtn.disabled = true; pdfBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Downloading...'; }

  try {
    // Get signed URL immediately before passing to main process
    let dlUrl = notesUrl;
    if (notesUrl.includes('amazonaws.com') || notesUrl.includes('cloudfront.net')) {
      const res = await fetch(BASE_URL + '/api/media/signed-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: JSON.stringify({ url: notesUrl, forDownload: true }),
      });
      if (res.ok) { const d = await res.json(); if (d.signedUrl) dlUrl = d.signedUrl; }
    }
    const result = await window.electron.downloadContent({ url: dlUrl, lessonId, title: title + ' (PDF)', type: 'pdf', userId, courseTitle, moduleTitle });
    if (result.success) {
      if (pdfBtn) {
        pdfBtn.innerHTML = '<i class="fas fa-check"></i> Downloaded';
        pdfBtn.style.borderColor = 'rgba(34,197,94,0.6)';
        pdfBtn.style.color = '#22c55e';
        pdfBtn.style.pointerEvents = 'none';
        pdfBtn.style.opacity = '0.8';
      }
    } else {
      if (pdfBtn) { pdfBtn.disabled = false; pdfBtn.innerHTML = '<i class="fas fa-download"></i> Download PDF'; }
      if (result.message !== 'Already downloaded.') alert('PDF download failed: ' + result.message);
    }
  } catch (err) {
    if (pdfBtn) { pdfBtn.disabled = false; pdfBtn.innerHTML = '<i class="fas fa-download"></i> Download PDF'; }
    alert('PDF download failed: ' + (err.message || 'Please try again.'));
  }
}

async function renderOfflineDownloads() {
  const container = document.getElementById('offline-downloads-list');
  if (!container) return;
  // Downloaded certificates (Downloads → Certificates) — shown above the lessons.
  try { if (typeof window.renderCertificateDownloads === 'function') window.renderCertificateDownloads(); } catch (e) {}

  if (!window.electron || !window.electron.getDownloads) {
    container.innerHTML = '<div class="dl-empty"><div class="dl-empty-icon"><i class="fas fa-desktop"></i></div><h3 class="dl-empty-title">Desktop App Required</h3><p class="dl-empty-desc">Downloads are only available in the CodingKida desktop app.</p></div>';
    return;
  }

  const userId = getCurrentUserId();
  if (!userId) {
    container.innerHTML = '<div class="dl-empty"><div class="dl-empty-icon"><i class="fas fa-user-lock"></i></div><h3 class="dl-empty-title">Please Log In</h3><p class="dl-empty-desc">Log in to view your downloaded lessons.</p></div>';
    return;
  }

  container.innerHTML = '<div style="text-align:center;padding:40px;color:var(--muted);font-size:0.82rem;"><i class="fas fa-spinner fa-spin"></i> Loading downloads...</div>';
  const result = await window.electron.getDownloads({ userId });

  if (!result.success || result.downloads.length === 0) {
    container.innerHTML =
      '<div class="dl-empty">' +
      '<div class="dl-empty-icon"><i class="fas fa-cloud-download-alt"></i></div>' +
      '<h3 class="dl-empty-title">No Offline Lessons Yet</h3>' +
      '<p class="dl-empty-desc">Download lessons to keep learning even without an internet connection.</p>' +
      '<button class="dl-empty-btn" onclick="navigate(\'courses\')"><i class="fas fa-compass"></i> Explore Courses</button>' +
      '</div>';
    return;
  }

  // Group by courseTitle → moduleTitle → items
  var searchVal = (document.getElementById('dl-search') || {}).value || '';
  searchVal = searchVal.trim().toLowerCase();
  var dlFiltered = result.downloads;
  if(searchVal) {
    dlFiltered = dlFiltered.filter(function(d) {
      return (d.title || '').toLowerCase().includes(searchVal) ||
        (d.courseTitle || '').toLowerCase().includes(searchVal) ||
        (d.moduleTitle || '').toLowerCase().includes(searchVal);
    });
  }

  if(dlFiltered.length === 0 && searchVal) {
    container.innerHTML = '<div class="dl-empty"><div class="dl-empty-icon"><i class="fas fa-search"></i></div><h3 class="dl-empty-title">No downloads match "' + sanitize(searchVal) + '"</h3><p class="dl-empty-desc">Try a different search term.</p></div>';
    return;
  }

  const grouped = {};
  dlFiltered.forEach(function(d) {
    const course = d.courseTitle || 'Uncategorized';
    const module = d.moduleTitle || 'General';
    if (!grouped[course]) grouped[course] = {};
    if (!grouped[course][module]) grouped[course][module] = [];
    grouped[course][module].push(d);
  });

  let html = '';
  var dlCourseIdx = 0;
  Object.keys(grouped).forEach(function(course) {
    var totalItems = 0;
    Object.keys(grouped[course]).forEach(function(m){ totalItems += grouped[course][m].length; });

    // Course logo
    var _theme2 = (typeof getSubjectTheme === 'function') ? getSubjectTheme(course) : null;
    var logoSrc = _theme2 ? _theme2.logo : '';

    var isFirst = dlCourseIdx === 0;
    dlCourseIdx++;

    html += '<div class="dl-course' + (isFirst ? ' dl-course-open' : '') + '">';
    html += '<div class="dl-course-header" onclick="this.parentElement.classList.toggle(\'dl-course-open\')">';
    if(logoSrc) {
      html += '<img src="' + logoSrc + '" class="dl-course-logo" draggable="false"/>';
    } else if(_theme2) {
      html += '<div class="dl-course-avatar" style="background:' + _theme2.gradient + ';"><i class="' + _theme2.icon + '" style="color:#fff;font-size:0.9rem;"></i></div>';
    } else {
      html += '<div class="dl-course-avatar">' + sanitize(course).charAt(0) + '</div>';
    }
    html += '<div class="dl-course-info"><span class="dl-course-name">' + sanitize(course) + '</span><span class="dl-course-meta">' + totalItems + ' downloaded item' + (totalItems > 1 ? 's' : '') + '</span></div>';
    html += '<i class="fas fa-chevron-down dl-course-chevron"></i>';
    html += '</div>';

    html += '<div class="dl-course-body">';

    Object.keys(grouped[course]).forEach(function(module) {
      var moduleItems = grouped[course][module];
      var videoItems = moduleItems.filter(function(d) { return d.type === 'video' || d.type === 'hls'; });
      var pdfItems = moduleItems.filter(function(d) { return d.type === 'pdf'; });

      html += '<div class="dl-module' + (Object.keys(grouped[course]).indexOf(module) === 0 ? ' dl-mod-open' : '') + '">';
      html += '<div class="dl-module-header" onclick="this.parentElement.classList.toggle(\'dl-mod-open\')" style="cursor:pointer;display:flex;align-items:center;justify-content:space-between;"><div style="display:flex;align-items:center;gap:10px;"><span class="dl-module-accent"></span><span class="dl-module-name">' + sanitize(module) + '</span><span style="font-size:0.7rem;color:var(--muted);background:rgba(255,255,255,0.05);padding:2px 8px;border-radius:10px;">' + moduleItems.length + ' items</span></div><i class="fas fa-chevron-down" style="font-size:0.65rem;color:var(--muted);transition:transform 0.2s;"></i></div>';

      // Lesson Videos sub-section (collapsible)
      if (videoItems.length > 0) {
        html += '<div class="dl-sub-section">';
        html += '<div onclick="this.nextElementSibling.style.display=this.nextElementSibling.style.display===\'none\'?\'block\':\'none\';this.querySelector(\'i\').classList.toggle(\'fa-chevron-down\');this.querySelector(\'i\').classList.toggle(\'fa-chevron-right\')" style="display:flex;align-items:center;gap:6px;padding:6px 12px;cursor:pointer;"><i class="fas fa-chevron-down" style="font-size:0.55rem;color:var(--muted);transition:transform 0.2s;width:10px;"></i><i class="fas fa-play-circle" style="color:#a78bfa;font-size:0.7rem;"></i><span style="font-size:0.72rem;font-weight:700;color:#a78bfa;text-transform:uppercase;letter-spacing:0.4px;">Lesson Videos</span><span style="font-size:0.62rem;color:var(--muted);margin-left:auto;">' + videoItems.length + '</span></div>';
        html += '<div>';
        videoItems.forEach(function(d) {
          html += '<div class="dl-lesson"><div class="dl-lesson-body"><div class="dl-lesson-icon" style="color:#22c55e;border-color:#22c55e30;"><i class="fas fa-play-circle"></i></div><div class="dl-lesson-content"><span class="dl-lesson-title">' + sanitize(d.title) + '</span><span class="dl-lesson-meta"><span class="dl-type-badge">' + (d.type === 'hls' ? 'HLS Video' : 'Video') + '</span>';
          if(_formatBytes(d.fileSize)) html += '<span class="dl-size">' + _formatBytes(d.fileSize) + '</span>';
          if(d.daysLeft !== undefined) html += '<span class="dl-expiry">' + d.daysLeft + ' day' + (d.daysLeft !== 1 ? 's' : '') + ' left</span>';
          html += '</span></div></div><div class="dl-lesson-actions"><button class="dl-action-btn" onclick="playOfflineContent(\'' + d.lessonId + '\',\'' + d.type + '\')"><i class="fas fa-play"></i> Watch</button><button class="dl-remove-btn" onclick="deleteOfflineContent(\'' + d.lessonId + '\',\'' + d.type + '\')" title="Remove"><i class="fas fa-trash-alt"></i></button></div></div>';
        });
        html += '</div></div>';
      }

      // Study Material sub-section (collapsible) — includes lesson PDFs + admin-uploaded materials
      if (pdfItems.length > 0) {
        html += '<div class="dl-sub-section">';
        html += '<div onclick="this.nextElementSibling.style.display=this.nextElementSibling.style.display===\'none\'?\'block\':\'none\';this.querySelector(\'i\').classList.toggle(\'fa-chevron-down\');this.querySelector(\'i\').classList.toggle(\'fa-chevron-right\')" style="display:flex;align-items:center;gap:6px;padding:6px 12px;cursor:pointer;border-top:1px solid rgba(255,255,255,0.04);margin-top:2px;"><i class="fas fa-chevron-down" style="font-size:0.55rem;color:var(--muted);transition:transform 0.2s;width:10px;"></i><i class="fas fa-book-open" style="color:#a78bfa;font-size:0.7rem;"></i><span style="font-size:0.72rem;font-weight:700;color:#a78bfa;text-transform:uppercase;letter-spacing:0.4px;">Study Material</span><span style="font-size:0.62rem;color:var(--muted);margin-left:auto;">' + pdfItems.length + '</span></div>';
        html += '<div>';
        pdfItems.forEach(function(d) {
          html += '<div class="dl-lesson"><div class="dl-lesson-body"><div class="dl-lesson-icon" style="color:#ef4444;border-color:#ef444430;"><i class="fas fa-file-pdf"></i></div><div class="dl-lesson-content"><span class="dl-lesson-title">' + sanitize(d.title) + '</span><span class="dl-lesson-meta"><span class="dl-type-badge">' + (d.lessonId && d.lessonId.startsWith('material_') ? 'PDF · Study Material' : 'PDF · Notes') + '</span>';
          if(_formatBytes(d.fileSize)) html += '<span class="dl-size">' + _formatBytes(d.fileSize) + '</span>';
          if(d.daysLeft !== undefined) html += '<span class="dl-expiry">' + d.daysLeft + ' day' + (d.daysLeft !== 1 ? 's' : '') + ' left</span>';
          html += '</span></div></div><div class="dl-lesson-actions"><button class="dl-action-btn" onclick="playOfflineContent(\'' + d.lessonId + '\',\'' + d.type + '\')"><i class="fas fa-eye"></i> View</button><button class="dl-remove-btn" onclick="deleteOfflineContent(\'' + d.lessonId + '\',\'' + d.type + '\')" title="Remove"><i class="fas fa-trash-alt"></i></button></div></div>';
        });
        html += '</div></div>';
      }

      html += '</div>';
    });

    html += '</div>';
    html += '</div>';
  });

  container.innerHTML = html;
}

/**
 * Restore online video page UI (undo offline playback changes).
 * Called when openVideoFromBackend is used for online lesson.
 */
function _restoreOnlineVideoUI() {
  // Show all tabs and restore functionality
  var tabsBar = document.querySelector('.vp-tabs');
  if(tabsBar) { tabsBar.style.display = ''; tabsBar.style.pointerEvents = ''; tabsBar.style.opacity = ''; }
  document.querySelectorAll('.vp-tab').forEach(function(t){ t.style.display = ''; t.style.pointerEvents = ''; t.style.opacity = ''; });
  // Show all tab panels (reset display)
  document.querySelectorAll('.vp-tab-panel').forEach(function(p){ p.style.display = ''; });
  // Show right sidebar
  var rightPanel = document.querySelector('.vp-right');
  if(rightPanel) rightPanel.style.display = '';
  // Restore grid
  var vpBody = document.querySelector('.vp-body');
  if(vpBody) vpBody.style.gridTemplateColumns = '';
  // Restore engagement bar (clear all inline overrides applied for offline mode)
  var engagementBar = document.getElementById('vp-engagement-bar');
  if(engagementBar) { engagementBar.style.marginTop = ''; engagementBar.style.pointerEvents = ''; engagementBar.style.opacity = ''; }
  // Restore video height constraints
  var vpVideoWrap = document.querySelector('.vp-video-wrap');
  if(vpVideoWrap) { vpVideoWrap.style.maxHeight = ''; vpVideoWrap.style.overflow = ''; }
  var vpVideo = document.getElementById('video-player');
  if(vpVideo) { vpVideo.style.maxHeight = ''; vpVideo.style.objectFit = ''; }
  var vpIframe = document.getElementById('video-iframe');
  if(vpIframe) vpIframe.style.maxHeight = '';
}

async function playOfflineContent(lessonId, type) {
  if (!window.electron || !window.electron.playDownload) return;
  const userId = getCurrentUserId();
  const result = await window.electron.playDownload({ lessonId, type, userId });
  if (!result.success) { alert(result.message || 'Playback failed.'); return; }

  if (type === 'pdf') {
    _openPdfInCanvas(result.serveUrl);
  } else if (type === 'hls') {
    // HLS offline: use hls.js with the local HTTP server URL
    navigate('video');
    _applyOfflinePlaybackUI(lessonId, userId);
    if (typeof loadVideo === 'function') {
      // Pass local master URL as hlsMasterUrl so hls.js handles it.
      // No cookies needed — local HTTP server has no auth.
      await loadVideo('', result.serveUrl, []);
    }
  } else {
    const iframeEl = document.getElementById('video-iframe');
    const videoEl = document.getElementById('video-player');
    if (iframeEl) { iframeEl.style.display = 'none'; iframeEl.src = ''; }
    if (videoEl) { videoEl.style.display = 'block'; videoEl.src = result.serveUrl; }
    navigate('video');
    _applyOfflinePlaybackUI(lessonId, userId);
  }
}

/**
 * Apply offline-appropriate UI after navigating to video page from Downloads.
 * Hides online-only features (Quiz, Exercise, Homework, Rate).
 * Shows Notes only if a PDF is also downloaded for this lesson.
 */
function _applyOfflinePlaybackUI(lessonId, userId) {
  // Hide right sidebar (Course Content / Progress — requires online data)
  var rightPanel = document.querySelector('.vp-right');
  if(rightPanel) rightPanel.style.display = 'none';

  // Make video area full width (expand into space freed by hidden right panel)
  var vpBody = document.querySelector('.vp-body');
  if(vpBody) vpBody.style.gridTemplateColumns = '1fr';

  // Constrain video height so video + controls + content below all fit in viewport
  // Uses max-height with calc to leave room for topbar (~60px), engagement bar (~50px), tabs (~46px), notes (~100px)
  var vpVideoWrap = document.querySelector('.vp-video-wrap');
  if(vpVideoWrap) { vpVideoWrap.style.maxHeight = 'calc(100vh - 260px)'; vpVideoWrap.style.overflow = 'hidden'; }
  // Ensure custom video player container is visible (it starts display:none in HTML)
  var customPlayer = document.getElementById('custom-video-player');
  if(customPlayer) customPlayer.style.display = 'block';
  // Constrain the video element itself to fit within the wrap and maintain aspect ratio
  var vpVideo = document.getElementById('video-player');
  if(vpVideo) { vpVideo.style.maxHeight = 'calc(100vh - 260px)'; vpVideo.style.objectFit = 'contain'; }
  // Also constrain iframe for YouTube-type embeds
  var vpIframe = document.getElementById('video-iframe');
  if(vpIframe && vpIframe.style.display !== 'none') { vpIframe.style.maxHeight = 'calc(100vh - 260px)'; }

  // Show engagement bar (Downloads bypasses openVideoFromBackend which normally shows it)
  // Disabled since like/dislike require network
  var engagementBar = document.getElementById('vp-engagement-bar');
  if(engagementBar) { engagementBar.style.display = 'flex'; engagementBar.style.marginTop = '12px'; engagementBar.style.pointerEvents = 'none'; engagementBar.style.opacity = '0.5'; }

  // Tabs: keep them visible but Notes-only active. Disable online-only tabs
  // (Quiz/Exercise/Homework/Rate/Doubts) since they require network data.
  var tabsBar = document.querySelector('.vp-tabs');
  if(tabsBar) { tabsBar.style.display = ''; tabsBar.style.pointerEvents = ''; tabsBar.style.opacity = ''; }
  document.querySelectorAll('.vp-tab').forEach(function(tab){
    var panel = tab.getAttribute('onclick') || '';
    var isOnlineOnly = panel.includes('vp-quiz') || panel.includes('vp-exercise') || panel.includes('vp-homework') || panel.includes('vp-rate') || panel.includes('vp-doubts');
    if(isOnlineOnly) {
      tab.classList.remove('active');
      tab.style.pointerEvents = 'none';
      tab.style.opacity = '0.5';
    } else {
      tab.classList.add('active');
      tab.style.pointerEvents = '';
      tab.style.opacity = '';
      tab.style.display = '';
    }
  });

  // Show only the Notes panel (like course content does)
  document.querySelectorAll('.vp-tab-panel').forEach(function(p){ p.classList.remove('active'); p.style.display = 'none'; });
  var notesPanel = document.getElementById('vp-notes');
  if(notesPanel) { notesPanel.style.display = ''; notesPanel.classList.add('active'); }

  // Hide Next Lesson float (requires online course context)
  var nextFloat = document.getElementById('next-lesson-float');
  if(nextFloat) nextFloat.style.display = 'none';

  // Render Notes tab with offline PDF (same as course content)
  if(window.electron && window.electron.getDownloads) {
    window.electron.getDownloads({ userId: userId }).then(function(res) {
      if(res.success) {
        var pdfItem = res.downloads.find(function(d){ return d.lessonId === lessonId && d.type === 'pdf'; });
        if(pdfItem) {
          // Use renderNotesTab with a local serve URL for the offline PDF
          window.electron.playDownload({ lessonId: lessonId, type: 'pdf', userId: userId }).then(function(pdfResult) {
            if(pdfResult.success) {
              renderNotesTab(pdfResult.serveUrl, []);
            } else {
              renderNotesTab('', []);
            }
          }).catch(function(){ renderNotesTab('', []); });
        } else {
          renderNotesTab('', []);
        }
      } else {
        renderNotesTab('', []);
      }
    }).catch(function(){ renderNotesTab('', []); });
  } else {
    renderNotesTab('', []);
  }
}

async function deleteOfflineContent(lessonId, type) {
  if (!window.electron || !window.electron.deleteDownload) return;
  const userId = getCurrentUserId();
  await window.electron.deleteDownload({ lessonId, type, userId });
  renderOfflineDownloads();
}


/**
 * Download study material PDF (module-level, no lesson required)
 * Used by Study Material section in course detail
 */
// Fetch a FRESH signed URL for an S3 file (signed URLs expire ~15-60 min, so a
// cached one from a course opened days ago will 403). Falls back to the given
// URL if signing fails. Requires a valid auth token.
async function _freshSignedUrl(fileUrl, forDownload) {
  // Re-sign S3 OR CloudFront URLs (both are private and need a fresh signature).
  if (!fileUrl || (fileUrl.indexOf('amazonaws.com') === -1 && fileUrl.indexOf('cloudfront.net') === -1)) return fileUrl;
  var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  try {
    var res = await fetch(BASE_URL + '/api/media/signed-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ url: fileUrl, forDownload: !!forDownload }),
    });
    if (res.ok) { var d = await res.json(); if (d.signedUrl) return d.signedUrl; }
  } catch {}
  return fileUrl;
}

// Stable per-material download key so we can detect "already downloaded".
function _materialLessonId(matId) { return 'material_' + (matId || 'unknown'); }

// View a study material. IMPORTANT: this must NOT go through openPdfInApp()'s
// lesson-aware branch (which uses _currentVideoData.lessonId and would try to
// open a *video lesson's* downloaded PDF instead of this material).
// 1) If THIS material is already downloaded offline, serve the decrypted local copy.
// 2) Otherwise fetch a FRESH signed URL and render it directly in the canvas.
async function viewStudyMaterial(matId, fileUrl) {
  if (!fileUrl && !matId) { alert('No file available.'); return; }
  var userId = getCurrentUserId();

  // 1) Offline copy of THIS material (lessonId = material_<matId>)
  if (matId && userId && window.electron && window.electron.playDownload) {
    try {
      var offline = await window.electron.playDownload({ lessonId: _materialLessonId(matId), type: 'pdf', userId: userId });
      if (offline && offline.success && offline.serveUrl) {
        _openPdfInCanvas(offline.serveUrl);
        return;
      }
    } catch {}
  }

  // 2) Online — fresh signed URL, rendered directly (bypass lesson context)
  if (!fileUrl) { alert('No file available.'); return; }
  try {
    var fresh = await _freshSignedUrl(fileUrl, false);
    _openPdfInCanvas(fresh);
  } catch {
    alert('Could not open PDF. Please check your connection.');
  }
}

async function downloadStudyMaterial(matId, fileUrl, title, moduleTitle, courseTitle) {
  if (!window.electron || !window.electron.downloadContent) {
    alert('Downloads only available in the desktop app.');
    return;
  }
  if (!fileUrl) { alert('No file available.'); return; }
  var userId = getCurrentUserId();
  if (!userId) { alert('Please log in to download.'); return; }

  try {
    // Always fetch a FRESH signed URL — the one rendered may be expired.
    var dlUrl = await _freshSignedUrl(fileUrl, true);

    var result = await window.electron.downloadContent({
      url: dlUrl,
      // Stable id so the material is trackable (enables "already downloaded").
      lessonId: _materialLessonId(matId),
      title: title || 'Study Material',
      type: 'pdf',
      userId: userId,
      courseTitle: courseTitle || '',
      moduleTitle: moduleTitle || '',
    });
    if (result.success) {
      // Includes the "Already downloaded." case — treat as done.
      alert('✅ Downloaded: ' + (title || 'Study Material'));
      _disableMaterialDownloadBtn(matId);
    } else {
      // Surface the real reason so we can see why (expired link, 403, 404, etc.)
      alert('⚠️ Download failed: ' + (result.message || result.error || 'Unknown error'));
    }
  } catch (err) {
    alert('⚠️ Download failed: ' + (err && err.message ? err.message : 'Check your connection.'));
  }
}

// Disable + relabel a material's Download button once it's downloaded.
function _disableMaterialDownloadBtn(matId, daysLeft) {
  var btn = document.getElementById('matdl-' + matId);
  if (!btn) return;
  btn.innerHTML = '<i class="fas fa-check"></i> Downloaded' + (daysLeft ? ' (' + daysLeft + 'd)' : '');
  btn.style.pointerEvents = 'none';
  btn.style.opacity = '0.7';
  btn.style.borderColor = 'rgba(34,197,94,0.6)';
  btn.onclick = null;
}

// On course-detail render, mark materials that are already downloaded so their
// Download button shows "Downloaded" and is disabled.
function markDownloadedStudyMaterials() {
  if (!window.electron || !window.electron.getDownloads) return;
  var userId = getCurrentUserId();
  if (!userId) return;
  window.electron.getDownloads({ userId: userId }).then(function(result) {
    if (!result || !result.success || !result.downloads) return;
    result.downloads.forEach(function(d) {
      // Material downloads use lessonId 'material_<matId>' and type 'pdf'.
      if (d.type === 'pdf' && d.lessonId && d.lessonId.indexOf('material_') === 0) {
        var matId = d.lessonId.substring('material_'.length);
        _disableMaterialDownloadBtn(matId, d.daysLeft);
      }
    });
  }).catch(function(){});
}
