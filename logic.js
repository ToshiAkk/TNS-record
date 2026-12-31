// 画面に依存しない処理（初期値・勝敗判定・集計・CSV）
const OPTIONS = {
  format: ['ダブルス', 'シングルス'],
  side: ['デュース', 'アド'],
  status: ['決着', '途中終了'],
  focus: [1, 2, 3, 4, 5],
  type: ['練習', '大会', 'その他'],
  court: ['オムニ', 'ハード', 'クレー', 'その他'],
};

function today() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// 'YYYY-MM-DD' の曜日（日付が空なら空文字）
function weekday(date) {
  const [y, m, d] = String(date).split('-').map(Number);
  return y && m && d ? '日月火水木金土'[new Date(y, m - 1, d).getDay()] : '';
}
const withWeekday = date => weekday(date) ? `${date}（${weekday(date)}）` : date;

function newMatch() {
  return {
    id: '', date: today(), no: '', format: 'ダブルス', opponents: ['', ''], partner: '',
    side: '', serve: '', my: '', opp: '', status: '決着', focus: '',
    type: '', court: '', place: '', memo: '',
  };
}

// 次の入力に引き継ぐ項目（日付・相手・スコア・終了状況・メモは引き継がない）
// シングルスにはペアとサイドがないので、直前のダブルスの値を残す
function carryOver(m, last = {}) {
  const c = { format: m.format, partner: m.partner, side: m.side, serve: m.serve, focus: m.focus, type: m.type, court: m.court, place: m.place };
  if (m.format === 'シングルス') Object.assign(c, { partner: last.partner || '', side: last.side || '' });
  return c;
}

// その日の次の試合番号
function nextNo(matches, date) {
  const day = matches.filter(m => m.date === date);
  return Math.max(day.length, ...day.map(m => m.no || 0)) + 1;
}

// メンバー名の変更。過去の記録と次の初期値も合わせて直す
function renameMember(db, from, to) {
  const swap = n => n === from ? to : n;
  db.members = db.members.map(swap);
  for (const m of db.matches) {
    m.partner = swap(m.partner);
    m.opponents = m.opponents.map(swap);
  }
  if (db.last) db.last.partner = swap(db.last.partner);
}

// 途中終了は勝敗をつけない
function resultOf(m) {
  if (m.status === '途中終了') return '途中終了';
  if (m.my > m.opp) return '勝ち';
  if (m.my < m.opp) return '負け';
  return '引き分け';
}

function summarize(list) {
  const s = { count: list.length, win: 0, lose: 0, draw: 0, my: 0, opp: 0 };
  for (const m of list) {
    const r = resultOf(m);
    if (r === '勝ち') s.win++;
    if (r === '負け') s.lose++;
    if (r === '引き分け') s.draw++;
    s.my += m.my;
    s.opp += m.opp;
  }
  s.winRate = s.win + s.lose ? Math.round(100 * s.win / (s.win + s.lose)) : null;
  s.gameRate = s.my + s.opp ? Math.round(100 * s.my / (s.my + s.opp)) : null;
  return s;
}

// keysOf は1試合が属する分類（複数可）を返す
function groupBy(list, keysOf) {
  const map = new Map();
  for (const m of list) {
    for (const k of [].concat(keysOf(m))) {
      if (k === '' || k === undefined) continue;
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(m);
    }
  }
  return [...map].map(([key, ms]) => ({ key, ...summarize(ms) }));
}

function toCSV(matches) {
  const head = ['日付', '曜日', '試合順', '形式', '対戦相手1', '対戦相手2', 'ペア', 'サイド', 'サービス順', '自分', '相手', '結果', '終了状況', '集中力', '試合の種類', 'コート', '場所', 'メモ'];
  const rows = matches.map(m => [m.date, weekday(m.date), m.no, m.format, m.opponents[0], m.opponents[1], m.partner, m.side, m.serve, m.my, m.opp, resultOf(m), m.status, m.focus, m.type, m.court, m.place, m.memo]);
  const cell = v => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = "'" + s; // Excelで数式として実行されるのを防ぐ
    return `"${s.replace(/"/g, '""')}"`;
  };
  return '\uFEFF' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
}

if (typeof module !== 'undefined') module.exports = { weekday, withWeekday, nextNo, renameMember, newMatch, carryOver, resultOf, summarize, groupBy, toCSV };
