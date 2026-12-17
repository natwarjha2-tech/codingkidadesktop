/**
 * CodingKida Desktop — Model D "game sticker" activity card.
 *
 * The ONE look for everything a student earned or did (coins popup, Code Arena
 * scoreboard, achievements, My Report, CK Mall). Same design and colours as the
 * mobile app (src/components/common/ActivityCard.tsx) and the website
 * (components/my/ActivityCard.tsx). The card data comes from the server
 * (`card` field, built by app/lib/activity-card.ts on the backend).
 *
 * Every text value is escaped with sanitize() (app/utils.js).
 */

/** Achievements incl. coding medals (same request as mobile and web). Also the cache key. */
var CK_ACHIEVEMENTS_URL = '/api/achievements?include=coding';

var CK_ACTIVITY_KIND = {
  exercise: { avatar: '#047857', border: '#10b981', tagBg: 'rgba(16,185,129,0.2)', tagText: '#6ee7b7' },
  arena: { avatar: '#9d174d', border: '#ec4899', tagBg: 'rgba(236,72,153,0.2)', tagText: '#f9a8d4' },
  quiz: { avatar: '#1e40af', border: '#3b82f6', tagBg: 'rgba(59,130,246,0.2)', tagText: '#93c5fd' },
  weekly: { avatar: '#92400e', border: '#f59e0b', tagBg: 'rgba(245,158,11,0.2)', tagText: '#fcd34d' },
  referral: { avatar: '#5b21b6', border: '#8b5cf6', tagBg: 'rgba(139,92,246,0.2)', tagText: '#c4b5fd' },
  mall: { avatar: '#334155', border: '#64748b', tagBg: 'rgba(100,116,139,0.25)', tagText: '#cbd5e1' },
  reward: { avatar: '#78350f', border: '#fbbf24', tagBg: 'rgba(251,191,36,0.18)', tagText: '#fde68a' },
};

/** Emoji of a stored badge type (same as the server's MEDALS icons). 🏅 for unknown ones. */
var CK_MEDAL_ICON = {
  'super-master': '🥇', master: '🥈', pro: '🥉',
  'exercise-gold': '🥇', 'exercise-silver': '🥈', 'exercise-bronze': '🥉',
  'coding-gold': '🥇', 'coding-silver': '🥈', 'coding-bronze': '🥉',
  'weekly-champion': '🔥', 'weekly-finalist': '🔥', 'weekly-solver': '🔥',
};
function ckMedalIcon(badgeType) { return CK_MEDAL_ICON[badgeType || ''] || '🏅'; }

/** "17 Dec 2026, 3:16 PM" (or just the date). Same text as mobile and web. */
function ckActivityWhen(iso, withTime) {
  if (!iso) return '';
  var d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  var date = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  if (withTime === false) return date;
  return date + ', ' + d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
}

function _ckPathOf(p) {
  return [
    { icon: '📚', label: p.courseTitle || '' },
    { icon: '📦', label: p.moduleTitle || '' },
    { icon: '🎬', label: p.lessonTitle || '' },
  ].filter(function (s) { return String(s.label).trim(); });
}

/** A coin transaction as a card (server `card`, or a simple one from an older response). */
function ckCoinCard(t) {
  if (t.card) return t.card;
  var spent = t.type === 'SPENT';
  var n = Math.abs(Number(t.coins) || 0);
  return {
    kind: spent ? 'mall' : 'reward', icon: spent ? '🛍️' : '🪙',
    title: t.reason || (spent ? 'Coins used' : 'Coins earned'),
    tag: spent ? 'CK MALL' : 'REWARD', path: _ckPathOf(t), details: [], coins: spent ? -n : n,
  };
}

/** An achievement as a card (server `card`, or a simple one from an older response). */
function ckAchievementCard(a) {
  if (a.card) return a.card;
  var bt = a.badgeType || '';
  return {
    kind: bt.indexOf('weekly-') === 0 ? 'weekly' : bt.indexOf('exercise-') === 0 ? 'exercise' : 'quiz',
    icon: ckMedalIcon(bt),
    title: a.title || '', tag: a.rank ? 'RANK #' + a.rank : '', path: _ckPathOf(a),
    details: [
      { label: 'Awarded to', value: a.studentName || '' },
      { label: 'Instructor', value: a.instructor || '' },
      { label: 'Quiz score', value: a.score ? a.score + '%' : '' },
    ].filter(function (d) { return d.value; }),
    coins: 0,
  };
}

/**
 * HTML for one card.
 * opts.when    – date text (right side of the footer)
 * opts.onclick – inline JS run when the card is clicked (adds "▶ Practise")
 * opts.footer  – extra footer HTML (already safe), e.g. a Rank button
 */
function ckActivityCardHtml(card, opts) {
  opts = opts || {};
  var c = CK_ACTIVITY_KIND[card.kind] || CK_ACTIVITY_KIND.reward;
  var coins = Number(card.coins) || 0;
  var sticker = coins > 0 ? '+' + coins + ' 🪙' : coins < 0 ? '−' + Math.abs(coins) + ' 🪙' : '';
  var path = card.path || [];
  var details = card.details || [];
  var click = opts.onclick
    ? ' onclick="' + sanitize(opts.onclick).replace(/"/g, '&quot;') + '" role="button" tabindex="0" onmouseover="this.style.borderColor=\'rgba(167,139,250,0.4)\'" onmouseout="this.style.borderColor=\'rgba(255,255,255,0.06)\'"'
    : '';

  var html = '<div' + click + ' style="position:relative;margin-top:12px;border-radius:22px;border:2px solid rgba(255,255,255,0.06);background:#191c33;padding:18px 16px 16px;color:#fff;' + (opts.onclick ? 'cursor:pointer;transition:border-color 0.2s;' : '') + '">';
  if (sticker) {
    html += '<span style="position:absolute;top:-10px;right:12px;z-index:1;transform:rotate(4deg);border-radius:14px;padding:6px 12px;font-size:0.875rem;font-weight:900;' +
      (coins < 0 ? 'background:#475569;color:#f1f5f9;' : 'background:#fbbf24;color:#3b2300;box-shadow:0 6px 16px rgba(245,158,11,0.4);') + '">' + sticker + '</span>';
  }
  html += '<div style="display:flex;align-items:center;gap:12px;">' +
    '<div style="width:56px;height:56px;flex-shrink:0;display:flex;align-items:center;justify-content:center;border-radius:18px;border:2px solid ' + c.border + ';background:' + c.avatar + ';font-size:1.875rem;">' + sanitize(card.icon || '') + '</div>' +
    '<div style="min-width:0;flex:1;">' +
    '<div style="font-size:1rem;font-weight:900;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;' + (sticker ? 'padding-right:64px;' : '') + '">' + sanitize(card.title || '') + '</div>' +
    (card.tag ? '<span style="margin-top:6px;display:inline-block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border-radius:8px;padding:2px 8px;font-size:0.66rem;font-weight:900;letter-spacing:0.03em;background:' + c.tagBg + ';color:' + c.tagText + ';">' + sanitize(card.tag) + '</span>' : '') +
    '</div></div>';
  if (path.length) {
    html += '<div style="margin-top:12px;display:flex;flex-wrap:wrap;align-items:center;column-gap:6px;border-radius:16px;background:rgba(255,255,255,0.05);padding:8px 10px;font-size:0.78rem;font-weight:700;color:#cbd5e1;">' +
      path.map(function (s, i) {
        return '<span>' + (i > 0 ? '<span style="margin-right:6px;font-weight:900;color:#64748b;">›</span>' : '') + sanitize(s.icon || '') + ' ' + sanitize(s.label || '') + '</span>';
      }).join('') + '</div>';
  }
  if (details.length) {
    html += '<div style="margin-top:8px;padding:0 2px;font-size:0.75rem;color:#94a3b8;">' +
      details.map(function (d) {
        return '<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">' + sanitize(d.label || '') + ': <b style="color:#fff;">' + sanitize(d.value || '') + '</b></div>';
      }).join('') + '</div>';
  }
  if (opts.footer || opts.when || opts.onclick) {
    html += '<div style="margin-top:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
      '<div style="display:flex;min-width:0;align-items:center;gap:8px;">' + (opts.footer || '') +
      (opts.onclick ? '<span style="font-size:0.72rem;font-weight:900;color:#34d399;">▶ Practise</span>' : '') + '</div>' +
      (opts.when ? '<span style="flex-shrink:0;font-size:0.72rem;font-weight:600;color:#94a3b8;">' + sanitize(opts.when) + '</span>' : '') +
      '</div>';
  }
  return html + '</div>';
}
