/**
 * CodingKida Desktop — Light / Dark theme (same as the mobile app and the website classroom).
 *
 *  - Dark "Purple night" is the default (bg #17142B, cards #221D3D); Light is soft lavender.
 *  - The choice is saved in localStorage "ck_theme" and switched with the round top-bar button.
 *  - <html> gets ck-light or ck-dark. The app's stylesheets are written for the old dark
 *    look, so at start-up this file reads them once and adds an override sheet with the
 *    colours swapped (white text → ink, dark panels → white cards, …). Inline style="…"
 *    colours set by the page scripts are swapped the same way as they appear.
 *  - Left as they are: the code editor (it has its own light/dark switch), the video player
 *    and the live class room — dark on purpose, same as the mobile app.
 *  - styles/dashboard-bright.css holds the hand-made light design (light sidebar, top bar,
 *    dashboard); it only applies in light mode.
 */
(function () {
  var KEY = 'ck_theme';
  var root = document.documentElement;

  function savedMode() {
    // Dark ("purple night") until the student picks Light with the top-bar button.
    try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'; } catch (e) { return 'dark'; }
  }
  var mode = savedMode();
  root.classList.add(mode === 'dark' ? 'ck-dark' : 'ck-light');

  // Areas that keep their own colours.
  var SKIP_SEL = '#page-coding, #page-live-room, .vp-player, #video-player-container, #vp-controls, .coding-playground, .vp-video-wrap, .welcome-banner, [data-ck-keep]';
  var SKIP_SELECTOR_RE = /page-coding|page-live-room|coding-|\bce-|data-ce-theme|vp-player|vp-controls|vp-progress|vp-quality|video-player|#vp-loading|lr-|live-room|ck-quiz-done|ck-codo-report|monaco|welcome-banner|vp-video-wrap|ck-theme-toggle|ck-pill-tab/;
  var SKIP_SHEETS = /coding-editor\.css|coding-playground\.css|dashboard-bright\.css|font-awesome|fonts\.googleapis/;

  // ── colour helpers ───────────────────────────────────────────────────────
  function parse(c) {
    var m;
    if ((m = /^#([0-9a-f]{3,8})$/i.exec(c))) {
      var h = m[1];
      if (h.length <= 4) h = h.split('').map(function (x) { return x + x; }).join('');
      return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
    }
    if ((m = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(c))) {
      var a = m[4] === undefined ? 1 : (m[4].slice(-1) === '%' ? parseFloat(m[4]) / 100 : parseFloat(m[4]));
      return { r: +m[1], g: +m[2], b: +m[3], a: a };
    }
    if (c === 'white') return { r: 255, g: 255, b: 255, a: 1 };
    if (c === 'black') return { r: 0, g: 0, b: 0, a: 1 };
    return null;
  }
  function hsl(o) {
    var r = o.r / 255, g = o.g / 255, b = o.b / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min; s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60;
    }
    return { h: h, s: s, l: l };
  }
  function fromHsl(h, s, l, a) {
    var k = function (n) { return (n + h / 30) % 12; }, q = s * Math.min(l, 1 - l);
    var f = function (n) { return Math.round(255 * (l - q * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))); };
    return rgba(f(0), f(8), f(4), a);
  }
  function rgba(r, g, b, a) {
    a = a === undefined ? 1 : Math.round(a * 1000) / 1000;
    return a >= 1 ? 'rgb(' + r + ', ' + g + ', ' + b + ')' : 'rgba(' + r + ', ' + g + ', ' + b + ', ' + a + ')';
  }
  var INK = [30, 34, 51];
  function isWhiteish(o) { return o.r > 225 && o.g > 225 && o.b > 225; }
  function isBlackish(o) { return o.r < 30 && o.g < 30 && o.b < 30; }

  // role: 'bg' | 'fg' | 'line' | 'shadow'
  function mapLight(o, role, solidBehind) {
    var c = hsl(o);
    if (role === 'fg') {
      if (solidBehind) return null;
      if (isWhiteish(o)) return rgba(INK[0], INK[1], INK[2], o.a);
      if (c.l <= 0.55) return null;
      if (c.s < 0.2) return c.l > 0.8 ? rgba(INK[0], INK[1], INK[2], o.a) : rgba(92, 102, 128, o.a);
      return fromHsl(c.h, Math.min(c.s, 0.85), c.h > 35 && c.h < 70 ? 0.33 : 0.38, o.a);
    }
    if (role === 'bg') {
      if (isWhiteish(o) && o.a < 1) return o.a <= 0.07 ? 'rgb(255, 255, 255)' : rgba(INK[0], INK[1], INK[2], Math.min(0.12, o.a * 0.6));
      // pure black see-through = a backdrop / video shade: keep when strong; navy panels go light below
      if (o.r < 12 && o.g < 12 && o.b < 12 && o.a < 1) return o.a < 0.55 ? rgba(INK[0], INK[1], INK[2], 0.05) : null;
      if (c.l < 0.095) return rgba(244, 241, 254, o.a); // page-level dark → soft lavender (#F4F1FE)
      if (c.l < 0.26) return (c.h > 240 && c.h < 300 && c.s > 0.35) ? rgba(248, 246, 254, o.a) : rgba(255, 255, 255, o.a);
      return null;
    }
    if (role === 'line') {
      if (isWhiteish(o) && o.a < 1) return rgba(INK[0], INK[1], INK[2], Math.max(0.1, Math.min(0.18, o.a * 1.2)));
      if (c.l < 0.3 && o.a > 0.2) return rgba(228, 230, 239, o.a);
      return null;
    }
    if (role === 'shadow') {
      if (isBlackish(o)) return rgba(16, 24, 40, Math.min(0.12, o.a * 0.3));
      return null;
    }
    return null;
  }
  function mapDark(o, role) {
    var c = hsl(o);
    if ((role === 'bg') && !(o.r < 12 && o.g < 12 && o.b < 12) && c.l < 0.25 && o.a > 0.3) return fromHsl(250, 0.36, Math.min(0.26, 0.09 + c.l * 0.65), o.a);
    if (role === 'line' && c.l < 0.25 && o.a > 0.3 && !(o.r < 12 && o.g < 12 && o.b < 12)) return rgba(58, 50, 102, o.a);
    return null;
  }

  function roleOf(prop) {
    if (/^(color|-webkit-text-fill-color|caret-color|fill|stroke|text-decoration-color|column-rule-color)$/.test(prop)) return 'fg';
    if (/^background/.test(prop)) return 'bg';
    if (/^(border|outline)/.test(prop)) return 'line';
    if (/shadow/.test(prop)) return 'shadow';
    return null;
  }
  var COLOR_RE = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|\bwhite\b|\bblack\b/gi;
  function solidColour(v) {
    // A colourful, mostly opaque fill (button, badge): keeps white text in light mode.
    var found = false;
    (v || '').replace(COLOR_RE, function (c) {
      var o = parse(c.toLowerCase()); if (!o || o.a < 0.85) return c;
      var h = hsl(o); if (h.s > 0.35 && h.l > 0.25 && h.l < 0.72) found = true; return c;
    });
    return found;
  }
  function mapValue(value, prop, m, solidBehind) {
    var role = roleOf(prop);
    if (!role || !value || value.indexOf('var(') !== -1 || value === 'transparent') return null;
    var changed = false;
    var out = value.replace(COLOR_RE, function (c) {
      var o = parse(c.toLowerCase()); if (!o) return c;
      var n = m === 'light' ? mapLight(o, role, solidBehind) : mapDark(o, role);
      if (n) { changed = true; return n; }
      return c;
    });
    // A dark gradient that was only partly lightened: lighten its other deep stops too,
    // so a panel does not end up half dark purple, half white.
    if (changed && m === 'light' && role === 'bg' && /gradient/.test(value)) {
      out = out.replace(COLOR_RE, function (c) {
        var o = parse(c.toLowerCase()); if (!o || o.a < 0.3) return c;
        var h = hsl(o); if (h.l >= 0.36) return c;
        return h.s > 0.3 ? rgba(237, 233, 254, o.a) : rgba(255, 255, 255, o.a);
      });
    }
    return changed ? out : null;
  }

  // ── stylesheet overrides ─────────────────────────────────────────────────
  function prefixSelector(sel, cls) {
    return sel.split(',').map(function (p) {
      p = p.trim();
      if (p === ':root' || p === 'html') return 'html.' + cls;
      if (/^html\b/.test(p)) return p.replace(/^html/, 'html.' + cls);
      if (/^:root\b/.test(p)) return p.replace(/^:root/, 'html.' + cls);
      return 'html.' + cls + ' ' + p;
    }).join(', ');
  }
  // Text between 7px and 11.5px (px or rem) is raised to 12px. Smaller is decoration, so it is left alone.
  function tinyFont(v) {
    var m = /^([\d.]+)(px|rem)$/.exec((v || '').trim()); if (!m) return false;
    var px = +m[1] * (m[2] === 'rem' ? 16 : 1);
    return px >= 7 && px < 11.5;
  }
  // Every colour declaration is copied with the same html.ck-<mode> prefix, changed or not,
  // so the rules keep their order of priority (an unchanged ".tab.active" still beats a
  // changed ".tab"). Kept areas (code editor, video, live room) are copied unchanged.
  function ruleCss(rule, m, cls, keep) {
    var st = rule.style, decls = [], changed = false;
    var bg = st.getPropertyValue('background-color') + ' ' + st.getPropertyValue('background-image');
    var solid = m === 'light' && solidColour(bg);
    for (var i = 0; i < st.length; i++) {
      var p = st[i];
      if (p.indexOf('--') === 0 || !roleOf(p)) continue;
      var v = st.getPropertyValue(p);
      if (!v) continue;
      var n = keep ? null : mapValue(v, p, m, solid);
      if (n) changed = true;
      decls.push(p + ':' + (n || v) + (st.getPropertyPriority(p) ? ' !important' : ''));
    }
    // Readability floor (market standard: no text under 12px), both modes.
    if (!keep && tinyFont(st.getPropertyValue('font-size'))) decls.push('font-size:12px' + (st.getPropertyPriority('font-size') ? ' !important' : ''));
    if (!decls.length) return '';
    return { css: prefixSelector(rule.selectorText, cls) + '{' + decls.join(';') + '}', changed: changed };
  }
  function walk(rules, m, cls, out, keepSheet) {
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (r.type === 1) {
        if (!r.selectorText || /ck-(light|dark)/.test(r.selectorText)) continue;
        var keep = keepSheet || SKIP_SELECTOR_RE.test(r.selectorText);
        var res = ruleCss(r, m, cls, keep); if (res) out.push(res.css);
      } else if (r.type === 4 && r.cssRules) {
        var inner = []; walk(r.cssRules, m, cls, inner, keepSheet);
        if (inner.length) out.push('@media ' + r.conditionText + '{' + inner.join('\n') + '}');
      }
    }
  }
  var BASE = {
    light: [
      'html.ck-light{color-scheme:light}',
      // "Soft lavender" light: lavender page, white cards that float (lavender edge + soft purple shadow).
      'html.ck-light, html.ck-light .app{--dark:#F4F1FE;--dark2:#FFFFFF;--card-bg:#FFFFFF;--text:#1E2233;--muted:#5C6680;--border:#E6DEFB}',
      'html.ck-light body{background:#F4F1FE;color:#1E2233}',
      'html.ck-light .page :is(.card, .pr-card, .pl-ph, .pr-kpi, .stat-card, .course-card, .sp-course-card, .ck-pill-tabs):not(#ck_){border-color:#E6DEFB !important;box-shadow:0 8px 24px -12px rgba(91,33,182,0.18), 0 1px 2px rgba(91,33,182,0.04) !important}',
      'html.ck-light ::-webkit-scrollbar-thumb{background-color:#D4D0E8}',
      'html.ck-light .ck-on-dark:not(#ck_):not(#ck_){color:#FFFFFF !important}',
    ],
    dark: [
      'html.ck-dark{color-scheme:dark}',
      'html.ck-dark, html.ck-dark .app{--dark:#17142B;--dark2:#221D3D;--card-bg:#221D3D;--text:#F1EEFB;--muted:#B7B0D4;--border:rgba(255,255,255,0.09)}',
      'html.ck-dark body{background:#17142B}',
    ],
  };
  var built = {};
  // Override CSS for one mode, or null if the app's own sheets cannot be read.
  function cssFor(m) {
    var cls = 'ck-' + m, out = BASE[m].slice();
    for (var i = 0; i < document.styleSheets.length; i++) {
      var sh = document.styleSheets[i];
      if (sh.ownerNode && /^ck-theme/.test(sh.ownerNode.id || '')) continue;
      if (sh.href && /dashboard-bright\.css|theme-modes\.css|font-awesome|fonts\.googleapis/.test(sh.href)) continue;
      var rules;
      try { rules = sh.cssRules; } catch (e) {
        if (sh.href && /^https?:\/\/(cdn|fonts)/.test(sh.href)) continue; // other sites' sheets
        return null;                                                       // own sheet blocked
      }
      if (rules) walk(rules, m, cls, out, !!(sh.href && SKIP_SHEETS.test(sh.href)));
    }
    return out.join('\n');
  }
  window.__ckThemeCss = cssFor; // used by the generator of styles/theme-modes.css
  function buildSheet(m) {
    if (built[m] || built.static) return;
    var text = cssFor(m);
    if (text === null) {
      // Fallback: the same overrides, generated ahead of time for both modes.
      var link = document.createElement('link');
      link.rel = 'stylesheet'; link.href = 'styles/theme-modes.css'; link.id = 'ck-theme-static';
      document.head.appendChild(link);
      built.static = true;
      return;
    }
    var el = document.createElement('style');
    el.id = 'ck-theme-sheet-' + m;
    el.textContent = text;
    document.head.appendChild(el);
    built[m] = true;
  }

  // ── inline style="…" colours ─────────────────────────────────────────────
  var orig = new WeakMap();   // element → { prop: [value, priority] }
  var mine = new WeakMap();   // element → style text we wrote
  function fixEl(el) {
    if (!el.getAttribute) return;
    var css = el.getAttribute('style');
    if (!css || mine.get(el) === css) return;
    if (el.closest && kept(el)) return;
    var st = el.style, rec = orig.get(el) || {}, keepWrote = orig.has(el);
    var bg = st.getPropertyValue('background-color') + ' ' + st.getPropertyValue('background-image');
    var solid = mode === 'light' && solidColour(bg);
    var touched = false;
    for (var i = 0; i < st.length; i++) {
      var p = st[i]; if (p.indexOf('--') === 0 || !roleOf(p)) continue;
      var v = st.getPropertyValue(p);
      var r = rec[p];
      if (keepWrote && r && r[2] === v) v = r[0];            // still our value: start from the original
      else rec[p] = [v, st.getPropertyPriority(p)];           // new original from the page script
      var n = mapValue(v, p, mode, solid);
      rec[p][2] = n || v;
      if (n && n !== st.getPropertyValue(p)) { st.setProperty(p, n, rec[p][1]); touched = true; }
    }
    // Readability floor for inline sizes too (0.62rem / 10px labels → 12px). Same in both modes.
    if (tinyFont(st.getPropertyValue('font-size'))) { st.setProperty('font-size', '12px', st.getPropertyPriority('font-size')); touched = true; }
    orig.set(el, rec);
    mine.set(el, el.getAttribute('style'));
    return touched;
  }
  function restoreEl(el) {
    var rec = orig.get(el); if (!rec) return;
    for (var p in rec) if (rec[p][2] === el.style.getPropertyValue(p)) el.style.setProperty(p, rec[p][0], rec[p][1]);
    orig.delete(el); mine.delete(el);
  }
  function fixTree(node) {
    if (node.nodeType !== 1) return;
    if (node.hasAttribute('style')) fixEl(node);
    var list = node.querySelectorAll('[style]');
    for (var i = 0; i < list.length; i++) fixEl(list[i]);
  }
  // The page's Back button follows the theme even inside a kept area.
  function kept(el) { return !!el.closest(SKIP_SEL) && !el.closest('.universal-back-btn'); }

  // ── light mode: text that ends up dark on a dark / colourful fill goes back to white ──
  // (white text on a purple button or a picture banner, where the fill is set by another rule)
  function lumOf(s) {
    var m = s && s.match(/[\d.]+/g); if (!m || m.length < 3) return null;
    if (m.length > 3 && +m[3] < 0.5) return null;
    return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
  }
  function fillLum(cs) {
    var img = cs.backgroundImage;
    if (img && img !== 'none') {
      if (/url\(/.test(img)) return 0.2;
      var stops = img.match(/rgba?\([^)]*\)/g) || [], sum = 0, n = 0;
      for (var i = 0; i < stops.length; i++) { var l = lumOf(stops[i]); if (l !== null) { sum += l; n++; } }
      if (n) return sum / n;
    }
    return lumOf(cs.backgroundColor);
  }
  var bgCache = null;
  function behindLum(el) {
    var a = el, chain = [];
    while (a && a.nodeType === 1 && a !== document.body) {
      if (bgCache.has(a)) { var v = bgCache.get(a); chain.forEach(function (c) { bgCache.set(c, v); }); return v; }
      chain.push(a);
      var l = fillLum(getComputedStyle(a));
      if (l !== null) { chain.forEach(function (c) { bgCache.set(c, l); }); return l; }
      a = a.parentElement;
    }
    chain.forEach(function (c) { bgCache.set(c, 1); });
    return 1;
  }
  var CONTRAST_SCOPE = '.page.active, #app-topbar, .sidebar, .modal, [class*="modal"], [id*="modal"], [id*="popup"]';
  function contrastPass() {
    if (mode !== 'light') return;
    bgCache = new Map();
    var scopes = document.querySelectorAll(CONTRAST_SCOPE);
    for (var s = 0; s < scopes.length; s++) {
      var sc = scopes[s];
      if (!sc.getClientRects().length) continue;
      var list = sc.querySelectorAll('*');
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        if (kept(e)) continue;
        var t = e.tagName;
        if (t === 'svg' || t === 'IMG' || t === 'VIDEO' || t === 'CANVAS' || t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') continue;
        var has = t === 'I' || t === 'BUTTON';
        for (var k = 0; !has && k < e.childNodes.length; k++) { var nd = e.childNodes[k]; if (nd.nodeType === 3 && nd.nodeValue.trim()) has = true; }
        if (!has) continue;
        var on = e.classList.contains('ck-on-dark');
        var bl = behindLum(e);
        if (on) { if (bl >= 0.55) e.classList.remove('ck-on-dark'); continue; }
        if (bl >= 0.5) continue;
        var tl = lumOf(getComputedStyle(e).color);
        if (tl !== null && tl < 0.35) e.classList.add('ck-on-dark');
      }
    }
    bgCache = null;
  }
  var cpTimer = 0;
  function queueContrast() {
    if (mode !== 'light' || cpTimer) return;
    cpTimer = setTimeout(function () { cpTimer = 0; try { contrastPass(); } catch (e) {} }, 250);
  }
  function clearContrast() {
    var l = document.querySelectorAll('.ck-on-dark');
    for (var i = 0; i < l.length; i++) l[i].classList.remove('ck-on-dark');
  }

  var observer = new MutationObserver(function (muts) {
    for (var i = 0; i < muts.length; i++) {
      var mu = muts[i];
      if (mu.type === 'attributes') { if (mu.attributeName === 'style') fixEl(mu.target); }
      else for (var j = 0; j < mu.addedNodes.length; j++) fixTree(mu.addedNodes[j]);
    }
    queueContrast();
  });

  function start() {
    try {
      buildSheet(mode);
      fixTree(document.body);
      observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class'] });
      queueContrast();
    } catch (e) { console.warn('[theme]', e); }
  }

  /** Switch Light / Dark (from My Profile). */
  window.ckSetTheme = function (m) {
    m = m === 'dark' ? 'dark' : 'light';
    if (m === mode) return;
    try { localStorage.setItem(KEY, m); } catch (e) {}
    observer.disconnect();
    var list = document.querySelectorAll('[style]');
    for (var i = 0; i < list.length; i++) restoreEl(list[i]);
    if (m !== 'light') clearContrast();
    mode = m;
    root.classList.remove('ck-light', 'ck-dark');
    root.classList.add('ck-' + m);
    start();
    try { window.dispatchEvent(new CustomEvent('ck-theme', { detail: m })); } catch (e) {}
  };
  window.ckGetTheme = function () { return mode; };

  // Profile → Theme pills
  function syncPills() {
    var pills = document.querySelectorAll('[data-theme-pick]');
    for (var i = 0; i < pills.length; i++) {
      var on = pills[i].getAttribute('data-theme-pick') === mode;
      pills[i].classList.toggle('active', on);
      pills[i].setAttribute('aria-checked', on ? 'true' : 'false');
    }
    // Top-bar round button: moon in light (tap → dark), sun in dark (tap → light); the icon flips over.
    var t = document.getElementById('ck-theme-toggle');
    if (t) {
      var label = mode === 'light' ? 'Switch to Dark mode' : 'Switch to Light mode';
      t.title = label; t.setAttribute('aria-label', label);
      t.innerHTML = '<i class="fas ' + (mode === 'light' ? 'fa-moon' : 'fa-sun') + ' ck-flip"></i>';
    }
  }
  window.ckPickTheme = function (m) { window.ckSetTheme(m); syncPills(); };
  window.ckToggleTheme = function () { window.ckPickTheme(mode === 'light' ? 'dark' : 'light'); };

  function boot() { start(); syncPills(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
