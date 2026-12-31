const KEY = 'tennis-records-v1';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let db = load();
let tab = 'input';
// 初期値は、最後に新しく記録した試合の値
// 試合番号だけは、その日の記録数から決める
function freshMatch() {
  const m = { ...newMatch(), ...db.last };
  noChosen = false;
  m.no = nextNo(db.matches, m.date);
  return m;
}
let noChosen = false; // 試合番号を手で選んだか
let renaming = -1; // 名前を変更中のメンバー
let draft = freshMatch();
let addFlags = {}; // 手入力した名前をメンバーに追加するか
let activeSlot = ''; // 空なら自動で選ぶ

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.matches) && Array.isArray(d.members)) return d;
  } catch (e) { /* 壊れている場合は空で開始 */ }
  return { matches: [], members: [] };
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    return true;
  } catch (e) {
    alert('保存できませんでした。プライベートブラウズを解除してください。');
    return false;
  }
}

let toastTimer;
function toast(text, success) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.toggle('success', Boolean(success));
  t.classList.add('show');
  clearTimeout(toastTimer); // 前のメッセージのタイマーで早く消えないようにする
  toastTimer = setTimeout(() => t.classList.remove('show'), success ? 3500 : 2000);
}

// ---------- 入力 ----------
function chips(field, values, label = v => v) {
  return `<div class="chips">${values.map(v =>
    `<button type="button" class="chip${draft[field] === v ? ' on' : ''}" data-field="${field}" data-value="${esc(v)}">${esc(label(v))}</button>`).join('')}</div>`;
}

const block = (title, body) => `<section><h2>${title}</h2>${body}</section>`;

function getName(slot) { return slot === 'partner' ? draft.partner : draft.opponents[Number(slot)]; }
function setName(slot, v) { if (slot === 'partner') draft.partner = v; else draft.opponents[Number(slot)] = v; }

// 名前の枠：ペア → 相手1 → 相手2 の順
const slotIds = () => draft.format === 'ダブルス' ? ['partner', '0', '1'] : ['0'];
// ペアが入っていれば、相手1の枠から始める
const currentSlot = () => slotIds().includes(activeSlot) ? activeSlot
  : draft.format === 'ダブルス' && draft.partner ? '0' : slotIds()[0];

function namePicker() {
  const dbl = draft.format === 'ダブルス';
  const titles = { partner: 'ペア', 0: dbl ? '相手1' : '対戦相手', 1: '相手2' };
  const slot = currentSlot();
  const current = getName(slot);
  const slots = slotIds().map(id =>
    `<button type="button" class="slot${id === slot ? ' on' : ''}" data-pick="${id}"><small>${titles[id]}</small><b data-label="${id}">${esc(getName(id) || '未選択')}</b></button>`).join('');
  const members = db.members.map(n =>
    `<button type="button" class="chip${n === current ? ' on' : ''}" data-name="${esc(n)}">${esc(n)}</button>`).join('');
  return block(dbl ? 'ペア・対戦相手（枠を選んで名前をタップ）' : '対戦相手', `<div class="slots">${slots}</div>
    <div class="chips name-row">${members || '<span class="note">「設定」でメンバーを登録すると、ここに表示されます。</span>'}</div>
    <div class="name-row"><input type="text" data-input="${slot}" placeholder="チーム外は名前を入力" value="${db.members.includes(current) ? '' : esc(current)}"></div>
    <label class="check"><input type="checkbox" data-add="${slot}" ${addFlags[slot] ? 'checked' : ''}>この名前をメンバーに追加する</label>`);
}

function inputView() {
  const dbl = draft.format === 'ダブルス';
  const places = [...new Set(db.matches.map(m => m.place).filter(Boolean))];
  const scores = [0, 1, 2, 3, 4, 5, 6, 7];
  const shown = v => v === '' ? '?' : v;
  return [
    block('日付', `<div class="date-row"><input type="date" data-text="date" value="${esc(draft.date)}"><b id="weekday">${weekday(draft.date) ? `（${weekday(draft.date)}）` : ''}</b></div>`),
    block('何試合目', chips('no', Array.from({ length: Math.max(10, draft.no || 0) }, (_, i) => i + 1))),
    block('形式', chips('format', OPTIONS.format)),
    namePicker(),
    dbl ? block('サイド', chips('side', OPTIONS.side)) : '',
    block('サービス順', chips('serve', dbl ? [1, 2, 3, 4] : [1, 2])),
    `<section class="score"><h2>スコア（ゲーム数）</h2>
      <div class="total">${shown(draft.my)} - ${shown(draft.opp)}</div>
      <div class="label">自分</div>${chips('my', scores)}
      <div class="label">相手</div>${chips('opp', scores)}
      <div class="label">終了状況</div>${chips('status', OPTIONS.status)}</section>`,
    block('集中力（5が最高）', chips('focus', OPTIONS.focus)),
    block('場所', chips('place', places) + `<div class="name-row"><input type="text" data-text="place" value="${esc(draft.place)}"></div>`),
    block('コートの種類', chips('court', OPTIONS.court)),
    block('試合の種類', chips('type', OPTIONS.type)),
    block('メモ', `<textarea rows="3" data-text="memo">${esc(draft.memo)}</textarea>`),
    `<button class="primary" data-act="save">${draft.id ? '変更を保存' : '記録する'}</button>`,
    draft.id ? `<button class="secondary" data-act="cancel">修正をやめる</button>
      <button class="secondary danger" data-act="delete">この試合を削除</button>` : '',
  ].join('');
}

function saveMatch() {
  if (!draft.date) return toast('日付を入れてください');
  if (draft.my === '' || draft.opp === '') return toast('スコアを選んでください');
  const m = { ...draft, opponents: draft.opponents.map(s => s.trim()), partner: draft.partner.trim(), place: draft.place.trim() };
  if (m.format === 'シングルス') Object.assign(m, { partner: '', side: '', opponents: [m.opponents[0], ''] });
  const names = { 0: m.opponents[0], 1: m.opponents[1], partner: m.partner };
  for (const [slot, name] of Object.entries(names)) {
    if (addFlags[slot] && name && !db.members.includes(name)) db.members.push(name);
  }
  const editing = Boolean(m.id);
  if (editing) db.matches = db.matches.map(x => x.id === m.id ? m : x);
  else {
    db.matches.push({ ...m, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` });
    db.last = carryOver(m, db.last);
  }
  if (!save()) return;
  draft = freshMatch();
  addFlags = {};
  activeSlot = '';
  if (editing) tab = 'list';
  render(true);
  const r = resultOf(m);
  toast(`✓ ${editing ? '変更しました' : '記録しました'}\n${withWeekday(m.date)}${m.no ? `　${m.no}試合目` : ''}　${m.my} - ${m.opp}　${r}`, true);
}

// ---------- 一覧 ----------
const sorted = () => [...db.matches].sort((a, b) => b.date.localeCompare(a.date) || (b.no || 0) - (a.no || 0) || b.id.localeCompare(a.id));

function listView() {
  if (!db.matches.length) return block('一覧', 'まだ記録がありません。');
  return sorted().map(m => {
    const r = resultOf(m);
    const cls = r === '勝ち' ? 'win' : r === '負け' ? 'lose' : '';
    const badge = r === '途中終了' ? '<span class="badge">途中終了</span>' : '';
    const opp = m.opponents.filter(Boolean).join('・') || '相手未入力';
    return `<section><button class="match" data-edit="${esc(m.id)}">
      <div class="top"><span>${esc(withWeekday(m.date))}${m.no ? `　${esc(m.no)}試合目` : ''}　${esc(m.type)}</span><span>${esc(m.place)}</span></div>
      <div class="result ${cls}">${m.my} - ${m.opp}　${r === '途中終了' ? '' : r}${badge}</div>
      <div>vs ${esc(opp)}${m.partner ? `　（ペア: ${esc(m.partner)}）` : ''}</div>
      ${m.memo ? `<div class="note">${esc(m.memo)}</div>` : ''}
    </button></section>`;
  }).join('');
}

// ---------- 集計 ----------
const pct = v => v === null ? '－' : `${v}%`;

function table(title, rows) {
  if (!rows.length) return '';
  return block(title, `<table><tr><th></th><th>試合</th><th>勝-敗</th><th>勝率</th><th>ゲーム率</th></tr>${rows.map(r =>
    `<tr><td>${esc(r.key)}</td><td>${r.count}</td><td>${r.win}-${r.lose}</td><td>${pct(r.winRate)}</td><td>${pct(r.gameRate)}</td></tr>`).join('')}</table>`);
}

function statsView() {
  const all = db.matches;
  if (!all.length) return block('集計', 'まだ記録がありません。');
  const s = summarize(all);
  const byCount = rows => rows.sort((a, b) => b.count - a.count);
  const byKey = rows => rows.sort((a, b) => String(a.key).localeCompare(String(b.key), 'ja'));
  return `<section><div class="big">
      <div>${s.count}<small>試合</small></div>
      <div>${s.win}-${s.lose}<small>勝-敗（引分 ${s.draw}）</small></div>
      <div>${pct(s.winRate)}<small>勝率</small></div>
      <div>${pct(s.gameRate)}<small>ゲーム取得率</small></div></div></section>`
    + table('月ごと', byKey(groupBy(all, m => m.date.slice(0, 7))).reverse())
    + table('何試合目', byKey(groupBy(all, m => m.no)).sort((a, b) => a.key - b.key))
    + table('形式', groupBy(all, m => m.format))
    + table('対戦相手', byCount(groupBy(all, m => m.opponents)))
    + table('ペア', byCount(groupBy(all, m => m.partner)))
    + table('サイド', groupBy(all, m => m.side))
    + table('サービス順', byKey(groupBy(all, m => m.serve)))
    + table('集中力', byKey(groupBy(all, m => m.focus)))
    + table('試合の種類', groupBy(all, m => m.type))
    + table('コートの種類', groupBy(all, m => m.court))
    + table('場所', byCount(groupBy(all, m => m.place)))
    + '<p class="note">勝率は引き分けと途中終了を除いて計算します。ゲーム取得率は全試合が対象です。</p>';
}

// ---------- 設定 ----------
function settingsView() {
  return block('チームのメンバー', `${db.members.map((n, i) =>
      i === renaming
      ? `<div class="member"><input type="text" id="renameInput" value="${esc(n)}"><button class="chip" data-rename-save="${i}">保存</button><button class="chip" data-rename="-1">やめる</button></div>`
      : `<div class="member"><span>${esc(n)}</span><span class="actions"><button class="chip" data-rename="${i}">名前変更</button><button class="chip" data-remove="${i}">削除</button></span></div>`).join('')}
      <div class="name-row"><input type="text" id="newMember" placeholder="名前"></div>
      <div class="name-row"><button class="secondary" data-act="addMember">メンバーを追加</button></div>`)
    + block('データ', `<button class="secondary" data-act="csv">CSVを書き出す（Excel分析用）</button>
      <button class="secondary" data-act="backup">バックアップを保存</button>
      <button class="secondary" data-act="restore">バックアップから復元</button>
      <input type="file" id="file" accept=".json,application/json" hidden>
      <p class="note">記録はこの端末の中にだけ保存されます。定期的にバックアップしてください。</p>`);
}

async function exportFile(name, text, type) {
  const file = new File([text], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function restore(file) {
  try {
    const d = JSON.parse(await file.text());
    const ok = Array.isArray(d.matches) && Array.isArray(d.members)
      && d.matches.every(m => m.id && m.date && Array.isArray(m.opponents) && Number.isInteger(m.my) && Number.isInteger(m.opp));
    if (!ok) throw new Error('format');
    if (!confirm(`今の記録（${db.matches.length}試合）を、バックアップ（${d.matches.length}試合）で置き換えますか？`)) return;
    db = { matches: d.matches, members: d.members, last: d.last };
    if (save()) { draft = freshMatch(); render(); toast('復元しました'); }
  } catch (e) {
    alert('このファイルは読み込めません。');
  }
}

// ---------- 画面とイベント ----------
const views = { input: inputView, list: listView, stats: statsView, settings: settingsView };
const titles = { input: '試合を記録', list: '試合一覧', stats: '集計', settings: '設定' };

function render(toTop) {
  $('#title').textContent = tab === 'input' && draft.id ? '試合を修正' : titles[tab];
  $('#main').innerHTML = views[tab]();
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  if (toTop) window.scrollTo(0, 0);
}

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.tab) { tab = d.tab; renaming = -1; return render(true); }
  if (d.rename !== undefined) { renaming = Number(d.rename); return render(); }
  if (d.renameSave !== undefined) {
    const from = db.members[d.renameSave];
    const to = $('#renameInput').value.trim();
    if (!to) return toast('名前を入れてください');
    if (to !== from) {
      if (db.members.includes(to)) return toast('登録済みの名前です');
      renameMember(db, from, to);
      if (!save()) return;
      renameMember({ members: [], matches: [draft] }, from, to); // 入力中の内容も直す
      toast('変更しました');
    }
    renaming = -1;
    return render();
  }
  if (d.field) {
    const numeric = ['no', 'serve', 'my', 'opp', 'focus'].includes(d.field);
    const v = numeric ? Number(d.value) : d.value;
    if (d.field === 'no') noChosen = true;
    const optional = d.field === 'side' || d.field === 'serve'; // もう一度押すと解除
    draft[d.field] = optional && draft[d.field] === v ? '' : v;
    if (draft.format === 'シングルス' && draft.serve > 2) draft.serve = '';
    return render();
  }
  if (d.pick) { activeSlot = d.pick; return render(); }
  if (d.name !== undefined) {
    const slot = currentSlot();
    const cleared = getName(slot) === d.name; // もう一度押すと解除
    setName(slot, cleared ? '' : d.name);
    addFlags[slot] = false;
    const ids = slotIds();
    activeSlot = cleared ? slot : ids[Math.min(ids.indexOf(slot) + 1, ids.length - 1)];
    return render();
  }
  if (d.edit) {
    draft = structuredClone(db.matches.find(m => m.id === d.edit));
    addFlags = {};
    activeSlot = '';
    tab = 'input';
    return render(true);
  }
  if (d.remove !== undefined) {
    if (!confirm(`「${db.members[d.remove]}」をメンバーから削除しますか？（過去の記録は残ります）`)) return;
    db.members.splice(Number(d.remove), 1);
    renaming = -1;
    save();
    return render();
  }
  if (d.act === 'save') return saveMatch();
  if (d.act === 'cancel') { draft = freshMatch(); addFlags = {}; activeSlot = ''; tab = 'list'; return render(true); }
  if (d.act === 'delete') {
    if (!confirm('この試合を削除しますか？')) return;
    db.matches = db.matches.filter(m => m.id !== draft.id);
    save();
    draft = freshMatch();
    addFlags = {};
    activeSlot = '';
    tab = 'list';
    return render(true);
  }
  if (d.act === 'addMember') {
    const name = $('#newMember').value.trim();
    if (!name) return;
    if (db.members.includes(name)) return toast('登録済みです');
    db.members.push(name);
    save();
    return render();
  }
  if (d.act === 'csv') return exportFile(`tennis-${today()}.csv`, toCSV(sorted()), 'text/csv');
  if (d.act === 'backup') return exportFile(`tennis-backup-${today()}.json`, JSON.stringify(db), 'application/json');
  if (d.act === 'restore') return $('#file').click();
});

// 文字入力は再描画せずに反映する（キーボードが閉じないように）
document.addEventListener('input', e => {
  const d = e.target.dataset;
  if (d.text) draft[d.text] = e.target.value;
  if (d.text === 'date') $('#weekday').textContent = weekday(draft.date) ? `（${weekday(draft.date)}）` : '';
  if (d.text === 'date' && !draft.id && !noChosen) {
    // 日付の選択中に画面を作り直さないよう、ボタンの表示だけ変える
    draft.no = nextNo(db.matches, draft.date);
    document.querySelectorAll('[data-field="no"]').forEach(b => b.classList.toggle('on', Number(b.dataset.value) === draft.no));
  }
  if (d.input !== undefined) {
    setName(d.input, e.target.value);
    const section = e.target.closest('section');
    section.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.dataset.name === e.target.value));
    section.querySelector(`[data-label="${d.input}"]`).textContent = e.target.value || '未選択';
  }
  if (d.add !== undefined) addFlags[d.add] = e.target.checked;
});

document.addEventListener('change', e => {
  if (e.target.id === 'file' && e.target.files[0]) restore(e.target.files[0]);
});

// 前日から開いたままでも、未入力なら日付を当日にする
let openedDate = today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || openedDate === today()) return;
  if (!draft.id && draft.date === openedDate) {
    draft.date = today();
    if (!noChosen) draft.no = nextNo(db.matches, draft.date);
  }
  openedDate = today();
  if (tab === 'input') render();
});

if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
