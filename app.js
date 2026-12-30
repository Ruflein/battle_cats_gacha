// app.js：畫面和操作（算法在 core.js）
// 段落順序：共用的小工具 → 表格怎麼算 → 表格怎麼畫 → 前一抽 → 點格子 → 購物車 → 紀錄 → 說明 → 主題 → 開始

let data;   // data.json 的內容：{ events, pools, cats, names }

// ==== 共用的小工具 ====

// 做一個元素：可以順便給 class 和文字
function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

// 做一個按鈕：data-act 是點了要做什麼（購物車、紀錄面板用）
function actButton(act, text, className) {
  const b = el('button', className, text);
  b.type = 'button';
  b.dataset.act = act;
  return b;
}

// 角色名，照這個順序找：存下來的名字（購物車、紀錄、前一抽會把名字一起存）
// → 現在的卡池資料 → 名字表（data.json 的 names，收了以前所有卡池的角色）→ 都找不到寫「?」
function catName(id, saved) {
  if (saved) return saved;
  if (data.cats[id]) return data.cats[id][1];
  const table = data.names && data.names.cats;   // 舊的 data.json 沒有名字表
  const old = isObj(table) && table[id];
  return typeof old === 'string' ? old : '?';
}

// 格子編號：rows 從 0 開始，畫面上從 1 開始，例如 (2, 'B') → "3B"
function label(row, track) {
  return (row + 1) + track;
}

function seedValue() {
  return Number(document.getElementById('seed').value);
}

function currentEvent() {
  return data.events[document.getElementById('event').value];
}

// localStorage 可能不能用（無痕模式等），讀寫都包起來，失敗就當作沒有
// 稀有度的名字（格子裡的小標籤用）
const RARITY_NAME = { 2: '稀有', 3: '激稀有', 4: '超激', 5: '傳說' };

// 讀存檔：沒有、讀不到，或是給了 check 而內容不合格（見下面的存檔檢查），就用 fallback
function load(key, fallback, check) {
  try {
    const value = JSON.parse(localStorage.getItem(key)) || fallback;
    return !check || check(value) ? value : fallback;
  } catch (e) {
    return fallback;
  }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
}

// 存檔檢查：瀏覽器裡的存檔（now 目前位置、cart 購物車、hist 紀錄）壞掉或格式不對時
// （手動改過、以後改版換了格式），當成沒有，網頁照常打開；三份分開檢查，一份壞了不影響另外兩份
const isNum = x => typeof x === 'number' && Number.isFinite(x);
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const isCell = x => isObj(x) && Number.isInteger(x.i) && x.i >= 0 && (x.t === 'A' || x.t === 'B');
const isLast = x => x === 'auto' || isNum(x);   // 前一抽：'auto' 或角色編號
const isName = x => x === undefined || typeof x === 'string';   // 存下來的角色名：舊存檔沒有
const isShow = x => x == null || (isObj(x) && isNum(x.id) && isNum(x.rarity) && isName(x.name));
// 目前位置（now）和購物車開始時的位置（cart.base）：種子、前一抽、欄位上顯示的那隻
const isSpot = x => isObj(x) && isNum(x.seed) && isLast(x.last) && isShow(x.show);
// 購物車裡的一隻：卡池、格子、角色、抽完後的種子；確定超激還要有從哪格開始抽
const isItem = x => isCell(x) && typeof x.event === 'string' && typeof x.eventName === 'string'
  && isNum(x.id) && isNum(x.rarity) && isName(x.name) && isNum(x.seed) && isNum(x.last) && (!x.g || isCell(x.start));
const isCart = x => isObj(x) && Array.isArray(x.items) && x.items.every(isItem)
  && (!x.items.length || isSpot(x.base));
// 紀錄的一筆：時間、卡池名稱、前後的種子、結帳前的前一抽、抽到的 [稀有度, 角色編號, 角色名]（舊紀錄沒有角色名）
const isHist = x => isObj(x) && isNum(x.time) && typeof x.eventName === 'string' && isNum(x.from) && isNum(x.to)
  && isLast(x.prevLast) && isShow(x.prevShow)
  && Array.isArray(x.cats) && x.cats.every(c => Array.isArray(c) && isNum(c[0]) && isNum(c[1]) && isName(c[2]));

// 常駐名單：在這裡的稀有、激稀有不算重要，購物車和紀錄裡只寫有幾隻
// 之後出新的常駐角色，把它的 id 加進來就好
const PERMANENT = new Set([
  // 稀有 25 隻
  38, 39, 42, 47, 48, 49, 50, 51, 52, 53, 56, 57, 59,
  146, 147, 148, 149, 150, 198, 199, 309, 326, 377, 496, 524,
  // 激稀有 17 隻
  31, 32, 33, 34, 36, 37, 40, 41, 62,
  151, 152, 153, 154, 200, 308, 378, 523,
]);

// 重要的角色：超激、傳說，還有不在常駐名單裡的稀有、激稀有
function important(cat) {
  return cat.rarity >= 4 || (cat.rarity >= 2 && !PERMANENT.has(cat.id));
}

// 線條圖示：顏色用 currentColor，跟著文字顏色（深淺色主題都看得清楚）
const svgIcon = (size, body) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

// ---- 動畫 ----
// 過場的樣子都寫在 style.css；這裡只負責加上 class、等淡出播完再藏起來
// 系統設定「減少動態效果」時不播，面板直接出現或消失
const MOTION_MS = 180;

function motionOK() {
  return !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

// 打開或關上一個面板（紀錄、種子碼說明）：打開時淡入，關上時先淡出再加 hidden
// 淡出到一半又打開也沒問題：取消藏起來的計時，直接再淡入
function showPanel(panel, open) {
  clearTimeout(panel.hideTimer);
  if (open) {
    const wasClosed = panel.hidden || panel.classList.contains('out');
    panel.hidden = false;
    panel.classList.remove('out');
    if (wasClosed && motionOK()) {
      panel.classList.remove('in');
      void panel.offsetWidth;   // 讓瀏覽器重新開始播放淡入
      panel.classList.add('in');
    }
  } else if (!panel.hidden && !panel.classList.contains('out')) {
    panel.classList.remove('in');
    if (!motionOK()) {
      panel.hidden = true;
      return;
    }
    panel.classList.add('out');
    panel.hideTimer = setTimeout(() => {
      panel.hidden = true;
      panel.classList.remove('out');
    }, MOTION_MS);
  }
}

// 三個面板（購物車、紀錄、說明）同時只開一個：打開一個時，用這些把其他的關掉
function closeCart() {
  if (!cartOpen) return;
  cartOpen = false;
  draw();
}
function closeHist() {
  if (!histOpen) return;
  histOpen = false;
  clearArmed = false;
  drawHist();
}
function closeHelp() {
  if (helpOpen) setHelp(false);
}

// ==== 表格怎麼算 ====
// 購物車還沒結帳時，種子欄和表格一直用購物車開始時的種子（cart.base），換活動也一樣。
// 每一格對應亂數的固定位置（第 n 列 A 用第 2n-1 個數當稀有度，B 用第 2n 個），
// 所以不管換到哪個活動，購物車用掉的格子都在同一個位置。
// 但下一抽開始的重抽要用購物車最後一隻當前一抽，所以表格分兩段：
// 下一抽之前照起始種子算；下一抽開始，用最後一隻抽完的種子另外算一張，再接到同樣的位置上。

let rows = [];       // 現在畫的表：rows[i].A、rows[i].B
let nextAt = null;   // 下一抽在哪一格 { i, t }

// 預測幾列：每次打開都是 77 列，選了只在這次有效（不存起來）
const COUNTS = [77, 231, 539];
let count = 77;

// 從 from 往後推幾次會到 seed（找不到回傳 -1）
function stepsTo(from, seed) {
  let x = from >>> 0;
  for (let k = 0; k < 5000; k++) {
    if (x === seed >>> 0) return k;
    x = advance(x);
  }
  return -1;
}

// 第 k 個數當稀有度的是哪一格，反過來也可以算
function cellAt(k) {
  return k % 2 ? { i: (k - 1) / 2, t: 'A' } : { i: k / 2 - 1, t: 'B' };
}
function indexOf(i, t) {
  return 2 * i + (t === 'A' ? 1 : 2);
}

// 算整張表：前段用起始種子，下一抽開始接上用最後一隻後面算的那張
function buildRows(pool, seed, lastId) {
  const end = cart.items[cart.items.length - 1];
  const e = end ? stepsTo(seed, end.seed) : 0;
  // 列數照選的；購物車的下一抽超過的話，至少畫到下一抽後面 20 列
  const n = Math.max(count, e > 0 ? Math.ceil((e + 1) / 2) + 20 : 0);
  const base = tracks(pool, seed, n, lastId);
  if (!end || e < 0) {
    nextAt = { i: 0, t: 'A' };
    return base;
  }
  const after = tracks(pool, end.seed, n, end.last);
  // 接上去：after 的格子換算成同一個亂數位置的格子；確定超激之後接哪格也一起換算
  const move = (row, track) => cellAt(e + indexOf(row, track));
  for (let r = 0; r < after.length; r++) {
    for (const T of ['A', 'B']) {
      const to = move(r, T);
      if (!base[to.i]) continue;
      const c = after[r][T];
      for (const x of [c, c.rerolled]) {
        if (x && x.guaranteed) {
          const g = move(x.guaranteed.next.row, x.guaranteed.next.track);
          x.guaranteed = { id: x.guaranteed.id, next: { row: g.i, track: g.t } };
        }
      }
      base[to.i][to.t] = c;
    }
  }
  nextAt = move(0, 'A');
  // 前段裡這個活動抽到重抽那隻的格子，確保「重」那行看得到
  const k = currentEvent().k;
  for (const it of cart.items) {
    if (it.event !== k || !it.rr || it.g) continue;
    const c = base[it.i] && base[it.i][it.t];
    if (c && !c.rerolled) c.rerolled = reroll(pool, c);
  }
  return base;
}

// 從某一格開始一抽一抽往下走，回傳整條路線
function walk(i, t, cat) {
  const path = [];
  let pos = { i, t, cat };
  while (pos) {
    path.push(pos);
    pos = nextPull(rows, pos.i, pos.t, pos.cat);
  }
  return path;
}

// 購物車裡這隻在表上實際是哪個角色物件（拿到重抽後那隻的話是 rerolled）
function cellCat(it) {
  const c = rows[it.i] && rows[it.i][it.t];
  if (!c) return null;
  return it.rr ? c.rerolled : c;
}

// 下一抽：那格如果跟前一抽（購物車最後一隻或起始的前一抽）重複，就是重抽後那隻
function cursor() {
  if (!rows.length || !nextAt || !rows[nextAt.i]) return null;
  const c = rows[nextAt.i][nextAt.t];
  return { i: nextAt.i, t: nextAt.t, cat: c.rerolled || c };
}

// 從下一抽走到點的那格要經過哪些角色；g 為 true 是從那格開始抽確定超激
// 走不到就回傳 null
function plan(i, t, g) {
  const from = cursor();
  if (!from) return null;
  const path = walk(from.i, from.t, from.cat);
  const k = path.findIndex(p => p.i === i && p.t === t);
  if (k < 0) return null;
  const one = p => ({
    at: label(p.i, p.t), cat: p.cat, seed: p.cat.slotSeed,
    i: p.i, t: p.t, rr: p.cat !== rows[p.i][p.t],
  });
  if (!g) return path.slice(0, k + 1).map(one);

  // 確定超激：前面單抽到這格的前一格，接著 g 連，第 g 抽變成超激
  const n = makePool(currentEvent(), data).guaranteed;
  const start = path[k].cat;
  const last = path[k + n - 1];
  if (!start.guaranteed || !last) return null;
  const items = path.slice(0, k + n - 1).map(one);
  const to = start.guaranteed.next;
  items.push({
    at: label(last.i, last.t) + '確',
    cat: { id: start.guaranteed.id, rarity: 4 },
    // 第 g 抽只用掉稀有度那個數，所以新種子就是它
    seed: rows[last.i][last.t].raritySeed,
    i: last.i, t: last.t, g: true,
    start: { i, t },
    next: { i: to.row, t: to.track },
  });
  return items;
}

// 表上要標記的格子：
// on 是這個活動在購物車裡的格子（值是那格拿到的角色），gFrom 是從哪幾格開始抽了確定超激，
// used 是下一抽之前、已經抽不到的格子（變暗、不能點；這個活動路線上的格子除外），next 是下一抽，
// route 是路線上和之後會經過的角色（算「確」的實際結果用）
function marks() {
  const on = new Map();
  const used = new Set();
  const route = new Set();
  const gFrom = new Set();
  const k = currentEvent().k;
  for (const it of cart.items) {
    if (it.event !== k) continue;
    on.set(it.i + it.t, { id: it.id, rarity: it.rarity, rr: it.rr, g: it.g });
    if (it.g) gFrom.add(it.start.i + it.start.t);
    else route.add(cellCat(it));
  }
  const next = cursor();
  if (next) for (const p of walk(next.i, next.t, next.cat)) route.add(p.cat);
  // 購物車有東西時，亂數位置在下一抽前面的格子都已經抽不到了
  if (cart.items.length && nextAt) {
    const stop = indexOf(nextAt.i, nextAt.t);
    for (let n = 1; n < stop; n++) {
      const c = cellAt(n);
      if (!on.has(c.i + c.t)) used.add(c.i + c.t);
    }
  }
  return { on, used, next: cart.items.length ? next : null, route, gFrom };
}

// ==== 表格怎麼畫 ====

// 一行小膠囊：「重」或「確」加角色名，to 是之後接哪一格；沒有角色就是一塊空的佔位
function subBox(mark, cat, to) {
  if (!cat) {
    const div = el('div', 'sub empty');
    div.append(el('span'));
    return div;
  }
  const div = el('div', 'sub');
  div.append(el('b', '', mark), el('span', '', catName(cat.id)));
  if (to) div.append(el('i', '', '→' + label(to.row, to.track)));
  return div;
}

// 畫一格：上面的膠囊是這格的角色（有重抽就多一行「重」），下面的膠囊是從這格開始抽確定超激的結果
function catCell(cat, i, t, mark) {
  const key = i + t;
  const td = el('td');
  // 邊框是這格在所有活動裡最高的稀有度，名字前面的小標籤是現在這個活動實際抽到的稀有度
  const slot = el('div', 'slot r' + cat.best);

  // got 是路線在這格實際拿到的（rr：拿到的是重抽後那隻，g：這格變成確定超激）
  const got = mark.on.get(key);
  const gStart = mark.gFrom.has(key);   // 從這格開始抽確定超激
  if (mark.used.has(key)) slot.classList.add('used');
  if (mark.next && mark.next.i + mark.next.t === key) slot.classList.add('next');

  // 上面的膠囊：第一行是格子編號和角色名（永遠寫原本那隻）
  const main = el('div', 'cell');
  const line = el('div', 'line');
  line.append(el('small', '', label(i, t)));
  // 確定超激在這格出來：名字前面加一個紅色的「確」
  if (got && got.g) line.append(el('b', 'tag', '確'));
  line.append(el('span', '', catName(cat.id)));
  // 稀有度小標籤：固定在上面膠囊的右上角，每一格都在同一個位置（三個字的「激稀有」比較寬，名字要多讓一點）
  const rankName = RARITY_NAME[cat.rarity];
  if (rankName.length > 2) main.classList.add('w3');
  const rr = cat.rerolled;
  // 「重」那塊：重抽後那隻，最右邊寫重抽完會跳到哪一格（跟下面的「確」一樣）
  const rrBox = subBox('重', rr, rr && jumpTo(i, t, rr.steps));

  // 路線經過的格子，一次只圈一個：實際拿到的那個膠囊（或「重」那行）；被換掉的第一行變淡
  // ・一般拿到：圈上面的膠囊
  // ・拿到重抽後那隻：只圈「重」那行
  // ・從這格開始抽確定超激：只圈下面的「確」
  // ・確定超激在這格出來：第一行變淡、前面加「確」，圈上面的膠囊
  let gotEl = null;
  if (got && got.g) {
    line.classList.add('skip');
    gotEl = main;
  } else if (got) {
    if (got.rr) line.classList.add('skip');
    if (!gStart) gotEl = got.rr ? rrBox : main;
  }
  const info = el('div', 'info');
  info.append(line, rrBox);
  main.append(info, el('b', 'rank k' + cat.rarity, rankName));

  // 下面的膠囊：確定超激
  // 從 1A 一路單抽走過來，這格如果會重抽，實際是從重抽後那隻開始抽多連，
  // 所以「確」要寫重抽後那隻的確定超激
  const real = rr && mark.route.has(rr) ? rr : cat;
  const g = real.guaranteed;
  slot.append(main, subBox('確', g, g && g.next));
  if (gStart) gotEl = slot.lastChild;
  if (gotEl) gotEl.classList.add('got');

  // 跟上一次畫的比：圈的位置、變暗、下一抽有變的格子，才播一下淡入（其他格子不動，表格不會閃）
  const now = {
    got: !gotEl ? '' : gotEl === main ? 'main' : gotEl === rrBox ? 'rr' : 'g',
    used: mark.used.has(key),
    next: slot.classList.contains('next'),
  };
  const before = mark.prev && mark.prev.get(key);
  if (before) {
    if (gotEl && before.got !== now.got) gotEl.classList.add('m-in');
    if (now.used && !before.used) slot.classList.add('m-used');
    if (!now.used && before.used) slot.classList.add('m-free');
    if (now.next && !before.next) slot.classList.add('m-in');
  }
  mark.state.set(key, now);
  td.append(slot);
  td.dataset.key = key;
  return td;
}

// 動畫用：上一次畫表格時每一格的狀態，和那張表是哪個種子、哪個活動、哪個前一抽
let markState = new Map();
let drawnSig = '';
let tableSig = '';

// 照現在的 rows 和購物車重畫表格，順便更新購物車和前一抽欄位
function draw() {
  const table = document.getElementById('table');
  table.innerHTML = '';
  const mark = marks();
  // 同一張表才拿上一次的狀態比，換了表就不播格子的動畫
  mark.prev = motionOK() && tableSig && tableSig === drawnSig ? markState : null;
  mark.state = new Map();
  // 表格從沒有到有（輸入種子後）整張淡入一次；之後重畫不再播
  const tbl = table.parentNode;
  if (tbl && tbl.classList) tbl.classList.toggle('appear', !drawnSig && !!tableSig);
  rows.forEach((row, i) => {
    const tr = el('tr');
    tr.append(catCell(row.A, i, 'A', mark), catCell(row.B, i, 'B', mark));
    table.append(tr);
  });
  markState = mark.state;
  drawnSig = tableSig;
  drawCart();
  // 購物車變了，前一抽欄位要跟著鎖住或打開
  if (data) drawLast();
}

// 換卡池、種子、前一抽或列數：重新算整張表再畫
function render() {
  const event = currentEvent();
  const seed = seedValue();
  if (!seed) {
    rows = [];
    tableSig = '';
  } else {
    const pool = makePool(event, data);
    const lastId = lastPull === 'auto' ? guessLast(pool, seed) : lastPull;
    rows = buildRows(pool, seed, lastId);
    // 邊框的顏色：這格在所有一般活動（和現在選的活動）裡最高能抽到的稀有度
    for (const row of rows) {
      for (const cat of [row.A, row.B]) cat.best = bestRarity(comparePools, cat.raritySeed, cat.rarity);
    }
    tableSig = `${seed}|${event.k}|${lastId}`;
  }
  draw();
}

// 換成某個種子和前一抽，重新算表（結帳、復原、重新整理時用）
function applySeed(seed, last, stay) {
  document.getElementById('seed').value = seed;
  lastPull = last === 'auto' ? 'auto' : Number(last);
  render();
  drawHist();
  if (!stay) window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ==== 前一抽 ====

// lastPull：'auto' 代表用種子預測；抽到後會換成實際抽到的角色編號（0 代表不是稀有）
// 算重抽只需要知道上一隻是不是同一隻稀有，所以 lastPull 只記稀有
let lastPull = 'auto';
// 欄位上要顯示的那隻（不管稀有度）：{ id, rarity }；只有真的抽到時才有，其他時候是 null
let lastShow = null;

// 稀有才會影響下一抽的重複判斷，其他都當作 0
function lastOf(cat) {
  return cat.rarity === 2 ? cat.id : 0;
}

// 目前的位置（種子和前一抽）存起來，重新整理時接著用
// 結帳、復原、自己改前一抽時存；自己輸入種子時清掉，改回預測
function saveNow() {
  try {
    if (seedValue() && lastPull !== 'auto') {
      localStorage.setItem('now', JSON.stringify({ seed: seedValue(), last: lastPull, show: lastShow }));
    } else {
      localStorage.removeItem('now');
    }
  } catch (e) {}
}

// 前一抽欄位：顯示現在用哪一隻算，可以自己改
// 選項：預測的前一抽、實際抽到的那隻（有的話）、不是稀有、這期的稀有角色
// 購物車有東西時，前一抽就是購物車最後一隻，欄位鎖住不能改
function drawLast() {
  const box = document.getElementById('last');
  box.innerHTML = '';
  const seed = seedValue();
  const pool = makePool(currentEvent(), data);
  const add = (value, text) => {
    const opt = el('option', '', text);
    opt.value = value;
    box.appendChild(opt);
  };
  // 預測出來的寫「前一抽（未確認）：角色」；還沒輸入種子時只寫「前一抽（未確認）」
  const p = seed ? predictLast(pool, seed) : null;
  add('auto', '前一抽（未確認）' + (p ? '：' + catName(p.id) : ''));
  // 真的抽到的那隻（購物車或結帳來的），不管稀有度都照實際的寫
  if (lastPull !== 'auto' && lastShow) add('got', '前一抽：' + catName(lastShow.id, lastShow.name));
  add('0', '前一抽：不是稀有');
  for (const id of pool.slots[2]) add(String(id), '前一抽：' + catName(id));
  // 前一抽是別期的稀有（這期沒有），也要能顯示出來
  if (lastPull !== 'auto' && !lastShow && lastPull !== 0 && !pool.slots[2].includes(lastPull)) {
    add(String(lastPull), '前一抽：' + catName(lastPull));
  }
  box.value = lastPull !== 'auto' && lastShow ? 'got' : String(lastPull);
  box.disabled = cart.items.length > 0;
}

// ==== 點格子 ====
// 點一下：把從下一抽到那格的角色放進購物車，表格不換種子
// 點路線最後那格（或剛抽確定超激的那個「確」）：取消剛剛那一次
// 點路線中間的格子：購物車截到那格
function onTableClick(e) {
  const td = e.target.closest('td[data-key]');
  if (!td) return;
  const i = parseInt(td.dataset.key, 10);
  const t = td.dataset.key.slice(-1);
  // 點到下面的「確」就是從這格開始抽確定超激，點其他地方是單抽到這格
  const chip = e.target.closest('.sub');
  const g = !!chip && chip.parentNode.classList.contains('slot') && !chip.classList.contains('empty');

  const k = currentEvent().k;
  const m = cart.items.findIndex(it => it.i === i && it.t === t);
  if (m >= 0 && cart.items[m].event !== k) return showNotice('別的活動抽過了');
  if (m < 0 && cart.items.length && nextAt && indexOf(i, t) < indexOf(nextAt.i, nextAt.t)) {
    return showNotice('已經抽不到了');
  }
  const last = cart.items[cart.items.length - 1];

  if (last && last.event === k && (g ? last.g && last.start.i === i && last.start.t === t : m === cart.items.length - 1)) {
    // 再點一下同一格：取消剛剛加的那一次（seg 是第幾次點加進來的，同一次的一起拿掉）
    cart.items = cart.items.filter(it => it.seg !== last.seg);
    return changed();
  }
  if (!g && m >= 0) {
    // 點路線中間的格子：截到那格
    cart.items = cart.items.slice(0, m + 1);
    return changed();
  }
  // 「確」點在路線中間：先截到那格前面（表格照截完的重算），再從那格開始抽確定超激
  const keep = cart.items;
  if (g && m >= 0) {
    cart.items = cart.items.slice(0, m);
    render();
  }
  const items = plan(i, t, g);
  if (!items) {
    if (cart.items !== keep) { cart.items = keep; render(); }
    return showNotice('走不到這格');
  }
  addToCart(items);
}

// 推車旁邊的短暫提示，2 秒後自己消失
let notice = null;
let noticeTimer = null;
function showNotice(text) {
  notice = text;
  draw();
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice = null; draw(); }, 2000);
}

// ==== 購物車 ====
// base 是放進第一隻之前的種子和前一抽；items 照順序排，
// 每一隻都記下當時的卡池、格子、角色和抽完後的種子，之後換卡池也不會變
// i、t 是格子，rr 代表拿到的是重抽後那隻，g 代表是確定超激，seg 是第幾次點加進來的
// v 是存檔格式的版本（舊版存的接不上，重新整理時會清掉）
const emptyCart = () => ({ base: null, items: [], v: 2 });
let cart = load('cart', emptyCart());   // 內容在 restore() 檢查，壞掉的就清掉
let cartOpen = false;
let cartHideTimer = null;

// 清空購物車並存起來
function clearCart() {
  cart = emptyCart();
  save('cart', cart);
}

function addToCart(items) {
  const event = currentEvent();
  if (!cart.items.length) cart.base = { seed: seedValue(), last: lastPull, show: lastShow };
  const prev = cart.items[cart.items.length - 1];
  const seg = (prev && prev.seg || 0) + 1;
  for (const it of items) {
    cart.items.push({
      event: event.k,
      eventName: event.sn || event.n,
      at: it.at,
      rarity: it.cat.rarity,
      id: it.cat.id,
      name: catName(it.cat.id),
      seed: it.seed,
      last: lastOf(it.cat),
      i: it.i, t: it.t, rr: !!it.rr, g: !!it.g, start: it.start, next: it.next,
      seg,
    });
  }
  changed();
}

// 購物車變了：種子不換，但下一抽之後要照新的最後一隻重算
function changed() {
  if (!cart.items.length) cart.base = null;
  cart.v = 2;
  save('cart', cart);
  render();
}

// 「拿掉最後一隻」要拿掉幾隻：拿到最後一隻顯示出來的角色為止，
// 它後面的常駐也一起拿掉（路線要接得上）；整車都是常駐就全部拿掉
function popCount() {
  const items = cart.items;
  for (let k = items.length - 1; k >= 0; k--) {
    if (important(items[k])) return items.length - k;
  }
  return items.length;
}

function removeLast() {
  if (!cart.items.length) return;
  cart.items = cart.items.slice(0, cart.items.length - popCount());
  changed();
}

// 結帳：整車記進紀錄，表格這時才換成最後一隻抽完的種子
function checkout() {
  if (!cart.items.length) return;
  const end = cart.items[cart.items.length - 1];
  const eventNames = [...new Set(cart.items.map(it => it.eventName))];
  const hist = loadHist();
  hist.unshift({
    time: Date.now(),
    event: cart.items[0].event,
    eventName: eventNames.join('、'),
    from: cart.base.seed,
    to: end.seed,
    prevLast: cart.base.last,
    prevShow: cart.base.show || null,
    // 舊的購物車沒有名字，只存 [稀有度, 角色編號]
    cats: cart.items.map(it => it.name ? [it.rarity, it.id, it.name] : [it.rarity, it.id]),
  });
  saveHist(hist);
  clearCart();
  cartOpen = false;
  lastShow = { id: end.id, rarity: end.rarity, name: end.name };   // 舊的購物車沒有名字，存檔時會自動省略
  applySeed(end.seed, end.last, true);
  // 結帳後把最後一隻也記下來，重新整理還是照它算
  saveNow();
}

// 推車圖示：自己畫的線條
const CART_ICON = svgIcon(30, '<path d="M2 3h3l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 7H6.2"/>'
  + '<circle cx="9.5" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/>');

// 右下角：推車按鈕（徽章是顯示出來的角色有幾隻）、短暫提示，打開時上面是購物車面板
// 購物車裡每一隻都留著（算種子、前一抽、拿掉、結帳都要用），但常駐的不列出來，只寫有幾隻
function drawCart() {
  const box = document.getElementById('cart');
  const old = box.querySelector('.panel');   // 上一次畫的面板（關的時候要讓它淡出）
  box.innerHTML = '';
  const n = cart.items.length;
  const shown = cart.items.filter(important);
  const hidden = n - shown.length;

  const btn = actButton('toggle');
  btn.id = 'cartBtn';
  btn.innerHTML = CART_ICON;
  btn.setAttribute('aria-label', `購物車 ${shown.length} 隻` + (hidden ? `，另有常駐 ${hidden} 隻` : ''));
  if (shown.length) btn.append(el('span', 'badge count', shown.length > 99 ? '99+' : shown.length));
  const row = el('div', 'row');
  // 點到走不到的格子時，推車左邊短暫出現提示
  if (notice) row.append(el('div', 'tip', notice));
  row.append(btn);
  box.append(row);

  if (!cartOpen) {
    // 剛關上：舊的面板留著播完淡出再拿掉；淡出時點不到它，點擊會穿過去
    if (old && motionOK()) {
      if (!old.classList.contains('out')) {
        old.classList.remove('in');
        old.classList.add('out');
        clearTimeout(cartHideTimer);
        cartHideTimer = setTimeout(() => old.remove(), MOTION_MS);
      }
      box.prepend(old);
    }
    return;
  }
  clearTimeout(cartHideTimer);
  const panel = el('div', 'panel');
  // 剛打開（之前沒開、或正在淡出）才播淡入；開著的時候重畫不再播
  if ((!old || old.classList.contains('out')) && motionOK()) panel.classList.add('in');
  if (!n) {
    panel.append(el('p', 'empty', '購物車是空的，點格子加入，再點一次取消。'));
  } else {
    const ol = el('ol');
    for (const it of shown) {
      const li = el('li');
      const name = el('span', 'k' + it.rarity, catName(it.id, it.name));
      name.lang = 'ja';   // 角色名是日文，用日文字型
      li.append(el('small', '', it.at), name, el('i', '', it.eventName));
      ol.append(li);
    }
    panel.append(ol);
    if (!shown.length) panel.append(el('p', 'end', `這次都是常駐（${hidden} 隻）`));
    else if (hidden) panel.append(el('p', 'end', `另有常駐 ${hidden} 隻`));
    // 表格不會跟著換，所以在這裡寫出抽完購物車後的種子
    panel.append(el('p', 'end', `結帳後種子：${cart.items[n - 1].seed}`));
    const acts = el('div', 'acts');
    const k = popCount();
    acts.append(
      actButton('pop', k > 1 ? `拿掉最後一隻（含常駐共 ${k} 隻）` : '拿掉最後一隻'),
      actButton('checkout', `結帳（${n} 抽）`),
    );
    panel.append(acts);
  }
  box.prepend(panel);
  // 打開時捲到最後一隻
  const ol = panel.querySelector('ol');
  if (ol) ol.scrollTop = ol.scrollHeight;
}

function onCartClick(e) {
  // 點到推車裡的圖示線條時，往上找到有 data-act 的按鈕
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  if (act === 'toggle') {
    cartOpen = !cartOpen;
    if (cartOpen) { closeHist(); closeHelp(); }
    draw();
  }
  else if (act === 'pop') removeLast();
  else if (act === 'checkout') checkout();
}

// ==== 紀錄 ====
// 結帳過的每一次都記下來（最多 100 筆），面板裡顯示最近 20 筆；最新那筆可以復原

let histOpen = false;
let clearArmed = false;   // 清除要按兩次，避免按錯
let clearTimer = null;

// 左下角的紀錄按鈕：時鐘加一個往回轉的箭頭
const HIST_ICON = '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3 3.8v4.4h4.4"/><path d="M12 7.5V12l3 2"/>';

// 紀錄裡壞掉的那幾筆不顯示，下次存紀錄時就會拿掉；好的照常留著
function loadHist() {
  return load('hist', [], Array.isArray).filter(isHist);
}
function saveHist(hist) {
  save('hist', hist.slice(0, 100));
}

function drawHist() {
  const box = document.getElementById('hist');
  const hist = loadHist();
  box.innerHTML = '';
  showPanel(box, histOpen);
  document.getElementById('histBtn').setAttribute('aria-expanded', String(histOpen));
  // 面板最上面：標題和關閉
  const head = el('div', 'head');
  head.append(el('h2', '', '紀錄'), actButton('close', '關閉'));
  box.append(head);
  if (!hist.length) {
    box.append(el('p', 'empty', '還沒有紀錄，結帳後會記在這裡。'));
    return;
  }
  const pad = n => String(n).padStart(2, '0');
  const ol = el('ol');
  hist.slice(0, 20).forEach((h, n) => {
    const li = el('li');
    const d = new Date(h.time);
    const when = `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const meta = el('div', 'meta', `${when}・${h.eventName}・${h.cats.length} 抽・種子 ${h.from} → ${h.to}`);
    // 跟購物車一樣，常駐的稀有、激稀有不列出來，只寫有幾隻
    const cats = el('div');
    cats.lang = 'ja';
    const list = h.cats.filter(([rarity, id]) => important({ rarity, id }));
    for (const [rarity, id, name] of list) cats.append(el('span', 'k' + rarity, catName(id, name)));
    const hidden = h.cats.length - list.length;
    if (hidden) cats.append(el('small', 'more', list.length ? `另有常駐 ${hidden} 隻` : `都是常駐（${hidden} 隻）`));
    li.append(meta, cats);
    if (n === 0) {
      const acts = el('div', 'acts');
      acts.append(actButton('undo', '復原這筆'));
      li.append(acts);
    }
    ol.append(li);
  });
  box.append(ol);
  // 清除全部紀錄：小按鈕放在面板最下面；按第一次變紅色，再按一次才清除
  box.append(actButton('clear', clearArmed ? '再按一次清除' : '清除全部紀錄', 'clear' + (clearArmed ? ' armed' : '')));
}

// 按第一次：變紅色等第二次；3 秒沒再按就恢復原樣
function armClear() {
  clearArmed = true;
  clearTimeout(clearTimer);
  clearTimer = setTimeout(disarmClear, 3000);
}
function disarmClear() {
  clearTimeout(clearTimer);
  if (!clearArmed) return;
  clearArmed = false;
  drawHist();
}

function onHistClick(e) {
  const btn = e.target.closest ? e.target.closest('[data-act]') : e.target;
  const act = btn && btn.dataset.act;
  if (act === 'close') {
    histOpen = false;
    clearArmed = false;
    drawHist();
  } else if (act === 'undo') {
    // 復原最新一筆：拿掉這筆紀錄，回到那次結帳前的種子、前一抽和活動
    const hist = loadHist();
    const h = hist.shift();
    clearCart();
    saveHist(hist);
    clearArmed = false;
    const i = data.events.findIndex(ev => ev.k === h.event);
    if (i >= 0) document.getElementById('event').value = i;
    lastShow = h.prevShow || null;
    applySeed(h.from, h.prevLast);
    saveNow();
  } else if (act === 'clear') {
    if (!clearArmed) {
      armClear();
    } else {
      clearTimeout(clearTimer);
      clearArmed = false;
      saveHist([]);
    }
    drawHist();
  }
}

// ==== 種子碼取得說明 ====
// 種子碼欄位右邊的小字「種子碼取得？」打開說明面板；說明的內容直接寫在 index.html 的 #help 裡

let helpOpen = false;

function setHelp(open) {
  helpOpen = open;
  showPanel(document.getElementById('help'), open);
  document.getElementById('helpBtn').setAttribute('aria-expanded', String(open));
}

function initHelp() {
  document.getElementById('helpBtn').addEventListener('click', () => {
    const open = !helpOpen;
    if (open) { closeCart(); closeHist(); }
    setHelp(open);
  });
  document.getElementById('help').addEventListener('click', e => {
    const btn = e.target.closest && e.target.closest('[data-act]');
    if (btn && btn.dataset.act === 'close') setHelp(false);
  });
}

// ==== 主題 ====
// 每次打開都是「系統」，按右上角的按鈕在 系統 → 淺色 → 深色 之間切換，不存起來

const THEMES = [['auto', '系統'], ['light', '淺色'], ['dark', '深色']];

// 主題的圖示：淺色是太陽（空心加光芒），深色是月亮（填滿）
// 系統是同一個太陽和月亮各縮成一半，放在左上和右下，中間一條斜線分開
const SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>';
const MOON = '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" fill="currentColor"/>';
const THEME_ICON = {
  // scale(0.5) 會把圓、光芒、間隙、線寬一起縮一半，所以形狀和大的完全一樣
  // 整個圖示畫大一點（28px），縮小後的線才不會太細
  auto: svgIcon(28,
    '<g transform="translate(-0.4 -0.4) scale(0.5)">' + SUN + '</g>'
    + '<path d="M20.5 3.5L3.5 20.5" stroke-width="1.8"/>'
    + '<g transform="translate(11.99 11.81) scale(0.5)">' + MOON + '</g>'),
  light: svgIcon(24, SUN),
  dark: svgIcon(24, MOON),
};
let theme = 'auto';

// 手機瀏覽器狀態列（最上面那條）的顏色，跟頁面底色一樣
// index.html 裡淺色、深色各有一個，用 media 跟著系統；手動選了淺色或深色時，兩個都換成那個主題的顏色
// 改底色時要三個地方一起改：style.css 的 --bg、index.html 的 theme-color、這裡
const BAR_COLOR = { light: '#fff6e0', dark: '#231a2e' };
function setBarColor(t) {
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    const own = meta.media.includes('light') ? 'light' : 'dark';
    meta.content = BAR_COLOR[t === 'auto' ? own : t];
  }
}

function setTheme(t) {
  if (t === 'auto') document.documentElement.removeAttribute('data-t');
  else document.documentElement.setAttribute('data-t', t);
  setBarColor(t);
  const text = '主題：' + THEMES.find(x => x[0] === t)[1];
  const btn = document.getElementById('theme');
  btn.innerHTML = THEME_ICON[t];
  btn.setAttribute('aria-label', text);
  btn.title = text;   // 電腦上滑鼠停著會顯示現在是哪個主題
}

function initTheme() {
  theme = 'auto';
  setTheme(theme);
  document.getElementById('theme').addEventListener('click', () => {
    const i = THEMES.findIndex(x => x[0] === theme);
    theme = THEMES[(i + 1) % THEMES.length][0];
    setTheme(theme);
  });
}

// ==== 開始 ====

// 讀 data.json：網路斷掉、伺服器回錯誤（不是 200）或檔案壞掉讀不出來，都回傳 null
async function loadData() {
  try {
    const res = await fetch('data.json');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } catch (e) {
    return null;
  }
}

// 資料讀不到：跳出一張小卡和「重新整理」按鈕，後面變暗
// 頁尾的免責聲明搬到畫面最下面、放在變暗的範圍外面，小卡在上面剩下的空間置中，兩個不會疊在一起
// 沒有資料網站就不能用，所以沒有關閉，點外面、按 Esc 都不會關；後面的頁面也點不到、Tab 不到
// 紀錄按鈕要靠資料才能顯示角色名字，先藏起來
function showLoadError() {
  document.getElementById('histBtn').style.display = 'none';
  document.querySelector('main').inert = true;
  const card = el('div', 'card');
  card.setAttribute('role', 'alertdialog');
  card.setAttribute('aria-modal', 'true');
  const btn = el('button', '', '重新整理');
  btn.type = 'button';
  btn.addEventListener('click', () => location.reload());
  card.append(el('p', '', '資料載入失敗，請重新整理'), btn);
  const dim = el('div', 'dim');   // 變暗的遮罩
  dim.append(card);
  const box = el('div', 'load-error');
  box.append(dim, document.querySelector('footer'));
  document.body.append(box);
  btn.focus();
}

// 選單：卡池（已經結束的不放）和預測幾列
// 比邊框用的卡池：選單裡所有的活動（今天開著的和之後的），白金、傳說券那種一定是超激以上的不算
let comparePools = [];
function setComparePools() {
  comparePools = data.events.filter(ev => !ev.p).map(ev => makePool(ev, data));
}

function fillSelects() {
  // 結束日是今天或之後的才留（用手機當地的日期，跟 update_data.js 一樣）
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const alive = data.events.filter(ev => ev.e >= today);
  if (alive.length) data.events = alive;   // 資料太舊、全部都結束了的話，就照原本的顯示
  const select = document.getElementById('event');
  data.events.forEach((ev, i) => {
    const end = ev.e.startsWith('2030') ? '' : ev.e;   // 2030 年結束的是常駐卡池，不寫結束日
    const opt = el('option', '', `${ev.s} ~ ${end} ${ev.sn || ev.n}`);
    opt.value = i;
    select.appendChild(opt);
  });
  const countBox = document.getElementById('count');
  for (const c of COUNTS) {
    const opt = el('option', '', `${c} 列`);
    opt.value = c;
    countBox.appendChild(opt);
  }
  countBox.value = count;
}

function bindEvents() {
  // 按 Enter（或鍵盤上的「完成」）：不重新整理頁面，收起鍵盤；種子已經在輸入時算好了
  document.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    if (document.activeElement) document.activeElement.blur();
  });
  // iPhone 點旁邊空白處不會自己收鍵盤：點到輸入框、選單以外的地方，就讓輸入框失去焦點
  document.addEventListener('pointerdown', e => {
    const focused = document.activeElement;
    if (!focused || focused.tagName !== 'INPUT') return;
    if (e.target.closest && e.target.closest('input, select, textarea')) return;
    focused.blur();
  });
  // 換卡池：種子和前一抽都沒變，直接換卡池重算（購物車的路線照樣標在原本的格子）
  document.getElementById('event').addEventListener('change', () => render());
  document.getElementById('count').addEventListener('change', e => {
    count = Number(e.target.value);
    render();
  });
  // 改種子：位置全變了，前一抽改回預測；購物車的路線接不上了，所以會清空
  document.getElementById('seed').addEventListener('input', () => {
    lastPull = 'auto';
    lastShow = null;
    if (cart.items.length) clearCart();
    saveNow();
    render();
  });
  // 自己改前一抽：照選的重算表格，點過的格子保留
  document.getElementById('last').addEventListener('change', e => {
    const v = e.target.value;
    if (v === 'got') return;   // 選回實際抽到的那隻，不用變
    lastPull = v === 'auto' ? 'auto' : Number(v);
    lastShow = null;
    saveNow();
    render();
  });
  document.getElementById('table').addEventListener('click', onTableClick);
  document.getElementById('cart').addEventListener('click', onCartClick);
  document.getElementById('hist').addEventListener('click', onHistClick);
  // 這個在其他點擊處理之前先跑（capture）：
  // ・「再按一次清除」時點了別的地方，就恢復原樣
  // ・有面板開著時，點面板以外的地方只關面板，這一下不做別的事（避免順便點到格子）
  document.addEventListener('click', e => {
    const t = e.target;
    const inside = sel => !!(t.closest && t.closest(sel));
    const btn = t.closest && t.closest('[data-act]');
    if (clearArmed && !(btn && btn.dataset.act === 'clear')) disarmClear();
    if (!cartOpen && !histOpen && !helpOpen) return;
    // 點面板裡面、推車按鈕、紀錄按鈕、說明的小字：照原本的處理
    if (inside('#cart') || inside('#hist') || inside('#histBtn') || inside('#help') || inside('#helpBtn')) return;
    e.stopPropagation();
    e.preventDefault();
    closeCart();
    closeHist();
    closeHelp();
  }, true);
  // 左下角的紀錄按鈕：打開或關上紀錄面板
  const histBtn = document.getElementById('histBtn');
  histBtn.innerHTML = svgIcon(30, HIST_ICON);
  histBtn.addEventListener('click', () => {
    histOpen = !histOpen;
    clearArmed = false;
    if (histOpen) { closeCart(); closeHelp(); }
    drawHist();
  });
}

// 重新整理時接回上次的位置：購物車還在的話，回到那張表（種子、前一抽、活動），路線照樣標出來；
// 購物車空的話，用結帳、復原或自己選前一抽時存下來的位置
function restore() {
  const now = load('now', null, isSpot);
  // 購物車存檔壞掉，或是舊版存的（格子位置算法不同，接不上），就清掉
  if (!isCart(cart) || (cart.items.length && cart.v !== 2 && !(cart.table && cart.table.from === 0))) clearCart();
  if (cart.items.length) {
    // 回到購物車開始時的種子，活動照最後一隻抽的那個
    const end = cart.items[cart.items.length - 1];
    const k = data.events.findIndex(ev => ev.k === end.event);
    const base = cart.base;
    if (k >= 0) {
      document.getElementById('event').value = k;
    } else {
      // 那個卡池已經結束、選單裡沒有了：這車接不上，直接清掉（不寫進紀錄），種子停在購物車開始時的位置
      clearCart();
    }
    lastShow = base.show || null;
    applySeed(base.seed, base.last, true);
  } else if (now) {
    lastShow = now.show || null;
    applySeed(now.seed, now.last, true);
  } else {
    render();
  }
}

async function init() {
  // 以前的版本會存主題和列數，現在每次都從「系統」、77 列開始，舊的清掉
  try { localStorage.removeItem('count'); localStorage.removeItem('theme'); } catch (e) {}
  initTheme();
  initHelp();
  data = await loadData();
  if (!data) return showLoadError();
  fillSelects();
  setComparePools();
  bindEvents();
  drawHist();
  restore();
}

init();
