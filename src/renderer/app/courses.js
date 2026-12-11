/**
 * CodingKida Desktop — Courses
 * Course listing, filtering, search, enrollment, course detail rendering.
 */

// Courses — Backend API with mockData fallback
// Backend: GET /api/courses → { success, courses: [...] }
// Backend: GET /api/courses/:id → { success, course: { ...modules: [...lessons] } }

let currentCourseId = null;
let _allCourseCategories = ['All', 'Programming', 'Web Dev', 'Data Science', 'DSA'];
let _searchTimeout = null;

// Map backend course to render format
function mapCourse(c) {
  return {
    id: c.id,
    title: c.title || '',
    subtitle: c.subtitle || '',
    icon: c.icon ? (c.icon.startsWith('fa') ? c.icon : 'fas ' + c.icon) : 'fas fa-book',
    gradient: c.color || 'linear-gradient(135deg,#6c47ff,#3b1fa8)',
    rating: c.rating || 0,
    price: c.isFree ? 'Free' : 'Paid',
    free: c.isFree || false,
    category: c.category || 'Programming',
    instructor: c.instructor || '',
    instructorMeta: c.institute || '',
    // Real enrolled-student count (purchasers) from backend, not reviewers.
    students: (typeof c.enrolledStudents === 'number') ? c.enrolledStudents.toString() : (c.students ? c.students.toString() : '0'),
    hours: c.totalHours || 0,
    totalVideos: c.totalVideos || 0,
    // Real total lesson count across all modules (from backend list route).
    lessonCount: (typeof c.lessonCount === 'number') ? c.lessonCount : 0,
    // Real total duration in seconds (backend-computed from lesson durations).
    totalDurationSeconds: (typeof c.totalDurationSeconds === 'number') ? c.totalDurationSeconds : 0,
    // Slim modules (lesson id + videoUrl) so the grid can detect real durations
    // from the video files — same technique as the course-detail page.
    modules: Array.isArray(c.modules) ? c.modules : [],
    // Real module count from backend (_count.modules) — used as a lesson-count
    // fallback when the list response doesn't include modules[].lessons[].
    modulesCount: (c._count && typeof c._count.modules === 'number') ? c._count.modules : 0,
  };
}

// ─── Shared course-card helpers (used by BOTH the Courses grid and the
//     Dashboard "Recommended for You" grid so metadata stays dynamic + DRY) ───

// Render a dynamic star row from a real numeric rating (0–5).
function courseStarsHTML(rating) {
  var r = Math.max(0, Math.min(5, Number(rating) || 0));
  var full = Math.floor(r);
  var half = (r - full) >= 0.5 ? 1 : 0;
  var empty = 5 - full - half;
  var out = '';
  for (var i = 0; i < full; i++) out += '<i class="fas fa-star"></i>';
  if (half) out += '<i class="fas fa-star-half-alt"></i>';
  for (var j = 0; j < empty; j++) out += '<i class="far fa-star"></i>';
  return out;
}

// Real lesson count for a course. Prefer actual lessons if present (detail
// shape), else the real video count, else the backend module count. Never fake.
function courseLessonCount(c) {
  var fromModules = (c.modules || []).reduce(function(n, m) { return n + (m.lessons || []).length; }, 0);
  if (fromModules > 0) return fromModules;
  // Real total lesson count from the list API (matches the course-detail page).
  if (c.lessonCount && Number(c.lessonCount) > 0) return Number(c.lessonCount);
  if (c.totalVideos && Number(c.totalVideos) > 0) return Number(c.totalVideos);
  if (c.modulesCount && Number(c.modulesCount) > 0) return Number(c.modulesCount);
  return 0;
}

// Parse a stored lesson duration into seconds. Supports plain seconds ("14",
// "383"), "MM:SS" ("6:23") and "HH:MM:SS". Unset values ("00:00"/"0"/"")→0.
function _parseLessonDuration(d) {
  if (!d) return 0;
  var s = String(d).trim();
  if (!s || s === '00:00' || s === '0') return 0;
  if (s.indexOf(':') === -1) { var n = parseInt(s, 10); return isNaN(n) ? 0 : n; }
  var p = s.split(':').map(function(x){ return parseInt(x, 10); });
  if (p.some(function(n){ return isNaN(n); })) return 0;
  if (p.length === 3) return p[0]*3600 + p[1]*60 + p[2];
  if (p.length === 2) return p[0]*60 + p[1];
  return p[0] || 0;
}

// Duration label — pure DB value (totalDurationSeconds from the API, summed
// from stored per-lesson durations). Shows "0 Mins" when the DB has no
// duration. No client-side video detection.
function courseDurationLabel(c) {
  var secs = Number(c.totalDurationSeconds) || 0;
  if (secs > 0 && typeof formatCourseDuration === 'function') return formatCourseDuration(secs);
  return '0 Mins';
}

// ─── Subject theming ─────────────────────────────────────────────────────────
// C / Java / Python use real banner+logo images. The newer subjects (DSA, Web
// Development, AI, Robotics, Problem Solving, etc.) have no images, so we give
// each a distinctive themed gradient + Font Awesome icon for a polished, branded
// look consistent with the existing three. Matched by title keywords.
function getSubjectTheme(title) {
  var t = (title || '').toLowerCase().trim();

  // Image-based subjects (existing polished design)
  if (t === 'c' || t.includes('c programming') || t.startsWith('c ')) {
    return { banner: 'assets/C.png.jpeg', logo: 'assets/c-logo.png', gradient: 'linear-gradient(135deg,#3b82f6,#1d4ed8)', accent: '#3b82f6', icon: 'fas fa-copyright' };
  }
  if (t.includes('java') && !t.includes('javascript')) {
    return { banner: 'assets/Java.png.jpeg', logo: 'assets/java-logo.png', gradient: 'linear-gradient(135deg,#f97316,#c2410c)', accent: '#f97316', icon: 'fab fa-java' };
  }
  if (t.includes('python')) {
    return { banner: 'assets/Python.png.jpeg', logo: 'assets/python-logo.png', gradient: 'linear-gradient(135deg,#3b82f6,#facc15)', accent: '#3b82f6', icon: 'fab fa-python' };
  }

  // Themed subjects (new) — each has a custom SVG banner + logo.
  if (t.includes('dsa') || t.includes('data structure') || t.includes('algorithm')) {
    return { banner: 'assets/dsa-banner.svg', logo: 'assets/dsa-logo.svg', gradient: 'linear-gradient(135deg,#8b5cf6,#6d28d9)', accent: '#8b5cf6', icon: 'fas fa-sitemap' };
  }
  if (t.includes('web')) {
    return { banner: 'assets/web-banner.svg', logo: 'assets/web-logo.svg', gradient: 'linear-gradient(135deg,#06b6d4,#2563eb)', accent: '#06b6d4', icon: 'fas fa-globe' };
  }
  if (t.includes('robot')) {
    return { banner: 'assets/robotics-banner.svg', logo: 'assets/robotics-logo.svg', gradient: 'linear-gradient(135deg,#64748b,#0f172a)', accent: '#64748b', icon: 'fas fa-robot' };
  }
  if (t.includes('artificial') || t === 'ai' || t.startsWith('ai ') || t.includes(' ai') || t.includes('machine learning') || t.includes('ml')) {
    return { banner: 'assets/ai-banner.svg', logo: 'assets/ai-logo.svg', gradient: 'linear-gradient(135deg,#ec4899,#8b5cf6)', accent: '#ec4899', icon: 'fas fa-brain' };
  }
  if (t.includes('problem')) {
    return { banner: 'assets/problem-banner.svg', logo: 'assets/problem-logo.svg', gradient: 'linear-gradient(135deg,#10b981,#059669)', accent: '#10b981', icon: 'fas fa-lightbulb' };
  }

  // Default
  return { banner: '', logo: '', gradient: 'linear-gradient(135deg,#6c47ff,#3b1fa8)', accent: '#6c47ff', icon: 'fas fa-book' };
}

// Build one course card's inner HTML with fully dynamic metadata.
// `opts.onClickId` overrides the id passed to openCourseDetail (defaults to c.id).
function buildCourseCardHTML(c, i, opts) {
  opts = opts || {};
  // Themed look per subject (image banner for C/Java/Python; gradient+icon for
  // DSA, Web, AI, Robotics, Problem Solving, etc.).
  var theme = getSubjectTheme(c.title);
  var gradient = theme.gradient;
  var accent = theme.accent;
  var bannerImg = theme.banner;
  var headerContent = bannerImg
    ? '<img src="' + bannerImg + '" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;position:absolute;inset:0;z-index:1;" draggable="false"/>'
    : '<i class="' + theme.icon + '" style="font-size:4rem;color:rgba(255,255,255,0.95);z-index:1;filter:drop-shadow(0 4px 12px rgba(0,0,0,0.4));"></i>';

  // Dynamic metadata — no hardcoded rating / stars / lessons / students.
  var hasRating = Number(c.rating) > 0;
  var ratingText = hasRating ? Number(c.rating).toFixed(1).replace(/\.0$/, '') : 'New';
  var starsHTML = hasRating
    ? courseStarsHTML(c.rating)
    : '<i class="far fa-star"></i><i class="far fa-star"></i><i class="far fa-star"></i><i class="far fa-star"></i><i class="far fa-star"></i>';
  var lessonCount = courseLessonCount(c);
  var durationLabel = courseDurationLabel(c);
  var studentCount = c.students || '0';
  var clickId = opts.onClickId != null ? opts.onClickId : c.id;

  return `
    <div class="course-card hover-glow ck-cc" style="background:#161B22; border:1px solid rgba(255,255,255,0.07); border-radius:16px; overflow:hidden; cursor:default; box-shadow:0 8px 28px rgba(0,0,0,0.4); transition:transform 0.2s, box-shadow 0.2s;">
      <div class="ck-cc-banner" style="aspect-ratio:16/9; background:${gradient}; display:flex; align-items:center; justify-content:center; position:relative; overflow:hidden;">
        <div style="position:absolute;inset:0;background:linear-gradient(to bottom,transparent 40%,rgba(0,0,0,0.5));z-index:2;"></div>
        ${headerContent}
      </div>
      <div class="ck-cc-body" style="padding:20px;">
        <h3 class="ck-cc-title" style="font-size:1.07rem; font-weight:800; color:#fff; margin-bottom:6px; line-height:1.3;">${sanitize(c.title)}</h3>
        <p class="ck-cc-sub" style="font-size:0.82rem; color:var(--muted); margin-bottom:12px; line-height:1.5; min-height:36px;">${sanitize(c.subtitle)}</p>
        <div class="ck-cc-rate${hasRating ? '' : ' ck-cc-norate'}" style="display:flex; align-items:center; gap:8px; margin-bottom:10px;">
          <span style="display:flex;align-items:center;gap:4px;font-size:0.82rem;font-weight:700;color:#F59E0B;"><i class="fas fa-star"></i> ${ratingText}</span>
          <span style="font-size:0.72rem;color:#F59E0B;">${starsHTML}</span>
        </div>
        <div class="ck-cc-chips" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">
          <span style="display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:6px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);font-size:0.7rem;font-weight:600;color:rgba(255,255,255,0.65);"><i class="fas fa-book-open" style="font-size:0.6rem;opacity:0.7;"></i> ${lessonCount} Lessons</span>
          <span data-card-duration="${c.id}" style="display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:6px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);font-size:0.7rem;font-weight:600;color:rgba(255,255,255,0.65);"><i class="fas fa-clock" style="font-size:0.6rem;opacity:0.7;"></i> ${durationLabel}</span>
          <span style="display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:6px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);font-size:0.7rem;font-weight:600;color:rgba(255,255,255,0.65);"><i class="fas fa-user-graduate" style="font-size:0.6rem;opacity:0.7;"></i> ${studentCount} Students</span>
        </div>
        <div class="ck-cc-cta" style="display:flex;align-items:center;gap:8px;">
          <button onclick="openCourseDetail('${clickId}')" onmouseenter="this.style.transform='translateY(-2px)'" onmouseleave="this.style.transform='translateY(0)'" style="flex:1;display:flex;align-items:center;justify-content:center;gap:8px;padding:11px 16px;border-radius:12px;border:none;background:linear-gradient(135deg,${accent},${accent}cc);color:#fff;font-size:0.84rem;font-weight:700;cursor:pointer;box-shadow:0 4px 16px ${accent}55;transition:transform 0.2s ease,box-shadow 0.2s ease;">Start Learning <i class="fas fa-arrow-right" style="font-size:0.8rem;"></i></button>
          <span style="padding:10px 12px;border-radius:8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);font-size:0.74rem;font-weight:700;color:rgba(255,255,255,0.7);">👑 Pro</span>
        </div>
      </div>
    </div>`;
}

// Async: fill the duration chip(s) for a set of courses using real video
// metadata when lesson videoUrls are available. Shared by both grids.
// Duration comes purely from the DB via the API (totalDurationSeconds), set by
// courseDurationLabel() at render time. No client-side video detection — if the
// DB has no duration, the card shows 0. Kept as a no-op so existing callers work.
function hydrateCourseDurations(courses) {
  void courses;
}

async function loadCourses(category, search) {
  // Cache-first: return cached data instantly if no filters applied
  if (!category && !search) {
    var cached = ckCacheGet('/api/courses');
    if (cached && cached.success && cached.courses) {
      // Background refresh (stale-while-revalidate)
      CoursesAPI.getAll().then(function(data) {
        if (data && data.success && data.courses) {
          ckCacheSet('/api/courses', data);
          // Silently update UI if data changed
          var mapped = data.courses.map(mapCourse);
          renderCourseGrid(mapped);
          renderDashboardRecommended(mapped);
        }
      }).catch(function() {});
      return cached.courses.map(mapCourse);
    }
  }
  try {
    const data = await CoursesAPI.getAll(category, search);
    if (data.success && data.courses) {
      // Cache only unfiltered results
      if (!category && !search) ckCacheSet('/api/courses', data);
      return data.courses.map(mapCourse);
    }
    return search ? [] : MOCK_COURSES;
  } catch (err) {
    return search ? [] : MOCK_COURSES;
  }
}

function renderCourseGrid(courses) {
  const grid = document.getElementById('courses-grid');
  if (!grid) return;
  if (!courses || courses.length === 0) {
    grid.innerHTML = '<div style="grid-column: 1/-1; text-align:center; padding:56px 20px; background:rgba(255,255,255,0.03); border-radius:16px; border:1px solid rgba(255,255,255,0.1); color:#94a3b8;">' +
      '<div style="font-size:3rem; line-height:1;">\uD83D\uDD0D</div>' +
      '<div style="margin-top:8px; font-size:1rem; font-weight:600; color:#94a3b8;">No courses found</div>' +
      '</div>';
    return;
  }
  // Anti-flicker: skip repaint if the grid's display data is unchanged.
  var _gsig = courses.map(function (c) {
    return [c.id, c.title, c.rating, c.students, c.lessonCount, c.totalDurationSeconds, c.isFree].join('|');
  });
  if (typeof _ckShouldRender === 'function' && !_ckShouldRender('courses-grid', _gsig)) return;

  // Uses the shared, fully-dynamic card builder (no hardcoded metadata).
  grid.innerHTML = courses.map(function(c, i) { return buildCourseCardHTML(c, i); }).join('');

  // Async: detect real durations for each course card when lesson videos exist.
  hydrateCourseDurations(courses);
}

// Populate the Dashboard "Recommended for You" grid dynamically from the SAME
// course data source (loadCourses → /api/courses), reusing the shared card
// builder so metadata (rating, stars, lessons, hours, students) is never
// hardcoded. Prefers C / Java / Python (to match the featured set), then fills
// with the first available courses.
function renderDashboardRecommended(courses) {
  var grid = document.getElementById('dashboard-recommended-grid');
  if (!grid) return;
  if (!courses || courses.length === 0) return; // keep existing static markup if no data
  var pick = [];
  var wanted = ['python', 'java', 'c'];
  wanted.forEach(function(key) {
    var match = courses.find(function(c) {
      var t = (c.title || '').toLowerCase().trim();
      if (key === 'c') return t === 'c' || t.includes('c programming') || t.startsWith('c ');
      return t.includes(key) && !(key === 'java' && t.includes('javascript'));
    });
    if (match && pick.indexOf(match) === -1) pick.push(match);
  });
  courses.forEach(function(c) { if (pick.length < 3 && pick.indexOf(c) === -1) pick.push(c); });
  pick = pick.slice(0, 3);
  // Anti-flicker: skip repaint if the recommended picks are unchanged.
  var _rsig = pick.map(function (c) { return [c.id, c.title, c.rating, c.students, c.lessonCount].join('|'); });
  if (typeof _ckShouldRender === 'function' && !_ckShouldRender('dashboard-recommended', _rsig)) return;
  grid.innerHTML = pick.map(function(c, i) { return buildCourseCardHTML(c, i); }).join('');
  hydrateCourseDurations(pick);
}

async function openCourseDetail(courseId) {
  currentCourseId = courseId;

  // Cache-first: show cached course detail instantly
  var cacheKey = '/api/courses/' + courseId;
  var cached = ckCacheGet(cacheKey);

  if (cached && cached.success && cached.course) {
    renderCourseDetailFromBackend(cached.course);
    // If fresh, skip API call
    if (ckCacheIsFresh(cacheKey)) return;
  }

  // Try backend (always if stale or no cache)
  let course = null;
  try {
    const data = await CoursesAPI.getByIdSigned(courseId);
    if (data.success && data.course) {
      ckCacheSet(cacheKey, data);
      course = data.course;
      renderCourseDetailFromBackend(course);
      return;
    }
  } catch (err) {
    // If we showed cached data, that's fine — don't fallback to mock
    if (cached && cached.success) return;
  }

  // mockData fallback (id is number in mockData)
  course = MOCK_COURSES.find(c => c.id == courseId);
  if (!course) return;
  renderCourseDetailFromMock(course);
}

function renderCourseDetailFromBackend(course) {
  // ALWAYS navigate to the course-detail page first. This MUST happen before the
  // anti-flicker guard below — otherwise, when a user re-opens the same course
  // (unchanged data), the guard would return early and the page would never
  // open (the "course won't open on second visit" bug).
  navigate('course-detail');

  // Anti-flicker: skip the (expensive) DOM repaint if the display-relevant course
  // data is unchanged since the last render. Navigation already happened above,
  // so returning here only skips the redundant re-paint, never the page open.
  // Signature excludes signed videoUrls (which change every fetch).
  try {
    var _sig = {
      id: course.id,
      title: course.title,
      isFree: course.isFree,
      isEnrolled: course.isEnrolled,
      completed: (course.completedLessons || []).slice().sort(),
      mods: (course.modules || []).map(function (m) {
        return {
          id: m.id, title: m.title,
          lessons: (m.lessons || []).map(function (l) {
            return [l.id, l.title, l.duration, l.isFree, l.order].join('|');
          }),
          materials: (m.materials || []).map(function (mt) { return [mt.id, mt.title, mt.fileType].join('|'); }),
        };
      }),
    };
    if (typeof _ckShouldRender === 'function' && !_ckShouldRender('course-detail:' + course.id, _sig)) return;
  } catch (e) { /* on any error, proceed to render */ }

  // --- Hero Section ---
  var heroTitle = document.getElementById('cd-hero-title');
  if(heroTitle) heroTitle.textContent = course.title || '';
  var heroInstructor = document.getElementById('cd-hero-instructor');
  if(heroInstructor) heroInstructor.textContent = course.instructor || '';
  var heroRating = document.getElementById('cd-hero-rating');
  if(heroRating) heroRating.textContent = '--';
  // "Reviews" stat = number of people who added a review (filled async below).
  var heroStudents = document.getElementById('cd-hero-students');
  if(heroStudents) heroStudents.textContent = '0';

  // Hero logo (themed per subject). Image logo for C/Java/Python; a themed
  // gradient badge + icon for newer subjects (DSA, Web, AI, Robotics, etc.).
  var heroLogo = document.getElementById('cd-hero-logo');
  if(heroLogo) {
    var _theme = getSubjectTheme(course.title);
    if (_theme.logo) {
      heroLogo.style.background = '';
      heroLogo.innerHTML = '<img src="' + _theme.logo + '" alt="" draggable="false"/>';
    } else {
      heroLogo.style.background = _theme.gradient;
      heroLogo.innerHTML = '<i class="' + _theme.icon + '" style="color:#fff;"></i>';
    }
  }

  // CTA button
  var priceBtn = document.getElementById('cd-price-btn');
  if (course.isFree) {
    priceBtn.textContent = 'Free Course';
    priceBtn.className = 'cd-cta-btn cd-cta-free';
    priceBtn.onclick = null;
  } else if (course.isEnrolled) {
    priceBtn.innerHTML = '<i class="fas fa-check"></i> Enrolled';
    priceBtn.className = 'cd-cta-btn cd-cta-enrolled';
    priceBtn.onclick = null;
  } else {
    var _p = course.purchase;
    var _verb = course.accessExpired ? 'Renew' : 'Unlock';
    priceBtn.textContent = _p
      ? _verb + (_p.plan === 'zenalpha' ? ' with ZenAlpha' : '') + ' – ₹' + _p.price + ' · 3 months'
      : _verb + ' Course';
    priceBtn.className = 'cd-cta-btn cd-cta-unlock';
    priceBtn.onclick = function(){ openPaymentPage(course.id); };
  }

  // Collect all lessons
  var modules = course.modules || [];
  var allLessons = [];
  modules.forEach(function(m){ (m.lessons||[]).forEach(function(l){ allLessons.push(l); }); });
  var completedIds = course.completedLessons || [];
  var totalLessons = allLessons.length;
  var completedCount = 0;
  allLessons.forEach(function(l){ if(completedIds.indexOf(l.id) !== -1) completedCount++; });
  completedCount = Math.min(completedCount, totalLessons);
  var progressPct = totalLessons > 0 ? Math.min(Math.round((completedCount / totalLessons) * 100), 100) : 0;

  // Calculate total duration — will be updated async from video metadata
  var totalSeconds = 0;
  var durationText = '0 Mins';

  // Store for click handlers
  window._currentBackendCourse = course;

  // --- Sidebar: Course Info (updates when active module changes) ---
  function updateCourseInfoForModule(modIdx) {
    // Modules shows TOTAL count
    var infoLessons = document.getElementById('cd-info-lessons');
    if(infoLessons) infoLessons.textContent = modules.length;
    // Videos = TOTAL across all modules
    var totalVids = 0;
    modules.forEach(function(m){ totalVids += (m.lessons || []).length; });
    var infoVideos = document.getElementById('cd-videos');
    if(infoVideos) infoVideos.textContent = totalVids + ' videos';
    // Duration: pure DB value — sum of stored per-lesson durations. No video
    // detection. Shows 0 when the DB has no duration.
    var totalSec = 0;
    allLessons.forEach(function(l) { totalSec += _parseLessonDuration(l.duration); });
    var infoDuration = document.getElementById('cd-hours');
    if(infoDuration) infoDuration.textContent = _formatHMS(totalSec);
  }
  // Helper: format seconds to HHh MMm SSs
  function _formatHMS(sec) {
    sec = Math.round(sec || 0);
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    return (h < 10 ? '0' : '') + h + 'h ' + (m < 10 ? '0' : '') + m + 'm ' + (s < 10 ? '0' : '') + s + 's';
  }
  // Store globally for module click handlers
  window._updateCourseInfoForModule = updateCourseInfoForModule;

  // Initial update for first module
  updateCourseInfoForModule(0);

  // Level
  var infoLevel = document.getElementById('cd-info-level');
  if(infoLevel) {
    var level = 'Beginner';
    var levelColor = '#22c55e';
    var tl = (course.title || '').toLowerCase();
    if(tl.includes('java') || tl.includes('mern') || tl.includes('dsa') || tl.includes('advanced')) { level = 'Intermediate'; levelColor = '#f97316'; }
    infoLevel.textContent = level;
    infoLevel.style.color = levelColor;
  }

  // --- Sidebar: Progress ---
  var sidebarProgress = document.getElementById('cd-sidebar-progress');
  if(sidebarProgress) {
    sidebarProgress.style.display = (course.isEnrolled || completedCount > 0) ? 'block' : 'none';
    var ring = document.getElementById('cd-progress-ring');
    if(ring) ring.style.strokeDashoffset = 188.5 - (188.5 * progressPct / 100);
    var ringPct = document.getElementById('cd-progress-ring-pct');
    if(ringPct) ringPct.textContent = progressPct + '%';
    var progMsg = document.getElementById('cd-progress-msg');
    if(progMsg) progMsg.textContent = progressPct === 0 ? 'Start learning! 📚' : progressPct === 100 ? 'Completed! 🎉' : 'Keep going! 🚀';
    var progSub = document.getElementById('cd-progress-sub');
    if(progSub) progSub.textContent = "You've completed " + completedCount + " of " + totalLessons + " lessons";
    var barFill = document.getElementById('cd-progress-bar-fill');
    if(barFill) barFill.style.width = progressPct + '%';
    var barPct = document.getElementById('cd-progress-bar-pct');
    if(barPct) barPct.textContent = progressPct + '%';
    var progCount = document.getElementById('cd-progress-count');
    if(progCount) progCount.textContent = completedCount + '/' + totalLessons + ' Lessons Completed';
  }

  // --- Sidebar: Instructor ---
  var instrAvatar = document.getElementById('cd-instructor-avatar');
  if(instrAvatar) instrAvatar.textContent = course.instructor ? course.instructor.charAt(0).toUpperCase() : 'I';
  var instrName = document.getElementById('cd-instructor-name');
  if(instrName) instrName.textContent = course.instructor || '';
  // Instructor rating removed — no reliable instructor-level rating data.
  var instrRating = document.getElementById('cd-instructor-rating');
  if(instrRating) { instrRating.innerHTML = ''; instrRating.style.display = 'none'; }

  // --- Course Content ---
  var modulesContainer = document.getElementById('cd-modules');
  modulesContainer.innerHTML = '';
  var lessonIndex = 0;

  // Set total modules count in Course Info
  var infoModules = document.getElementById('cd-info-lessons');
  if(infoModules) infoModules.textContent = modules.length;

  // Determine course level
  var courseTL = (course.title || '').toLowerCase();
  var courseLevel = 'Beginner';
  var levelColor = '#22c55e';
  if(courseTL.includes('java') || courseTL.includes('mern') || courseTL.includes('dsa') || courseTL.includes('advanced')) {
    courseLevel = 'Intermediate'; levelColor = '#f97316';
  }

  // Remember last opened module (per course)
  var _modStateKey = 'ck_last_mod_' + course.id;
  var lastOpenedMod = parseInt(localStorage.getItem(_modStateKey) || '0');
  if(lastOpenedMod >= modules.length) lastOpenedMod = 0;

  // Render modules as sibling cards directly into container
  modules.forEach(function(mod, modIdx) {
    var modLessons = mod.lessons || [];
    var isOpen = (modIdx === lastOpenedMod);

    var modDiv = document.createElement('div');
    modDiv.className = 'cd-module' + (isOpen ? ' cd-mod-expanded' : '');

    // If this module is expanded on load (the remembered/default one), warm its
    // lesson video URLs now so the first click plays instantly — the user never
    // clicked the header, so the onclick prefetch below wouldn't fire for it.
    if (isOpen && typeof _prefetchModuleLessons === 'function') {
      _prefetchModuleLessons(mod, !!course.isEnrolled);
    }

    // Module header with MODULE X label + title + lesson count + chevron
    var modHeader = document.createElement('div');
    modHeader.className = 'cd-module-header';
    modHeader.innerHTML =
      '<div class="cd-module-info">' +
        '<span class="cd-module-label">MODULE ' + (modIdx + 1) + '</span>' +
        '<span class="cd-module-title">' + sanitize(mod.title) + '</span>' +
      '</div>' +
      '<div class="cd-module-right">' +
        '<span class="cd-module-meta">' + modLessons.length + ' Lesson' + (modLessons.length > 1 ? 's' : '') + '</span>' +
        '<i class="fas fa-chevron-down cd-mod-arrow"></i>' +
      '</div>';
    modHeader.onclick = function() {
      // Collapse all sibling modules, expand only this one
      var siblings = modulesContainer.querySelectorAll('.cd-module');
      siblings.forEach(function(s) {
        if(s !== modDiv) s.classList.remove('cd-mod-expanded');
      });
      modDiv.classList.toggle('cd-mod-expanded');
      // Remember this module
      if(modDiv.classList.contains('cd-mod-expanded')) {
        localStorage.setItem(_modStateKey, String(modIdx));
        // Warm this module's lesson video URLs in parallel so clicking any
        // lesson plays (near-)instantly instead of waiting on a signing call.
        if (typeof _prefetchModuleLessons === 'function') {
          _prefetchModuleLessons(mod, !!course.isEnrolled);
        }
      }
      // Update Course Info sidebar
      if(modDiv.classList.contains('cd-mod-expanded') && window._updateCourseInfoForModule) {
        window._updateCourseInfoForModule(modIdx);
      }
    };
    modDiv.appendChild(modHeader);

    // Lessons container
    var lessonsWrap = document.createElement('div');
    lessonsWrap.className = 'cd-lessons-wrap';

    // Lesson Videos header
    var lessonHeader = document.createElement('div');
    lessonHeader.style.cssText = 'display:flex;align-items:center;gap:8px;padding:12px 4px 8px;';
    lessonHeader.innerHTML = '<i class="fas fa-play-circle" style="color:#a78bfa;font-size:0.8rem;"></i>' +
      '<span style="font-size:0.75rem;font-weight:700;color:#a78bfa;text-transform:uppercase;letter-spacing:0.025em;">Lesson Videos</span>' +
      '<span style="font-size:0.6875rem;color:rgba(255,255,255,0.4);margin-left:auto;">' + modLessons.length + ' lesson' + (modLessons.length > 1 ? 's' : '') + '</span>';
    lessonsWrap.appendChild(lessonHeader);

    modLessons.forEach(function(lesson) {
      lessonIndex++;
      var canAccess = course.isEnrolled || lesson.isFree;
      var isCompleted = completedIds.indexOf(lesson.id) !== -1;
      var isInProgress = !isCompleted && canAccess && lessonIndex === (completedCount + 1);

      var item = document.createElement('div');
      item.className = 'cd-lesson' + (isInProgress ? ' cd-lesson-active' : '') + (isCompleted ? ' cd-lesson-completed' : '') + (!canAccess ? ' cd-lesson-locked' : '');

      if (canAccess) {
        item.onclick = function(){ openVideoFromBackend(course.id, mod.id, lesson.id); };
      } else {
        item.onclick = function(){ openPaymentPage(course.id); };
      }

      var iconHtml = '';
      if (isCompleted) {
        iconHtml = '<div class="cd-lesson-icon cd-lesson-icon-completed"><i class="fas fa-play"></i></div>';
      } else if (isInProgress) {
        iconHtml = '<div class="cd-lesson-icon cd-lesson-icon-active"><i class="fas fa-play"></i><span class="cd-sparkle">✦</span></div>';
      } else if (canAccess) {
        iconHtml = '<div class="cd-lesson-icon cd-lesson-icon-default"><i class="fas fa-play"></i></div>';
      } else {
        iconHtml = '<div class="cd-lesson-icon cd-lesson-icon-locked"><i class="fas fa-lock"></i></div>';
      }

      // Per-lesson duration straight from the DB (stored seconds / MM:SS).
      // Works for any length, including under a minute (e.g. "14 Sec").
      var _lessonSecs = (typeof _parseLessonDuration === 'function') ? _parseLessonDuration(lesson.duration) : 0;
      var duration = _lessonSecs > 0 ? formatDuration(_lessonSecs) : '--';
      var rightHtml = '';
      if (isCompleted) {
        rightHtml = '<span class="cd-badge cd-badge-completed">Completed</span><i class="fas fa-check-circle cd-status-icon cd-status-completed"></i>';
      } else if (isInProgress) {
        rightHtml = '<span class="cd-badge cd-badge-active">In Progress</span><i class="fas fa-play-circle cd-status-icon cd-status-active"></i>';
      } else if (!canAccess) {
        rightHtml = '<span class="cd-badge cd-badge-locked">Locked</span><i class="fas fa-lock cd-status-icon cd-status-locked"></i>';
      } else {
        rightHtml = '<span class="cd-badge cd-badge-locked">Not Started</span>';
      }

      item.innerHTML = iconHtml +
        '<span class="cd-lesson-num">' + (lessonIndex < 10 ? '0' : '') + lessonIndex + '</span>' +
        '<span class="cd-lesson-title">' + sanitize(lesson.title) + '</span>' +
        '<span class="cd-lesson-duration" data-lesson-id="' + lesson.id + '">' + duration + '</span>' +
        rightHtml;

      lessonsWrap.appendChild(item);
    });

    modDiv.appendChild(lessonsWrap);

    // Study Material section — admin-uploaded PDFs per module
    var materials = mod.materials || [];
    if (materials.length > 0) {
      var matWrap = document.createElement('div');
      matWrap.style.cssText = 'border-top:1px solid rgba(255,255,255,0.06);padding:12px 0 0;margin-top:12px;';

      var matHeader = document.createElement('div');
      matHeader.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:10px;padding:0 4px;';
      matHeader.innerHTML = '<i class="fas fa-book-open" style="color:#a78bfa;font-size:0.8rem;"></i>' +
        '<span style="font-size:0.75rem;font-weight:700;color:#a78bfa;text-transform:uppercase;letter-spacing:0.025em;">Study Material</span>' +
        '<span style="font-size:0.6875rem;color:rgba(255,255,255,0.4);margin-left:auto;">' + materials.length + ' file' + (materials.length > 1 ? 's' : '') + '</span>';
      matWrap.appendChild(matHeader);

      materials.forEach(function(mat) {
        var canAccess = course.isEnrolled || course.isFree;
        var icon = mat.fileType === 'ppt' ? 'fa-file-powerpoint' : mat.fileType === 'image' ? 'fa-file-image' : mat.fileType === 'doc' ? 'fa-file-word' : 'fa-file-pdf';
        var iconColor = mat.fileType === 'ppt' ? '#f59e0b' : mat.fileType === 'image' ? '#3b82f6' : mat.fileType === 'doc' ? '#2563eb' : '#ef4444';

        var matItem = document.createElement('div');
        matItem.style.cssText = 'display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:12px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.05);margin-bottom:6px;transition:all 0.2s;' + (canAccess ? 'cursor:pointer;' : 'opacity:0.5;cursor:not-allowed;');
        matItem.onmouseover = function() { if(canAccess) matItem.style.background='rgba(139,92,246,0.08)'; };
        matItem.onmouseout = function() { matItem.style.background='rgba(255,255,255,0.02)'; };

        var fileUrl = mat.fileUrl || '';
        var matId = mat.id || '';
        var btnsHtml = '';
        if (canAccess && fileUrl) {
          var _t = sanitize(mat.title).replace(/'/g, "\\'");
          var _mt = sanitize(mod.title).replace(/'/g, "\\'");
          var _ct = sanitize(course.title).replace(/'/g, "\\'");
          var _u = fileUrl.replace(/'/g, "\\'");
          // Pass the STABLE material id so downloads are trackable (enables the
          // "already downloaded → disable" state, and re-signs the URL at click).
          btnsHtml = '<button onclick="event.stopPropagation();viewStudyMaterial(\'' + matId + '\',\'' + _u + '\')" style="background:rgba(139,92,246,0.1);border:1px solid rgba(139,92,246,0.3);color:#c4b5fd;border-radius:6px;padding:2px 8px;font-size:0.6875rem;font-weight:600;cursor:pointer;white-space:nowrap;">View</button>' +
            '<button id="matdl-' + matId + '" onclick="event.stopPropagation();downloadStudyMaterial(\'' + matId + '\',\'' + _u + '\',\'' + _t + '\',\'' + _mt + '\',\'' + _ct + '\')" style="background:rgba(34,197,94,0.1);border:1px solid rgba(34,197,94,0.3);color:#4ade80;border-radius:6px;padding:2px 8px;font-size:0.6875rem;font-weight:600;cursor:pointer;white-space:nowrap;margin-left:4px;">Download</button>';
        } else {
          btnsHtml = '<i class="fas fa-lock" style="color:var(--muted);font-size:0.7rem;"></i>';
        }

        matItem.innerHTML =
          '<i class="fas ' + icon + '" style="color:' + iconColor + ';font-size:0.85rem;flex-shrink:0;width:20px;text-align:center;"></i>' +
          '<span style="flex:1;font-size:0.875rem;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + sanitize(mat.title) + '</span>' +
          btnsHtml;

        matWrap.appendChild(matItem);
      });

      lessonsWrap.appendChild(matWrap);
    }

    modulesContainer.appendChild(modDiv);
  });

  // Final course test + certificate card — after the last module (enrolled only).
  // Uses its own class (not .cd-module) so the module accordion ignores it.
  if (typeof window.renderFinalTestCard === 'function') window.renderFinalTestCard(course, modulesContainer);

  // Trigger initial Course Info update for the remembered module
  if(window._updateCourseInfoForModule) window._updateCourseInfoForModule(lastOpenedMod);

  // View all button
  var viewAll = document.getElementById('cd-view-all');
  var viewAllCount = document.getElementById('cd-view-all-count');
  if (totalLessons > 5 && viewAll) {
    viewAll.style.display = 'flex';
    if(viewAllCount) viewAllCount.textContent = totalLessons;
  } else if(viewAll) {
    viewAll.style.display = 'none';
  }

  navigate('course-detail');

  // Per-lesson durations are rendered directly from the DB (lesson.duration)
  // in the row markup above — no client-side video detection needed.

  // Reflect already-downloaded study materials — disable their Download button.
  if (typeof markDownloadedStudyMaterials === 'function') markDownloadedStudyMaterials();

  // Async: fetch lesson ratings and calculate course average + total students
  if(allLessons.length > 0) {
    var _token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
    var ratingPromises = allLessons.map(function(l) {
      return fetch(BASE_URL + '/api/feedback/lesson?lessonId=' + l.id, {
        headers: _token ? { Authorization: 'Bearer ' + _token } : {}
      }).then(function(r){ return r.json(); }).then(function(d){
        if(d.success) return { avg: parseFloat(d.avgRating) || 0, students: parseInt(d.totalReviews) || 0 };
        return { avg: 0, students: 0 };
      }).catch(function(){ return { avg: 0, students: 0 }; });
    });
    Promise.all(ratingPromises).then(function(results) {
      var totalReviews = 0;
      var ratingSum = 0;
      var ratedCount = 0;
      results.forEach(function(r) {
        totalReviews += r.students; // r.students = totalReviews per lesson
        if(r.avg > 0) { ratingSum += r.avg; ratedCount++; }
      });
      // Rating = average of real lesson feedback ratings.
      var avgRating = ratedCount > 0 ? Math.min((ratingSum / ratedCount), 5.0) : 0;
      var heroRatingEl = document.getElementById('cd-hero-rating');
      if(heroRatingEl) heroRatingEl.textContent = avgRating > 0 ? avgRating.toFixed(1) : '--';
      // "Reviews" stat = total number of people who added a review.
      var heroStudentsEl = document.getElementById('cd-hero-students');
      if(heroStudentsEl) heroStudentsEl.textContent = String(totalReviews);
    });
  }
}

function renderCourseDetailFromMock(course) {
  document.getElementById('cd-hours').textContent = course.hours + ' hours';
  document.getElementById('cd-videos').textContent = (course.totalVideos || 0) + ' videos';
  document.getElementById('cd-instructor-avatar').textContent = course.instructor ? course.instructor.charAt(0) : 'I';
  document.getElementById('cd-instructor-name').textContent = course.instructor || '';
  var _mockInstrRating = document.getElementById('cd-instructor-rating');
  if (_mockInstrRating) { _mockInstrRating.innerHTML = ''; _mockInstrRating.style.display = 'none'; }
  var priceBtnMock = document.getElementById('cd-price-btn');
  priceBtnMock.textContent = course.free ? 'Free Course' : 'Unlock Course';
  priceBtnMock.onclick = course.free ? null : () => openPaymentPage();

  const modulesContainer = document.getElementById('cd-modules');
  modulesContainer.innerHTML = course.modules.map(mod => `
    <div class="card" style="margin-bottom:14px">
      <div style="font-weight:700;margin-bottom:12px">${sanitize(mod.title)}</div>
      ${mod.videos.map(v => `
        <div class="playlist-item ${v.free ? '' : 'locked'}" onclick="${v.free ? 'openVideo(' + course.id + ',' + mod.id + ',' + v.id + ')' : 'void(0)'}">
          <i class="fas ${v.free ? 'fa-play-circle' : 'fa-lock'}" style="color:${v.free ? 'var(--success)' : ''}"></i>
          <span class="item-title">${sanitize(v.title)}</span>
          <span class="item-duration">${v.duration}</span>
          <span class="badge ${v.free ? 'badge-free' : 'badge-paid'}">${v.free ? 'Free' : 'Pro'}</span>
        </div>`).join('')}
    </div>`).join('');

  navigate('course-detail');
}

function updateVideoProgressBar(completedCount, totalLessons) {
  const pct = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;
  // top thin bar
  const fill = document.getElementById('video-progress-fill');
  if (fill) fill.style.width = pct + '%';
  // right panel progress
  const rightFill = document.getElementById('vp-right-progress-fill');
  if (rightFill) rightFill.style.width = pct + '%';
  const text = document.getElementById('video-progress-text');
  const count = document.getElementById('video-lesson-count');
  if (text) text.textContent = pct + '% Completed';
  if (count) count.textContent = completedCount + '/' + totalLessons + ' Lessons';
}

function goToNextLesson() {
  // Codo "finish the quiz first?" nudge — if the lesson is ≥90% watched and the
  // quiz isn't done, Codo intercepts going to the next lesson. "Not now" resumes.
  try {
    if (typeof codoMaybeInterceptLeave === 'function' &&
        codoMaybeInterceptLeave(function () { goToNextLesson(); })) {
      return;
    }
  } catch (e) {}

  const ctx = _currentLessonContext;
  if (!ctx) return;
  const { courseId, moduleId, lessons, seq, currentLessonId } = ctx;

  // Prefer the COURSE-WIDE sequence (flows across modules — the last lesson of a
  // module advances to the first lesson of the next module). Fall back to the
  // module-only list for older cached contexts.
  var _list = (seq && seq.length) ? seq : lessons;
  const idx = _list.findIndex(l => l.id === currentLessonId);
  if (idx === -1 || idx >= _list.length - 1) return; // truly the last lesson in the course
  const next = _list[idx + 1];
  // The next lesson may live in a DIFFERENT module — use its own moduleId.
  var _nextModuleId = next.moduleId || moduleId;

  // Playable if free, has a video (hasVideo flag; videoUrl is empty now that
  // videos are signed on play), or has processed qualities.
  var _nextHasQuality = next && next.qualityUrls && Object.keys(next.qualityUrls).length > 0;
  if (next && (next.isFree || !!next.hasVideo || !!next.videoUrl || _nextHasQuality)) {
    const floatBtn = document.getElementById('next-lesson-float');
    if (floatBtn) floatBtn.style.display = 'none';
    openVideoFromBackend(courseId, _nextModuleId, next.id);
  }
}

async function openPaymentPage(courseId) {
  // Open the payment page already signed in (one-time link), so the student
  // does not log in again in the browser. Falls back to the plain page.
  const next = '/payment?' + (courseId ? 'courseId=' + encodeURIComponent(courseId) + '&' : '') + 'from=app';
  let url = 'https://www.codingkida.com' + next;
  try {
    const r = await apiRequest('/api/auth/web-handoff', { method: 'POST', body: JSON.stringify({ next: next }) });
    if (r && r.url) url = r.url;
  } catch (e) { /* plain page asks to sign in */ }
  // After paying, the webhook unlocks the course within a few seconds: reload it (skip the cache).
  var _refreshAfterPayment = function () {
    try {
      if (courseId) {
        ckCacheRemove('/api/courses/' + courseId);
        if (currentCourseId === courseId) openCourseDetail(courseId);
      }
      StudentAPI.getDashboard().then(function (d) { _applyDashboardData(d, false); }).catch(function () {});
    } catch (e) {}
  };

  // Pay inside the app (a CodingKida payment window) when available.
  if (window.electron && window.electron.openPaymentWindow) {
    window.electron.onPaymentWindowClosed(function (info) {
      _refreshAfterPayment();
      // The webhook can take a few seconds; check once more.
      if (info && info.paid) setTimeout(_refreshAfterPayment, 4000);
    });
    const r = await window.electron.openPaymentWindow(url).catch(function () { return null; });
    if (r && r.success) return;
  }

  // Fallback: the system browser.
  if (window.electron && window.electron.ipcRenderer) {
    window.electron.ipcRenderer.invoke('open-external', url);
  } else {
    window.open(url, '_blank');
  }
  var _refresh = function () {
    _refreshAfterPayment();
    window.removeEventListener('focus', _refresh);
  };
  window.addEventListener('focus', _refresh);
}

async function enrollCourse(courseId) {
  if (!courseId) return;
  try {
    const data = await CoursesAPI.enroll(courseId);
    if (data.success) {
      // Refresh dashboard to reflect enrollment
      StudentAPI.getDashboard().then(d => _applyDashboardData(d, false)).catch(() => {});
      alert('Course enrolled successfully! Check your profile.');
    }
  } catch (err) {
    alert(err.message || 'Enrollment failed.');
  }
}

async function downloadPdf(url) {
  if (!url) return;
  try {
    const token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token') || '';
    const res = await fetch(BASE_URL + '/api/media/signed-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify({ url }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.signedUrl) {
        if (window.electron && window.electron.ipcRenderer) {
          window.electron.ipcRenderer.invoke('open-external', data.signedUrl);
        } else {
          window.open(data.signedUrl, '_blank');
        }
        return;
      }
    }
  } catch {}
  // fallback
  if (window.electron && window.electron.ipcRenderer) {
    window.electron.ipcRenderer.invoke('open-external', url);
  } else {
    window.open(url, '_blank');
  }
}

async function handleCourseSearch(value) {
  clearTimeout(_searchTimeout);
  _searchTimeout = setTimeout(async () => {
    const activeTab = document.querySelector('.filter-tab.active');
    const category = activeTab ? activeTab.textContent.trim() : 'All';
    const courses = await loadCourses(category, value.trim());
    renderCourseGrid(courses);
  }, 300);
}

// Dashboard search — navigates to courses page with search
async function handleDashboardSearch(value) {
  if (!value.trim()) return;
  // Navigate to courses page and trigger search there
  navigate('courses');
  const searchInput = document.getElementById('course-search-input');
  if (searchInput) searchInput.value = value.trim();
  const courses = await loadCourses('All', value.trim());
  renderCourseGrid(courses);
}

async function initCourseFilters() {
  const container = document.getElementById('course-categories');
  if (!container) return;

  // Initial render of categories
  renderCourseCategories();

  // Try to fetch real categories from available courses
  try {
    const courses = await loadCourses('All');
    const cats = new Set(['All']);
    courses.forEach(c => { if (c.category) cats.add(c.category); });
    _allCourseCategories = Array.from(cats);
    renderCourseCategories();
  } catch (err) {}
}

function renderCourseCategories() {
  const container = document.getElementById('course-categories');
  if (!container) return;
  const currentActive = container.querySelector('.filter-tab.active')?.textContent.trim() || 'All';
  
  container.innerHTML = _allCourseCategories.map(cat => `
    <button class="filter-tab ${cat === currentActive ? 'active' : ''}" onclick="filterCourses('${cat}', this)">${cat}</button>
  `).join('');
}

async function filterCourses(category, btn) {
  const container = document.getElementById('course-categories');
  if (container) {
    container.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
  }
  if (btn) btn.classList.add('active');

  const search = document.getElementById('course-search-input')?.value.trim() || '';
  const courses = await loadCourses(category, search);
  renderCourseGrid(courses);
}
