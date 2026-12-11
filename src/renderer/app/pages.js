/**
 * CodingKida Desktop — Page Functions
 * All remaining page-level functions: enrolled detail, completed videos, streak history,
 * parent report, network diagnostics, orders, mall, rate us, help, referral, sharing,
 * achievements, student progress, homework, and lesson rating.
 */

// Format remaining course time (seconds) into a kid-friendly label.
// Never shows a fake estimate — if the backend didn't provide durations, shows
// a neutral prompt instead.
function _fmtRemainingTime(secs) {
  if (secs === null || typeof secs !== 'number' || isNaN(secs)) return 'Keep learning \u2192';
  if (secs <= 0) return 'Almost done!';
  var mins = Math.round(secs / 60);
  if (mins < 1) return '<1 min remaining';
  if (mins < 60) return mins + ' min remaining';
  var h = Math.floor(mins / 60);
  var m = mins % 60;
  return h + 'h' + (m > 0 ? ' ' + m + 'm' : '') + ' remaining';
}

// Compute remaining seconds for an enrolled course object from backend fields.
// Returns null if durations aren't available (so we avoid a fake number).
function _courseRemainingSecs(c) {
  if (!c) return null;
  if (typeof c.remainingDurationSeconds === 'number') return c.remainingDurationSeconds;
  if (typeof c.totalDurationSeconds === 'number' && typeof c.completedDurationSeconds === 'number') {
    return Math.max(0, c.totalDurationSeconds - c.completedDurationSeconds);
  }
  return null;
}

// ─── Enrolled Courses Detail & Completed Videos Pages ─────────────────────────

async function showEnrolledDetail() {
  navigate('enrolled-detail');
  const container = document.getElementById('enrolled-detail-list');
  if (!container) return;

  // Use cached dashboard data first — no API call needed
  const userId = getCurrentUserId();
  const cacheKey = 'ck_dashboard_cache_' + userId;
  const cached = localStorage.getItem(cacheKey);
  if (cached) {
    try {
      const data = JSON.parse(cached);
      if (data.success && data.enrolledCourses && data.enrolledCourses.length > 0) {
        _renderEnrolledList(container, data.enrolledCourses);
        return;
      }
    } catch {}
  }

  // Fallback: fetch if no cache
  container.innerHTML = '<p style="color:var(--muted)">Loading...</p>';
  try {
    const data = await StudentAPI.getDashboard();
    if (!data.success || !data.enrolledCourses || data.enrolledCourses.length === 0) {
      container.innerHTML = '<div style="text-align:center;padding:40px"><i class="fas fa-book-open" style="font-size:2rem;color:var(--muted);margin-bottom:12px;display:block"></i><p style="color:var(--muted)">No enrolled courses yet.</p></div>';
      return;
    }
    _renderEnrolledList(container, data.enrolledCourses);
  } catch {
    container.innerHTML = '<p style="color:var(--danger)">Failed to load courses.</p>';
  }
}

function _renderEnrolledList(container, enrolledCourses) {
  // Update header stats
  var statsEl = document.getElementById('enrolled-detail-stats');
  if (statsEl) {
    var totalCourses = enrolledCourses.length;
    var avgProgress = totalCourses > 0 ? Math.round(enrolledCourses.reduce(function(s, c) { return s + (c.progressPercent || 0); }, 0) / totalCourses) : 0;
    statsEl.innerHTML = '<span style="font-size:0.875rem;font-weight:700;color:#ddd6fe;background:rgba(139,92,246,0.1);border:1px solid rgba(167,139,250,0.25);border-radius:12px;padding:6px 12px;display:flex;align-items:center;gap:5px;">\uD83D\uDCDA ' + totalCourses + ' Course' + (totalCourses !== 1 ? 's' : '') + '</span>' +
      '<span style="font-size:0.875rem;font-weight:700;color:#fcd34d;background:rgba(251,191,36,0.1);border:1px solid rgba(251,191,36,0.25);border-radius:12px;padding:6px 12px;display:flex;align-items:center;gap:5px;">\u26A1 ' + avgProgress + '% Progress</span>';
  }

  // Get last watched for "last learned" info
  var lw = JSON.parse(localStorage.getItem('ck_last_lesson') || 'null');

  container.innerHTML = enrolledCourses.map(function(c) {
    var percent = c.progressPercent || 0;
    var completed = c.completedLessons || 0;
    var total = c.totalLessons || 0;
    var remaining = total - completed;
    var isComplete = percent >= 100;
    var accentColor = isComplete ? '#34d399' : '#c4b5fd';
    var diffLabel = percent >= 70 ? '\uD83D\uDFE0 Advanced' : percent >= 30 ? '\uD83D\uDFE1 Intermediate' : '\uD83D\uDFE2 Beginner';
    var diffColor = percent >= 70 ? '#fdba74' : percent >= 30 ? '#fde047' : '#6ee7b7';

    // Determine last learned lesson for this course
    var lastLearned = '';
    if (lw && lw.courseId === c.id && lw.lessonTitle) {
      lastLearned = lw.lessonTitle;
    }

    return '<div style="position:relative;background:rgba(22,22,38,0.75);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid rgba(167,139,250,0.15);border-radius:22px;padding:24px;display:flex;gap:20px;transition:all 0.2s ease;cursor:pointer;overflow:hidden;" onmouseover="this.style.transform=\'translateY(-2px)\';this.style.borderColor=\'rgba(167,139,250,0.4)\';this.style.boxShadow=\'0 12px 30px rgba(139,92,246,0.12)\'" onmouseout="this.style.transform=\'translateY(0)\';this.style.borderColor=\'rgba(167,139,250,0.15)\';this.style.boxShadow=\'none\'" onclick="openCourseDetail(\'' + c.id + '\')">' +
      '<!-- Watermark -->' +
      '<div style="position:absolute;top:50%;right:24px;transform:translateY(-50%);font-size:3.75rem;font-weight:900;color:rgba(167,139,250,0.05);font-family:Courier New,monospace;pointer-events:none;user-select:none;">{ }</div>' +
      '<!-- Ambient glow -->' +
      '<div style="position:absolute;top:-30%;left:-5%;width:140px;height:140px;background:radial-gradient(circle,rgba(139,92,246,0.1),transparent 70%);pointer-events:none;"></div>' +
      '<!-- Course icon -->' +
      '<div style="width:64px;min-width:64px;height:64px;border-radius:18px;background:linear-gradient(135deg,rgba(139,92,246,0.2),rgba(99,102,241,0.1));border:1px solid rgba(167,139,250,0.25);display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 10px 15px -3px rgba(0,0,0,0.1),0 4px 6px -4px rgba(0,0,0,0.1);align-self:flex-start;margin-top:2px;">' +
      '<span style="font-size:1.5rem;font-weight:800;color:#ddd6fe;font-family:Courier New,monospace;">' + sanitize(c.title.charAt(0)) + '</span>' +
      '</div>' +
      '<!-- Details -->' +
      '<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:8px;">' +
      '<!-- Title + difficulty -->' +
      '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
      '<h4 style="color:#fff;font-weight:800;font-size:1.05rem;margin:0;">' + sanitize(c.title) + '</h4>' +
      '<span style="font-size:0.625rem;font-weight:700;color:' + diffColor + ';background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:9999px;padding:2px 8px;">' + diffLabel + '</span>' +
      '</div>' +
      '<!-- Lessons count -->' +
      '<div style="font-size:0.8rem;color:#94a3b8;display:flex;align-items:center;gap:4px;">\u26A1 ' + completed + ' of ' + total + ' lessons completed</div>' +
      (lastLearned ? '<div style="font-size:0.75rem;color:#64748b;display:flex;align-items:center;gap:5px;">\uD83D\uDCCD Last learned: <span style="color:#c4b5fd;font-weight:500;">' + sanitize(lastLearned) + '</span></div>' : '') +
      (remaining > 0 && !isComplete ? '<div style="font-size:0.75rem;color:#64748b;display:flex;align-items:center;gap:5px;">\u25B6 Next: <span style="color:#f0abfc;font-weight:500;">' + remaining + ' lesson' + (remaining > 1 ? 's' : '') + ' remaining</span></div>' : '') +
      '<!-- Progress bar -->' +
      '<div style="display:flex;align-items:center;gap:10px;margin-top:4px;">' +
      '<div style="flex:1;height:6px;background:rgba(255,255,255,0.1);border-radius:9999px;overflow:hidden;position:relative;">' +
      '<div class="enrolled-progress-fill" style="width:' + percent + '%;height:100%;border-radius:9999px;background:linear-gradient(90deg,#6366f1,#a855f7);animation:progressFillIn 1.2s ease-out;position:relative;overflow:hidden;"></div>' +
      '</div>' +
      '<span style="font-size:0.82rem;font-weight:700;color:' + accentColor + ';min-width:38px;text-align:right;">' + percent + '%</span>' +
      '</div>' +
      '<!-- Resume -->' +
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-top:4px;">' +
      (isComplete ? '<span style="font-size:0.75rem;color:#34d399;font-weight:600;">\u2705 Course Complete!</span>' : '<span style="font-size:0.72rem;color:#64748b;">\u23F1 ' + _fmtRemainingTime(_courseRemainingSecs(c)) + '</span>') +
      '<span style="font-size:0.78rem;font-weight:700;color:#a78bfa;display:flex;align-items:center;gap:5px;">' + (isComplete ? 'Review Course' : 'Resume') + ' \u2192</span>' +
      '</div>' +
      '</div>' +
      '</div>';
  }).join('');
}

async function showCompletedVideos() {
  navigate('completed-videos');
  const container = document.getElementById('completed-videos-list');
  if (!container) return;

  // Use cached dashboard data first — no API call needed
  const userId = getCurrentUserId();
  const cacheKey = 'ck_dashboard_cache_' + userId;
  const cached = localStorage.getItem(cacheKey);
  if (cached) {
    try {
      const data = JSON.parse(cached);
      if (data.success) {
        const enrolledCourses = data.enrolledCourses || [];
        const totalCompleted = data.completedVideos || enrolledCourses.reduce((sum, c) => sum + (c.completedLessons || 0), 0);
        if (totalCompleted === 0) {
          container.innerHTML = '<div style="text-align:center;padding:40px"><i class="fas fa-check-circle" style="font-size:2rem;color:var(--muted);margin-bottom:12px;display:block"></i><p style="color:var(--muted)">No completed lessons yet. Start learning!</p></div>';
          return;
        }
        _renderCompletedVideosList(container, enrolledCourses, totalCompleted);
        return;
      }
    } catch {}
  }

  // Fallback: fetch if no cache
  container.innerHTML = '<p style="color:var(--muted)">Loading...</p>';
  try {
    const data = await StudentAPI.getDashboard();
    if (!data.success) { container.innerHTML = '<p style="color:var(--danger)">Failed to load data.</p>'; return; }
    const enrolledCourses = data.enrolledCourses || [];
    const totalCompleted = data.completedVideos || enrolledCourses.reduce((sum, c) => sum + (c.completedLessons || 0), 0);
    if (totalCompleted === 0) {
      container.innerHTML = '<div style="text-align:center;padding:40px"><i class="fas fa-check-circle" style="font-size:2rem;color:var(--muted);margin-bottom:12px;display:block"></i><p style="color:var(--muted)">No completed lessons yet. Start learning!</p></div>';
      return;
    }
    _renderCompletedVideosList(container, enrolledCourses, totalCompleted);
  } catch {
    container.innerHTML = '<p style="color:var(--danger)">Failed to load data.</p>';
  }
}

function _renderCompletedVideosList(container, enrolledCourses, totalCompleted) {
  // Header stats — use actual enrolled data sum for accuracy
  var statsEl = document.getElementById('completed-videos-stats');
  if (statsEl) {
    var enrolledCompleted = enrolledCourses.reduce(function(s, c) { return s + (c.completedLessons || 0); }, 0);
    var enrolledTotal = enrolledCourses.reduce(function(s, c) { return s + (c.totalLessons || 0); }, 0);
    statsEl.innerHTML = '<span style="font-size:0.875rem;font-weight:700;color:#6ee7b7;background:rgba(52,211,153,0.1);border:1px solid rgba(52,211,153,0.25);border-radius:12px;padding:6px 12px;display:flex;align-items:center;gap:5px;">\u2705 ' + enrolledCompleted + ' Lesson' + (enrolledCompleted !== 1 ? 's' : '') + ' Completed</span>';
  }

  var enrolledWithProgress = enrolledCourses.filter(function(c) { return c.completedLessons > 0; });

  if (enrolledWithProgress.length === 0) {
    // Free videos watched but no enrolled courses
    container.innerHTML = '<div style="position:relative;background:rgba(22,22,38,0.75);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid rgba(16,185,129,0.12);border-radius:22px;padding:24px 28px;display:flex;gap:20px;overflow:hidden;">' +
      '<div style="width:64px;min-width:64px;height:64px;border-radius:18px;background:linear-gradient(135deg,rgba(16,185,129,0.2),rgba(34,197,94,0.1));border:1px solid rgba(16,185,129,0.25);display:flex;align-items:center;justify-content:center;flex-shrink:0;">' +
      '<i class="fas fa-check" style="font-size:1.3rem;color:#6ee7b7;"></i></div>' +
      '<div style="flex:1;display:flex;flex-direction:column;gap:6px;">' +
      '<h4 style="color:#fff;font-weight:800;font-size:1.05rem;margin:0;">Free Lessons</h4>' +
      '<p style="color:#94a3b8;font-size:0.82rem;margin:0;">' + totalCompleted + ' lesson' + (totalCompleted > 1 ? 's' : '') + ' completed</p>' +
      '<p style="color:#6ee7b7;font-size:0.78rem;margin:0;font-weight:500;">\uD83C\uDF89 Keep it up!</p>' +
      '</div></div>';
    return;
  }

  container.innerHTML = enrolledWithProgress.map(function(c) {
    var percent = c.progressPercent || 0;
    var completed = c.completedLessons || 0;
    var total = c.totalLessons || 0;
    var isComplete = percent >= 100;
    var statusLabel = isComplete ? '\u2705 Completed' : '\uD83D\uDFE2 In Progress';
    var statusColor = '#6ee7b7';
    var motivational = '';
    if (isComplete) motivational = '\uD83C\uDFC6 Course mastered!';
    else if (percent >= 75) motivational = '\uD83D\uDD25 You\'re almost there!';
    else if (percent >= 40) motivational = '\uD83C\uDF89 Great progress!';
    else motivational = '\uD83D\uDE80 Good start, keep going!';

    // SVG completion ring
    var ringSize = 64;
    var strokeWidth = 6;
    var radius = (ringSize - strokeWidth) / 2;
    var circumference = 2 * Math.PI * radius;
    var dashOffset = circumference - (percent / 100) * circumference;
    var ringColor = isComplete ? '#22c55e' : '#a855f7';
    var ringSvg = '<svg width="' + ringSize + '" height="' + ringSize + '" style="flex-shrink:0;">' +
      '<circle cx="' + (ringSize/2) + '" cy="' + (ringSize/2) + '" r="' + radius + '" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="' + strokeWidth + '"/>' +
      '<circle class="progress-ring-circle" cx="' + (ringSize/2) + '" cy="' + (ringSize/2) + '" r="' + radius + '" fill="none" stroke="' + ringColor + '" stroke-width="' + strokeWidth + '" stroke-linecap="round" stroke-dasharray="' + circumference + '" stroke-dashoffset="' + dashOffset + '" transform="rotate(-90 ' + (ringSize/2) + ' ' + (ringSize/2) + ')" style="animation:ringDraw 1.5s ease-out forwards;"/>' +
      '<text x="50%" y="50%" text-anchor="middle" dy="0.35em" style="font-size:0.75rem;font-weight:800;fill:#fff;">' + percent + '%</text>' +
      '</svg>';

    return '<div data-cv-card="' + c.id + '" style="position:relative;background:rgba(22,22,38,0.75);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid rgba(52,211,153,0.15);border-radius:22px;padding:24px;display:flex;gap:20px;transition:all 0.2s ease;cursor:pointer;overflow:hidden;" onmouseover="this.style.transform=\'translateY(-2px)\';this.style.borderColor=\'rgba(52,211,153,0.4)\';this.style.boxShadow=\'0 12px 30px rgba(16,185,129,0.1)\'" onmouseout="this.style.transform=\'translateY(0)\';this.style.borderColor=\'rgba(52,211,153,0.15)\';this.style.boxShadow=\'none\'">' +
      '<!-- Watermark -->' +
      '<div style="position:absolute;top:24px;right:48px;font-size:3rem;line-height:1;font-weight:900;color:rgba(52,211,153,0.05);font-family:Courier New,monospace;pointer-events:none;user-select:none;">\u2713</div>' +
      '<!-- Ambient glow -->' +
      '<div style="position:absolute;top:-30%;left:-5%;width:120px;height:120px;background:radial-gradient(circle,rgba(16,185,129,0.08),transparent 70%);pointer-events:none;"></div>' +
      '<!-- Completion ring -->' +
      ringSvg +
      '<!-- Details -->' +
      '<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:8px;">' +
      '<!-- Title + status -->' +
      '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
      '<h4 style="color:#fff;font-weight:800;font-size:1.05rem;margin:0;">' + sanitize(c.title) + '</h4>' +
      '<span style="font-size:0.625rem;font-weight:700;color:' + statusColor + ';background:rgba(52,211,153,0.1);border:1px solid rgba(52,211,153,0.2);border-radius:9999px;padding:2px 8px;">' + statusLabel + '</span>' +
      '</div>' +
      '<!-- Lessons count -->' +
      '<div style="font-size:0.8rem;color:#94a3b8;">' + completed + ' of ' + total + ' lessons completed</div>' +
      '<!-- Progress bar -->' +
      '<div style="width:100%;height:5px;background:rgba(255,255,255,0.06);border-radius:9999px;overflow:hidden;position:relative;">' +
      '<div class="enrolled-progress-fill" style="width:' + percent + '%;height:100%;border-radius:9999px;background:linear-gradient(90deg,#10b981,#22c55e);animation:progressFillIn 1.2s ease-out;position:relative;overflow:hidden;"></div>' +
      '</div>' +
      '<!-- Motivational + CTA -->' +
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-top:4px;">' +
      '<span style="font-size:0.78rem;color:#6ee7b7;font-weight:500;">' + motivational + '</span>' +
      '<span style="font-size:0.78rem;font-weight:700;color:#34d399;display:flex;align-items:center;gap:5px;cursor:pointer;" onclick="event.stopPropagation();openCourseDetail(\'' + c.id + '\')">Watch Again \u25B6</span>' +
      '</div>' +
      '<!-- Completed-lessons dropdown (lazy-loaded on expand) -->' +
      '<div id="cv-dd-' + c.id + '" style="display:none;margin-top:16px;padding-top:16px;border-top:1px solid rgba(255,255,255,0.06);"></div>' +
      '</div>' +
      '<i class="fas fa-chevron-down cv-chevron-' + c.id + '" style="color:#64748b;font-size:1rem;align-self:center;transition:transform 0.25s ease;"></i>' +
      '</div>';
  }).join('');

  // Make each card toggle its completed-lessons dropdown on click (Watch Again
  // still navigates, via stopPropagation above).
  Array.prototype.forEach.call(container.querySelectorAll('[data-cv-card]'), function (card) {
    card.onclick = function () { _toggleCompletedDropdown(card.getAttribute('data-cv-card')); };
  });
}

// Expand/collapse a completed-videos course card → show its modules and the
// COMPLETED lessons inside each (mirrors the mobile app dropdown). The course
// detail (modules + completedLessons) is fetched once, then cached in-memory.
var _cvDetailCache = {};
async function _toggleCompletedDropdown(courseId) {
  var dd = document.getElementById('cv-dd-' + courseId);
  var chev = document.querySelector('.cv-chevron-' + courseId);
  if (!dd) return;
  var isOpen = dd.style.display !== 'none';
  if (isOpen) {
    dd.style.display = 'none';
    if (chev) chev.style.transform = 'rotate(0deg)';
    return;
  }
  dd.style.display = 'block';
  if (chev) chev.style.transform = 'rotate(180deg)';

  // Render from cache if we already have it.
  if (_cvDetailCache[courseId]) { _renderCompletedDropdown(dd, _cvDetailCache[courseId]); return; }

  dd.innerHTML = '<div style="color:var(--muted);font-size:0.78rem;padding:6px 0;">Loading lessons...</div>';
  try {
    var data = await CoursesAPI.getById(courseId);
    if (data && data.success && data.course) {
      _cvDetailCache[courseId] = data.course;
      _renderCompletedDropdown(dd, data.course);
    } else {
      dd.innerHTML = '<div style="color:var(--muted);font-size:0.78rem;padding:6px 0;">Couldn\'t load lessons. Tap again to retry.</div>';
    }
  } catch {
    dd.innerHTML = '<div style="color:var(--muted);font-size:0.78rem;padding:6px 0;">Couldn\'t load lessons. Tap again to retry.</div>';
  }
}

// Render modules → COMPLETED lessons only (skip modules with none).
function _renderCompletedDropdown(dd, course) {
  var completed = course.completedLessons || [];
  var completedSet = {};
  completed.forEach(function (id) { completedSet[id] = true; });
  var blocks = (course.modules || []).map(function (mod) {
    var doneLessons = (mod.lessons || []).filter(function (l) { return completedSet[l.id]; });
    if (doneLessons.length === 0) return '';
    var rows = doneLessons.map(function (l) {
      var _s = (typeof _parseLessonDuration === 'function') ? _parseLessonDuration(l.duration) : 0;
      var _d = _s > 0 ? formatDuration(_s) : '';
      return '<div style="display:flex;align-items:center;gap:8px;padding:6px 10px;background:rgba(255,255,255,0.03);border-radius:8px;margin-bottom:4px;">' +
        '<span style="font-size:0.875rem;">\u2705</span>' +
        '<span style="flex:1;min-width:0;color:#fff;font-size:0.8rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + sanitize(l.title) + (_d ? ' <span style="color:#64748b;font-size:0.7rem;">\u00b7 ' + _d + '</span>' : '') + '</span>' +
        '<span style="font-size:0.625rem;font-weight:700;color:#34d399;background:rgba(52,211,153,0.1);border-radius:6px;padding:2px 6px;">Completed</span>' +
        '</div>';
    }).join('');
    return '<div style="margin-bottom:12px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">' +
      '<span style="font-size:0.72rem;font-weight:700;color:#c4b5fd;text-transform:uppercase;letter-spacing:0.025em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + sanitize(mod.title) + '</span>' +
      '<span style="font-size:0.68rem;color:#64748b;font-weight:600;">' + doneLessons.length + '/' + (mod.lessons || []).length + '</span>' +
      '</div>' + rows + '</div>';
  }).filter(Boolean).join('');
  dd.innerHTML = blocks || '<div style="color:var(--muted);font-size:0.78rem;padding:6px 0;">No completed lessons in this course yet.</div>';
}

// Weekly Streak History
async function showWeeklyStreakHistory() {
  navigate('streak-history');
  const container = document.getElementById('streak-history-list');
  if (!container) return;

  const token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  if (!token) {
    container.innerHTML = '<p style="color:var(--muted)">Please log in to view streak history.</p>';
    return;
  }

  // Cache-first: show cached streak data instantly
  var cached = ckCacheGet('/api/weekly-streak-all');
  if (cached !== null) {
    _renderStreakHistory(container, cached);
  } else {
    container.innerHTML = '<p style="color:var(--muted)">Loading...</p>';
  }

  // Background refresh
  try {
    var allStreaks = await _fetchAllStreakData(token);
    ckCacheSet('/api/weekly-streak-all', allStreaks);
    _renderStreakHistory(container, allStreaks);
  } catch {
    if (!cached) container.innerHTML = '<p style="color:var(--danger)">Failed to load streak history.</p>';
  }
}

/**
 * Fetch all streak data across enrolled courses (shared by history + count)
 */
async function _fetchAllStreakData(token) {
  var dashData = ckCacheGet('/api/student/dashboard');
  if (!dashData || !dashData.success) {
    dashData = await StudentAPI.getDashboard();
  }
  if (!dashData || !dashData.success || !dashData.enrolledCourses || dashData.enrolledCourses.length === 0) {
    return [];
  }

  var allStreaks = [];
  for (var ci = 0; ci < dashData.enrolledCourses.length; ci++) {
    var course = dashData.enrolledCourses[ci];
    try {
      var res = await fetch(BASE_URL + '/api/weekly-streak?courseId=' + course.id, {
        headers: { Authorization: 'Bearer ' + token },
      });
      var data = await res.json();
      if (data.success && data.streaks) {
        data.streaks.forEach(function(s) {
          allStreaks.push({ weekNumber: s.weekNumber, title: s.title, completed: s.completed, courseTitle: course.title });
        });
      }
    } catch {}
  }
  return allStreaks;
}

/**
 * Render streak history list (reused by cached + fresh paths)
 */
function _renderStreakHistory(container, allStreaks) {
  if (!allStreaks || allStreaks.length === 0) {
    // Website EmptyState (ui.tsx)
    container.innerHTML = '<div class="pl-empty"><div class="pl-empty-ic">\uD83D\uDD25</div><div class="pl-empty-title">No weekly challenges created yet.</div><div class="pl-empty-text">Complete lessons to unlock!</div></div>';
    return;
  }
  // Website streak row: emerald-400 (pass) / amber-400 (pending), tile 40px rounded-lg, pill px12 py4 text-xs.
  container.innerHTML = allStreaks.map(function(s) {
    return '<div style="background:rgba(255,255,255,0.03);border:1px solid ' + (s.completed ? 'rgba(52,211,153,0.3)' : 'rgba(251,191,36,0.2)') + ';border-radius:12px;padding:16px;display:flex;align-items:center;gap:16px">' +
      '<div style="width:40px;height:40px;border-radius:8px;background:' + (s.completed ? 'rgba(52,211,153,0.15)' : 'rgba(251,191,36,0.15)') + ';display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:16px;line-height:24px">' + (s.completed ? '\u2705' : '\uD83D\uDD25') + '</div>' +
      '<div style="flex:1;min-width:0">' +
      '<div style="color:#fff;font-weight:600;font-size:16px;line-height:24px">Week ' + s.weekNumber + ': ' + sanitize(s.title) + '</div>' +
      '<div style="color:#64748b;font-size:12px;line-height:16px">' + sanitize(s.courseTitle) + '</div>' +
      '</div>' +
      '<span style="font-size:12px;line-height:16px;font-weight:700;padding:4px 12px;border-radius:9999px;background:' + (s.completed ? 'rgba(52,211,153,0.15)' : 'rgba(251,191,36,0.15)') + ';color:' + (s.completed ? '#34d399' : '#fbbf24') + '">' + (s.completed ? '✅ PASS' : '⏳ Pending') + '</span>' +
      '</div>';
  }).join('');
}

// Load weekly streak count — called once on dashboard navigate (not in polling)
async function loadWeeklyStreakCount() {
  const streakEl = document.getElementById('stat-streak');
  if (!streakEl) return;
  var streakCard = document.querySelector('[data-card="streak"]');
  const token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  if (!token) { streakEl.textContent = '0'; if (streakCard) streakCard.classList.add('is-zero'); updateStreakPips(0); updateWeeklyChallenge(0, 0); return; }

  var cached = ckCacheGet('/api/weekly-streak-all');
  if (cached !== null) {
    var count = cached.filter(function(s) { return s.completed; }).length;
    streakEl.textContent = String(count);
    streakEl.dataset.loaded = 'true';
    if (streakCard) { if (count === 0) streakCard.classList.add('is-zero'); else streakCard.classList.remove('is-zero'); }
    updateStreakPips(count);
    updateWeeklyChallenge(count, cached.length);
  }

  try {
    var allStreaks = await _fetchAllStreakData(token);
    ckCacheSet('/api/weekly-streak-all', allStreaks);
    var totalCompleted = allStreaks.filter(function(s) { return s.completed; }).length;
    streakEl.textContent = String(totalCompleted);
    streakEl.dataset.loaded = 'true';
    if (streakCard) { if (totalCompleted === 0) streakCard.classList.add('is-zero'); else streakCard.classList.remove('is-zero'); }
    updateStreakPips(totalCompleted);
    updateWeeklyChallenge(totalCompleted, allStreaks.length);
  } catch {
    if (!cached) { streakEl.textContent = '0'; if (streakCard) streakCard.classList.add('is-zero'); updateStreakPips(0); updateWeeklyChallenge(0, 0); }
  }
}

function updateStreakPips(count) {
  var pipsContainer = document.getElementById('streak-pips');
  if (!pipsContainer) return;
  var pips = pipsContainer.querySelectorAll('.streak-pip');
  var goal = 7;
  var filled = Math.min(count, goal);
  for (var i = 0; i < pips.length; i++) {
    if (i < filled) {
      pips[i].style.background = '#f43f5e';
      pips[i].style.border = 'none';
      pips[i].style.boxShadow = '0 0 8px rgba(244,63,94,0.8)';
      pips[i].style.animation = 'none';
    } else if (i === filled && filled < goal) {
      pips[i].style.background = 'rgba(244,63,94,0.4)';
      pips[i].style.border = '1px solid rgba(244,63,94,0.8)';
      pips[i].style.boxShadow = 'none';
      pips[i].style.animation = 'pipPulse 2s infinite';
    } else {
      pips[i].style.background = 'rgba(255,255,255,0.1)';
      pips[i].style.border = '1px solid rgba(255,255,255,0.15)';
      pips[i].style.boxShadow = 'none';
      pips[i].style.animation = 'none';
    }
  }
  var footerText = document.getElementById('streak-footer-text');
  if (footerText) {
    var remaining = goal - filled;
    if (filled === 0) footerText.textContent = "Let's begin! \uD83D\uDD25";
    else if (remaining <= 0) footerText.textContent = 'Goal reached! \uD83C\uDF89';
    else footerText.textContent = remaining + ' days to goal';
  }
}

// ─── Weekly Challenge Card (driven by streak data) ────────────────────────────
function updateWeeklyChallenge(completed, total) {
  var progressText = document.getElementById('wc-progress-text');
  var progressBar = document.getElementById('wc-progress-bar');
  var description = document.getElementById('wc-description');
  var reward = document.getElementById('wc-reward');
  if (!progressText) return;

  var t = total || 0;
  var c = completed || 0;
  var percent = t > 0 ? Math.round((c / t) * 100) : 0;

  progressText.textContent = c + ' / ' + t;
  if (progressBar) progressBar.style.width = percent + '%';
  if (description) {
    if (t === 0) description.textContent = 'Enroll in a course to unlock coding challenges!';
    else if (c >= t) description.textContent = 'All challenges completed! You\'re a champ! \uD83C\uDF89';
    else description.textContent = 'Complete ' + t + ' coding challenges and earn 50 coins!';
  }
  if (reward) {
    if (c >= t && t > 0) reward.textContent = '\u2705 50 Coins earned!';
    else reward.textContent = '+50 Coins on completion';
  }
}

// ─── Parent Report ────────────────────────────────────────────────────────────

// Server-side attendance history for the report calendar: { joinedAt, days }.
// Populated by loadParentReport before rendering, so the calendar can show all
// months from the join month → now. Falls back to {} (local-only) on error.
var _prServerHistory = { joinedAt: null, days: [] };

async function loadParentReport() {
  const loading = document.getElementById('parent-report-loading');
  const content = document.getElementById('parent-report-content');
  if (!loading || !content) return;

  // Fetch the full server-side attendance history up front so the calendar can
  // render all months since joining. Best-effort — on failure we fall back to
  // local-only data (current ~30 days). Also push today's local total to the
  // server so an abruptly-closed previous session still gets recorded.
  try {
    // Send this session's minutes first, so the server (the only source of
    // learning time) is up to date before we read it.
    if (typeof _attendanceFlush === 'function') await _attendanceFlush(false);
    if (typeof _attendanceFetchServerHistory === 'function') {
      _prServerHistory = await _attendanceFetchServerHistory();
    }
  } catch (e) { _prServerHistory = { joinedAt: null, days: [] }; }

  const token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  if (!token) {
    loading.innerHTML = '<p style="color:var(--muted)">Please log in to view your report.</p>';
    loading.style.display = 'block';
    content.style.display = 'none';
    return;
  }

  const userId = getCurrentUserId();
  const cacheKey = 'ck_dashboard_cache_' + userId;

  // ── Step 1: Render from cache instantly (no loading spinner) ──
  let dashData = null;
  try { const c = localStorage.getItem(cacheKey); if (c) dashData = JSON.parse(c); } catch {}

  if (dashData && dashData.success) {
    loading.style.display = 'none';
    content.style.display = 'block';
    // Use cached coins/achievements for instant render
    var cachedCoins = ckCacheGet('/api/coins');
    var cachedAch = ckCacheGet('/api/achievements');
    var instantCoins = (cachedCoins && cachedCoins.success) ? cachedCoins.totalCoins : (_userCoinsCache || 0);
    var instantTx = (cachedCoins && cachedCoins.success && cachedCoins.transactions) ? cachedCoins.transactions : [];
    var instantAch = (cachedAch && cachedAch.success && cachedAch.achievements) ? cachedAch.achievements : [];
    _renderParentReport(dashData, instantAch, instantCoins, instantTx);
  } else {
    loading.style.display = 'block';
    content.style.display = 'none';
  }

  // ── Step 2: Fetch fresh data in parallel, update silently ──
  try {
    const [freshDash, coinsRes, achRes] = await Promise.all([
      StudentAPI.getDashboard().catch(function() { return null; }),
      fetch(BASE_URL + '/api/coins', { headers: { Authorization: 'Bearer ' + token } }).then(function(r) { return r.json(); }).catch(function() { return {}; }),
      fetch(BASE_URL + '/api/achievements', { headers: { Authorization: 'Bearer ' + token } }).then(function(r) { return r.json(); }).catch(function() { return {}; }),
    ]);

    if (freshDash && freshDash.success) dashData = freshDash;
    if (!dashData || !dashData.success) throw new Error('Could not load your data. Please try again.');

    const totalCoins = (coinsRes.success ? coinsRes.totalCoins : 0) || _userCoinsCache || 0;
    const coinTx = (coinsRes.success && coinsRes.transactions) ? coinsRes.transactions : [];
    const achievements = (achRes.success ? achRes.achievements : []) || [];

    loading.style.display = 'none';
    content.style.display = 'block';
    _renderParentReport(dashData, achievements, totalCoins, coinTx);

  } catch (err) {
    if (content.style.display !== 'block') {
      loading.style.display = 'block';
      content.style.display = 'none';
      loading.innerHTML = '<div style="text-align:center;padding:40px;">' +
        '<i class="fas fa-exclamation-circle" style="font-size:2rem;color:var(--danger);margin-bottom:12px;display:block;"></i>' +
        '<p style="color:var(--muted)">Failed to load: ' + sanitize(err.message || 'Please try again.') + '</p>' +
        '<button class="btn btn-outline btn-sm" onclick="loadParentReport()" style="margin-top:12px;">Retry</button>' +
        '</div>';
    }
  }
}

function _renderParentReport(dashData, achievements, totalCoins, coinTransactions) {
  const enrolledCourses = dashData.enrolledCourses || [];
  const _coinTx = Array.isArray(coinTransactions) ? coinTransactions : [];
  const totalEnrolled = dashData.enrolledCount || enrolledCourses.length;
  const totalCompleted = enrolledCourses.reduce(function(s, c) { return s + (c.completedLessons || 0); }, 0);
  const superMasterCount = achievements.filter(function(a) { return a.badgeType === 'super-master'; }).length;
  const masterCount = achievements.filter(function(a) { return a.badgeType === 'master'; }).length;
  const proCount = achievements.filter(function(a) { return a.badgeType === 'pro'; }).length;
  const streakCount = parseInt(document.getElementById('stat-streak')?.textContent || '0') || 0;
  const studentName = document.getElementById('sidebar-user-name')?.textContent || 'Student';
  const att = _attendanceGetSummary();

  // Time KPI values: show a dash for genuinely-zero activity instead of a
  // misleading "0 min" (real attendance data only — never fabricated).
  var _spFmtTime = function(mins) { return (!mins || mins <= 0) ? '\u2014' : _fmtMins(mins); };

  // Active days in the CURRENT calendar week (Mon–Sun) — unique active dates from
  // Monday through today, out of 7. Uses the same real attendance calendar records.
  var _wkToday = new Date();
  var _wkDow = _wkToday.getDay();                 // 0=Sun..6=Sat
  var _wkMondayOffset = _wkDow === 0 ? 6 : _wkDow - 1;  // days since Monday
  var _wkMonday = new Date(_wkToday); _wkMonday.setDate(_wkToday.getDate() - _wkMondayOffset); _wkMonday.setHours(0,0,0,0);
  var _weekActiveDays = 0;
  (att.calendar || []).forEach(function(rec) {
    if (!rec || !rec.active || !rec.date) return;
    var p = String(rec.date).split('-');
    if (p.length !== 3) return;
    var rd = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    rd.setHours(0,0,0,0);
    if (rd >= _wkMonday && rd <= _wkToday) _weekActiveDays++;
  });

  // Summary cards
  const summaryCards = [
    { icon: '\uD83D\uDCDA', color: '#8B5CF6', label: 'Courses Enrolled',  value: totalEnrolled,             sub: 'total' },
    { icon: '\u2705',       color: '#22C55E', label: 'Lessons Completed', value: totalCompleted,            sub: 'all time' },
    { icon: '\u23F1',       color: '#F59E0B', label: 'Today',             value: _spFmtTime(att.todayMins), sub: (att.todayMins > 0 ? 'learning time' : 'no activity yet') },
    { icon: '\uD83D\uDCC5', color: '#EC4899', label: 'This Week',         value: _spFmtTime(att.weekMins),  sub: _weekActiveDays + ' active days / 7' },
  ];
  document.getElementById('pr-summary-cards').innerHTML = summaryCards.map(function(c) {
    // Website KpiCard: border = colour @ 25% (hex 40), icon tile = colour @ 12% (hex 1f).
    return '<div class="pr-kpi" style="--kpi:' + c.color + ';border-color:' + c.color + '40;">' +
      '<div class="pr-kpi-glow"></div>' +
      '<div class="pr-kpi-ic" style="background:' + c.color + '1f;">' + c.icon + '</div>' +
      '<div class="pr-kpi-body">' +
      '<div class="pr-kpi-value">' + c.value + '</div>' +
      '<div class="pr-kpi-label">' + c.label + '</div>' +
      '<div class="pr-kpi-sub">' + c.sub + '</div>' +
      '</div>' +
      '</div>';
  }).join('');

  // Attendance calendar — renders ONE month grid per month from the student's
  // join month → the current month (newest first). Day data is merged from the
  // SERVER history (_prServerHistory, full history) + the local calendar (covers
  // the current session before it syncs). This is what makes the report show
  // "July → October" instead of only the current month.
  var attMeta = document.getElementById('pr-attendance-meta');
  var attCal = document.getElementById('pr-attendance-calendar');
  if (attMeta) attMeta.textContent = '';
  if (attCal) {
    var today = new Date();
    var curYear = today.getFullYear();
    var curMonth = today.getMonth(); // 0-based
    var monthNamesShort = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    var monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];

    // Merge server days + local calendar into one YMD → {mins, active} map.
    var attByYmd = {};
    function _mergeDay(dateStr, mins) {
      if (!dateStr) return;
      var p = String(dateStr).split('-');
      if (p.length !== 3) return;
      var k = Number(p[0]) + ':' + Number(p[1]) + ':' + Number(p[2]);
      var m = Math.min(Number(mins) || 0, 1440);
      // Keep the LARGER minutes if both sources have the day (server is the
      // long-term source; local may have fresher current-session minutes).
      var prev = attByYmd[k] ? attByYmd[k].mins : 0;
      var best = Math.max(prev, m);
      attByYmd[k] = { mins: best, active: best > 0 };
    }
    // Server history first (full history), then local (current session freshness).
    (_prServerHistory && _prServerHistory.days ? _prServerHistory.days : []).forEach(function (d) {
      if (d && d.date) _mergeDay(d.date, d.minutes);
    });
    (att.calendar || []).forEach(function (rec) {
      if (rec && rec.date) _mergeDay(rec.date, rec.mins);
    });

    // Determine how far BACK the user may navigate: the student's JOIN month
    // (from the server) if known, otherwise 12 months back. This bounds the
    // "‹ prev" arrow so they can page through the last year (Teams/Google
    // Calendar style) one month at a time.
    var minYear = curYear, minMonth = curMonth;
    // Default: allow 12 months back even with no server data.
    (function () {
      var mY = curYear, mM = curMonth - 11;
      while (mM < 0) { mM += 12; mY--; }
      minYear = mY; minMonth = mM;
    })();
    var joinedAt = _prServerHistory && _prServerHistory.joinedAt ? _prServerHistory.joinedAt : null;
    if (joinedAt) {
      var jp = String(joinedAt).split('-');
      if (jp.length === 3) {
        var jy = Number(jp[0]), jm = Number(jp[1]) - 1;
        // Only use the join month if it's in the past and more RECENT than the
        // default 12-months-back floor (so a brand-new student can't page into
        // empty months before they joined), and within ~5 years.
        if (jy >= curYear - 5 && (jy < curYear || (jy === curYear && jm <= curMonth))) {
          var joinAbs = jy * 12 + jm;
          var floorAbs = minYear * 12 + minMonth;
          if (joinAbs > floorAbs) { minYear = jy; minMonth = jm; }
        }
      }
    }

    // Shared pieces.
    // Website calendar: M T W T F S S header (10px bold #64748b, gap 4px).
    var weekdayHtml = '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center;">';
    ['M','T','W','T','F','S','S'].forEach(function(d) { weekdayHtml += '<div style="font-size:10px;line-height:16px;font-weight:700;color:#64748b;">' + d + '</div>'; });
    weekdayHtml += '</div>';
    // Website legend: 14px rounded-[4px] swatches, 10px #94a3b8 labels, gap 10px, + "Tap a day" hint on the right.
    var legendHtml = '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-top:12px;font-size:10px;line-height:16px;color:#94a3b8;">' +
      '<span style="display:flex;flex-wrap:wrap;gap:10px;">' +
      '<span style="display:flex;align-items:center;gap:6px;"><span style="width:14px;height:14px;border-radius:4px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.04);"></span>Inactive</span>' +
      '<span style="display:flex;align-items:center;gap:6px;"><span style="width:14px;height:14px;border-radius:4px;background:rgba(124,58,237,0.35);"></span>Started</span>' +
      '<span style="display:flex;align-items:center;gap:6px;"><span style="width:14px;height:14px;border-radius:4px;background:#7C3AED;"></span>Focused</span>' +
      '<span style="display:flex;align-items:center;gap:6px;"><span style="width:14px;height:14px;border-radius:4px;background:#A855F7;"></span>On Fire</span>' +
      '</span><span style="color:#64748b;">Tap a day \uD83D\uDC46</span>' +
      '</div>';

    // Render the day grid for ONE month (no month label — the nav header shows
    // the month name). Returns the inner HTML for a month card body.
    function _renderMonthGrid(y, m) {
      var isCurMonth = (y === curYear && m === curMonth);
      var todayDate = today.getDate();
      var daysInMonth = new Date(y, m + 1, 0).getDate();

      // Active days in this month (exclude future days of the current month).
      var monthActiveDays = 0;
      for (var mad = 1; mad <= daysInMonth; mad++) {
        if (isCurMonth && mad > todayDate) break;
        var madRec = attByYmd[y + ':' + (m + 1) + ':' + mad];
        if (madRec && madRec.active) monthActiveDays++;
      }

      var firstDow = new Date(y, m, 1).getDay();
      var startPad = firstDow === 0 ? 6 : firstDow - 1;
      var cellsHtml = '';
      for (var pi = 0; pi < startPad; pi++) cellsHtml += '<div></div>';

      for (var dnum = 1; dnum <= daysInMonth; dnum++) {
        var rec = attByYmd[y + ':' + (m + 1) + ':' + dnum];
        var mins = rec ? (rec.mins || 0) : 0;
        var active = rec ? !!rec.active : false;
        var isToday = isCurMonth && dnum === todayDate;
        var isFuture = isCurMonth && dnum > todayDate;
        var _dayKey = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(dnum).padStart(2, '0');

        if (isFuture) {
          cellsHtml += '<div title="Plan your coding!" onclick="showDayDetail(\'' + _dayKey + '\',\'future\')" style="cursor:pointer;height:36px;border-radius:8px;background:rgba(255,255,255,0.02);border:1px dashed rgba(167,139,250,0.15);display:flex;align-items:center;justify-content:center;font-size:12px;color:#64748b;font-weight:400;transition:all 0.15s;box-sizing:border-box;" onmouseover="this.style.transform=\'scale(1.1)\'" onmouseout="this.style.transform=\'scale(1)\'">' + dnum + '</div>';
          continue;
        }

        var displayMins = Math.min(mins, 1440);
        var intensity = mins === 0 ? 0 : mins < 15 ? 0.3 : mins < 30 ? 0.6 : 1;
        var bg, borderColor, textColor, shadow;
        // Website calendar cell colours (report/page.tsx): inactive / started / focused / on fire.
        if (!active) { bg = 'rgba(255,255,255,0.04)'; borderColor = 'rgba(255,255,255,0.1)'; textColor = '#94A3B8'; shadow = 'none'; }
        else if (intensity <= 0.3) { bg = 'rgba(124,58,237,0.20)'; borderColor = 'rgba(124,58,237,0.35)'; textColor = '#C4B5FD'; shadow = 'none'; }
        else if (intensity <= 0.6) { bg = '#7C3AED'; borderColor = 'rgba(168,85,247,0.5)'; textColor = '#fff'; shadow = 'none'; }
        else { bg = '#A855F7'; borderColor = 'rgba(236,72,153,0.5)'; textColor = '#fff'; shadow = 'none'; }
        // Today: 2px #A78BFA border + #A78BFA extra-bold text (keeps the intensity background).
        var todayBorderW = '1px';
        if (isToday) { borderColor = '#A78BFA'; todayBorderW = '2px'; textColor = '#A78BFA'; }

        var titleTxt = monthNamesShort[m] + ' ' + dnum + ', ' + y + (displayMins > 0 ? ' \u00b7 ' + _fmtMins(displayMins) : (isToday ? ' \u00b7 Today' : ''));
        cellsHtml += '<div title="' + titleTxt + '" onclick="showDayDetail(\'' + _dayKey + '\')" style="cursor:pointer;height:36px;box-sizing:border-box;border-radius:8px;background:' + bg + ';border:' + todayBorderW + ' solid ' + borderColor + ';display:flex;align-items:center;justify-content:center;font-size:12px;color:' + textColor + ';font-weight:' + (isToday ? '800' : (active ? '700' : '400')) + ';box-shadow:' + shadow + ';transition:all 0.15s ease;" onmouseover="this.style.transform=\'scale(1.1)\';this.style.boxShadow=\'0 10px 15px -3px rgba(0,0,0,0.1),0 4px 6px -4px rgba(0,0,0,0.1)\'" onmouseout="this.style.transform=\'scale(1)\';this.style.boxShadow=\'none\'">' + dnum + '</div>';
      }

      return { html: '<div style="margin-top:4px;display:grid;grid-template-columns:repeat(7,1fr);gap:4px;">' + cellsHtml + '</div>', activeDays: monthActiveDays };
    }

    // ── Single-month navigable view (Teams / Google Calendar style) ──────────
    // The user sees ONE month and pages back/forward with ‹ › arrows. "Prev" is
    // blocked once they reach their SIGNUP month (minYear/minMonth); "Next" is
    // blocked at the current month (no future months). The viewed month is kept
    // on a global so the arrow handlers can re-render without rebuilding the
    // whole report. Default view = current month.
    var curAbs = curYear * 12 + curMonth;    // absolute month index for "now"
    var minAbs = minYear * 12 + minMonth;     // earliest navigable month (signup)
    if (minAbs > curAbs) minAbs = curAbs;     // safety: never above current

    // Preserve the viewed month across re-renders within this report session,
    // but clamp it to the valid [minAbs, curAbs] range.
    if (typeof window._prCalAbs !== 'number') window._prCalAbs = curAbs;
    if (window._prCalAbs > curAbs) window._prCalAbs = curAbs;
    if (window._prCalAbs < minAbs) window._prCalAbs = minAbs;

    function _drawCalMonth() {
      var abs = window._prCalAbs;
      var vy = Math.floor(abs / 12);
      var vm = abs - vy * 12;
      var grid = _renderMonthGrid(vy, vm);

      var atOldest = abs <= minAbs;
      var atNewest = abs >= curAbs;
      // Website month switcher: 28px rounded-lg buttons (border white/10, bg white/5, hover violet-500/20, disabled 30%).
      var prevStyle = 'width:28px;height:28px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);color:#fff;display:flex;align-items:center;justify-content:center;font-size:1rem;line-height:1;padding:0;transition:background 0.15s;';
      var prevBtn = '<button ' + (atOldest ? 'disabled' : 'onclick="prAttCalNav(-1)"') +
        ' style="' + prevStyle + 'opacity:' + (atOldest ? '0.3' : '1') + ';cursor:' + (atOldest ? 'default' : 'pointer') + ';"' +
        (atOldest ? '' : ' onmouseover="this.style.background=\'rgba(139,92,246,0.2)\'" onmouseout="this.style.background=\'rgba(255,255,255,0.05)\'"') + '>\u2039</button>';
      var nextBtn = '<button ' + (atNewest ? 'disabled' : 'onclick="prAttCalNav(1)"') +
        ' style="' + prevStyle + 'opacity:' + (atNewest ? '0.3' : '1') + ';cursor:' + (atNewest ? 'default' : 'pointer') + ';"' +
        (atNewest ? '' : ' onmouseover="this.style.background=\'rgba(139,92,246,0.2)\'" onmouseout="this.style.background=\'rgba(255,255,255,0.05)\'"') + '>\u203a</button>';

      // Website: title on the left, month switcher on the right (one row).
      var header = '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;">' +
        '<div class="pr-card-h">\uD83D\uDDD3 Your Coding Journey</div>' +
        '<div style="display:flex;align-items:center;gap:4px;">' +
        prevBtn +
        '<div style="min-width:118px;text-align:center;line-height:1.25;">' +
          '<div style="font-size:14px;font-weight:800;color:#fff;">' + monthNames[vm] + ' ' + vy + '</div>' +
          '<div style="font-size:10px;font-weight:600;color:#c4b5fd;">' + grid.activeDays + ' active day' + (grid.activeDays === 1 ? '' : 's') + '</div>' +
        '</div>' +
        nextBtn +
      '</div></div>';

      attCal.innerHTML = header + weekdayHtml + grid.html + legendHtml;
    }

    // Global nav handler used by the ‹ › buttons. Clamps to [minAbs, curAbs].
    window.prAttCalNav = function (delta) {
      var next = (window._prCalAbs || curAbs) + delta;
      if (next < minAbs) next = minAbs;
      if (next > curAbs) next = curAbs;
      window._prCalAbs = next;
      _drawCalMonth();
    };

    _drawCalMonth();
  }

  // Motivational message + Next Mission
  var motivArea = document.getElementById('pr-motivation-area');
  if (motivArea) {
    // Calculate this week using actual calendar week boundaries (Mon-Sun)
    var today = new Date();
    var dayOfWeek = today.getDay(); // 0=Sun, 1=Mon...
    var mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // days since last Monday
    var thisWeekDays = 0;
    var lastWeekDays = 0;
    var bestWeekDays = 0;

    // Group calendar by actual weeks (working backwards from today)
    var weeks = []; // array of week objects {activeDays: N}
    var currentWeek = [];
    att.calendar.forEach(function(day, idx) {
      currentWeek.push(day);
      if (currentWeek.length === 7 || idx === att.calendar.length - 1) {
        var weekActive = currentWeek.filter(function(d) { return d.active; }).length;
        weeks.push({ activeDays: weekActive });
        if (weekActive > bestWeekDays) bestWeekDays = weekActive;
        currentWeek = [];
      }
    });

    // This week = count active days from calendar entries within current Mon-Sun
    // Use the last (mondayOffset + 1) days as "this week so far"
    var thisWeekSlice = att.calendar.slice(-(mondayOffset + 1));
    thisWeekDays = thisWeekSlice.filter(function(d) { return d.active; }).length;

    // Last week = the 7 days before this week
    var lastWeekSlice = att.calendar.slice(-(mondayOffset + 8), -(mondayOffset + 1));
    lastWeekDays = lastWeekSlice.filter(function(d) { return d.active; }).length;

    // Dynamic motivational message — coding-focused, context-aware
    var motTitle = '', motText = '', motIcon = '';
    if (thisWeekDays === 0) { motIcon = '\uD83C\uDF31'; motTitle = 'Ready for this week\u2019s mission?'; motText = 'Start a coding session and keep your journey moving!'; }
    else if (thisWeekDays <= 2) { motIcon = '\uD83D\uDE80'; motTitle = 'You\u2019re getting started!'; motText = 'You\'ve coded ' + thisWeekDays + ' day' + (thisWeekDays > 1 ? 's' : '') + ' this week. Keep the momentum going!'; }
    else if (thisWeekDays <= 4) { motIcon = '\uD83D\uDD25'; motTitle = 'You\u2019re on a roll!'; motText = thisWeekDays + ' coding days this week! ' + (remaining > 0 ? remaining + ' more and you beat last week!' : 'You\'re crushing it!'); }
    else { motIcon = '\uD83C\uDFC6'; motTitle = 'Coding superstar!'; motText = thisWeekDays + ' days of coding this week \u2014 incredible consistency!'; }
    // NEW RECORD only if actually beating both best AND last week right now
    if (thisWeekDays > 0 && thisWeekDays > lastWeekDays && thisWeekDays >= bestWeekDays) { motIcon = '\uD83C\uDF89'; motTitle = 'NEW RECORD!'; motText = 'You just had your strongest learning week! ' + thisWeekDays + ' days of pure coding! \uD83D\uDE80'; }

    // Next mission: goal is to beat last week OR do one more day
    var nextGoal = Math.max(lastWeekDays + 1, thisWeekDays + 1);
    if (nextGoal > 7) nextGoal = 7;
    var remaining = nextGoal - thisWeekDays;
    if (remaining < 0) remaining = 0;
    var missionProgress = nextGoal > 0 ? Math.min(Math.round((thisWeekDays / nextGoal) * 100), 100) : 100;
    var missionText = '';
    if (remaining === 0) missionText = 'Goal reached! You\'re amazing! \uD83C\uDF89';
    else if (remaining === 1) missionText = 'One more coding session! \uD83D\uDE80';
    else missionText = remaining + ' more days to beat your best!';
    var missionSub = thisWeekDays >= nextGoal ? 'Keep your streak alive!' : 'Beat your best week!';

    // ── This Week card (website): Mon→Sun bars from the same per-day minutes as the calendar ──
    var weekBarsEl = document.getElementById('pr-week-bars');
    var weekBadgeEl = document.getElementById('pr-week-badge');
    if (weekBarsEl) {
      var _byYmd = (typeof attByYmd === 'object' && attByYmd) ? attByYmd : {};
      var _now = new Date(); _now.setHours(0, 0, 0, 0);
      var _mon = new Date(_now); _mon.setDate(_now.getDate() - mondayOffset);
      var _labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      var _week = _labels.map(function (label, i) {
        var d = new Date(_mon); d.setDate(_mon.getDate() + i);
        var rec = _byYmd[d.getFullYear() + ':' + (d.getMonth() + 1) + ':' + d.getDate()];
        var key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        return { label: label, key: key, mins: rec ? (rec.mins || 0) : 0, today: d.getTime() === _now.getTime(), future: d > _now };
      });
      var _max = Math.max.apply(null, [30].concat(_week.map(function (w) { return w.mins; })));
      weekBarsEl.innerHTML = _week.map(function (w) {
        var h = w.mins ? Math.max(10, Math.round((w.mins / _max) * 100)) : 4;
        var col = w.future ? 'rgba(255,255,255,0.06)'
          : w.mins >= 30 ? 'linear-gradient(to top,#d946ef,#a78bfa)'
          : w.mins >= 15 ? '#8b5cf6'
          : w.mins > 0 ? 'rgba(139,92,246,0.5)' : 'rgba(255,255,255,0.1)';
        var tip = w.label + ': ' + (w.mins ? _fmtMins(w.mins) : 'no coding');
        return '<button class="pr-week-bar" title="' + tip + '" onclick="showDayDetail(\'' + w.key + '\'' + (w.future ? ',\'future\'' : '') + ')">' +
          '<span class="pr-week-bar-val">' + (w.mins ? _fmtMins(w.mins) : '') + '</span>' +
          '<span class="pr-week-bar-fill" style="height:' + h + '%;background:' + col + ';"></span>' +
          '<span class="pr-week-bar-lbl" style="color:' + (w.today ? '#c4b5fd' : '#64748b') + ';">' + w.label + '</span>' +
          '</button>';
      }).join('');
      if (weekBadgeEl) weekBadgeEl.textContent = _spFmtTime(att.weekMins) + ' \u00b7 ' + _weekActiveDays + '/7 days';
    }

    // Website motivation box: one icon + title + text.
    motivArea.innerHTML =
      '<div style="margin-top:12px;display:flex;align-items:flex-start;gap:10px;border-radius:12px;background:rgba(255,255,255,0.04);padding:12px;">' +
      '<span style="font-size:24px;line-height:1;">' + motIcon + '</span>' +
      '<div style="min-width:0;"><div style="font-size:14px;font-weight:800;color:#fff;">' + motTitle + '</div>' +
      '<div style="font-size:12px;color:#cbd5e1;">' + motText + '</div></div></div>';
  }

  // Course progress
  document.getElementById('pr-course-progress').innerHTML = enrolledCourses.length > 0
    ? enrolledCourses.map(function(c) {
        var pct = c.progressPercent || 0;
        // Website course row: bar colour = emerald (100%) / amber (>=50%) / violet; % in violet-300.
        var _barCol = pct >= 100 ? '#10b981' : pct >= 50 ? '#fbbf24' : '#8b5cf6';
        return '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.07);border-radius:12px;padding:14px;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;font-size:14px;">' +
          '<span style="font-size:14px;color:#fff;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + sanitize(c.title) + '</span>' +
          '<span style="font-size:14px;font-weight:700;color:#c4b5fd;">' + pct + '%</span>' +
          '</div>' +
          '<div style="height:8px;background:rgba(255,255,255,0.1);border-radius:9999px;overflow:hidden;">' +
          '<div class="enrolled-progress-fill" style="width:' + pct + '%;height:100%;background:' + _barCol + ';border-radius:9999px;animation:progressFillIn 1s ease-out;position:relative;overflow:hidden;"></div>' +
          '</div>' +
          '<div style="font-size:11px;color:#64748b;margin-top:4px;">' + (c.completedLessons || 0) + ' / ' + (c.totalLessons || 0) + ' lessons completed</div>' +
          '</div>';
      }).join('')
    : '<p style="color:#64748b;font-size:0.85rem;">No courses enrolled yet.</p>';

  // Quick stats (compact horizontal rows in the side panel)
  document.getElementById('pr-stats-row').innerHTML = [
    { icon: 'fa-fire',   color: '#ef4444', label: 'Weekly Streak', value: streakCount,         sub: 'Keep it going!' },
    { icon: 'fa-coins',  color: '#ec4899', label: 'Coins Earned',  value: totalCoins,          sub: 'Great progress!' },
    { icon: 'fa-medal',  color: '#a78bfa', label: 'Achievements',  value: achievements.length, sub: 'Keep collecting!' },
  ].map(function(c) {
    return '<div class="pr-stat-item" style="border-color:' + c.color + '1f;" onmouseover="this.style.borderColor=\'' + c.color + '45\';this.style.transform=\'translateX(2px)\'" onmouseout="this.style.borderColor=\'' + c.color + '1f\';this.style.transform=\'translateX(0)\'">' +
      '<div class="pr-stat-ic" style="background:' + c.color + '18;"><i class="fas ' + c.icon + '" style="color:' + c.color + ';"></i></div>' +
      '<div style="flex:1;min-width:0;">' +
      '<div class="pr-stat-label">' + c.label + '</div>' +
      '<div class="pr-stat-sub">' + c.sub + '</div>' +
      '</div>' +
      '<div class="pr-stat-value" style="color:' + c.color + ';">' + c.value + '</div>' +
      '</div>';
  }).join('');

  // Achievements badges — always show all 3 types (clickable to view list below)
  // Website report badge tiles: 🥇 Quiz Gold #fbbf24 · 🥈 Quiz Silver #cbd5e1 · 🥉 Quiz Bronze #fb923c.
  const badgeTypes = [
    { icon: '🥇', color: '#fbbf24', label: 'Quiz Gold',   type: 'super-master', count: superMasterCount },
    { icon: '🥈', color: '#cbd5e1', label: 'Quiz Silver', type: 'master',       count: masterCount },
    { icon: '🥉', color: '#fb923c', label: 'Quiz Bronze', type: 'pro',          count: proCount },
  ];
  var achHtml = '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:16px;">';
  achHtml += badgeTypes.map(function(b) {
    return '<div onclick="_prShowBadgeList(\'' + b.type + '\')" style="cursor:pointer;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:12px;text-align:center;transition:transform 0.15s;" onmouseover="this.style.transform=\'translateY(-2px)\'" onmouseout="this.style.transform=\'none\'">' +
      '<div style="font-size:30px;line-height:36px;">' + b.icon + '</div>' +
      '<div style="font-size:20px;line-height:28px;font-weight:800;color:' + b.color + ';">' + b.count + '</div>' +
      '<div style="font-size:11px;color:#94a3b8;">' + b.label + '</div>' +
      '</div>';
  }).join('');
  achHtml += '</div>';
  achHtml += '<div id="pr-badge-detail-list"></div>';
  document.getElementById('pr-achievements').innerHTML = achHtml;

  // Recent achievements
  const recentEl = document.getElementById('pr-recent-achievements');
  if (recentEl) {
    recentEl.innerHTML = achievements.length === 0
      ? '<p style="color:var(--muted);font-size:0.82rem;">No achievements yet.</p>'
      : achievements.slice(0, 1).map(function(a) { // website: the newest one under the badge tiles
          var icon = a.badgeType === 'super-master' ? '🥇' : a.badgeType === 'master' ? '🥈' : '🥉';
          var date = new Date(a.earnedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
          // Website AchCard: rounded-xl border white/10 bg white/[0.03] p-3, emoji 30px.
          return '<div style="display:flex;align-items:flex-start;gap:12px;padding:12px;margin-bottom:8px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.1);border-radius:12px;">' +
            '<span style="font-size:30px;line-height:36px;">' + icon + '</span>' +
            '<div style="flex:1;min-width:0;"><div style="font-size:16px;font-weight:700;color:#fff;">' + sanitize(a.title) + '</div>' +
            '<div style="font-size:12px;color:#94a3b8;">' + [a.courseTitle, a.moduleTitle, a.lessonTitle].filter(function(x){ return x && String(x).trim(); }).map(function(x){ return sanitize(x); }).join(' \u00b7 ') + '</div>' +
            '<div style="font-size:11px;color:#64748b;margin-top:4px;">' + date + '</div></div></div>';
        }).join('');
  }

  // My Coins — total + recent rewards list (mirrors the mobile My Report + Coins
  // modal). Uses the same Course › Module › Lesson breadcrumb as the coins popup.
  const coinEl = document.getElementById('pr-coin-history');
  if (coinEl) {
    // Website coins banner: rounded-xl, border amber-400/25, gradient amber-400/15 → orange-500/5, px16 py12.
    var coinHtml = '<div style="display:flex;align-items:center;gap:16px;margin-bottom:12px;padding:12px 16px;border-radius:12px;border:1px solid rgba(251,191,36,0.25);background:linear-gradient(to bottom right,rgba(251,191,36,0.15),rgba(249,115,22,0.05));">' +
      '<span style="font-size:36px;line-height:40px;">\uD83E\uDE99</span>' +
      '<div><div style="font-size:30px;line-height:1;font-weight:900;color:#fcd34d;">' + (totalCoins || 0) + '</div>' +
      '<div style="font-size:12px;line-height:16px;font-weight:600;color:#cbd5e1;">Total Coins Earned</div></div>' +
      '</div>' +
      '<div style="margin-bottom:8px;font-size:14px;font-weight:700;color:#fff;">Recent Rewards</div>';
    if (_coinTx.length > 0) {
      coinHtml += '<div style="max-height:224px;overflow-y:auto;padding-right:4px;display:flex;flex-direction:column;gap:6px;">' + _coinTx.slice(0, 12).map(function (tx) {
        var isEarned = tx.type === 'EARNED';
        var ctx = (typeof _coinTxContext === 'function') ? _coinTxContext(tx) : '';
        var when = tx.createdAt ? new Date(tx.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
        return '<div style="display:flex;align-items:center;gap:12px;padding:8px 12px;border-radius:12px;background:rgba(255,255,255,0.04);">' +
          '<div style="flex:1;min-width:0;">' +
          '<div style="font-size:14px;font-weight:600;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + sanitize(tx.reason || '') + '</div>' +
          (ctx ? '<div style="font-size:11px;color:#64748b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + ctx + '</div>' : '') +
          '</div>' +
          '<div style="text-align:right;"><div style="font-size:16px;font-weight:800;white-space:nowrap;color:' + (isEarned ? '#34d399' : '#f87171') + ';">' + (isEarned ? '+' : '-') + Math.abs(tx.coins) + '</div>' +
          (when ? '<div style="font-size:10px;color:#64748b;">' + when + '</div>' : '') + '</div>' +
          '</div>';
      }).join('') + '</div>';
    } else {
      coinHtml += '<p style="color:#94a3b8;font-size:14px;margin:0;">No coins yet. Take a quiz to earn your first coins!</p>';
    }
    coinEl.innerHTML = coinHtml;
  }

  // Store for share
  window._prReportData = { studentName, totalEnrolled, totalCompleted, totalCoins, streakCount, superMasterCount, masterCount, proCount, enrolledCourses, achievements, att };
}

/**
 * Show filtered achievements list when a badge type card is clicked in Parent Report
 */
function _prShowBadgeList(badgeType) {
  var container = document.getElementById('pr-badge-detail-list');
  if (!container) return;

  var achievements = (window._prReportData && window._prReportData.achievements) || [];
  var filtered = achievements.filter(function(a) { return a.badgeType === badgeType; });

  // Website report labels (BADGE map in report/page.tsx).
  var badgeLabels = { 'super-master': '🥇 Quiz Gold', 'master': '🥈 Quiz Silver', 'pro': '🥉 Quiz Bronze' };
  var label = badgeLabels[badgeType] || badgeType;

  if (filtered.length === 0) {
    container.innerHTML = '<div style="font-size:14px;color:#94a3b8;">No ' + label.replace(/^\S+\s/, '') + ' badges earned yet.</div>';
    return;
  }

  var html = '<div style="margin-bottom:8px;font-size:14px;font-weight:700;color:#fff;">' + label + ' Badges (' + filtered.length + ')</div><div style="display:flex;flex-direction:column;gap:8px;">';
  filtered.slice(0, 3).forEach(function(a) {
    var date = new Date(a.earnedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    var crumbs = [a.courseTitle, a.moduleTitle, a.lessonTitle].filter(function(x){ return x && String(x).trim(); }).map(function(x){ return sanitize(x); }).join(' \u00b7 ');
    html += '<div style="display:flex;align-items:flex-start;gap:12px;padding:12px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.1);border-radius:12px;">';
    html += '  <span style="font-size:30px;line-height:36px;">' + (badgeType === 'super-master' ? '🥇' : badgeType === 'master' ? '🥈' : '🥉') + '</span>';
    html += '  <div style="flex:1;min-width:0;">';
    html += '    <div style="font-size:16px;font-weight:700;color:#fff;">' + sanitize(a.title || a.lessonTitle || 'Achievement') + '</div>';
    if (crumbs) html += '    <div style="font-size:12px;color:#94a3b8;">' + crumbs + '</div>';
    html += '    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:6px;">';
    if (a.score != null && a.score !== '') html += '<span style="font-size:11px;font-weight:700;color:#ddd6fe;background:rgba(139,92,246,0.15);border-radius:6px;padding:2px 8px;">Score: ' + a.score + '</span>';
    if (a.rank != null && a.rank !== '') html += '<span style="font-size:11px;font-weight:700;color:#fcd34d;background:rgba(251,191,36,0.15);border-radius:6px;padding:2px 8px;">Rank #' + a.rank + '</span>';
    html += '    </div>';
    html += '    <div style="font-size:11px;color:#64748b;margin-top:4px;">' + date + '</div>';
    html += '  </div>';
    html += '</div>';
  });
  html += '</div>';
  container.innerHTML = html;
}

// ─── Network Diagnostics ──────────────────────────────────────────────────────

async function runNetworkDiagnostics() {
  var iconEl = document.getElementById('net-icon');
  var statusEl = document.getElementById('net-status-text');
  var subEl = document.getElementById('net-status-sub');
  var internetEl = document.getElementById('net-internet');
  var pingEl = document.getElementById('net-ping');
  var qualityEl = document.getElementById('net-quality');
  if (!statusEl) return;

  statusEl.textContent = 'Running diagnostics...';
  subEl.textContent = '';
  if (iconEl) iconEl.textContent = '🔄';
  if (internetEl) internetEl.textContent = '...';
  if (pingEl) pingEl.textContent = '...';
  if (qualityEl) qualityEl.textContent = '...';

  // Check internet
  var online = navigator.onLine;
  if (internetEl) {
    internetEl.textContent = online ? 'Connected' : 'Offline';
    internetEl.style.color = online ? '#22c55e' : '#ef4444';
  }

  if (!online) {
    statusEl.textContent = 'No Internet Connection';
    subEl.textContent = 'Check your WiFi or mobile data';
    if (iconEl) iconEl.textContent = '❌';
    if (pingEl) { pingEl.textContent = '—'; pingEl.style.color = 'var(--muted)'; }
    if (qualityEl) { qualityEl.textContent = '—'; qualityEl.style.color = 'var(--muted)'; }
    return;
  }

  // Ping server
  try {
    var start = performance.now();
    var res = await fetch(BASE_URL + '/api/health');
    var end = performance.now();
    var ping = Math.round(end - start);

    if (res.ok) {
      if (pingEl) { pingEl.textContent = ping + 'ms'; pingEl.style.color = ping < 200 ? '#22c55e' : ping < 500 ? '#f59e0b' : '#ef4444'; }

      var quality = ping < 150 ? 'Excellent' : ping < 300 ? 'Good' : ping < 600 ? 'Fair' : 'Poor';
      var qualColor = ping < 150 ? '#22c55e' : ping < 300 ? '#4ade80' : ping < 600 ? '#f59e0b' : '#ef4444';
      if (qualityEl) { qualityEl.textContent = quality; qualityEl.style.color = qualColor; }

      statusEl.textContent = 'Connection is ' + quality;
      subEl.textContent = 'Server responded in ' + ping + 'ms';
      if (iconEl) iconEl.textContent = ping < 300 ? '✅' : '⚠️';
    } else {
      throw new Error('Server error');
    }
  } catch (err) {
    if (pingEl) { pingEl.textContent = 'Failed'; pingEl.style.color = '#ef4444'; }
    if (qualityEl) { qualityEl.textContent = 'Error'; qualityEl.style.color = '#ef4444'; }
    statusEl.textContent = 'Cannot reach CodingKida servers';
    subEl.textContent = 'Server may be down or your network is blocking the connection';
    if (iconEl) iconEl.textContent = '❌';
  }
}

// ─── My Orders ─────────────────────────────────────────────────────────────────

async function loadOrdersPage() {
  var loading = document.getElementById('orders-loading');
  var content = document.getElementById('orders-content');
  if (!loading || !content) return;

  var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';

  // Cache-first: show cached orders instantly
  var cached = ckCacheGet('/api/student/orders');
  if (cached && cached.success) {
    loading.style.display = 'none'; content.style.display = 'block';
    _renderOrdersPage(content, cached);
  } else {
    loading.style.display = 'block'; content.style.display = 'none';
  }

  // Background refresh
  try {
    var res = await fetch(BASE_URL + '/api/student/orders', { headers: { Authorization: 'Bearer ' + token } });
    var data = await res.json();
    if (data.success) {
      ckCacheSet('/api/student/orders', data);
      loading.style.display = 'none'; content.style.display = 'block';
      _renderOrdersPage(content, data);
    } else if (!cached) {
      throw new Error(data.message);
    }
  } catch (err) {
    if (!cached) loading.innerHTML = '<p style="color:var(--muted);">Failed to load orders.</p>';
  }
}

// Orders view state (frontend-only: filter/sort/pagination over already-loaded data)
var _ordState = { data: null, page: 1, perPage: 6, search: '', filter: 'all', sort: 'latest' };

// Course logo/identity for an order (reuse existing real assets; fallback to themed icon)
function _ordCourseLogo(title) {
  var ct = (title || '').toLowerCase().trim();
  var img = function(src, bg, bd){ return { html: '<img src="' + src + '" alt="" style="width:30px;height:30px;object-fit:contain;" onerror="this.style.display=\'none\'"/>', bg: bg, border: bd }; };
  if (ct.includes('java') && !ct.includes('javascript')) return img('assets/java-logo.png', 'rgba(249,115,22,0.12)', 'rgba(249,115,22,0.25)');
  if (ct.includes('python')) return img('assets/python-logo.png', 'rgba(16,185,129,0.12)', 'rgba(16,185,129,0.25)');
  if (ct === 'c' || ct.indexOf('c ') === 0 || ct.includes('c programming') || ct.includes('c lang')) return img('assets/c-logo.png', 'rgba(34,211,238,0.12)', 'rgba(34,211,238,0.25)');
  var fa = 'fas fa-book';
  if (ct.includes('javascript') || ct.includes(' js')) fa = 'fab fa-js';
  else if (ct.includes('html') || ct.includes('web')) fa = 'fab fa-html5';
  else if (ct.includes('react')) fa = 'fab fa-react';
  else if (ct.includes('node')) fa = 'fab fa-node-js';
  return { html: '<i class="' + fa + '" style="font-size:1.1rem;color:#a78bfa;"></i>', bg: 'rgba(139,92,246,0.1)', border: 'rgba(139,92,246,0.2)' };
}

function _renderOrdersPage(content, data) {
  _ordState.data = data;
  _ordState.page = 1;
  // Keep the user's active search/filter if the header controls still hold them
  // (this runs on both cache + fresh render); otherwise defaults apply.
  var s = document.getElementById('ord-search-input');
  var f = document.getElementById('ord-filter-select');
  _ordState.search = s ? s.value.toLowerCase().trim() : '';
  _ordState.filter = f ? f.value : 'all';
  _ordRenderView(content);
}

// Filter/sort/paginate handler wired to header controls + pagination
function _ordApplyFilters() {
  var content = document.getElementById('orders-content');
  if (!content || !_ordState.data) return;
  var s = document.getElementById('ord-search-input');
  var f = document.getElementById('ord-filter-select');
  var sort = document.getElementById('ord-sort-select');
  if (s) _ordState.search = s.value.toLowerCase().trim();
  if (f) _ordState.filter = f.value;
  if (sort) _ordState.sort = sort.value;
  _ordState.page = 1;
  _ordRenderView(content);
}
function _ordGoToPage(p) {
  _ordState.page = p;
  var content = document.getElementById('orders-content');
  if (content) _ordRenderView(content);
}

function _ordRenderView(content) {
  var data = _ordState.data || {};
  var allOrders = data.orders || [];

  if (allOrders.length === 0) {
    content.innerHTML = '<div style="text-align:center;padding:48px 0;">' +
      '<div style="width:64px;height:64px;border-radius:16px;background:rgba(139,92,246,0.1);border:1px solid rgba(167,139,250,0.15);display:flex;align-items:center;justify-content:center;font-size:1.875rem;margin:0 auto 16px;">\uD83D\uDECD\uFE0F</div>' +
      '<div style="font-weight:700;color:#f1f5f9;">No orders yet</div>' +
      '<div style="font-size:0.875rem;color:#94a3b8;max-width:24rem;margin:4px auto 0;">Your purchased courses will appear here.</div>' +
      '<div style="margin-top:16px;"><button onclick="navigate(\'courses\')" style="background:linear-gradient(to right,#7c3aed,#d946ef);border:none;border-radius:12px;padding:10px 20px;color:#fff;font-size:0.875rem;font-weight:600;cursor:pointer;">Explore Courses</button></div>' +
      '</div>';
    return;
  }

  // Stable order-number map (oldest order = #0001) — deterministic label over real orders
  var byOldest = allOrders.slice().sort(function(a, b){ return new Date(a.createdAt) - new Date(b.createdAt); });
  var orderNumMap = {};
  byOldest.forEach(function(o, i){ orderNumMap[o.id] = i + 1; });

  // Summary stats (unchanged real values)
  var successCount = allOrders.filter(function(o){ return o.status === 'success'; }).length;
  var pendingCount = allOrders.filter(function(o){ return o.status !== 'success'; }).length;

  // Apply search + filter
  var filtered = allOrders.filter(function(o) {
    if (_ordState.filter !== 'all' && o.status !== _ordState.filter) return false;
    if (_ordState.search) {
      var q = _ordState.search; // already lowercased + trimmed
      var title = (o.courseTitle || '').toLowerCase();
      var orderNum = String(orderNumMap[o.id] || 0);
      var fullId = ('ckd-ord-' + orderNum.padStart(4, '0'));
      // Match course title always. Match the order ID only when the query looks
      // like an ID query (contains a digit, '#', or 'ord'/'ckd') — otherwise a
      // plain letter like "c" would match every order via the "ckd-ord" prefix.
      var isIdQuery = /[0-9#]/.test(q) || q.indexOf('ord') !== -1 || q.indexOf('ckd') !== -1;
      var matchTitle = title.indexOf(q) !== -1;
      var matchId = isIdQuery && ('#' + fullId).indexOf(q.replace(/\s+/g, '')) !== -1;
      if (!matchTitle && !matchId) return false;
    }
    return true;
  });
  // Sort
  filtered.sort(function(a, b) {
    return _ordState.sort === 'oldest'
      ? new Date(a.createdAt) - new Date(b.createdAt)
      : new Date(b.createdAt) - new Date(a.createdAt);
  });

  // Pagination
  var total = filtered.length;
  var perPage = _ordState.perPage;
  var totalPages = Math.max(1, Math.ceil(total / perPage));
  if (_ordState.page > totalPages) _ordState.page = totalPages;
  var startIdx = (_ordState.page - 1) * perPage;
  var pageOrders = filtered.slice(startIdx, startIdx + perPage);

  // ── KPI cards ──
  var kpi = function(icon, accent, value, label, sub) {
    return '<div class="ord-kpi" style="--ac:' + accent + ';" onmouseover="this.style.borderColor=\'' + accent + '45\'" onmouseout="this.style.borderColor=\'\'">' +
      '<div class="ord-kpi-ic" style="background:' + accent + '18;border-color:transparent;color:' + accent + ';">' + ({ 'fa-shopping-bag': '\uD83D\uDECD\uFE0F', 'fa-wallet': '\uD83D\uDC5B', 'fa-clock': '\u23F3' }[icon] || '') + '</div>' +
      '<div style="flex:1;min-width:0;">' +
      '<div class="ord-kpi-value">' + value + '</div>' +
      '<div class="ord-kpi-label">' + label + '</div>' +
      '<div class="ord-kpi-sub">' + sub + '</div>' +
      '</div></div>';
  };
  var html = '<div class="ord-kpi-grid">' +
    kpi('fa-shopping-bag', '#22c55e', successCount, 'Purchased', 'Total orders') +
    kpi('fa-wallet', '#ec4899', '\u20B9' + (data.totalSpent || 0), 'Total Spent', 'Across all orders') +
    kpi('fa-clock', '#f59e0b', pendingCount, 'Pending', 'Awaiting completion') +
    '</div>';

  // ── Order History header + sort ──
  html += '<div class="ord-history-head">' +
    '<span style="font-size:1.05rem;font-weight:700;color:#fff;">Order History</span>' +
    '<div class="ord-sort"><span style="font-size:0.72rem;color:#64748b;">Sort by:</span>' +
    '<select id="ord-sort-select" onchange="_ordApplyFilters()">' +
    '<option value="latest"' + (_ordState.sort === 'latest' ? ' selected' : '') + '>Latest First</option>' +
    '<option value="oldest"' + (_ordState.sort === 'oldest' ? ' selected' : '') + '>Oldest First</option>' +
    '</select></div></div>';

  // ── Order cards ──
  if (pageOrders.length === 0) {
    html += '<div style="text-align:center;padding:48px 0;">' +
      '<div style="width:64px;height:64px;border-radius:16px;background:rgba(139,92,246,0.1);border:1px solid rgba(167,139,250,0.15);display:flex;align-items:center;justify-content:center;font-size:1.875rem;margin:0 auto 16px;">\uD83D\uDD0D</div>' +
      '<div style="font-weight:700;color:#f1f5f9;">No orders found</div>' +
      '<div style="font-size:0.875rem;color:#94a3b8;max-width:24rem;margin:4px auto 0;">Try a different search term or change the filter.</div>' +
      '</div>';
  } else {
    html += '<div style="display:flex;flex-direction:column;gap:12px;">';
    pageOrders.forEach(function(o) {
      var isSuccess = o.status === 'success';
      var isFailed = o.status === 'failed';
      var accent = isSuccess ? '#22c55e' : isFailed ? '#ef4444' : '#f59e0b';
      var statusBg = isSuccess ? 'rgba(16,185,129,0.1)' : isFailed ? 'rgba(239,68,68,0.1)' : 'rgba(245,158,11,0.1)';
      var statusBorder = isSuccess ? 'rgba(16,185,129,0.25)' : isFailed ? 'rgba(239,68,68,0.25)' : 'rgba(245,158,11,0.25)';
      var statusLabel = isSuccess ? '\u2713 Successful' : isFailed ? '\u2717 Failed' : '\u25CF Pending';
      var d = new Date(o.createdAt);
      var dateStr = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
      var timeStr = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
      var orderId = '#CKD-ORD-' + String(orderNumMap[o.id] || 0).padStart(4, '0');
      var logo = _ordCourseLogo(o.courseTitle);

      html += '<div class="ord-card" style="border-left:3px solid ' + accent + ';">' +
        '<div class="ord-card-logo" style="background:' + logo.bg + ';border-color:' + logo.border + ';">' + logo.html + '</div>' +
        '<div class="ord-card-mid">' +
        '<div class="ord-card-title">' + sanitize(o.courseTitle) + '</div>' +
        '<div class="ord-card-oid">Order ID: ' + orderId + '</div>' +
        '<div class="ord-card-date">\uD83D\uDCC5 ' + dateStr + ' \u2022 ' + timeStr + '</div>' +
        '</div>' +
        '<div class="ord-card-right">' +
        '<div class="ord-card-price">\u20B9' + o.amount + '</div>' +
        '<span class="ord-status" style="color:' + accent + ';background:' + statusBg + ';border-color:' + statusBorder + ';">' + statusLabel + '</span>' +
        '</div>' +
        '<button class="ord-details-btn" onclick="' + (o.courseId ? 'openCourseDetail(\'' + o.courseId + '\')' : 'navigate(\'courses\')') + '">View Details <i class="fas fa-chevron-right" style="font-size:0.62rem;"></i></button>' +
        '</div>';
    });
    html += '</div>';
  }

  // ── Footer: count + pagination ──
  var showFrom = total === 0 ? 0 : startIdx + 1;
  var showTo = Math.min(startIdx + perPage, total);
  html += '<div class="ord-footer">' +
    '<span style="font-size:0.75rem;color:#64748b;">Showing ' + showFrom + ' to ' + showTo + ' of ' + total + ' orders</span>';
  if (totalPages > 1) {
    html += '<div class="ord-pagination">';
    html += '<button class="ord-page-btn" ' + (_ordState.page <= 1 ? 'disabled' : 'onclick="_ordGoToPage(' + (_ordState.page - 1) + ')"') + '><i class="fas fa-chevron-left"></i></button>';
    for (var p = 1; p <= totalPages; p++) {
      html += '<button class="ord-page-btn ' + (p === _ordState.page ? 'ord-page-active' : '') + '" onclick="_ordGoToPage(' + p + ')">' + p + '</button>';
    }
    html += '<button class="ord-page-btn" ' + (_ordState.page >= totalPages ? 'disabled' : 'onclick="_ordGoToPage(' + (_ordState.page + 1) + ')"') + '><i class="fas fa-chevron-right"></i></button>';
    html += '</div>';
  }
  html += '</div>';

  content.innerHTML = html;
}

// ─── CK Mall ──────────────────────────────────────────────────────────────────

async function loadMallPage() {
  var loading = document.getElementById('mall-loading');
  var content = document.getElementById('mall-content');
  if (!loading || !content) return;

  var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';

  // Cache-first: show cached mall data instantly
  var cached = ckCacheGet('/api/mall');
  if (cached && cached.success) {
    loading.style.display = 'none'; content.style.display = 'block';
    _renderMallPage(content, cached);
  } else {
    loading.style.display = 'block'; content.style.display = 'none';
  }

  // Background refresh
  try {
    var res = await fetch(BASE_URL + '/api/mall', { headers: { Authorization: 'Bearer ' + token } });
    var data = await res.json();
    if (data.success) {
      ckCacheSet('/api/mall', data);
      loading.style.display = 'none'; content.style.display = 'block';
      _renderMallPage(content, data);
    } else if (!cached) {
      throw new Error(data.message);
    }
  } catch (err) {
    if (!cached) loading.innerHTML = '<p style="color:var(--muted);">Failed to load mall.</p>';
  }
}

// Accent theme per reward type (visual only — derived from existing offer data)
function _rwAccent(offer) {
  var t = ((offer.title || '') + ' ' + (offer.description || '')).toLowerCase();
  var faIcon = 'fa-gift';
  var color = '#a78bfa';
  if (t.includes('10%')) { color = '#a78bfa'; faIcon = 'fa-ticket-alt'; }
  else if (t.includes('25%') || t.includes('discount')) { color = '#ec4899'; faIcon = 'fa-tag'; }
  else if (t.includes('free') || t.includes('access')) { color = '#22c55e'; faIcon = 'fa-gift'; }
  else if (t.includes('certificate') || t.includes('frame')) { color = '#3b82f6'; faIcon = 'fa-award'; }
  else if (t.includes('doubt') || t.includes('1-on-1') || t.includes('instructor') || t.includes('session')) { color = '#f59e0b'; faIcon = 'fa-user-graduate'; }
  return { color: color, faIcon: faIcon };
}

function _renderMallPage(content, data) {
  // Anti-flicker: skip repaint if balance + offers are unchanged. (Avoids
  // wiping the coupon input the user may be typing into on a redundant refresh.)
  try {
    var _sig = {
      balance: data.balance,
      offers: (data.offers || []).map(function (o) { return [o.id, o.title, o.coinsRequired, o.available].join('|'); }),
    };
    if (typeof _ckShouldRender === 'function' && !_ckShouldRender('mall', _sig)) return;
  } catch (e) {}

  var balance = (typeof data.balance !== 'undefined' && data.balance !== null) ? data.balance : 0;

  // ── 1. Coin balance hero ──
  var html = '<div class="rw-hero">' +
    '<div class="rw-hero-glow"></div>' +
    '<div class="rw-hero-left">' +
    '<div class="rw-hero-coin"><i class="fas fa-coins"></i></div>' +
    '<div>' +
    '<div class="rw-hero-label">Your Coins</div>' +
    '<div class="rw-hero-balance">' + balance + ' <span>Coins</span></div>' +
    '<div class="rw-hero-sub">Earn more coins by learning and completing activities.</div>' +
    '</div></div>' +
    '<div class="rw-hero-decor"><i class="fas fa-gem"></i><i class="fas fa-star"></i><i class="fas fa-treasure-chest"></i></div>' +
    '<button class="rw-history-btn" onclick="_mallScrollToHistory()"><i class="fas fa-history"></i> View History</button>' +
    '</div>';

  // ── 2. Coupon card ──
  html += '<div class="rw-coupon">' +
    '<div class="rw-coupon-left">' +
    '<div class="rw-coupon-ic"><i class="fas fa-ticket-alt"></i></div>' +
    '<div><div class="rw-coupon-title">Have a coupon or referral code?</div>' +
    '<div class="rw-coupon-sub">Enter a coupon for a discount, or a friend\'s referral code to earn 50 coins.</div></div>' +
    '</div>' +
    '<div class="rw-coupon-form">' +
    '<input id="mall-coupon-input" type="text" placeholder="Enter coupon or referral code" class="rw-coupon-input" onkeydown="if(event.key===\'Enter\')applyCoupon()" />' +
    '<button onclick="applyCoupon()" class="rw-coupon-apply">Apply</button>' +
    '</div>' +
    '<div id="mall-coupon-msg" style="display:none;flex-basis:100%;margin-top:6px;font-size:0.82rem;"></div>' +
    '</div>';

  // ── 3. Redeem Rewards header ──
  html += '<div class="rw-section-head">' +
    '<div class="rw-section-title"><span class="rw-section-emoji">\uD83C\uDF81</span> Redeem Rewards' +
    '<span class="rw-spark rw-spark-1"><i class="fas fa-star"></i></span><span class="rw-spark rw-spark-2"><i class="fas fa-star"></i></span></div>' +
    '<div class="rw-section-sub">Turn your coins into useful learning rewards.</div>' +
    '</div>';

  // ── 4. Reward cards grid ──
  html += '<div class="rw-grid">';
  (data.offers || []).forEach(function(offer) {
    var a = _rwAccent(offer);
    var avail = !!offer.available;
    html += '<div class="rw-card' + (avail ? '' : ' rw-card-locked') + '" style="--ac:' + a.color + ';">' +
      '<div class="rw-card-top">' +
      '<div class="rw-card-ic"><i class="fas ' + a.faIcon + '"></i></div>' +
      '<div class="rw-card-info">' +
      '<div class="rw-card-title">' + sanitize(offer.title || '') + '</div>' +
      '<div class="rw-card-desc">' + sanitize(offer.description || '') + '</div>' +
      '</div></div>' +
      '<div class="rw-card-divider"></div>' +
      '<div class="rw-card-bottom">' +
      '<div class="rw-card-cost"><span class="rw-coin"><i class="fas fa-coins"></i></span> ' + offer.coinsRequired + ' <span class="rw-coin-lbl">Coins</span></div>' +
      '<button class="rw-redeem-btn" onclick="redeemOffer(\'' + offer.id + '\')" ' + (avail ? '' : 'disabled') + '>' + (avail ? 'Redeem <i class="fas fa-arrow-right"></i>' : 'Locked') + '</button>' +
      '</div>' +
      '</div>';
  });
  html += '</div>';

  // ── 5. Redemption / Discount history ──
  html += '<div id="mall-history" class="rw-section-head" style="margin-top:26px;">' +
    '<div class="rw-section-title"><span class="rw-section-emoji">\uD83D\uDCDC</span> Redemption History</div>' +
    '<div class="rw-section-sub">Your redeemed rewards, discounts and coin activity.</div>' +
    '</div>';
  html += '<div id="mall-history-list" class="rw-history-list">' +
    '<div class="rw-history-empty">Loading your history…</div>' +
    '</div>';

  content.innerHTML = html;

  // Populate history from coins + discounts (async, non-blocking).
  _loadMallHistory();
}

function _mallScrollToHistory() {
  var el = document.getElementById('mall-history');
  if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Render redemption history in the CK Mall page from /api/coins (transactions)
// and /api/discount (usable discounts). Shows what was redeemed and any
// discount that is still available to use at checkout.
async function _loadMallHistory() {
  var listEl = document.getElementById('mall-history-list');
  if (!listEl) return;
  var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';

  var txCached = ckCacheGet('/api/coins');
  var discCached = ckCacheGet('/api/discount');
  if ((txCached && txCached.success) || (discCached && discCached.success)) {
    _renderMallHistory(listEl, txCached, discCached);
  }

  try {
    var results = await Promise.all([
      fetch(BASE_URL + '/api/coins', { headers: { Authorization: 'Bearer ' + token } }).then(function (r) { return r.json(); }).catch(function () { return null; }),
      fetch(BASE_URL + '/api/discount', { headers: { Authorization: 'Bearer ' + token } }).then(function (r) { return r.json(); }).catch(function () { return null; }),
    ]);
    var coinsData = results[0];
    var discData = results[1];
    if (coinsData && coinsData.success) ckCacheSet('/api/coins', coinsData);
    if (discData && discData.success) ckCacheSet('/api/discount', discData);
    _renderMallHistory(listEl, coinsData, discData);
  } catch (e) {
    if (!txCached && !discCached) listEl.innerHTML = '<div class="rw-history-empty">Could not load history.</div>';
  }
}

function _renderMallHistory(listEl, coinsData, discData) {
  if (!listEl) return;
  // Anti-flicker: skip repaint if history (discounts + transactions) is unchanged.
  try {
    var _sig = {
      d: (discData && discData.discounts ? discData.discounts : []).map(function (x) { return [x.id, x.percent, x.label].join('|'); }),
      t: (coinsData && coinsData.transactions ? coinsData.transactions : []).map(function (x) { return [x.id, x.type, x.coins, x.reason].join('|'); }),
    };
    if (typeof _ckShouldRender === 'function' && !_ckShouldRender('mall-history', _sig)) return;
  } catch (e) {}
  var rows = '';

  // Usable (unconsumed) discounts first — highlighted as ready to use.
  var discounts = (discData && discData.success && Array.isArray(discData.discounts)) ? discData.discounts : [];
  discounts.forEach(function (d) {
    rows += '<div class="rw-history-item rw-history-active">' +
      '<div class="rw-history-ic" style="background:rgba(34,197,94,0.12);color:#22c55e;"><i class="fas fa-ticket-alt"></i></div>' +
      '<div class="rw-history-main">' +
      '<div class="rw-history-title">' + sanitize(d.label || (d.percent + '% Discount')) + '</div>' +
      '<div class="rw-history-sub">Ready to use at checkout</div>' +
      '</div>' +
      '<div class="rw-history-amt rw-history-amt-badge">' + d.percent + '% OFF</div>' +
      '</div>';
  });

  // Redemption history = only coins SPENT (redeemed on offers/discounts).
  // Earned coins (quiz rewards etc.) belong in "My Coins", not here (matches
  // the mobile app). Most recent first.
  var txs = (coinsData && coinsData.success && Array.isArray(coinsData.transactions))
    ? coinsData.transactions.filter(function (t) { return t.type === 'SPENT'; })
    : [];
  txs.forEach(function (tx) {
    // Show WHEN it was redeemed — date + time (not just date).
    var when = '';
    try {
      var _d = new Date(tx.createdAt);
      var _date = _d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
      var _time = _d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
      when = _date + ', ' + _time;
    } catch (e) {}
    // Course · Module · Lesson context (from backend), when relevant.
    var ctxParts = [tx.courseTitle, tx.moduleTitle, tx.lessonTitle].filter(function (x) { return x && String(x).trim(); });
    // Breadcrumb separator standardized to " › " across coins/achievements/notifications.
    var ctx = ctxParts.length ? ctxParts.map(function (x) { return sanitize(x); }).join(' \u203a ') : '';
    var sub = ctx ? (ctx + '  \u2022  ' + sanitize(when)) : sanitize(when);
    rows += '<div class="rw-history-item">' +
      '<div class="rw-history-ic" style="background:rgba(239,68,68,0.12);color:#ef4444;"><i class="fas fa-gift"></i></div>' +
      '<div class="rw-history-main">' +
      '<div class="rw-history-title">' + sanitize(tx.reason || 'Coins redeemed') + '</div>' +
      '<div class="rw-history-sub">' + sub + '</div>' +
      '</div>' +
      '<div class="rw-history-amt" style="color:#ef4444;">-' + tx.coins + '</div>' +
      '</div>';
  });

  if (!rows) {
    listEl.innerHTML = '<div class="rw-history-empty">No redemptions yet. Redeem a reward above to see it here.</div>';
    return;
  }
  listEl.innerHTML = rows;
}

async function applyCoupon() {
  var input = document.getElementById('mall-coupon-input');
  var msg = document.getElementById('mall-coupon-msg');
  if (!input || !msg) return;
  var code = input.value.trim();
  if (!code) { msg.style.display = 'block'; msg.style.color = '#ef4444'; msg.textContent = 'Please enter a coupon code'; return; }

  var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  try {
    var res = await fetch(BASE_URL + '/api/mall/redeem', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ couponCode: code }),
    });
    var data = await res.json();
    msg.style.display = 'block';
    if (data.success) {
      msg.style.color = '#22c55e';
      if (data.coupon) {
        // Discount coupon applied.
        msg.textContent = '✅ ' + data.message + ' — ' + data.coupon.discount + '% off!';
        try { ckCacheRemove('/api/discount'); } catch (e) {}
      } else {
        // Referral code applied → coins awarded to this user.
        msg.textContent = '✅ ' + data.message;
        try { ckCacheRemove('/api/coins'); } catch (e) {}
        try { ckCacheRemove('/api/referral'); } catch (e) {}
        if (typeof loadUserCoins === 'function') loadUserCoins();
      }
      _loadMallHistory();
    }
    else { msg.style.color = '#ef4444'; msg.textContent = '❌ ' + data.message; }
  } catch { msg.style.display = 'block'; msg.style.color = '#ef4444'; msg.textContent = 'Network error'; }
}

async function redeemOffer(offerId) {
  if (!confirm('Are you sure you want to redeem this offer?')) return;
  var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  try {
    var res = await fetch(BASE_URL + '/api/mall/redeem', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ offerId: offerId }),
    });
    var data = await res.json();
    if (data.success) {
      alert('✅ ' + data.message + '\nNew balance: ' + data.newBalance + ' coins');
      // Invalidate caches so coins, discount and history all refresh.
      try { ckCacheRemove('/api/coins'); } catch (e) {}
      try { ckCacheRemove('/api/discount'); } catch (e) {}
      loadMallPage();
    }
    else { alert('❌ ' + data.message); }
  } catch { alert('Network error'); }
}

// ─── Rate Us ──────────────────────────────────────────────────────────────────

var _selectedRating = 0;

// 1–5 rating identity (label + accent color) — reused for selector, labels, badges, reviews
var _RATING_META = {
  1: { label: 'Very Poor',        emoji: '\uD83D\uDE1E', color: '#ef4444' },
  2: { label: 'Needs Improvement', emoji: '\uD83D\uDE15', color: '#f97316' },
  3: { label: 'Average',          emoji: '\uD83D\uDE42', color: '#f59e0b' },
  4: { label: 'Good',             emoji: '\uD83D\uDE0A', color: '#a78bfa' },
  5: { label: 'Excellent',        emoji: '\uD83E\uDD29', color: '#22c55e' },
};
function _rateColor(r) { return (_RATING_META[r] && _RATING_META[r].color) || '#94a3b8'; }

// Current user's display name as the reviews API derives it (email local-part), for
// current-user review detection. Falls back to profile name. No fabrication.
function _rateCurrentUserName() {
  try {
    var u = JSON.parse(localStorage.getItem('ck_user') || sessionStorage.getItem('ck_user') || '{}');
    if (u.email && u.email.indexOf('@') !== -1) return u.email.split('@')[0].toLowerCase();
    var pe = document.getElementById('profile-email');
    if (pe && pe.textContent && pe.textContent.indexOf('@') !== -1) return pe.textContent.split('@')[0].toLowerCase();
  } catch (e) {}
  return '';
}

function _rateUpdateCount() {
  var ta = document.getElementById('rate-feedback');
  var c = document.getElementById('rate-char-count');
  if (ta && c) c.textContent = String((ta.value || '').length);
}

// Paint the star selector to reflect _selectedRating (shared by click + pre-fill)
function _ratePaintStars() {
  var container = document.getElementById('rate-stars');
  if (!container) return;
  container.querySelectorAll('span').forEach(function(s) {
    var val = parseInt(s.dataset.value);
    var on = val <= _selectedRating;
    s.textContent = on ? '\u2605' : '\u2606';
    s.style.color = on ? _rateColor(_selectedRating) : 'rgba(255,255,255,0.18)';
    s.style.textShadow = on ? '0 0 12px ' + _rateColor(_selectedRating) + '66' : 'none';
  });
  var moodEl = document.getElementById('rate-mood-label');
  if (moodEl) {
    var meta = _RATING_META[_selectedRating];
    if (meta) {
      moodEl.style.display = 'inline-flex';
      moodEl.textContent = meta.label + ' ' + meta.emoji;
      moodEl.style.color = meta.color;
      moodEl.style.background = meta.color + '1f';
      moodEl.style.borderColor = meta.color + '40';
    } else { moodEl.style.display = 'none'; }
  }
}

function loadRateUsPage() {
  var container = document.getElementById('rate-stars');
  if (!container) return;
  _selectedRating = 0;
  container.innerHTML = '';
  for (var i = 1; i <= 5; i++) {
    var star = document.createElement('span');
    star.className = 'rating-star';
    star.textContent = '\u2606';
    star.dataset.value = i;
    star.setAttribute('role', 'button');
    star.setAttribute('tabindex', '0');
    star.setAttribute('aria-label', i + ' star' + (i > 1 ? 's' : ''));
    star.onmouseover = function() { this.style.transform = 'scale(1.15)'; };
    star.onmouseout = function() { this.style.transform = 'scale(1)'; };
    star.onclick = function() { _selectedRating = parseInt(this.dataset.value); _ratePaintStars(); };
    star.onkeydown = function(e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); _selectedRating = parseInt(this.dataset.value); _ratePaintStars(); } };
    container.appendChild(star);
  }
  var msg = document.getElementById('rate-msg');
  if (msg) msg.style.display = 'none';
  var moodEl = document.getElementById('rate-mood-label');
  if (moodEl) moodEl.style.display = 'none';
  var ta = document.getElementById('rate-feedback');
  if (ta) ta.value = '';
  _rateUpdateCount();
  // Reset to "Submit" mode; _renderAppRatings switches to "Update" if a review exists
  var lbl = document.getElementById('rate-submit-label');
  if (lbl) lbl.textContent = 'Submit Rating';
  var already = document.getElementById('rate-already');
  if (already) already.style.display = 'none';

  // Load existing app ratings
  _loadAppRatings();
}

async function _loadAppRatings() {
  var content = document.getElementById('rate-us-content');
  if (!content) return;

  var reviewsDiv = document.getElementById('rate-us-reviews');
  if (!reviewsDiv) {
    reviewsDiv = document.createElement('div');
    reviewsDiv.id = 'rate-us-reviews';
    reviewsDiv.style.cssText = '';
    content.appendChild(reviewsDiv);
  }

  // Cache-first: show cached ratings instantly
  var cached = ckCacheGet('/api/feedback/app_rating');
  if (cached && cached.success) {
    _renderAppRatings(reviewsDiv, cached);
  } else {
    reviewsDiv.innerHTML = '<div style="text-align:center;color:var(--muted);font-size:0.82rem;padding:12px;"><i class="fas fa-spinner fa-spin"></i> Loading reviews...</div>';
  }

  // Background refresh
  try {
    var res = await fetch(BASE_URL + '/api/feedback/lesson?lessonId=app_rating');
    var data = await res.json();
    if (data.success) {
      ckCacheSet('/api/feedback/app_rating', data);
      _renderAppRatings(reviewsDiv, data);
    } else if (!cached) {
      reviewsDiv.innerHTML = '<div class="card" style="text-align:center;padding:20px;color:var(--muted);font-size:0.85rem;">No reviews yet. Be the first to rate!</div>';
    }
  } catch { if (!cached) reviewsDiv.innerHTML = ''; }
}

// Star row helper (filled/empty) with a color
function _rateStarRow(rating, color) {
  var out = '';
  for (var i = 1; i <= 5; i++) {
    out += '<i class="fas fa-star" style="font-size:0.72rem;color:' + (i <= rating ? color : 'rgba(255,255,255,0.16)') + ';"></i>';
  }
  return out;
}

function _renderAppRatings(reviewsDiv, data) {
  // Anti-flicker: skip repaint if the ratings summary + reviews are unchanged.
  try {
    var _sig = {
      avg: data.avgRating, total: data.totalReviews, counts: data.ratingCounts,
      reviews: (data.reviews || []).map(function (r) { return [r.studentName, r.rating, r.createdAt].join('|'); }),
    };
    if (typeof _ckShouldRender === 'function' && !_ckShouldRender('app-ratings', _sig)) return;
  } catch (e) {}

  if (!data.success || data.totalReviews === 0) {
    reviewsDiv.innerHTML = '<div class="rating-summary" style="text-align:center;padding:36px 24px;">' +
      '<div class="rating-empty-ic"><i class="fas fa-star"></i></div>' +
      '<div class="rating-empty-title">Be the first to rate CodingKida</div>' +
      '<div class="rating-empty-sub">Your feedback helps other students and helps us improve.</div>' +
      '</div>';
    // No existing review → keep Submit mode
    return;
  }

  // ── Overall Rating card ──
  var html = '<div class="rating-summary">' +
    '<div class="rating-summary-head">' +
    '<span class="rating-summary-title">Overall Rating</span>' +
    '<i class="fas fa-info-circle" style="font-size:0.72rem;color:#64748b;" title="Average of all student ratings"></i>' +
    '</div>' +
    '<div class="rating-summary-body">' +
    '<div class="rating-summary-score">' +
    '<div class="rating-avg">' + data.avgRating + '</div>' +
    '<div class="rating-avg-stars">' + _rateStarRow(Math.round(data.avgRating), '#fbbf24') + '</div>' +
    '<div class="rating-avg-count">Based on ' + data.totalReviews + ' review' + (data.totalReviews > 1 ? 's' : '') + '</div>' +
    '</div>' +
    '<div class="rating-distribution">';
  for (var s = 5; s >= 1; s--) {
    var count = data.ratingCounts[s] || 0;
    var pct = data.totalReviews > 0 ? Math.round(count / data.totalReviews * 100) : 0;
    var barColor = _rateColor(s);
    html += '<div class="rating-dist-row">' +
      '<span class="rating-dist-label">' + s + ' <i class="fas fa-star" style="font-size:0.6rem;color:' + barColor + ';"></i></span>' +
      '<div class="rating-dist-track"><div class="rating-dist-fill" style="--sp-target:' + pct + '%;background:' + barColor + ';"></div></div>' +
      '<span class="rating-dist-count">' + count + '</span>' +
      '</div>';
  }
  html += '</div></div></div>';

  // ── Recent Reviews (dedup by student, keep latest) ──
  var reviews = (data.reviews || []).slice();
  // Backend already upserts one record per user; this is a safe display-dedup by
  // studentName keeping the newest createdAt (no stable userId is exposed here).
  var latestByUser = {};
  reviews.forEach(function(r) {
    var key = (r.studentName || '').toLowerCase();
    if (!latestByUser[key] || new Date(r.createdAt) > new Date(latestByUser[key].createdAt)) {
      latestByUser[key] = r;
    }
  });
  var deduped = Object.keys(latestByUser).map(function(k) { return latestByUser[k]; });
  deduped.sort(function(a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });

  html += '<div class="rating-review-list-wrap">' +
    '<div class="rating-review-head"><span class="rating-summary-title">Recent Reviews</span></div>' +
    '<div class="rating-review-list">';
  deduped.slice(0, 8).forEach(function(r) {
    var meta = _RATING_META[r.rating] || { label: '', color: '#94a3b8' };
    var date = new Date(r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    var initial = (r.studentName || '?').charAt(0).toUpperCase();
    html += '<div class="rating-review-card" style="--rc:' + meta.color + ';">' +
      '<div class="rating-review-avatar" style="background:' + meta.color + '22;border-color:' + meta.color + '40;color:' + meta.color + ';">' + initial + '</div>' +
      '<div class="rating-review-body">' +
      '<div class="rating-review-top">' +
      '<span class="rating-review-name">' + sanitize(r.studentName) + '</span>' +
      '<span class="rating-review-date">' + date + '</span>' +
      '</div>' +
      '<div class="rating-review-stars-row">' + _rateStarRow(r.rating, meta.color) +
      (meta.label ? '<span class="rating-badge" style="color:' + meta.color + ';background:' + meta.color + '1f;border-color:' + meta.color + '3a;">' + meta.label + '</span>' : '') +
      '</div>' +
      (r.feedback ? '<div class="rating-review-text">' + sanitize(r.feedback) + '</div>' : '') +
      '</div></div>';
  });
  html += '</div></div>';

  reviewsDiv.innerHTML = html;

  // ── Current-user review detection → pre-fill + Update mode ──
  // Backend upserts by user, so the current user's latest review (if any) can be
  // matched by their derived studentName. This drives NEW vs UPDATE form state.
  var myName = _rateCurrentUserName();
  if (myName && latestByUser[myName]) {
    var mine = latestByUser[myName];
    _selectedRating = mine.rating || 0;
    _ratePaintStars();
    var ta = document.getElementById('rate-feedback');
    if (ta && !ta.value) { ta.value = mine.feedback || ''; _rateUpdateCount(); }
    var lbl = document.getElementById('rate-submit-label');
    if (lbl) lbl.textContent = 'Update Rating';
    var already = document.getElementById('rate-already');
    if (already) already.style.display = 'flex';
  }
}

var _rateSubmitting = false;
async function submitRating() {
  if (_rateSubmitting) return; // guard against rapid double-clicks
  if (_selectedRating === 0) { alert('Please select a rating'); return; }
  var feedback = (document.getElementById('rate-feedback') || {}).value || '';
  var msg = document.getElementById('rate-msg');
  var btn = document.getElementById('rate-submit-btn');
  var lbl = document.getElementById('rate-submit-label');
  var prevLbl = lbl ? lbl.textContent : 'Submit Rating';
  var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';

  _rateSubmitting = true;
  if (btn) { btn.disabled = true; btn.style.opacity = '0.7'; }
  if (lbl) lbl.textContent = 'Saving...';

  try {
    var res = await fetch(BASE_URL + '/api/feedback', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ rating: _selectedRating, feedback: feedback, lessonId: 'app_rating', lessonTitle: 'App Rating' }),
    });
    var data = await res.json();
    if (msg) {
      msg.style.display = 'block';
      msg.style.color = data.success ? '#22c55e' : '#ef4444';
      msg.textContent = data.success ? '\uD83C\uDF89 Thank you for your feedback!' : '\u274C ' + data.message;
    }
    if (data.success) { _loadAppRatings(); }
    else if (lbl) { lbl.textContent = prevLbl; }
  } catch {
    if (msg) { msg.style.display = 'block'; msg.style.color = '#ef4444'; msg.textContent = 'Network error'; }
    if (lbl) lbl.textContent = prevLbl;
  } finally {
    _rateSubmitting = false;
    if (btn) { btn.disabled = false; btn.style.opacity = '1'; }
  }
}

// ─── About Page (dynamic stats from existing frontend data — no new API) ──────

// Parse a course "students" value into an actual number. Handles plain numbers
// and shorthand strings like "45K", "1.2K", "2M" (the format used in course data).
function _aboutParseStudents(v) {
  if (v === null || v === undefined) return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  var s = String(v).trim().toLowerCase().replace(/[, ]/g, '');
  var m = s.match(/^([\d.]+)\s*([km])?/);
  if (!m) return 0;
  var num = parseFloat(m[1]) || 0;
  if (m[2] === 'k') num *= 1000;
  else if (m[2] === 'm') num *= 1000000;
  return Math.round(num);
}

// Compact large-number format: 1000→1K+, 12500→12.5K+, 50000→50K+
function _aboutFmtCount(n) {
  n = Number(n) || 0;
  if (n <= 0) return '\u2014';
  if (n < 1000) return n + '+';
  var k = n / 1000;
  var s = (k >= 10 || k % 1 === 0) ? Math.round(k) : (Math.round(k * 10) / 10);
  return s + 'K+';
}

function _aboutSetStat(id, value) {
  var el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('abt-skeleton');
  el.textContent = value;
}

// Typewriter for the About hero description; fades in the version after it finishes.
// Plays once per About visit (loadAboutPage runs on each navigate). Respects reduced motion.
var _aboutTypeTimer = null;
function _aboutTypewriter() {
  var desc = document.getElementById('about-desc');
  var version = document.getElementById('about-version');
  if (!desc) return;
  var full = desc.getAttribute('data-text') || desc.textContent || '';

  // Cancel any in-progress run (e.g. quick re-navigation) to avoid overlap
  if (_aboutTypeTimer) { clearTimeout(_aboutTypeTimer); _aboutTypeTimer = null; }

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) {
    desc.classList.remove('about-typing');
    desc.textContent = full;
    if (version) version.classList.add('about-show');
    return;
  }

  desc.classList.add('about-typing');
  desc.textContent = '';
  if (version) version.classList.remove('about-show');

  var i = 0;
  var step = function() {
    if (i <= full.length) {
      desc.textContent = full.slice(0, i);
      i++;
      _aboutTypeTimer = setTimeout(step, 28); // gentle, professional pace
    } else {
      desc.classList.remove('about-typing');
      _aboutTypeTimer = null;
      if (version) version.classList.add('about-show'); // fade in after typing
    }
  };
  step();
}

function loadAboutPage() {
  // Replay the hero typewriter on each visit to the About page
  _aboutTypewriter();

  // Keep the support email in the About "Contact" link in sync with backend config.
  if (typeof _loadSupportWhatsApp === 'function') _loadSupportWhatsApp();
  if (typeof _renderSupportContact === 'function') _renderSupportContact();

  // Students + Courses come from the existing courses cache (or MOCK_COURSES fallback).
  // Each course carries a real `students` (enrollment) count; sum for a real total.
  var courses = null;
  try {
    var cc = (typeof ckCacheGet === 'function') ? ckCacheGet('/api/courses') : null;
    if (cc && cc.success && Array.isArray(cc.courses)) courses = cc.courses;
  } catch (e) {}
  if (!courses && typeof MOCK_COURSES !== 'undefined' && Array.isArray(MOCK_COURSES)) courses = MOCK_COURSES;

  if (courses && courses.length) {
    _aboutSetStat('about-stat-courses', courses.length + '+');
    var totalStudents = courses.reduce(function(sum, c) { return sum + _aboutParseStudents(c.students); }, 0);
    _aboutSetStat('about-stat-students', _aboutFmtCount(totalStudents));
  } else {
    // No data available — graceful fallback, never fabricate
    _aboutSetStat('about-stat-courses', '\u2014');
    _aboutSetStat('about-stat-students', '\u2014');
    // Try a background courses load to fill in once available
    if (typeof loadCourses === 'function') {
      loadCourses().then(function(list) {
        if (list && list.length) {
          _aboutSetStat('about-stat-courses', list.length + '+');
          var ts = list.reduce(function(sum, c) { return sum + _aboutParseStudents(c.students); }, 0);
          _aboutSetStat('about-stat-students', _aboutFmtCount(ts));
        }
      }).catch(function(){});
    }
  }

  // Rating reuses the existing app-rating feedback data (same source as Rate Us).
  var rating = null, reviews = 0;
  try {
    var rc = (typeof ckCacheGet === 'function') ? ckCacheGet('/api/feedback/app_rating') : null;
    if (rc && rc.success) { rating = rc.avgRating; reviews = rc.totalReviews || 0; }
  } catch (e) {}
  if (rating && Number(rating) > 0) {
    _aboutSetStat('about-stat-rating', Number(rating).toFixed(1));
    var rsub = document.getElementById('about-stat-rating-sub');
    if (rsub) rsub.textContent = 'Based on ' + reviews + ' review' + (reviews === 1 ? '' : 's');
  } else {
    _aboutSetStat('about-stat-rating', '\u2014');
    var rsub2 = document.getElementById('about-stat-rating-sub');
    if (rsub2) rsub2.textContent = 'No ratings yet';
  }
}

// ─── Help & Support ───────────────────────────────────────────────────────────

var _helpFaqs = [
  { q: 'How do I enroll in a course?', a: 'Go to Courses, click on any course and tap "Enroll Now".' },
  { q: 'How do I earn coins?', a: 'Complete quizzes and rank in the top 10 to earn coins automatically.' },
  { q: 'Can I download lessons for offline use?', a: 'Yes! Open any lesson and tap the Download button. Find them in Downloads.' },
  { q: 'How do I track my progress?', a: 'Visit My Report in the sidebar to see your full learning progress.' },
  { q: 'What are achievements?', a: 'Complete quizzes and rank #1–10 to earn Super Master, Master, or Pro badges.' },
];

function loadHelpPage() {
  // Refresh the support number from backend each time Help opens, and paint
  // the currently-known number into the UI immediately.
  if (typeof _loadSupportWhatsApp === 'function') _loadSupportWhatsApp();
  if (typeof _renderSupportContact === 'function') _renderSupportContact();
  var faqEl = document.getElementById('help-faq-list');
  if (!faqEl) return;
  faqEl.innerHTML = _helpFaqs.map(function(f, i) {
    return '<div style="border:1px solid rgba(255,255,255,0.1);border-radius:12px;overflow:hidden;">' +
      '<div onclick="helpToggleFaq(' + i + ')" style="padding:12px 14px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;background:rgba(255,255,255,0.02);transition:background 0.15s;text-align:left;" id="help-faq-q-' + i + '" onmouseover="this.style.background=\'rgba(251,191,36,0.05)\'" onmouseout="this.style.background=\'rgba(255,255,255,0.02)\'">' +
      '<span style="font-size:0.875rem;font-weight:600;color:#f1f5f9;">' + sanitize(f.q) + '</span>' +
      '<i class="fas fa-chevron-down" style="color:#f1f5f9;font-size:0.8rem;transition:transform 0.15s;" id="help-faq-icon-' + i + '"></i>' +
      '</div>' +
      '<div id="help-faq-a-' + i + '" style="display:none;padding:12px 14px;font-size:0.875rem;color:#94a3b8;line-height:1.25rem;border-top:1px solid rgba(255,255,255,0.05);">' + sanitize(f.a) + '</div>' +
      '</div>';
  }).join('');
}

function helpToggleFaq(i) {
  var ans = document.getElementById('help-faq-a-' + i);
  var icon = document.getElementById('help-faq-icon-' + i);
  if (!ans) return;
  var open = ans.style.display === 'block';
  ans.style.display = open ? 'none' : 'block';
  if (icon) icon.style.transform = open ? 'rotate(0deg)' : 'rotate(180deg)';
}

// CodingKida support WhatsApp number (international format, no +/spaces).
// This is a FALLBACK only. The real number is fetched at runtime from the
// backend (/api/app-config), which reads it from the SUPPORT_WHATSAPP env var
// on Vercel — so it can be changed anytime without shipping a new desktop build.
var CK_SUPPORT_WHATSAPP = '919999999999';
// CodingKida support email (FALLBACK — real value fetched from /api/app-config).
var CK_SUPPORT_EMAIL = 'support@codingkida.com';

// Fetch the configurable support number/email from the backend and cache them.
// Falls back silently to the last cached value / hardcoded default on failure,
// so the WhatsApp buttons always work even offline or if the API is down.
function _loadSupportWhatsApp() {
  try {
    // Use last-known-good cached values immediately (survive restarts).
    var cached = localStorage.getItem('ck_support_whatsapp');
    if (cached && /^[0-9]{6,}$/.test(cached)) CK_SUPPORT_WHATSAPP = cached;
    var cachedEmail = localStorage.getItem('ck_support_email');
    if (cachedEmail && /.+@.+\..+/.test(cachedEmail)) CK_SUPPORT_EMAIL = cachedEmail;
  } catch (e) { /* ignore */ }

  try {
    var base = (typeof CONFIG !== 'undefined' && CONFIG.API_BASE_URL) || '';
    fetch(base + '/api/app-config')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data || !data.success) return;
        var num = ('' + (data.supportWhatsapp || '')).replace(/[^0-9]/g, '');
        if (num.length >= 6) {
          CK_SUPPORT_WHATSAPP = num;
          try { localStorage.setItem('ck_support_whatsapp', num); } catch (e) { /* ignore */ }
        }
        var email = ('' + (data.supportEmail || '')).trim();
        if (/.+@.+\..+/.test(email)) {
          CK_SUPPORT_EMAIL = email;
          try { localStorage.setItem('ck_support_email', email); } catch (e) { /* ignore */ }
        }
        _renderSupportContact();
      })
      .catch(function () { /* keep fallback/cached value */ });
  } catch (e) { /* keep fallback/cached value */ }
  _renderSupportContact();
}

// Format the raw digits into a readable +CC number for display, e.g.
// "919876543210" -> "+91 98765 43210" (best-effort; falls back to "+<digits>").
function _formatSupportNumber(num) {
  var d = ('' + num).replace(/[^0-9]/g, '');
  if (d.length === 12 && d.indexOf('91') === 0) {
    return '+91 ' + d.slice(2, 7) + ' ' + d.slice(7);
  }
  return '+' + d;
}

// Paint the support number into any Help & Support UI elements that show it.
function _renderSupportContact() {
  var pretty = _formatSupportNumber(CK_SUPPORT_WHATSAPP);
  var a = document.getElementById('help-whatsapp-number');
  var b = document.getElementById('help-chat-number');
  var c = document.getElementById('help-247-number');
  if (a) a.textContent = pretty;
  if (b) b.textContent = pretty;
  if (c) c.textContent = pretty;

  var e = document.getElementById('help-email-address');
  if (e) e.textContent = CK_SUPPORT_EMAIL;
  var ae = document.getElementById('about-support-email');
  if (ae) ae.textContent = 'Contact: ' + CK_SUPPORT_EMAIL;
}

// Load once when the script is parsed, and refresh whenever Help opens.
_loadSupportWhatsApp();

function helpOpenWhatsApp() {
  var msg = 'Hi CodingKida Support! I need help with the app.';
  var url = 'https://wa.me/' + CK_SUPPORT_WHATSAPP + '?text=' + encodeURIComponent(msg);
  // Use Electron's shell.openExternal so it reliably opens WhatsApp / the system
  // browser (window.open is unreliable inside Electron for external URLs).
  if (window.electron && window.electron.openExternal) {
    window.electron.openExternal(url);
  } else {
    window.open(url, '_blank');
  }
}

function helpOpenEmail() {
  var subject = 'Help Request';
  var body = 'Hi CodingKida Support,\n\nI need help with:\n\n[Describe your issue here]\n\nThank you';
  // mailto: opens the user's default mail app / prompts Gmail, the same way
  // wa.me opens WhatsApp. openExternal is used so it works reliably in Electron.
  var url = 'mailto:' + CK_SUPPORT_EMAIL +
    '?subject=' + encodeURIComponent(subject) +
    '&body=' + encodeURIComponent(body);
  if (window.electron && window.electron.openExternal) {
    window.electron.openExternal(url);
  } else {
    window.open(url, '_blank');
  }
}

// ─── Refer & Earn ─────────────────────────────────────────────────────────────
// The referral code is now REAL: fetched from the backend (/api/referral),
// unique per user, and stored in the DB. referredCount + coinsEarned are the
// user's actual referral stats. Cached in memory for share/copy actions.

var _ckReferral = null; // { code, referredCount, coinsEarned, hasApplied, canApply }

// Synchronous accessor used by copy/share — returns whatever we last fetched
// (falls back to null; share/copy guard against a missing code).
function _getReferralData() {
  return _ckReferral;
}

async function loadReferralPage() {
  var codeEl = document.getElementById('referral-code-display');
  var countEl = document.getElementById('referral-count');
  var coinsEl = document.getElementById('referral-coins-earned');

  // Show cached instantly if present.
  var cached = ckCacheGet('/api/referral');
  if (cached && cached.success) _applyReferralData(cached);

  var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  try {
    var res = await fetch(BASE_URL + '/api/referral', { headers: { Authorization: 'Bearer ' + token } });
    var data = await res.json();
    if (data && data.success) {
      ckCacheSet('/api/referral', data);
      _applyReferralData(data);
    }
  } catch (e) { /* keep cached/last values */ }

  // If nothing loaded yet, leave placeholders.
  if (!_ckReferral) {
    if (codeEl) codeEl.textContent = '------';
    if (countEl) countEl.textContent = '0';
    if (coinsEl) coinsEl.textContent = '0';
  }
}

function _applyReferralData(data) {
  _ckReferral = {
    code: data.code || '',
    referredCount: data.referredCount || 0,
    coinsEarned: data.coinsEarned || 0,
    hasApplied: !!data.hasApplied,
    canApply: !!data.canApply,
  };
  var codeEl = document.getElementById('referral-code-display');
  var countEl = document.getElementById('referral-count');
  var coinsEl = document.getElementById('referral-coins-earned');
  if (codeEl) codeEl.textContent = _ckReferral.code || '------';
  if (countEl) countEl.textContent = _ckReferral.referredCount;
  if (coinsEl) coinsEl.textContent = _ckReferral.coinsEarned;
}

function referralCopyCode() {
  var data = _getReferralData();
  if (!data || !data.code) { _showReferralToast('Please wait — loading your code…'); return; }
  var ta = document.createElement('textarea');
  ta.value = data.code;
  ta.style.cssText = 'position:fixed;opacity:0;';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    _showReferralToast('✅ Code ' + data.code + ' copied!');
  } catch {}
  document.body.removeChild(ta);
}

function referralShareWhatsApp() {
  var data = _getReferralData();
  if (!data || !data.code) { _showReferralToast('Please wait — loading your code…'); return; }
  var studentName = document.getElementById('sidebar-user-name')?.textContent || 'My friend';
  var msg = '🎓 Hey! ' + studentName + ' invited you to join CodingKida — India\'s best coding platform for kids!\n\n' +
    '✅ Learn Java, Python, Web Dev & more\n' +
    '🏆 Earn badges & certificates\n' +
    '🤖 24/7 AI mentor\n\n' +
    '👉 Use my referral code: *' + data.code + '*\n' +
    'Download: https://www.codingkida.com/download';
  var url = 'https://wa.me/?text=' + encodeURIComponent(msg);
  if (window.electron && window.electron.openExternal) window.electron.openExternal(url);
  else window.open(url, '_blank');
}

function _showReferralToast(msg) {
  var toast = document.getElementById('referral-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'referral-toast';
    toast.style.cssText = 'position:fixed;bottom:30px;left:50%;transform:translateX(-50%);background:#1e1e2e;border:1px solid rgba(245,158,11,0.4);color:#fbbf24;padding:12px 24px;border-radius:12px;font-size:0.88rem;font-weight:600;z-index:9999;box-shadow:0 8px 30px rgba(0,0,0,0.4);transition:opacity 0.3s;';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.opacity = '1';
  setTimeout(function() { toast.style.opacity = '0'; }, 3000);
}

// ── Share report ─────────────────────────────────────────────────────────────

function _buildReportText() {
  const d = window._prReportData;
  if (!d) return null;
  const date = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const courseLines = (d.enrolledCourses || []).map(function(c) {
    return '  • ' + c.title + ' — ' + (c.progressPercent || 0) + '% (' + (c.completedLessons || 0) + ' lessons done)';
  }).join('\n') || '  No courses yet';
  const badgeLines = [
    d.superMasterCount > 0 ? '  🏆 Super Master x' + d.superMasterCount : '',
    d.masterCount > 0      ? '  🥈 Master x' + d.masterCount : '',
    d.proCount > 0         ? '  ⭐ Pro x' + d.proCount : '',
  ].filter(Boolean).join('\n') || '  None yet';
  const att = d.att || {};

  return '📊 CodingKida Learning Report\n' +
    'Student: ' + d.studentName + '\n' +
    'Date: ' + date + '\n\n' +
    '⏱ Attendance\n' +
    '  Today: ' + _fmtMins(att.todayMins || 0) + '\n' +
    '  This Week: ' + _fmtMins(att.weekMins || 0) + '\n' +
    '  Active Days (30d): ' + (att.activeDays || 0) + '/30\n\n' +
    '📚 Courses Enrolled: ' + d.totalEnrolled + '\n' +
    '✅ Lessons Completed: ' + d.totalCompleted + '\n' +
    '🔥 Weekly Streak: ' + d.streakCount + '\n' +
    '🪙 Coins Earned: ' + d.totalCoins + '\n\n' +
    '📈 Course Progress:\n' + courseLines + '\n\n' +
    '🏆 Achievements:\n' + badgeLines + '\n\n' +
    'Powered by CodingKida — codingkida.com';
}

function shareReportWhatsApp() {
  const text = _buildReportText();
  if (!text) { alert('Please wait for the report to load first.'); return; }
  const url = 'https://wa.me/?text=' + encodeURIComponent(text);
  if (window.electron && window.electron.openExternal) window.electron.openExternal(url);
  else window.open(url, '_blank');
}

function shareReportEmail() {
  const text = _buildReportText();
  if (!text) { alert('Please wait for the report to load first.'); return; }
  // Show share modal with text ready to copy — mailto doesn't work in WSL Electron
  _showShareModal(text);
}

function _showShareModal(text) {
  var existing = document.getElementById('pr-share-modal');
  if (existing) existing.remove();

  var modal = document.createElement('div');
  modal.id = 'pr-share-modal';
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:10000;display:flex;align-items:center;justify-content:center;padding:20px;';
  modal.innerHTML =
    '<div style="background:#1a1a2e;border:1px solid rgba(108,71,255,0.3);border-radius:20px;padding:28px;width:100%;max-width:520px;max-height:80vh;display:flex;flex-direction:column;gap:16px;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;">' +
    '<div style="font-size:1rem;font-weight:700;color:#fff;">📊 Share Learning Report</div>' +
    '<button onclick="document.getElementById(\'pr-share-modal\').remove()" style="background:none;border:none;color:rgba(255,255,255,0.5);font-size:1.2rem;cursor:pointer;">✕</button>' +
    '</div>' +
    '<p style="font-size:0.82rem;color:var(--muted);margin:0;">Copy the report below and paste it in WhatsApp, Gmail, or any app.</p>' +
    '<textarea id="pr-share-text" readonly style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:12px;color:rgba(255,255,255,0.85);font-size:0.78rem;line-height:1.6;resize:none;height:220px;font-family:monospace;outline:none;">' + text.replace(/</g,'&lt;') + '</textarea>' +
    '<button onclick="_copyShareText()" id="pr-copy-btn" style="background:linear-gradient(135deg,#6c47ff,#ec4899);border:none;border-radius:10px;padding:12px;color:#fff;font-size:0.9rem;font-weight:700;cursor:pointer;">📋 Copy Report</button>' +
    '</div>';
  document.body.appendChild(modal);
  modal.addEventListener('click', function(e) { if (e.target === modal) modal.remove(); });
}

function _copyShareText() {
  var ta = document.getElementById('pr-share-text');
  if (!ta) return;
  ta.select();
  try {
    document.execCommand('copy');
    var btn = document.getElementById('pr-copy-btn');
    if (btn) { btn.textContent = '✅ Copied! Paste in WhatsApp or Gmail'; btn.style.background = 'linear-gradient(135deg,#10b981,#059669)'; }
    setTimeout(function() {
      var b = document.getElementById('pr-copy-btn');
      if (b) { b.textContent = '📋 Copy Report'; b.style.background = 'linear-gradient(135deg,#6c47ff,#ec4899)'; }
    }, 3000);
  } catch {}
}

function _showShareToast(msg) {
  var toast = document.getElementById('pr-share-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'pr-share-toast';
    toast.style.cssText = 'position:fixed;bottom:30px;left:50%;transform:translateX(-50%);background:#1e1e2e;border:1px solid rgba(108,71,255,0.4);color:#fff;padding:12px 24px;border-radius:12px;font-size:0.88rem;font-weight:600;z-index:9999;box-shadow:0 8px 30px rgba(0,0,0,0.4);transition:opacity 0.3s;';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.opacity = '1';
  setTimeout(function() { toast.style.opacity = '0'; }, 3000);
}

// ─── Achievements Page ───────────────────────────────────────────────────────

async function showAchievements() {
  navigate('achievements');
  const container = document.getElementById('achievements-list');
  if (!container) return;

  const token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  if (!token) {
    container.innerHTML = '<p style="color:var(--muted)">Please log in to view achievements.</p>';
    return;
  }

  // Cache-first: show cached data instantly (no loading spinner)
  var cached = ckCacheGet('/api/achievements');
  if (cached && cached.success) {
    _renderAchievements(container, cached);
  } else {
    container.innerHTML = '<p style="color:var(--muted)">Loading achievements...</p>';
  }

  // Background refresh
  try {
    const res = await fetch(BASE_URL + '/api/achievements', {
      headers: { Authorization: 'Bearer ' + token },
    });
    const data = await res.json();
    if (data.success) {
      ckCacheSet('/api/achievements', data);
      _renderAchievements(container, data);
      // Update dashboard achievement count
      var achN = (typeof ckAchCount === 'function' && ckAchCount() != null) ? ckAchCount() : (data.achievements || []).length;
      var certEl = document.getElementById('stat-certificates');
      if (certEl) certEl.innerHTML = String(achN);
      var topbarAchEl = document.getElementById('topbar-achievements-count');
      if (topbarAchEl) topbarAchEl.textContent = String(achN);
    }
  } catch {
    if (!cached) container.innerHTML = '<p style="color:var(--danger)">Failed to load achievements.</p>';
  }
}

function _renderAchievements(container, data) {
  // Anti-flicker: skip repaint if the achievements list is unchanged.
  try {
    var _sig = (data.achievements || []).map(function (a) {
      return [a.id, a.badgeType, a.title, a.courseTitle, a.moduleTitle, a.lessonTitle, a.score].join('|');
    });
    if (typeof _ckShouldRender === 'function' && !_ckShouldRender('achievements', _sig)) return;
  } catch (e) {}

  // Update header stats
  var statsEl = document.getElementById('achievements-stats');
  if (statsEl && data.achievements) {
    var count = data.achievements.length;
    statsEl.innerHTML = '<span style="font-size:14px;line-height:20px;font-weight:700;color:#fcd34d;background:rgba(251,191,36,0.1);border:1px solid rgba(251,191,36,0.25);border-radius:12px;padding:6px 12px;">\uD83C\uDFC6 ' + count + ' Badge' + (count !== 1 ? 's' : '') + ' Earned</span>';
  }

  if (data.achievements && data.achievements.length > 0) {
    container.innerHTML = data.achievements.map(function(a) {
      var badgeIcon = a.badgeType === 'super-master' ? '\uD83C\uDFC6' : a.badgeType === 'master' ? '\uD83E\uDD48' : '\u2B50';
      var badgeLabel = a.badgeType === 'super-master' ? 'SUPER MASTER' : a.badgeType === 'master' ? 'MASTER' : 'STAR';
      var badgeColor = a.badgeType === 'super-master' ? '#fbbf24' : a.badgeType === 'master' ? '#a78bfa' : '#22c55e';
      var badgeBg = a.badgeType === 'super-master' ? 'rgba(251,191,36,0.08)' : a.badgeType === 'master' ? 'rgba(168,85,247,0.08)' : 'rgba(34,197,94,0.08)';
      var badgeBorder = a.badgeType === 'super-master' ? 'rgba(251,191,36,0.2)' : a.badgeType === 'master' ? 'rgba(168,85,247,0.2)' : 'rgba(34,197,94,0.2)';
      var glowColor = a.badgeType === 'super-master' ? 'rgba(251,191,36,0.12)' : a.badgeType === 'master' ? 'rgba(168,85,247,0.12)' : 'rgba(34,197,94,0.12)';
      var date = new Date(a.earnedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

      return '<div style="position:relative;background:rgba(22,22,38,0.75);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid ' + badgeBorder + ';border-radius:22px;padding:24px;transition:transform 0.15s ease;overflow:hidden;" onmouseover="this.style.transform=\'translateY(-2px)\'" onmouseout="this.style.transform=\'translateY(0)\'">' +
        '<!-- Ambient glow (website: 176px blurred circle, colour @ 9%) -->' +
        '<div style="position:absolute;top:-48px;right:-32px;width:176px;height:176px;border-radius:50%;background:' + badgeColor + '18;filter:blur(64px);pointer-events:none;"></div>' +
        '<!-- Main layout -->' +
        '<div style="position:relative;display:flex;gap:20px;align-items:flex-start;">' +
        '<!-- Badge icon -->' +
        '<div style="width:72px;min-width:72px;height:72px;border-radius:16px;background:' + badgeBg + ';border:1px solid ' + badgeBorder + ';display:flex;align-items:center;justify-content:center;font-size:36px;">' + badgeIcon + '</div>' +
        '<!-- Details -->' +
        '<div style="flex:1;min-width:0;">' +
        '<!-- Badge type label -->' +
        '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">' +
        '<span style="font-size:10px;line-height:16px;font-weight:800;color:' + badgeColor + ';background:' + badgeBg + ';border:1px solid ' + badgeBorder + ';border-radius:6px;padding:2px 8px;letter-spacing:0.05em;text-transform:uppercase;">' + badgeLabel + '</span>' +
        '<span style="font-size:10px;line-height:16px;color:#64748b;">\u2713 EARNED</span>' +
        '</div>' +
        '<!-- Title -->' +
        '<h4 style="color:#fff;font-weight:800;font-size:18px;line-height:28px;margin:0;">' + sanitize(a.title) + '</h4>' +
        '<!-- Course \u203a Module \u203a Lesson (full hierarchy so kids know exactly where it was earned) -->' +
        '<div style="font-size:14px;line-height:20px;color:#94a3b8;margin-bottom:12px;">' +
          [a.courseTitle, a.moduleTitle, a.lessonTitle].filter(function(x){ return x && String(x).trim(); }).map(function(x){ return sanitize(x); }).join(' \u203a ') +
        '</div>' +
        '<!-- Score + Rank blocks -->' +
        '<div style="display:flex;gap:12px;margin-bottom:12px;">' +
        '<div style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:8px 16px;text-align:center;">' +
        '<div style="font-size:10px;line-height:16px;color:#64748b;text-transform:uppercase;">Score</div>' +
        '<div style="font-size:18px;line-height:28px;font-weight:800;color:#34d399;">' + a.score + '%</div>' +
        '</div>' +
        '<div style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:8px 16px;text-align:center;">' +
        '<div style="font-size:10px;line-height:16px;color:#64748b;text-transform:uppercase;">Rank</div>' +
        '<div style="font-size:18px;line-height:28px;font-weight:800;color:' + badgeColor + ';">#' + a.rank + '</div>' +
        '</div>' +
        '</div>' +
        '<!-- Meta info -->' +
        '<div style="font-size:12px;color:#64748b;line-height:1.625;">' +
        'Awarded to: <span style="color:#fff;font-weight:600;">' + sanitize(a.studentName) + '</span><br/>' +
        'Instructor: ' + sanitize(a.instructor) + ' \u00b7 ' + date +
        '</div>' +
        '</div>' +
        '</div>' +
        '</div>';
    }).join('');
  } else {
    // Website EmptyState (ui.tsx) + gradient purple-500 → indigo-500 action button
    container.innerHTML = '<div class="pl-empty">' +
      '<div class="pl-empty-ic">\uD83C\uDFC6</div>' +
      '<div class="pl-empty-title">Your trophy shelf is empty</div>' +
      '<div class="pl-empty-text">Complete quizzes and climb the leaderboard to earn your first achievement!</div>' +
      '<div style="margin-top:16px;"><button onclick="navigate(\'courses\')" style="background:linear-gradient(to right,#a855f7,#6366f1);color:#fff;font-size:14px;font-weight:700;padding:10px 20px;border-radius:12px;border:0;cursor:pointer;">Start Learning \u2192</button></div>' +
      '</div>';
  }
}

// ─── Student Progress Feature ──────────────────────────────────────────────

async function loadStudentProgress() {
  var loading = document.getElementById('student-progress-loading');
  var content = document.getElementById('student-progress-content');
  if (!loading || !content) return;

  var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  if (!token) {
    loading.innerHTML = '<p style="color:var(--muted)">Please log in to view progress.</p>';
    loading.style.display = 'block'; content.style.display = 'none';
    return;
  }

  // Cache-first: show cached progress instantly
  var cached = ckCacheGet('/api/student/progress');
  if (cached && cached.success) {
    loading.style.display = 'none'; content.style.display = 'block';
    _renderStudentProgress(cached);
  } else {
    loading.style.display = 'block'; content.style.display = 'none';
  }

  // Background refresh
  try {
    var res = await fetch(BASE_URL + '/api/student/progress', {
      headers: { Authorization: 'Bearer ' + token },
    });
    var data = await res.json();
    if (data.success) {
      ckCacheSet('/api/student/progress', data);
      loading.style.display = 'none'; content.style.display = 'block';
      _renderStudentProgress(data);
    } else if (!cached) {
      throw new Error(data.message || 'Failed to load progress.');
    }
  } catch (err) {
    if (!cached) {
      loading.innerHTML = '<div style="text-align:center;padding:40px;">' +
        '<i class="fas fa-exclamation-circle" style="font-size:2rem;color:var(--danger);margin-bottom:12px;display:block;"></i>' +
        '<p style="color:var(--muted)">' + sanitize(err.message || 'Failed to load progress.') + '</p>' +
        '<button class="btn btn-outline btn-sm" onclick="loadStudentProgress()" style="margin-top:12px;">Retry</button></div>';
    }
  }
}

function _renderStars(rating) {
  var html = '';
  for (var i = 1; i <= 5; i++) {
    html += '<i class="fas fa-star" style="color:' + (i <= rating ? '#fbbf24' : 'rgba(255,255,255,0.15)') + ';font-size:1.2rem;"></i>';
  }
  return html;
}

/* Student Progress visual helpers (presentation only — reuse existing data) */
function _spCourseLogo(title) {
  var ct = (title || '').toLowerCase();
  var img = function(src, bg, bd){ return { html: '<img src="' + src + '" alt="" class="sp-course-logo" style="width:34px;height:34px;object-fit:contain;" onerror="this.style.display=\'none\'"/>', bg: bg, border: bd }; };
  if (ct.includes('java') && !ct.includes('javascript')) return img('assets/java-logo.png', 'rgba(249,115,22,0.12)', 'rgba(249,115,22,0.28)');
  if (ct.includes('python')) return img('assets/python-logo.png', 'rgba(16,185,129,0.12)', 'rgba(16,185,129,0.28)');
  if (ct === 'c' || ct.includes('c programming') || ct.includes('c lang')) return img('assets/c-logo.png', 'rgba(34,211,238,0.12)', 'rgba(34,211,238,0.28)');
  var faIcon = 'fas fa-book';
  if (ct.includes('javascript') || ct.includes(' js')) faIcon = 'fab fa-js';
  else if (ct.includes('html') || ct.includes('web')) faIcon = 'fab fa-html5';
  else if (ct.includes('react')) faIcon = 'fab fa-react';
  else if (ct.includes('node')) faIcon = 'fab fa-node-js';
  return { html: '<i class="' + faIcon + ' sp-course-logo" style="font-size:1.4rem;color:#c4b5fd;"></i>', bg: 'rgba(139,92,246,0.12)', border: 'rgba(139,92,246,0.28)' };
}
// Derive a visual learning state ONLY from existing completion data (+ existing achievement helper).
function _spCourseState(course) {
  var p = course.progressPercent || 0;
  var mastered = false;
  // "Mastered" requires the course to actually be 100% complete — a badge alone
  // (or an edge case like a course with 0 lessons) must NOT show Mastered at 0%.
  if (p >= 100 && typeof getCourseAchievement === 'function') {
    var ach = getCourseAchievement(course);
    mastered = !!(ach && ach.isMaster);
  }
  if (mastered) return { label: 'Mastered', color: '#fbbf24', bg: 'rgba(251,191,36,0.14)', border: 'rgba(251,191,36,0.35)' };
  if (p >= 100) return { label: 'Completed', color: '#4ade80', bg: 'rgba(34,197,94,0.14)', border: 'rgba(34,197,94,0.3)' };
  if (p >= 75) return { label: 'Almost Complete', color: '#67e8f9', bg: 'rgba(34,211,238,0.12)', border: 'rgba(34,211,238,0.28)' };
  if (p > 0) return { label: 'In Progress', color: '#a78bfa', bg: 'rgba(139,92,246,0.14)', border: 'rgba(139,92,246,0.3)' };
  return { label: 'Not Started', color: '#94a3b8', bg: 'rgba(255,255,255,0.05)', border: 'rgba(255,255,255,0.1)' };
}
// Performance label derived from existing overallScore only.
function _spPerfLabel(score) {
  if (score >= 90) return 'Outstanding';
  if (score >= 75) return 'Excellent';
  if (score >= 50) return 'Doing Well';
  if (score >= 25) return 'Getting Started';
  return 'Just Beginning';
}
// Animated star row (reuses rating value; adds subtle staggered pop).
function _spStars(rating) {
  var html = '';
  for (var i = 1; i <= 5; i++) {
    var on = i <= rating;
    html += '<i class="fas fa-star sp-star" style="font-size:1.15rem;color:' + (on ? '#fbbf24' : 'rgba(255,255,255,0.15)') + ';' + (on ? 'text-shadow:0 0 10px rgba(251,191,36,0.4);' : '') + 'animation-delay:' + (i * 0.06) + 's;"></i>';
  }
  return html;
}
// Compact metric block with mini progress bar (Lessons / Quiz / Exercises).
function _spMetric(icon, color, label, pct, valueText, fillGradient) {
  return '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.05);border-radius:12px;padding:12px 14px;">' +
    '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">' +
    '<span style="display:flex;align-items:center;gap:7px;font-size:0.72rem;color:#cbd5e1;font-weight:600;"><i class="fas ' + icon + '" style="color:' + color + ';font-size:0.72rem;"></i> ' + label + '</span>' +
    '<span style="font-size:0.74rem;font-weight:800;color:#fff;">' + valueText + '</span>' +
    '</div>' +
    '<div class="sp-mini-track"><div class="sp-mini-fill" style="--sp-target:' + (pct || 0) + '%;background:' + fillGradient + ';"></div></div>' +
    '</div>';
}

function _renderStudentProgress(data) {
  var content = document.getElementById('student-progress-content');
  if (!content) return;

  // Anti-flicker: skip repaint if the progress data is unchanged.
  try {
    var _sig = {
      score: data.overallScore, rating: data.overallRating,
      totalLessons: data.totalLessons, done: data.totalLessonsCompleted,
      courses: (data.courses || []).map(function (c) {
        return [c.courseId || c.id, c.progressPercent, c.lessonsCompleted, c.totalLessons,
          c.quiz && c.quiz.attempted, c.exercise && c.exercise.passed].join('|');
      }),
    };
    if (typeof _ckShouldRender === 'function' && !_ckShouldRender('student-progress', _sig)) return;
  } catch (e) {}

  var score = data.overallScore || 0;
  // Total XP — reuse existing XP system (no recalculation). Falls back gracefully.
  var totalXp = null;
  if (typeof getXPState === 'function') { try { totalXp = (getXPState() || {}).xp; } catch (e) { totalXp = null; } }
  var lessonPctAll = data.totalLessons > 0 ? Math.round((data.totalLessonsCompleted / data.totalLessons) * 100) : 0;

  // ── Overall Performance focal card (two-column: rating + learning score) ──
  var overallHtml = '<div style="background:linear-gradient(135deg,rgba(46,26,74,0.55),rgba(22,22,38,0.75));backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid rgba(139,92,246,0.22);border-radius:22px;padding:26px 28px;margin-bottom:24px;position:relative;overflow:hidden;box-shadow:0 12px 36px rgba(0,0,0,0.3),0 0 24px rgba(139,92,246,0.06);">' +
    '<div style="position:absolute;top:-35%;right:-2%;width:220px;height:220px;background:radial-gradient(circle,rgba(139,92,246,0.14),transparent 65%);pointer-events:none;"></div>' +
    '<div style="position:absolute;bottom:-40%;left:20%;width:180px;height:180px;background:radial-gradient(circle,rgba(236,72,153,0.06),transparent 65%);pointer-events:none;"></div>' +
    '<i class="fas fa-trophy sp-trophy" style="pointer-events:none;"></i>' +
    '<div style="display:grid;grid-template-columns:1fr 1px 1.2fr;gap:26px;align-items:center;position:relative;z-index:1;">' +
    // Left: rating
    '<div>' +
    '<div style="font-size:0.68rem;color:#94a3b8;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;margin-bottom:10px;">Overall Performance</div>' +
    '<div style="display:flex;align-items:center;gap:6px;margin-bottom:8px;">' + _spStars(data.overallRating) + '</div>' +
    '<div style="font-size:2.1rem;font-weight:800;color:#fff;line-height:1;">' + data.overallRating + ' <span style="font-size:1.1rem;color:#64748b;font-weight:700;">/ 5</span></div>' +
    '<span style="display:inline-block;margin-top:10px;font-size:0.68rem;font-weight:700;color:#c4b5fd;background:rgba(139,92,246,0.15);border:1px solid rgba(139,92,246,0.3);border-radius:20px;padding:3px 12px;">' + _spPerfLabel(score) + '</span>' +
    '</div>' +
    // Divider
    '<div style="width:1px;height:80px;background:linear-gradient(180deg,transparent,rgba(255,255,255,0.1),transparent);"></div>' +
    // Right: learning score
    '<div>' +
    '<div style="font-size:0.68rem;color:#94a3b8;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;margin-bottom:8px;">Learning Score</div>' +
    '<div style="font-size:2.6rem;font-weight:800;background:linear-gradient(90deg,#a78bfa,#ec4899);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;line-height:1;margin-bottom:12px;">' + score + '%</div>' +
    '<div class="sp-progress-track" style="max-width:340px;"><div class="sp-progress-fill" style="--sp-target:' + score + '%;background:linear-gradient(90deg,#6366f1,#8b5cf6,#ec4899);box-shadow:0 0 10px rgba(139,92,246,0.5);"></div></div>' +
    // How the score is made (same as mobile): quiz accuracy 50% + exercise completion 50%
    '<div style="margin-top:10px;display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:0.7rem;font-weight:700;">' +
    '<span style="color:#64748b;">(</span>' +
    '<span style="color:#c4b5fd;background:rgba(139,92,246,0.15);border:1px solid rgba(139,92,246,0.3);border-radius:20px;padding:3px 10px;">📝 Quiz ' + ((data.ratingBreakdown && data.ratingBreakdown.quiz) ? data.ratingBreakdown.quiz.accuracy : 0) + '%</span>' +
    '<span style="color:#64748b;">+</span>' +
    '<span style="color:#67e8f9;background:rgba(6,182,212,0.15);border:1px solid rgba(6,182,212,0.3);border-radius:20px;padding:3px 10px;">💻 Exercises ' + ((data.ratingBreakdown && data.ratingBreakdown.exercise) ? data.ratingBreakdown.exercise.passRate : 0) + '%</span>' +
    '<span style="color:#64748b;">+</span>' +
    '<span style="color:#6ee7b7;background:rgba(16,185,129,0.15);border:1px solid rgba(16,185,129,0.3);border-radius:20px;padding:3px 10px;">🎬 Lessons ' + lessonPctAll + '%</span>' +
    '<span style="color:#64748b;">) ÷ 3 =</span>' +
    '<span style="color:#f9a8d4;background:rgba(236,72,153,0.15);border:1px solid rgba(236,72,153,0.3);border-radius:20px;padding:3px 10px;">' + score + '%</span>' +
    '</div>' +
    '<div style="margin-top:6px;font-size:0.68rem;color:#64748b;">ℹ️ Score = average of quiz accuracy, exercises passed and lessons watched.</div>' +
    '<div style="font-size:0.76rem;color:#94a3b8;margin-top:10px;">Keep going! You\u2019re doing great.</div>' +
    '</div>' +
    '</div>' +
    // Stat cards row
    '<div style="display:grid;grid-template-columns:repeat(' + (totalXp !== null ? '3' : '2') + ',1fr);gap:14px;margin-top:22px;position:relative;z-index:1;">' +
    '<div style="background:rgba(34,197,94,0.07);border:1px solid rgba(34,197,94,0.25);border-radius:12px;padding:10px 16px;display:flex;align-items:center;gap:14px;">' +
    '<div style="width:40px;height:40px;border-radius:12px;background:rgba(34,197,94,0.12);display:flex;align-items:center;justify-content:center;flex-shrink:0;"><i class="fas fa-book-open" style="color:#4ade80;font-size:0.95rem;"></i></div>' +
    '<div><div style="font-size:18px;font-weight:800;color:#fff;line-height:1.25;">' + data.totalLessonsCompleted + ' / ' + data.totalLessons + '</div><div style="font-size:0.7rem;color:#94a3b8;margin-top:3px;">Lessons Completed</div><div style="font-size:0.66rem;color:#6ee7b7;font-weight:600;margin-top:1px;">' + lessonPctAll + '% Completed</div></div>' +
    '</div>' +
    '<div style="background:rgba(139,92,246,0.07);border:1px solid rgba(139,92,246,0.25);border-radius:12px;padding:10px 16px;display:flex;align-items:center;gap:14px;">' +
    '<div style="width:40px;height:40px;border-radius:12px;background:rgba(139,92,246,0.14);display:flex;align-items:center;justify-content:center;flex-shrink:0;"><i class="fas fa-graduation-cap" style="color:#a78bfa;font-size:0.95rem;"></i></div>' +
    '<div><div style="font-size:18px;font-weight:800;color:#fff;line-height:1.25;">' + data.courses.length + '</div><div style="font-size:0.7rem;color:#94a3b8;margin-top:3px;">Courses Enrolled</div><div style="font-size:0.66rem;color:#67e8f9;font-weight:600;margin-top:1px;">Keep learning</div></div>' +
    '</div>' +
    (totalXp !== null ?
    '<div style="background:rgba(245,158,11,0.07);border:1px solid rgba(245,158,11,0.25);border-radius:12px;padding:10px 16px;display:flex;align-items:center;gap:14px;">' +
    '<div style="width:40px;height:40px;border-radius:12px;background:rgba(245,158,11,0.12);display:flex;align-items:center;justify-content:center;flex-shrink:0;"><span style="font-size:0.72rem;font-weight:800;color:#fbbf24;">XP</span></div>' +
    '<div><div style="font-size:18px;font-weight:800;color:#fff;line-height:1.25;">' + totalXp + ' XP</div><div style="font-size:0.7rem;color:#94a3b8;margin-top:3px;">Total XP Earned</div><div style="font-size:0.66rem;color:#f472b6;font-weight:600;margin-top:1px;">Level up!</div></div>' +
    '</div>' : '') +
    '</div>' +
    // Rating breakdown toggle
    '<div style="text-align:center;margin-top:18px;position:relative;z-index:1;"><span onclick="document.getElementById(\'sp-rating-detail\').style.display=document.getElementById(\'sp-rating-detail\').style.display===\'none\'?\'block\':\'none\'" style="font-size:0.75rem;color:#a78bfa;cursor:pointer;font-weight:600;">\u25BC View Rating Breakdown</span></div>' +
    // Rating breakdown (expandable)
    '<div id="sp-rating-detail" style="display:none;margin-top:18px;padding-top:16px;border-top:1px solid rgba(255,255,255,0.06);position:relative;z-index:1;">' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">' +
    // Quiz rating
    '<div style="background:rgba(139,92,246,0.04);border:1px solid rgba(139,92,246,0.12);border-radius:16px;padding:18px;">' +
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;"><i class="fas fa-brain" style="color:#a78bfa;font-size:0.8rem;"></i><span style="font-weight:700;color:#fff;font-size:0.88rem;">Quiz Performance</span></div>' +
    '<div style="margin-bottom:8px;">' + _renderStars(data.ratingBreakdown.quiz.rating) + ' <span style="color:#fff;font-weight:700;margin-left:4px;">' + data.ratingBreakdown.quiz.rating + '/5</span></div>' +
    '<div style="font-size:0.75rem;color:#94a3b8;line-height:1.8;">' +
    'Accuracy: <strong style="color:#4ade80;">' + data.ratingBreakdown.quiz.accuracy + '%</strong><br/>' +
    'Attempted: ' + data.ratingBreakdown.quiz.attempted + ' / ' + data.ratingBreakdown.quiz.totalQuizzes + '<br/>' +
    'Correct: ' + data.ratingBreakdown.quiz.correct +
    '</div></div>' +
    // Exercise rating
    '<div style="background:rgba(16,185,129,0.04);border:1px solid rgba(16,185,129,0.12);border-radius:16px;padding:18px;">' +
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;"><i class="fas fa-code" style="color:#6ee7b7;font-size:0.8rem;"></i><span style="font-weight:700;color:#fff;font-size:0.88rem;">Exercise Performance</span></div>' +
    '<div style="margin-bottom:8px;">' + _renderStars(data.ratingBreakdown.exercise.rating) + ' <span style="color:#fff;font-weight:700;margin-left:4px;">' + data.ratingBreakdown.exercise.rating + '/5</span></div>' +
    '<div style="font-size:0.75rem;color:#94a3b8;line-height:1.8;">' +
    'Pass Rate: <strong style="color:#4ade80;">' + data.ratingBreakdown.exercise.passRate + '%</strong><br/>' +
    'Attempted: ' + data.ratingBreakdown.exercise.attempted + ' / ' + data.ratingBreakdown.exercise.totalExercises + '<br/>' +
    'Passed: ' + data.ratingBreakdown.exercise.passed +
    '</div></div>' +
    '</div></div>' +
    '</div>';

  // Per-course progress (premium dynamic cards)
  var coursesHtml = '';
  data.courses.forEach(function(course) {
    var logo = _spCourseLogo(course.title);
    var st = _spCourseState(course);
    var p = course.progressPercent || 0;
    var lessonPct = course.totalLessons > 0 ? Math.round((course.lessonsCompleted / course.totalLessons) * 100) : 0;
    var quizPct = (course.quiz && course.quiz.accuracy !== null && course.quiz.accuracy !== undefined) ? course.quiz.accuracy : 0;
    var exPct = (course.exercise && course.exercise.total > 0) ? Math.round((course.exercise.passed / course.exercise.total) * 100) : 0;
    var progColor = p >= 100 ? 'linear-gradient(90deg,#10b981,#22c55e)' : 'linear-gradient(90deg,#6366f1,#8b5cf6,#ec4899)';

    coursesHtml += '<div class="sp-course-card" style="background:linear-gradient(135deg,rgba(28,28,46,0.7),rgba(22,22,38,0.6));border:1px solid ' + (st.label === 'Mastered' ? 'rgba(251,191,36,0.3)' : 'rgba(255,255,255,0.08)') + ';border-radius:18px;margin-bottom:16px;overflow:hidden;' + (st.label === 'Mastered' ? 'box-shadow:0 0 20px rgba(251,191,36,0.08);' : '') + '">' +
      // Header (clickable toggle — detail div is after the always-visible metrics row)
      '<div onclick="var d=this.nextElementSibling.nextElementSibling;var open=d.style.display===\'none\';d.style.display=open?\'block\':\'none\';this.querySelector(\'.sp-chevron\').style.transform=open?\'rotate(180deg)\':\'rotate(0deg)\'" style="padding:18px 20px;cursor:pointer;display:flex;align-items:center;gap:16px;">' +
      '<div style="width:52px;height:52px;min-width:52px;border-radius:14px;background:' + logo.bg + ';border:1px solid ' + logo.border + ';display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 12px ' + logo.bg + ';">' + logo.html + '</div>' +
      '<div style="flex:1;min-width:0;">' +
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;flex-wrap:wrap;">' +
      '<span style="font-size:1.02rem;font-weight:800;color:#fff;">' + sanitize(course.title) + '</span>' +
      '<span style="font-size:0.6rem;font-weight:700;letter-spacing:0.4px;text-transform:uppercase;color:' + st.color + ';background:' + st.bg + ';border:1px solid ' + st.border + ';border-radius:20px;padding:2px 10px;">' + st.label + '</span>' +
      '</div>' +
      '<div style="font-size:0.72rem;color:#94a3b8;margin-bottom:8px;">' + course.lessonsCompleted + ' / ' + course.totalLessons + ' lessons completed</div>' +
      '<div class="sp-progress-track"><div class="sp-progress-fill" style="--sp-target:' + p + '%;background:' + progColor + ';box-shadow:0 0 8px rgba(139,92,246,0.4);"></div></div>' +
      '</div>' +
      '<div style="text-align:right;flex-shrink:0;display:flex;align-items:center;gap:10px;">' +
      '<span style="font-size:1.15rem;font-weight:800;color:' + (p >= 100 ? '#4ade80' : '#a78bfa') + ';">' + p + '%</span>' +
      (p >= 100 ? '<i class="fas fa-check-circle" style="color:#22c55e;font-size:1.1rem;"></i>' : '') +
      '<i class="fas fa-chevron-down sp-chevron" style="color:#64748b;font-size:0.8rem;transition:transform 0.25s ease;"></i>' +
      '</div>' +
      '</div>' +
      // Metrics row (Lessons / Quiz / Exercises mini-bars)
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;padding:0 20px 16px;">' +
      _spMetric('fa-book', '#a78bfa', 'Lessons', lessonPct, course.lessonsCompleted + ' / ' + course.totalLessons, 'linear-gradient(90deg,#6366f1,#8b5cf6)') +
      _spMetric('fa-question', '#c4b5fd', 'Quiz', quizPct, quizPct + '%', 'linear-gradient(90deg,#8b5cf6,#a855f7)') +
      _spMetric('fa-code', '#67e8f9', 'Exercises', exPct, exPct + '%', 'linear-gradient(90deg,#38bdf8,#22d3ee)') +
      '</div>' +
      // Expandable detail (modules + lessons) — collapsed by default, preserved behavior
      '<div style="display:none;padding:0 20px 20px;border-top:1px solid rgba(255,255,255,0.05);margin-top:2px;padding-top:16px;">';

    // Course quiz/exercise summary (kept)
    coursesHtml += '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:16px;">' +
      '<div style="background:rgba(108,71,255,0.1);border-radius:10px;padding:12px;text-align:center;"><div style="font-size:1.1rem;font-weight:800;color:#fff;">' + course.quiz.attempted + '/' + course.quiz.total + '</div><div style="font-size:0.68rem;color:var(--muted);">Quizzes Done</div></div>' +
      '<div style="background:rgba(34,197,94,0.1);border-radius:10px;padding:12px;text-align:center;"><div style="font-size:1.1rem;font-weight:800;color:#fff;">' + course.exercise.passed + '/' + course.exercise.total + '</div><div style="font-size:0.68rem;color:var(--muted);">Exercises Passed</div></div>' +
      '<div style="background:rgba(245,158,11,0.1);border-radius:10px;padding:12px;text-align:center;"><div style="font-size:1.1rem;font-weight:800;color:#fff;">' + course.quiz.accuracy + '%</div><div style="font-size:0.68rem;color:var(--muted);">Quiz Accuracy</div></div>' +
      '</div>';

    // Modules
    course.modules.forEach(function(mod) {
      coursesHtml += '<div style="margin-bottom:12px;">' +
        '<div style="font-size:0.8rem;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px;padding-left:4px;">' + sanitize(mod.title) + '</div>';

      // Lessons
      mod.lessons.forEach(function(lesson) {
        var quizBadge = lesson.quiz.total > 0
          ? '<span style="font-size:0.68rem;padding:2px 8px;border-radius:6px;background:' + (lesson.quiz.accuracy !== null && lesson.quiz.accuracy >= 70 ? 'rgba(34,197,94,0.15);color:#4ade80' : 'rgba(245,158,11,0.15);color:#fbbf24') + ';">Quiz: ' + (lesson.quiz.accuracy !== null ? lesson.quiz.accuracy + '%' : 'Not taken') + '</span>'
          : '';
        var exerciseBadge = lesson.exercise.total > 0
          ? '<span style="font-size:0.68rem;padding:2px 8px;border-radius:6px;background:' + (lesson.exercise.passed > 0 ? 'rgba(34,197,94,0.15);color:#4ade80' : 'rgba(239,68,68,0.15);color:#f87171') + ';">Ex: ' + lesson.exercise.passed + '/' + lesson.exercise.total + '</span>'
          : '';
        var achieveBadge = lesson.achievements.length > 0
          ? lesson.achievements.map(function(a) { return '<span style="font-size:0.68rem;padding:2px 8px;border-radius:6px;background:rgba(251,191,36,0.15);color:#fbbf24;">' + (a.badgeType === 'super-master' ? '🏆' : a.badgeType === 'master' ? '🥈' : '⭐') + '</span>'; }).join('')
          : '';
        var hwBadge = lesson.homeworkCount > 0
          ? '<span style="font-size:0.68rem;padding:2px 8px;border-radius:6px;background:rgba(236,72,153,0.15);color:#ec4899;">HW: ' + lesson.homeworkCount + '</span>'
          : '';

        coursesHtml += '<div style="display:flex;align-items:center;gap:10px;padding:10px 12px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.05);border-radius:10px;margin-bottom:6px;">' +
          '<i class="fas ' + (lesson.completed ? 'fa-check-circle' : 'fa-circle') + '" style="color:' + (lesson.completed ? '#22c55e' : 'rgba(255,255,255,0.2)') + ';font-size:0.8rem;flex-shrink:0;"></i>' +
          '<div style="flex:1;min-width:0;">' +
          '<div style="font-size:0.82rem;font-weight:600;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + sanitize(lesson.title) + '</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">' + quizBadge + exerciseBadge + hwBadge + achieveBadge + '</div>' +
          '</div>' +
          '</div>';
      });

      coursesHtml += '</div>';
    });

    coursesHtml += '</div></div>';
  });

  if (data.courses.length === 0) {
    coursesHtml = '<div style="text-align:center;padding:40px;"><i class="fas fa-book-open" style="font-size:2rem;color:var(--muted);margin-bottom:12px;display:block;"></i><p style="color:var(--muted);">No enrolled courses yet. Start learning to see your progress!</p></div>';
  }

  content.innerHTML = overallHtml + '<div style="font-size:18px;line-height:28px;font-weight:800;color:#fff;margin-bottom:16px;">Course-wise Progress</div>' + coursesHtml;
}

// ─── Homework Tab (Lazy Load) ────────────────────────────────────────────────

async function _lazyLoadHomework(lessonId, token) {
  const el = document.getElementById('vp-homework');
  if (!el) return;
  el.innerHTML = '<div class="tab-card" style="text-align:center;padding:30px;"><div class="skeleton-shimmer" style="width:60%;height:16px;margin:0 auto 12px;"></div><div class="skeleton-shimmer" style="width:80%;height:12px;margin:0 auto 8px;"></div></div>';
  try {
    const res = await fetch(BASE_URL + '/api/homework?lessonId=' + lessonId, {
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    });
    const data = await res.json();
    if (data.success && data.homeworks && data.homeworks.length > 0) {
      renderHomeworkTab(data.homeworks);
    } else {
      renderHomeworkTab(null);
    }
  } catch { renderHomeworkTab(null); }
}

function renderHomeworkTab(homeworks) {
  const el = document.getElementById('vp-homework');
  if (!el) return;
  let html = '<div class="tab-card">';
  html += '<div class="tab-card-title"><i class="fas fa-pencil-alt"></i> Homework (Practice)</div>';

  if (!homeworks || homeworks.length === 0) {
    html += '<div style="text-align:center;padding:30px 20px;">';
    html += '<i class="fas fa-book-reader" style="font-size:2.5rem;color:rgba(255,255,255,0.15);margin-bottom:12px;display:block;"></i>';
    html += '<p style="color:var(--muted);font-size:0.9rem;">No homework for this lesson yet.</p>';
    html += '</div>';
    html += '</div>';
    el.innerHTML = html;
    return;
  }

  homeworks.forEach(function(hw, i) {
    const diffColor = hw.difficulty === 'easy' ? '#22c55e' : hw.difficulty === 'hard' ? '#ef4444' : '#f59e0b';
    html += '<div style="margin-bottom:16px;padding:16px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.08);border-radius:12px;">';
    html += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">';
    html += '<span style="font-size:0.85rem;font-weight:700;color:#fff;">Q' + (i + 1) + '. ' + sanitize(hw.title) + '</span>';
    html += '<span style="font-size:0.7rem;font-weight:600;color:' + diffColor + ';background:' + diffColor + '15;padding:3px 8px;border-radius:6px;text-transform:capitalize;">' + hw.difficulty + '</span>';
    html += '</div>';
    html += '<p style="color:rgba(255,255,255,0.75);font-size:0.88rem;line-height:1.7;">' + sanitize(hw.description) + '</p>';
    html += '</div>';
  });

  html += '<p style="color:var(--muted);font-size:0.75rem;text-align:center;margin-top:12px;"><i class="fas fa-info-circle"></i> Practice problems — no submission required</p>';
  html += '</div>';
  el.innerHTML = html;
}

// ─── Lesson Rating Tab ────────────────────────────────────────────────────────

var _lessonRating = 0;

// Tracks whether the current user has ALREADY rated the lesson currently open.
// A user may rate a given lesson only ONCE — this guards both the UI and the
// submit call (the backend stores every submission, so the client enforces it).
var _lessonAlreadyRated = false;

function _initLessonRateTab() {
  _lessonRating = 0;
  _lessonAlreadyRated = false; // reset for the newly opened lesson
  var container = document.getElementById('vp-rate-stars');
  if (!container) return;
  container.innerHTML = '';
  for (var i = 1; i <= 5; i++) {
    var star = document.createElement('span');
    star.textContent = '⭐';
    star.dataset.value = i;
    star.style.cssText = 'font-size:1.9rem;cursor:pointer;transition:all 0.2s;filter:grayscale(1);opacity:0.4;';
    star.onclick = function() {
      if (_lessonAlreadyRated) return; // locked — no re-rating
      _lessonRating = parseInt(this.dataset.value);
      container.querySelectorAll('span').forEach(function(s) {
        var on = parseInt(s.dataset.value) <= _lessonRating;
        s.style.filter = on ? 'none' : 'grayscale(1)';
        s.style.opacity = on ? '1' : '0.4';
      });
    };
    container.appendChild(star);
  }
  var msg = document.getElementById('vp-rate-msg');
  if (msg) msg.style.display = 'none';
  var fb = document.getElementById('vp-rate-feedback');
  if (fb) { fb.value = ''; fb.disabled = false; fb.style.opacity = '1'; fb.style.display = ''; }
  var btn = document.getElementById('vp-rate-submit-btn');
  if (btn) { btn.disabled = false; btn.style.opacity = '1'; btn.style.cursor = 'pointer'; btn.textContent = 'Submit'; btn.style.display = ''; }
  // Re-show the "How helpful?" prompt (a previous rated lesson may have hidden it).
  if (container && container.previousElementSibling) {
    container.previousElementSibling.style.display = '';
  }

  // Load existing reviews for this lesson (also detects if THIS user already rated)
  _loadLessonReviews();
}

// Paint the stars to a fixed rating (read-only) and lock all rating controls so
// the user can view but not submit again. Shows a "you already rated" notice.
function _lockLessonRateForm(existingRating) {
  _lessonAlreadyRated = true;
  _lessonRating = existingRating || _lessonRating || 0;

  var container = document.getElementById('vp-rate-stars');
  if (container) {
    container.querySelectorAll('span').forEach(function(s) {
      var on = parseInt(s.dataset.value) <= _lessonRating;
      s.style.filter = on ? 'none' : 'grayscale(1)';
      s.style.opacity = on ? '1' : '0.4';
      s.style.cursor = 'default';
    });
  }
  // Already rated → REMOVE the comment box, the "How helpful" prompt, and the
  // Submit button entirely (not just disable them). Leave the filled stars +
  // the thank-you message so the user can see what they rated.
  var fb = document.getElementById('vp-rate-feedback');
  if (fb) fb.style.display = 'none';
  var btn = document.getElementById('vp-rate-submit-btn');
  if (btn) btn.style.display = 'none';
  // Hide the "How helpful was this lesson?" prompt (the element right before the stars).
  if (container && container.previousElementSibling) {
    container.previousElementSibling.style.display = 'none';
  }
  var msg = document.getElementById('vp-rate-msg');
  if (msg) {
    msg.style.display = 'block';
    msg.style.color = '#a78bfa';
    msg.innerHTML = '<i class="fas fa-check-circle"></i> You\'ve already rated this lesson. Thanks for your feedback!';
  }
}

async function _loadLessonReviews() {
  var lessonId = _currentVideoData ? _currentVideoData.lessonId : null;
  if (!lessonId) return;

  var panel = document.getElementById('vp-rate');
  if (!panel) return;

  // Remove the initial loading spinner once reviews start rendering.
  var loadingSpinner = document.getElementById('vp-rate-loading');
  if (loadingSpinner) loadingSpinner.remove();

  // Find or create reviews container
  var reviewsDiv = document.getElementById('vp-rate-reviews');
  if (!reviewsDiv) {
    reviewsDiv = document.createElement('div');
    reviewsDiv.id = 'vp-rate-reviews';
    reviewsDiv.style.cssText = 'margin-top:16px;';
    panel.querySelector('.tab-card').appendChild(reviewsDiv);
  }
  reviewsDiv.innerHTML = '<div style="text-align:center;color:var(--muted);font-size:0.82rem;padding:12px;"><i class="fas fa-spinner fa-spin"></i> Loading reviews...</div>';

  try {
    var res = await fetch(BASE_URL + '/api/feedback/lesson?lessonId=' + lessonId);
    var data = await res.json();
    if (!data.success) { reviewsDiv.innerHTML = ''; return; }

    // ── Detect if THIS user already rated this lesson → lock the form ──
    // The lesson-feedback API exposes each review's studentName (email local-part).
    // Match it (case-insensitive) against the current user to enforce one rating
    // per lesson on the client (the backend stores every submission).
    var myName = (typeof _rateCurrentUserName === 'function') ? _rateCurrentUserName() : '';
    if (myName && Array.isArray(data.reviews)) {
      var mine = data.reviews.find(function(r) {
        return (r.studentName || '').toLowerCase() === myName;
      });
      if (mine) { _lockLessonRateForm(mine.rating); }
    }

    var html = '';

    // Rating summary
    if (data.totalReviews > 0) {
      html += '<div style="border-top:1px solid rgba(255,255,255,0.06);padding-top:16px;margin-top:16px;">';
      html += '<div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;">';
      html += '<div style="text-align:center;"><div style="font-size:2rem;font-weight:800;color:#fbbf24;">' + data.avgRating + '</div><div style="font-size:0.72rem;color:var(--muted);">' + data.totalReviews + ' review' + (data.totalReviews > 1 ? 's' : '') + '</div></div>';
      html += '<div style="flex:1;">';
      for (var s = 5; s >= 1; s--) {
        var count = data.ratingCounts[s] || 0;
        var pct = data.totalReviews > 0 ? Math.round(count / data.totalReviews * 100) : 0;
        html += '<div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;">';
        html += '<span style="font-size:0.7rem;color:var(--muted);width:14px;">' + s + '★</span>';
        html += '<div style="flex:1;height:5px;background:rgba(255,255,255,0.08);border-radius:3px;overflow:hidden;"><div style="width:' + pct + '%;height:100%;background:#fbbf24;border-radius:3px;"></div></div>';
        html += '<span style="font-size:0.68rem;color:var(--muted);width:20px;text-align:right;">' + count + '</span>';
        html += '</div>';
      }
      html += '</div></div>';

      // Reviews list
      html += '<div style="font-weight:700;font-size:0.88rem;color:#fff;margin-bottom:10px;">Student Reviews</div>';
      data.reviews.slice(0, 10).forEach(function(r) {
        var stars = '';
        for (var i = 1; i <= r.rating && i <= 5; i++) stars += '⭐';
        var date = new Date(r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        html += '<div style="padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.04);">';
        html += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">';
        html += '<span style="font-size:0.82rem;font-weight:600;color:#fff;">' + sanitize(r.studentName) + '</span>';
        html += '<span style="font-size:0.72rem;color:var(--muted);">' + date + '</span>';
        html += '</div>';
        html += '<div style="font-size:0.78rem;color:#fbbf24;margin-bottom:4px;">' + stars + '</div>';
        if (r.feedback) html += '<div style="font-size:0.8rem;color:rgba(255,255,255,0.6);line-height:1.5;">' + sanitize(r.feedback) + '</div>';
        html += '</div>';
      });
      html += '</div>';
    } else {
      html += '<div style="border-top:1px solid rgba(255,255,255,0.06);padding:16px 0;text-align:center;color:var(--muted);font-size:0.82rem;">No reviews yet. Be the first to rate!</div>';
    }

    reviewsDiv.innerHTML = html;
  } catch { reviewsDiv.innerHTML = ''; }
}

async function submitLessonRating() {
  if (_lessonAlreadyRated) {
    var m0 = document.getElementById('vp-rate-msg');
    if (m0) {
      m0.style.display = 'block';
      m0.style.color = '#a78bfa';
      m0.innerHTML = '<i class="fas fa-check-circle"></i> You\'ve already rated this lesson.';
    }
    return;
  }
  if (_lessonRating === 0) { alert('Please select a star rating'); return; }
  var feedback = (document.getElementById('vp-rate-feedback') || {}).value || '';
  var msg = document.getElementById('vp-rate-msg');
  var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  var lessonId = _currentVideoData ? _currentVideoData.lessonId : null;
  var lessonTitle = _currentVideoData ? _currentVideoData.title : '';

  try {
    var res = await fetch(BASE_URL + '/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ rating: _lessonRating, feedback: feedback, lessonId: lessonId, lessonTitle: lessonTitle }),
    });
    var data = await res.json();
    if (data.success) {
      // Success — briefly confirm, then lock the form (one rating per lesson).
      var btn = document.getElementById('vp-rate-submit-btn');
      if(btn) {
        btn.textContent = '✓ Submitted';
        btn.style.background = '#22c55e';
        btn.style.boxShadow = '0 0 12px rgba(34,197,94,0.3)';
      }
      if (msg) {
        msg.style.display = 'block';
        msg.style.color = '#22c55e';
        msg.textContent = '🎉 Thank you! Your rating has been submitted.';
      }
      // Lock immediately so the user can't submit a second rating this session,
      // and refresh the reviews list to include theirs.
      _lockLessonRateForm(_lessonRating);
      _loadLessonReviews();
    } else if (msg) {
      msg.style.display = 'block';
      msg.style.color = '#ef4444';
      msg.textContent = '❌ ' + (data.message || 'Failed');
    }
  } catch { if (msg) { msg.style.display = 'block'; msg.style.color = '#ef4444'; msg.textContent = 'Network error'; } }
}


// ─── Coding Journey: click a calendar day for kid-friendly details ────────────
// Uses ONLY real local attendance data (minutes + session count). No fabrication.
// dateKey = 'YYYY-MM-DD'. mode = 'future' for upcoming days.
var CK_DAY_GOAL_MINS = 20; // gentle daily coding goal for the progress meter

function showDayDetail(dateKey, mode) {
  try {
    var parts = String(dateKey).split('-');
    if (parts.length !== 3) return;
    var y = Number(parts[0]), m = Number(parts[1]), d = Number(parts[2]);
    var dateObj = new Date(y, m - 1, d);
    var weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    var monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var niceDate = weekdays[dateObj.getDay()] + ', ' + monthsShort[m - 1] + ' ' + d;

    var emoji, title, bodyHtml, accent;

    if (mode === 'future') {
      emoji = '\uD83D\uDCC5'; accent = '#a78bfa';
      title = niceDate;
      bodyHtml = '<div style="font-size:0.9rem;color:#c4b5fd;font-weight:700;margin-bottom:6px;">Plan a coding session!</div>' +
        '<div style="font-size:0.82rem;color:#94a3b8;line-height:1.5;">This day is coming up. Set a goal to code for at least ' + CK_DAY_GOAL_MINS + ' minutes and keep your streak strong! \uD83D\uDE80</div>';
    } else {
      var detail = (typeof _attendanceGetDayDetail === 'function')
        ? _attendanceGetDayDetail(dateKey)
        : { mins: 0, sessions: 0 };
      var mins = detail.mins || 0;
      var sessions = detail.sessions || 0;

      if (mins <= 0) {
        emoji = '\uD83D\uDE34'; accent = '#64748b';
        title = niceDate;
        bodyHtml = '<div style="font-size:0.9rem;color:#94a3b8;font-weight:700;margin-bottom:6px;">No coding this day</div>' +
          '<div style="font-size:0.82rem;color:#94a3b8;line-height:1.5;">Every day counts! Jump back in and earn coins, badges and keep your streak alive. \uD83D\uDCAA</div>';
      } else {
        // Effort level → kid-friendly badge + color
        var badge, msg;
        if (mins < 15) { emoji = '\uD83C\uDF31'; badge = 'Nice start!'; accent = '#c4b5fd'; msg = 'You showed up and learned — that\'s what matters. Keep it up!'; }
        else if (mins < 30) { emoji = '\uD83D\uDD25'; badge = 'Great focus!'; accent = '#a855f7'; msg = 'Awesome focus today. You\'re building a strong coding habit!'; }
        else { emoji = '\uD83D\uDE80'; badge = 'Coding superstar!'; accent = '#ec4899'; msg = 'Incredible effort! You\'re a true CodingKida superstar today!'; }

        var pct = Math.min(100, Math.round((mins / CK_DAY_GOAL_MINS) * 100));
        title = niceDate;
        bodyHtml =
          '<div style="font-size:0.95rem;color:' + accent + ';font-weight:800;margin-bottom:12px;">' + badge + '</div>' +
          // Stats row
          '<div style="display:flex;gap:10px;margin-bottom:14px;">' +
          '<div style="flex:1;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);border-radius:12px;padding:12px;text-align:center;">' +
          '<div style="font-size:1.1rem;font-weight:800;color:#fff;">' + _fmtMins(mins) + '</div>' +
          '<div style="font-size:0.66rem;color:#94a3b8;margin-top:2px;">\uD83D\uDD52 Learning time</div></div>' +
          '<div style="flex:1;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);border-radius:12px;padding:12px;text-align:center;">' +
          '<div style="font-size:1.1rem;font-weight:800;color:#fff;">' + sessions + '</div>' +
          '<div style="font-size:0.66rem;color:#94a3b8;margin-top:2px;">\uD83D\uDCF2 Time' + (sessions === 1 ? '' : 's') + ' opened</div></div>' +
          '</div>' +
          // Daily goal meter
          '<div style="margin-bottom:12px;">' +
          '<div style="display:flex;justify-content:space-between;font-size:0.68rem;color:#94a3b8;margin-bottom:5px;">' +
          '<span>Daily goal (' + CK_DAY_GOAL_MINS + ' min)</span><span style="color:' + accent + ';font-weight:700;">' + pct + '%</span></div>' +
          '<div style="height:8px;background:rgba(255,255,255,0.06);border-radius:10px;overflow:hidden;">' +
          '<div style="width:' + pct + '%;height:100%;border-radius:10px;background:linear-gradient(90deg,#7C3AED,' + accent + ');box-shadow:0 0 8px ' + accent + '66;"></div></div>' +
          '</div>' +
          '<div style="font-size:0.82rem;color:#cbd5e1;line-height:1.5;">' + msg + '</div>';
      }
    }

    if (mode !== 'future') {
      bodyHtml += '<div id="ck-day-activity" style="margin-top:14px;font-size:0.78rem;color:#94a3b8;">Loading what you did this day\u2026</div>';
    }
    _showDayDetailModal(emoji, title, bodyHtml, accent);
    if (mode !== 'future') _loadDayActivity(dateKey);
  } catch (e) { /* never break the report */ }
}

// Fetch what the student actually did on this day (same data the weekly parent report uses)
// and fill it into the open day popup.
function _loadDayActivity(dateKey) {
  var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
  fetch(BASE_URL + '/api/student/activity?from=' + encodeURIComponent(dateKey) + '&to=' + encodeURIComponent(dateKey), {
    headers: { 'Authorization': 'Bearer ' + token }
  }).then(function (r) { return r.json(); }).then(function (d) {
    var box = document.getElementById('ck-day-activity');
    if (!box) return;
    var day = d && d.days && d.days[0];
    if (!day) { box.textContent = ''; return; }
    box.innerHTML = _renderDayActivity(day);
  }).catch(function () {
    var box = document.getElementById('ck-day-activity');
    if (box) box.textContent = '';
  });
}

function _renderDayActivity(day) {
  function clock(iso) {
    try { return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; }
  }
  function row(main, sub, right, extra) {
    return '<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.06);">' +
      '<div style="flex:1;min-width:0;"><div style="font-size:0.78rem;font-weight:700;color:#e2e8f0;">' + sanitize(main) + '</div>' +
      (sub ? '<div style="font-size:0.68rem;color:#94a3b8;margin-top:2px;">' + sanitize(sub) + '</div>' : '') +
      (extra ? '<div style="font-size:0.68rem;color:#94a3b8;margin-top:2px;">' + sanitize(extra) + '</div>' : '') + '</div>' +
      (right ? '<div style="font-size:0.74rem;font-weight:800;color:#c4b5fd;white-space:nowrap;">' + sanitize(right) + '</div>' : '') + '</div>';
  }
  function section(title, items, empty) {
    return '<div style="margin-bottom:12px;"><div style="font-size:0.8rem;font-weight:800;color:#fff;margin-bottom:4px;">' + title +
      (items.length ? ' (' + items.length + ')' : '') + '</div>' +
      (items.length ? items.join('') : '<div style="font-size:0.72rem;color:#64748b;">' + empty + '</div>') + '</div>';
  }
  var lessons = (day.lessons || []).map(function (l) {
    return row(l.title, [l.course, l.module].filter(Boolean).join(' \u00B7 '), clock(l.at));
  });
  var quizzes = (day.quizzes || []).map(function (q) {
    var pct = q.total ? Math.round((q.correct / q.total) * 100) : 0;
    return row(q.lesson, [q.course, q.module].filter(Boolean).join(' \u00B7 '), pct + '%',
      'Score ' + q.correct + '/' + q.total + ' \u00B7 ' + clock(q.at));
  });
  var exercises = (day.exercises || []).map(function (e) {
    var extra = [e.lesson, e.language, e.attempts + ' attempt' + (e.attempts === 1 ? '' : 's'), clock(e.at)].filter(Boolean).join(' \u00B7 ');
    return row(e.title, [e.course, e.module].filter(Boolean).join(' \u00B7 '), e.passed ? '\u2705 Passed' : '\u23F3 Not yet', extra);
  });
  var rewards = (day.coins || []).map(function (c) {
    return row(c.reason, [c.course, c.module].filter(Boolean).join(' \u00B7 '), (c.type === 'EARNED' ? '+' : '-') + c.coins,
      [c.lesson, clock(c.at)].filter(Boolean).join(' \u00B7 '));
  }).concat((day.badges || []).map(function (b) {
    return row('\uD83C\uDFC5 ' + b.title, [b.course, b.module].filter(Boolean).join(' \u00B7 '), '',
      b.lesson + ' \u00B7 ' + clock(b.at));
  }));
  return section('\uD83D\uDCDA Lessons completed', lessons, 'No lessons completed') +
    section('\uD83D\uDCDD Quizzes', quizzes, 'No quizzes taken') +
    section('\uD83D\uDCBB Coding exercises', exercises, 'No exercises attempted') +
    section('\uD83E\uDE99 Coins and badges', rewards, 'No coins or badges');
}

function _showDayDetailModal(emoji, title, bodyHtml, accent) {
  var existing = document.getElementById('ck-day-modal');
  if (existing) existing.remove();

  var overlay = document.createElement('div');
  overlay.id = 'ck-day-modal';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(5,5,15,0.72);backdrop-filter:blur(4px);z-index:11000;display:flex;align-items:center;justify-content:center;padding:20px;';
  overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };

  var card = document.createElement('div');
  card.style.cssText = 'width:100%;max-width:440px;max-height:86vh;overflow-y:auto;background:linear-gradient(135deg,#1a1a2e,#141428);border:1px solid ' + accent + '44;border-radius:20px;padding:24px;box-shadow:0 24px 70px rgba(0,0,0,0.6),0 0 30px ' + accent + '22;animation:slideUp 0.25s ease;';

  card.innerHTML =
    '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">' +
    '<div style="display:flex;align-items:center;gap:10px;">' +
    '<span style="font-size:1.8rem;">' + emoji + '</span>' +
    '<div style="font-size:0.95rem;font-weight:800;color:#fff;">' + sanitize(title) + '</div>' +
    '</div>' +
    '<button onclick="document.getElementById(\'ck-day-modal\').remove()" style="background:rgba(255,255,255,0.06);border:none;color:#94a3b8;width:28px;height:28px;border-radius:8px;cursor:pointer;font-size:0.9rem;">\u2715</button>' +
    '</div>' +
    '<div>' + bodyHtml + '</div>';

  overlay.appendChild(card);
  document.body.appendChild(overlay);
}
