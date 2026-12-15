/**
 * CodingKida Desktop — Chat report / hide / rules notice
 *
 * Shared by the two group chats: the lesson chat (lesson-chat.js, kind "lesson") and the live-class
 * chat (live-room-chat.js, kind "live"). Same behaviour and same API as the mobile app and website:
 *   POST /api/chat/report            { kind, messageId, reasonCode, note? }
 *   GET / POST / DELETE /api/chat/blocks
 *
 * "Hide user" only changes what THIS student sees. The server decides who can be reported or hidden.
 * Messages are drawn by the chat files; this file only adds data-ckm-* attributes' behaviour:
 *   data-ckm-sender / data-ckm-mid on a message row  → ckmApplyVisibility() hides/shows it.
 *
 * Reuses globals: BASE_URL (api.js), _chatToken (lesson-chat.js, read at call time).
 * All text from the server is put in the page with textContent, never innerHTML.
 */

// Same reasons as the server's REPORT_REASONS (app/lib/chat-report-rules.ts). The server decides the
// severity from the code, so only code + label are needed here.
var CKM_REASONS = [
  { code: 'sexual', label: 'Sexual or inappropriate content' },
  { code: 'personal_info', label: 'Asking for personal details or to meet' },
  { code: 'threat', label: 'Threat, violence or self-harm' },
  { code: 'bullying', label: 'Bullying or harassment' },
  { code: 'abusive', label: 'Abusive, hateful or bad language' },
  { code: 'spam', label: 'Spam or advertising' },
  { code: 'off_topic', label: 'Off-topic or wrong answers' },
  { code: 'other', label: 'Other' },
];
var CKM_NOTE_MAX = 300;
var CKM_RULES_KEY = 'ck_chat_rules_v1';

var _ckmBlocks = [];        // [{ userId, name }] the student chose to hide
var _ckmBlocksToken = null; // login the list belongs to (a new login reloads it)
var _ckmReported = {};      // messageId → true (reporter no longer sees it)

function _ckmEl(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

async function _ckmFetch(method, path, body) {
  var token = _chatToken();
  if (!token) throw new Error('Please log in again.');
  var res = await fetch(BASE_URL + path, {
    method: method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: body ? JSON.stringify(body) : undefined,
  });
  var data = await res.json().catch(function () { return {}; });
  if (!res.ok || data.success === false) throw new Error(data.message || 'Something went wrong. Please try again.');
  return data;
}

// ── Visibility ───────────────────────────────────────────────────────────────

function _ckmIsHidden(el) {
  var sender = el.getAttribute('data-ckm-sender');
  var mid = el.getAttribute('data-ckm-mid');
  if (mid && _ckmReported[mid]) return true;
  return !!sender && _ckmBlocks.some(function (b) { return b.userId === sender; });
}

// Show or hide one message row (a new row, right after it is drawn).
function ckmApplyOne(el) {
  if (_ckmIsHidden(el)) el.setAttribute('data-ckm-hidden', '1');
  else el.removeAttribute('data-ckm-hidden');
}

// Re-check every message row on screen (after a report, hide, show or when the list has loaded).
function ckmApplyVisibility() {
  var rows = document.querySelectorAll('[data-ckm-sender]');
  for (var i = 0; i < rows.length; i++) ckmApplyOne(rows[i]);
  var links = document.querySelectorAll('.ckm-hidden-link');
  for (var j = 0; j < links.length; j++) {
    links[j].style.display = _ckmBlocks.length ? '' : 'none';
    links[j].textContent = 'Hidden users (' + _ckmBlocks.length + ')';
  }
}

// Load the hidden-users list for the current login. If it can't be loaded nothing is hidden.
async function ckmLoadBlocks() {
  var token = _chatToken();
  if (!token || _ckmBlocksToken === token) return;
  try {
    var data = await _ckmFetch('GET', '/api/chat/blocks');
    _ckmBlocks = Array.isArray(data.blocks) ? data.blocks : [];
    _ckmBlocksToken = token;
    ckmApplyVisibility();
  } catch (e) { /* the chat keeps working without the list */ }
}

// ── Modals ───────────────────────────────────────────────────────────────────

function _ckmCloseModal() {
  var o = document.getElementById('ckm-overlay');
  if (o) o.remove();
}

function _ckmOpenModal() {
  _ckmCloseModal();
  var overlay = _ckmEl('div', 'ckm-overlay');
  overlay.id = 'ckm-overlay';
  var sheet = _ckmEl('div', 'ckm-sheet');
  overlay.appendChild(sheet);
  overlay.addEventListener('click', function (ev) { if (ev.target === overlay) _ckmCloseModal(); });
  document.body.appendChild(overlay);
  return sheet;
}

function _ckmBtn(label, cls, onclick) {
  var b = _ckmEl('button', cls, label);
  b.type = 'button';
  b.onclick = onclick;
  return b;
}

// The ⋮ button that goes on another person's message.
function ckmMenuButton(kind, m, canHide) {
  var b = _ckmBtn('⋮', 'ckm-trigger', function (ev) { ev.stopPropagation(); ckmOpenMenu(kind, m, canHide); });
  b.title = 'Message options';
  b.setAttribute('aria-label', 'Message options');
  return b;
}

// Menu → reasons → done. `m` needs id, senderId, senderName.
function ckmOpenMenu(kind, m, canHide) {
  var sheet = _ckmOpenModal();
  var name = m.senderName || 'User';

  function done(message) {
    sheet.textContent = '';
    sheet.appendChild(_ckmEl('p', 'ckm-text', message));
    sheet.appendChild(_ckmBtn('Close', 'ckm-primary', _ckmCloseModal));
  }

  function showMenu() {
    sheet.textContent = '';
    sheet.appendChild(_ckmEl('p', 'ckm-title', 'Message from ' + name));
    sheet.appendChild(_ckmBtn('🚩  Report this message', 'ckm-row', showReasons));
    var err = _ckmEl('p', 'ckm-err');
    if (canHide) {
      sheet.appendChild(_ckmBtn('🙈  Hide ' + name + '\u2019s messages', 'ckm-row', function () {
        if (!confirm('Hide ' + name + '\u2019s messages?\n\nYou won\u2019t see their messages in chats. They are not told, and you can show them again from "Hidden users".')) return;
        _ckmFetch('POST', '/api/chat/blocks', { userId: m.senderId }).then(function () {
          if (!_ckmBlocks.some(function (b) { return b.userId === m.senderId; })) _ckmBlocks.push({ userId: m.senderId, name: name });
          ckmApplyVisibility();
          _ckmCloseModal();
        }).catch(function (e) { err.textContent = e.message; });
      }));
    }
    sheet.appendChild(err);
    sheet.appendChild(_ckmBtn('Cancel', 'ckm-cancel', _ckmCloseModal));
  }

  function showReasons() {
    sheet.textContent = '';
    sheet.appendChild(_ckmEl('p', 'ckm-title', 'Why are you reporting this?'));
    var reason = null;
    var list = _ckmEl('div', 'ckm-reasons');
    var note = _ckmEl('textarea', 'ckm-note');
    note.maxLength = CKM_NOTE_MAX;
    note.placeholder = 'Write what is wrong with this message';
    note.style.display = 'none';
    var send = _ckmBtn('Send report', 'ckm-primary', null);
    send.disabled = true;
    var err = _ckmEl('p', 'ckm-err');

    CKM_REASONS.forEach(function (r) {
      var label = _ckmEl('label', 'ckm-reason');
      var radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'ckm-reason';
      radio.onchange = function () {
        reason = r.code;
        note.style.display = r.code === 'other' ? '' : 'none';
        send.disabled = false;
      };
      label.appendChild(radio);
      label.appendChild(document.createTextNode(' ' + r.label));
      list.appendChild(label);
    });
    sheet.appendChild(list);
    sheet.appendChild(note);
    sheet.appendChild(_ckmEl('p', 'ckm-hint', 'Our team reviews every report within 24 hours. The other student is not told who reported.'));
    sheet.appendChild(err);

    send.onclick = function () {
      if (!reason) return;
      if (reason === 'other' && !note.value.trim()) { err.textContent = 'Please write a few words about what is wrong with this message.'; return; }
      send.disabled = true;
      err.textContent = '';
      var body = { kind: kind, messageId: m.id, reasonCode: reason };
      if (reason === 'other') body.note = note.value.trim();
      _ckmFetch('POST', '/api/chat/report', body).then(function (data) {
        _ckmReported[m.id] = true;
        ckmApplyVisibility();
        done(data.message || 'Thank you. Our team will look at this message within 24 hours.');
      }).catch(function (e) { err.textContent = e.message; send.disabled = false; });
    };
    sheet.appendChild(send);
    sheet.appendChild(_ckmBtn('Back', 'ckm-cancel', showMenu));
  }

  showMenu();
}

// "Hidden users (n)": lets the student show someone's messages again.
function ckmOpenHiddenUsers() {
  var sheet = _ckmOpenModal();
  var err = _ckmEl('p', 'ckm-err');

  function draw() {
    sheet.textContent = '';
    sheet.appendChild(_ckmEl('p', 'ckm-title', 'Hidden users'));
    if (!_ckmBlocks.length) sheet.appendChild(_ckmEl('p', 'ckm-text', 'You have not hidden anyone.'));
    _ckmBlocks.forEach(function (b) {
      var row = _ckmEl('div', 'ckm-hidden-row');
      row.appendChild(_ckmEl('span', null, b.name || 'Student'));
      row.appendChild(_ckmBtn('Show', 'ckm-show', function () {
        _ckmFetch('DELETE', '/api/chat/blocks', { userId: b.userId }).then(function () {
          _ckmBlocks = _ckmBlocks.filter(function (x) { return x.userId !== b.userId; });
          ckmApplyVisibility();
          draw();
        }).catch(function (e) { err.textContent = e.message; });
      }));
      sheet.appendChild(row);
    });
    sheet.appendChild(err);
    sheet.appendChild(_ckmBtn('Close', 'ckm-cancel', _ckmCloseModal));
  }
  draw();
}

// ── One-time rules notice ────────────────────────────────────────────────────

// Fill the element `containerId` with the rules card, unless this device already saw it.
function ckmShowRules(containerId) {
  var box = document.getElementById(containerId);
  if (!box) return;
  box.textContent = '';
  var seen = false;
  try { seen = !!localStorage.getItem(CKM_RULES_KEY); } catch (e) {}
  if (seen) return;

  var card = _ckmEl('div', 'ckm-notice');
  card.appendChild(_ckmEl('div', 'ckm-notice-title', 'Chat rules'));
  var ul = document.createElement('ul');
  [
    'Be kind and respectful to everyone.',
    'Never share your phone number, address or social media.',
    'See a message that is not okay? Click the \u22EE next to it and report it. Our team reviews reports within 24 hours.',
  ].forEach(function (t) { ul.appendChild(_ckmEl('li', null, t)); });
  card.appendChild(ul);
  card.appendChild(_ckmBtn('Got it', 'ckm-notice-btn', function () {
    try { localStorage.setItem(CKM_RULES_KEY, '1'); } catch (e) {}
    box.textContent = '';
  }));
  box.appendChild(card);
}
