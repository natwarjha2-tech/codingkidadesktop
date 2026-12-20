/**
 * CodingKida Desktop — Navigation System
 * Universal back navigation with browser-style history.
 */

// ═══════════════════════════════════════════════════════════════
// UNIVERSAL BACK NAVIGATION SYSTEM
// Browser-style navigation history for entire app
// ═══════════════════════════════════════════════════════════════

const navigationHistory = [];
let currentPageIndex = -1;
const MAX_HISTORY = 50; // Memory-efficient limit

const appPages = ['dashboard','courses','course-detail','video','chat','ai','live','live-room','downloads','offline-downloads','profile','enrolled-detail','completed-videos','streak-history','achievements','parent-report','help','referral','orders','mall','rate-us','about','student-progress','coding','weekly','sparks','certificates'];
const authPages = ['login','signup'];
// Sidebar highlight (same groups as the website classroom). Pages with no
// sidebar item (profile, mall, orders, …) simply highlight nothing.
const sidebarMap = { sparks:'nav-ai', weekly:'nav-dashboard', dashboard:'nav-dashboard', courses:'nav-courses', 'course-detail':'nav-courses', video:'nav-courses', live:'nav-live', 'live-room':'nav-live', downloads:'nav-downloads', 'offline-downloads':'nav-offline-downloads', 'enrolled-detail':'nav-dashboard', 'completed-videos':'nav-dashboard', 'streak-history':'nav-dashboard', 'achievements':'nav-dashboard', 'parent-report':'nav-parent-report', 'student-progress':'nav-student-progress', 'coding':'nav-coding' };

function getCurrentPageContext() {
  const currentPage = getCurrentActivePage();
  const context = {
    page: currentPage,
    scrollY: window.scrollY || 0,
    timestamp: Date.now()
  };

  // Capture video/lesson context
  if (currentPage === 'video' && _currentLessonContext) {
    context.lessonContext = {
      courseId: _currentLessonContext.courseId,
      moduleId: _currentLessonContext.moduleId,
      lessonId: _currentLessonContext.lessonId,
      courseTitle: _currentLessonContext.courseTitle,
      moduleTitle: _currentLessonContext.moduleTitle,
      lessonTitle: _currentLessonContext.lessonTitle
    };
    // Capture video time if available
    const videoEl = document.getElementById('lesson-video');
    if (videoEl && !videoEl.paused) {
      context.videoTime = videoEl.currentTime;
    }
  }

  // Capture course detail context
  if (currentPage === 'course-detail') {
    const courseTitle = document.getElementById('course-detail-title')?.textContent;
    if (courseTitle) {
      context.courseTitle = courseTitle;
    }
  }

  return context;
}

function getCurrentActivePage() {
  for (const page of appPages) {
    const el = document.getElementById('page-' + page);
    if (el && el.classList.contains('active')) {
      return page;
    }
  }
  return 'dashboard';
}

function restorePageContext(context) {
  if (!context) return;

  // Restore scroll position after a brief delay (let page render)
  if (context.scrollY) {
    setTimeout(() => {
      window.scrollTo(0, context.scrollY);
    }, 100);
  }

  // Restore video/lesson context
  if (context.lessonContext) {
    const lc = context.lessonContext;
    setTimeout(() => {
      openVideoFromBackend(lc.courseId, lc.moduleId, lc.lessonId);
      // Restore video time if available
      if (context.videoTime) {
        setTimeout(() => {
          const videoEl = document.getElementById('lesson-video');
          if (videoEl) {
            videoEl.currentTime = context.videoTime;
          }
        }, 500);
      }
    }, 50);
  }
}

function goBack() {
  if (currentPageIndex > 0) {
    currentPageIndex--;
    const previousPage = navigationHistory[currentPageIndex];
    
    // Navigate without adding to history
    _navigateInternal(previousPage.page, false);
    
    // Restore context
    restorePageContext(previousPage);
    
    // Update back button visibility
    updateBackButtonVisibility();
  }
}

function updateBackButtonVisibility() {
  const currentPage = getCurrentActivePage();
  const hasHistory = currentPageIndex > 0;
  
  // Remove all existing back buttons first
  document.querySelectorAll('.universal-back-btn').forEach(btn => btn.remove());
  
  // Show back button if there's history and not on dashboard
  if (hasHistory && currentPage !== 'dashboard') {
    const pageEl = document.getElementById('page-' + currentPage);
    if (!pageEl) return;
    
    // Live-room page has its OWN compact back icon inside its top control bar
    // (wired in live-room.js). So we DON'T add the universal full-width back
    // button here — that frees the top space for the class (esp. when sharing).
    if (currentPage === 'live-room') {
      return;
    }

    // Special handling for video page - add to existing topbar
    if (currentPage === 'video') {
      const topbarLeft = pageEl.querySelector('.vp-topbar-left');
      if (topbarLeft) {
        // Create compact back button for video page
        const backBtn = document.createElement('button');
        backBtn.className = 'universal-back-btn btn btn-outline btn-sm';
        backBtn.onclick = goBack;
        backBtn.innerHTML = '<i class="fas fa-arrow-left"></i> Back';
        backBtn.style.cssText = 'padding:6px 12px; flex-shrink:0; margin-right:12px;';
        backBtn.title = 'Go back (Alt + ←)';
        
        // Insert as first child of topbar-left
        topbarLeft.insertBefore(backBtn, topbarLeft.firstChild);
        return;
      }
    }
    
    // For all other pages - add as first element
    const backBtn = document.createElement('button');
    backBtn.className = 'universal-back-btn';
    backBtn.onclick = goBack;
    backBtn.innerHTML = '<i class="fas fa-arrow-left" style="font-size:0.8rem;"></i><span>Back</span>';
    backBtn.style.cssText = `
      background: rgba(255,255,255,0.04);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid rgba(255,255,255,0.08);
      border-radius: 10px;
      padding: 8px 16px;
      color: rgba(255,255,255,0.65);
      font-size: 0.875rem;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
      box-shadow: 0 2px 8px rgba(0,0,0,0.2);
      margin-bottom: 16px;
    `;
    backBtn.title = 'Go back (Alt + ←)';
    
    // Hover effects
    backBtn.onmouseenter = function() {
      this.style.background = 'rgba(108,71,255,0.12)';
      this.style.borderColor = 'rgba(108,71,255,0.25)';
      this.style.color = '#fff';
      this.style.transform = 'translateX(-3px)';
      this.style.boxShadow = '0 4px 16px rgba(108,71,255,0.25)';
    };
    backBtn.onmouseleave = function() {
      this.style.background = 'rgba(255,255,255,0.04)';
      this.style.borderColor = 'rgba(255,255,255,0.08)';
      this.style.color = 'rgba(255,255,255,0.65)';
      this.style.transform = 'translateX(0)';
      this.style.boxShadow = '0 2px 8px rgba(0,0,0,0.2)';
    };
    
    // Insert as first child of page
    pageEl.insertBefore(backBtn, pageEl.firstChild);
  }
}

function _navigateInternal(page, addToHistory) {
  // Capture the page we are leaving BEFORE the active class is swapped below —
  // used by the Live Class PiP triggers (Step 4) to detect leaving/returning
  // to the live room.
  const _navLeavingPage = getCurrentActivePage();

  // Leaving ANY page (e.g. AI Help): Codo stops talking — same as the mobile app.
  try {
    if (_navLeavingPage !== page && typeof _codoStopAll === 'function') _codoStopAll();
  } catch (e) {}

  // Leaving the lesson video page: stop any Codo voice AND pause the lesson
  // video immediately so neither keeps playing in the background on another
  // screen (dashboard, courses, etc.).
  try {
    if (getCurrentActivePage() === 'video' && page !== 'video') {
      if (typeof _codoStopAll === 'function') _codoStopAll();
      // Pause the lesson video so its audio/playback stops when we leave.
      var _vpVideoEl = document.getElementById('video-player');
      if (_vpVideoEl && typeof _vpVideoEl.pause === 'function' && !_vpVideoEl.paused) {
        _vpVideoEl.pause();
      }
      // Also stop the YouTube/iframe fallback player by clearing its src
      // (reopening the lesson rebuilds it via openVideoFromBackend).
      var _vpIframe = document.getElementById('video-iframe');
      if (_vpIframe && _vpIframe.style.display !== 'none' && _vpIframe.src) {
        _vpIframe.src = '';
      }
    }
  } catch (e) {}

  // Codo "lesson complete → take a quiz?" nudge: if we're leaving the lesson
  // video page after ≥90% watched (and the quiz isn't done), Codo intercepts
  // and asks the student to take the quiz. If it returns true, it showed the
  // prompt and will resume this navigation itself on "Not now" — so we stop here.
  try {
    if (getCurrentActivePage() === 'video' && page !== 'video' &&
        typeof codoMaybeInterceptLeave === 'function' &&
        codoMaybeInterceptLeave(function () { _navigateInternal(page, addToHistory); })) {
      return;
    }
  } catch (e) {}

  // Content protection: while a lesson is open, screen recorders/screenshots
  // capture a black window (Windows/macOS). Off on every other page.
  try {
    if (window.electron && typeof window.electron.setLessonProtect === 'function') {
      window.electron.setLessonProtect(page === 'video');
    }
  } catch (e) {}

  // Existing navigate logic (will be called from both navigate() and goBack())
  authPages.forEach(p => {
    const el = document.getElementById('page-' + p);
    if (el) el.style.display = 'none';
  });

  const app = document.getElementById('app');

  if (authPages.includes(page)) {
    app.style.display = 'none';
    const el = document.getElementById('page-' + page);
    if (el) el.style.display = 'flex';
    return;
  }

  app.style.display = 'flex';

  appPages.forEach(p => {
    const el = document.getElementById('page-' + p);
    if (el) el.classList.remove('active');
  });

  const target = document.getElementById('page-' + page);
  if (target) target.classList.add('active');

  // Live Class PiP triggers (Step 4): leaving the live room while a class runs
  // → pop out into the floating mini-window; returning → close it + show the
  // room inline. Guarded (typeof) so this is a no-op when PiP isn't present and
  // never interferes with any other page.
  //
  // CRITICAL (in-app navigate): a running live class must NOT be destroyed when
  // the user moves to another in-app page. A normal page switch sets the
  // live-room page to display:none, which tears down the Chime media session
  // (→ forced rejoin) and also kills the PiP video source. So while a class is
  // live and we leave the room, we keep #page-live-room ALIVE BUT OFF-SCREEN
  // (rendered, session intact) via the `lr-page-alive` class instead of hiding
  // it. Returning to the room removes that class so it shows normally again.
  var _liveRoomEl = document.getElementById('page-live-room');
  var _classIsLive = (typeof _lrConnected !== 'undefined' && _lrConnected);

  if (page === 'live-room') {
    // Back INSIDE the room → show it inline, close the PiP (room is on screen).
    // Also SUPPRESS the blur auto-PiP (P3): while the user is on the room page,
    // a function's dialog/picker briefly blurs the window — we must not pop the
    // mini-window then (the room is already on screen).
    if (_liveRoomEl) _liveRoomEl.classList.remove('lr-page-alive');
    if (typeof lrPipSetSuppressed === 'function') { try { lrPipSetSuppressed(true); } catch (e) {} }
    if (typeof lrPipClose === 'function') { try { lrPipClose(); } catch (e) {} }
  } else if (_classIsLive) {
    // On ANY other in-app page while a class is live, keep the room alive
    // off-screen AND keep the PiP open — decided by the DESTINATION page (not
    // just "leaving the room"), so the PiP persists as the user moves page →
    // page, and they can jump back to the class from anywhere (P2). lrPipOpen
    // is idempotent, so calling it on every page is safe (no second window).
    // Also CLEAR the suppress flag so the normal blur auto-PiP works again (P3).
    if (_liveRoomEl) _liveRoomEl.classList.add('lr-page-alive'); // keep session + video alive
    if (typeof lrPipSetSuppressed === 'function') { try { lrPipSetSuppressed(false); } catch (e) {} }
    if (typeof lrPipOpen === 'function') { try { lrPipOpen(); } catch (e) {} }
  } else {
    // Not the room, and no class live → ensure suppress is cleared (so a future
    // non-room context never gets stuck suppressed). Harmless no-op otherwise.
    if (typeof lrPipSetSuppressed === 'function') { try { lrPipSetSuppressed(false); } catch (e) {} }
  }

  // Reset the shared scroll container to the top on every page switch so pages
  // (My Report, Help & Support, Rate Us, Student Progress, etc.) always open at the top.
  var _pageScroll = document.querySelector('.main-content');
  if (_pageScroll) _pageScroll.scrollTop = 0;

  if (page === 'downloads') renderDownloads();
  if (page === 'offline-downloads') renderOfflineDownloads();
  if (page === 'live' && typeof initLivePage === 'function') initLivePage();
  if (page === 'parent-report') loadParentReport();
  if (page === 'help') loadHelpPage();
  if (page === 'weekly' && typeof loadWeeklyPage === 'function') loadWeeklyPage();
  if (page === 'sparks' && typeof loadSparksPage === 'function') loadSparksPage();
  if (page === 'certificates' && typeof loadCertificatesPage === 'function') loadCertificatesPage();
  if (page === 'ai' && typeof aiInitPage === 'function') aiInitPage();
  if (page === 'dashboard' && typeof ckLoadWeeklyTile === 'function') ckLoadWeeklyTile();
  if (page === 'referral') loadReferralPage();
  if (page === 'orders') loadOrdersPage();
  if (page === 'mall') loadMallPage();
  if (page === 'rate-us') loadRateUsPage();
  if (page === 'about' && typeof loadAboutPage === 'function') loadAboutPage();
  if (page === 'student-progress') loadStudentProgress();
  if (page === 'coding' && typeof codingPgInit === 'function') {
    // Ensure page-coding is inside main-content (fixes placement issue)
    var pgEl = document.getElementById('page-coding');
    var mc = document.querySelector('.main-content');
    if (pgEl && mc && pgEl.parentElement !== mc) {
      mc.appendChild(pgEl);
    }
    codingPgInit();
    if (mc) mc.scrollTop = 0;
  }

  // Refresh dashboard data when navigating to profile
  if (page === 'profile' || page === 'dashboard') {
    const t = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token');
    if (t) StudentAPI.getDashboard().then(data => _applyDashboardData(data, false)).catch(() => {});
    // Preload profile sub-pages data in background
    if (page === 'profile' && t) {
      // Repaint XP hero from stored XP state (persists across reloads)
      if (typeof renderProfileXP === 'function') renderProfileXP();
      loadOrdersPage();
      loadMallPage();
      loadRateUsPage();
      loadParentReport();
      loadReferralPage();
      loadHelpPage();
      loadStudentProgress();
    }
    // Fetch weekly streak count once on dashboard load
    if (page === 'dashboard' && t) {
      loadWeeklyStreakCount();
    }
  }

  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const navId = sidebarMap[page];
  if (navId) {
    const navEl = document.getElementById(navId);
    if (navEl) navEl.classList.add('active');
  }

  // Add to navigation history if requested
  if (addToHistory) {
    // Remove forward history (user took new path)
    navigationHistory.splice(currentPageIndex + 1);
    
    // Capture current context before navigating
    const context = getCurrentPageContext();
    context.page = page; // Update to new page
    
    // Add to history
    navigationHistory.push(context);
    currentPageIndex = navigationHistory.length - 1;
    
    // Limit history size for memory efficiency
    if (navigationHistory.length > MAX_HISTORY) {
      navigationHistory.shift();
      currentPageIndex--;
    }
    
    // Update back button visibility
    updateBackButtonVisibility();
  }
}

function navigate(page) {
  // Public API - always adds to history
  _navigateInternal(page, true);
}
