// core.js：轉蛋的算法（不碰畫面）
// 跟原本 battle-cats-rolls 的算法一樣，只是改用 JavaScript 寫

// ---- 亂數 ----

// 往後推一步：xorshift32
function advance(x) {
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 15;
  return x >>> 0;
}

// 往回推一步：advance 的反運算
function retreat(x) {
  x ^= x << 15;
  x ^= x << 30;
  x ^= x >>> 17;
  x ^= x << 13;
  x ^= x << 26;
  return x >>> 0;
}

// ---- 卡池和單抽 ----

const TRACKS = ['A', 'B'];

// 把活動的卡池整理成 { rates: [稀有, 激稀有, 超激] 的機率, slots: 各稀有度的角色清單, guaranteed: 幾連確定 }
function makePool(event, data) {
  const slots = { 2: [], 3: [], 4: [], 5: [] };
  for (const id of data.pools[event.g]) {
    const cat = data.cats[id];   // 資料裡缺這隻角色的話跳過，不要讓整個網站停住
    if (cat && slots[cat[0]]) slots[cat[0]].push(id);
  }
  return { rates: event.r, slots, guaranteed: event.gu };
}

// 用 0～9999 的分數決定稀有度：2 稀有、3 激稀有、4 超激、5 傳說
function pickRarity(score, [rare, supa, uber]) {
  if (score < rare) return 2;
  if (score < rare + supa) return 3;
  if (score < rare + supa + uber) return 4;
  return 5;
}

// 用這個數在這個卡池決定稀有度（分數是數字除以 10000 的餘數）
function rarityOf(pool, raritySeed) {
  return pickRarity(raritySeed % 10000, pool.rates);
}

// 這一格的位置在這些卡池裡最高能抽到的稀有度（至少是 floor）：稀有度只看這格的亂數和各卡池的機率
// 抽到的稀有度在那個卡池裡沒有角色的話不算
function bestRarity(pools, raritySeed, floor) {
  let best = floor;
  for (const pool of pools) {
    const rarity = rarityOf(pool, raritySeed);
    if (rarity > best && pool.slots[rarity].length) best = rarity;
  }
  return best;
}

// 一抽：第一個數決定稀有度，第二個數決定是這個稀有度裡的哪一隻
function rollCat(pool, raritySeed, slotSeed) {
  const rarity = rarityOf(pool, raritySeed);
  const list = pool.slots[rarity];
  const slot = slotSeed % list.length;
  return { rarity, id: list[slot], slot, raritySeed, slotSeed };
}

// 預測上一抽是哪一隻（假設是在同一個卡池單抽）：
// 現在的種子就是上一抽挑角色用的數，再往前一個數決定了它的稀有度。這個稀有度沒有角色就回傳 null
function predictLast(pool, seed) {
  const rarity = rarityOf(pool, retreat(seed));
  const list = pool.slots[rarity];
  if (!list.length) return null;
  return { id: list[seed % list.length], rarity };
}

// 算重抽用的上一抽：只有稀有會重複，所以是稀有就回傳它的編號，其他都是 0
function guessLast(pool, seed) {
  const cat = predictLast(pool, seed);
  return cat && cat.rarity === 2 ? cat.id : 0;
}

// ---- 重抽 ----

// 跟上一抽是同一隻稀有：要重抽
function isDupe(cat, last) {
  return last !== null && cat.rarity === 2 && cat.id === last.id;
}

// 重抽：把重複的那隻從清單拿掉，用下一個數重新挑，直到挑到不一樣的；steps 是多用了幾個數
function reroll(pool, cat) {
  const list = pool.slots[cat.rarity].slice();
  const times = list.filter(id => id === cat.id).length;
  let seed = cat.slotSeed;
  let slot = cat.slot;
  for (let steps = 1; steps <= times; steps++) {
    seed = advance(seed);
    list.splice(slot, 1);
    slot = seed % list.length;
    if (list[slot] !== cat.id) return { id: list[slot], rarity: cat.rarity, steps, slotSeed: seed };
  }
  return null;
}

// 重抽後跳到哪一格：多用了 steps 個數，就往後跳過那麼多格（A、B 兩軌交錯）
// 把格子照 1A、1B、2A、2B… 排成一排來算：一般是往後 2 格（同一軌下一列），再多跳 steps 格
function jumpTo(row, track, steps) {
  const n = 2 * row + TRACKS.indexOf(track) + 2 + steps;
  return { row: Math.floor(n / 2), track: TRACKS[n % 2] };
}

// rows 裡 { row, track } 那一格（超出表格就是 undefined）
function cellIn(rows, to) {
  return rows[to.row]?.[to.track];
}

// 從第 i 列 t 軌抽到 cat 之後，下一抽在哪一格、拿到哪一隻（走出表格就回傳 null）
// 一般是同一軌下一列；重抽過就跳到 jumpTo 算出的格子；下一格跟這隻重複就拿重抽後那隻
function nextPull(rows, i, t, cat) {
  const to = cat.steps ? jumpTo(i, t, cat.steps) : { row: i + 1, track: t };
  const target = cellIn(rows, to);
  if (!target) return null;
  const got = isDupe(target, cat) && target.rerolled ? target.rerolled : target;
  return { i: to.row, t: to.track, cat: got };
}

// ---- 確定超激 ----

// 每一格（和它重抽後那隻）如果從這裡開始抽 g 連，第 g 抽會變成哪一隻超激、抽完之後接哪一格
function addGuaranteed(pool, rows) {
  const g = pool.guaranteed;
  if (!g) return;
  const ubers = pool.slots[4];
  for (let i = 0; i < rows.length; i++) {
    for (const t of TRACKS) {
      for (const start of [rows[i][t], rows[i][t].rerolled]) {
        if (!start) continue;
        let pos = { i, t, cat: start };
        for (let k = 1; k < g && pos; k++) pos = nextPull(rows, pos.i, pos.t, pos.cat);
        if (!pos) continue;
        const after = pos.t === 'A' ? { row: pos.i, track: 'B' } : { row: pos.i + 1, track: 'A' };
        if (!rows[after.row]) continue;
        // 第 g 抽只用稀有度那個數來挑超激
        const seed = rows[pos.i][pos.t].raritySeed;
        start.guaranteed = { id: ubers[seed % ubers.length], next: after };
      }
    }
  }
}

// ---- 整張表 ----

// 從 seed 開始算 count 列，每列有 A、B 兩格；lastId 是前一抽（稀有的編號，不是稀有就是 0）
function tracks(pool, seed, count, lastId = 0) {
  // 第 n 列：A 用第 2n-1、2n 個數，B 用第 2n、2n+1 個數
  const rows = [];
  let x = advance(seed);
  for (let n = 1; n <= count; n++) {
    const r1 = x;
    const r2 = advance(r1);
    const r3 = advance(r2);
    rows.push({
      A: rollCat(pool, r1, r2),
      B: rollCat(pool, r2, r3),
    });
    x = r3;
  }

  // 跟同一軌上一列重複的格子，先算好重抽後那隻
  for (let i = 1; i < rows.length; i++) {
    for (const t of TRACKS) {
      const cat = rows[i][t];
      if (isDupe(cat, rows[i - 1][t])) cat.rerolled = reroll(pool, cat);
    }
  }

  // 1A 和前一抽重複：要在下面檢查「重抽跳過去的格子」之前先做，
  // 這樣 1A 重抽後跳過去的那格也會被檢查到
  if (lastId && isDupe(rows[0].A, { id: lastId }) && !rows[0].A.rerolled) {
    rows[0].A.rerolled = reroll(pool, rows[0].A);
  }

  // 重抽後跳過去的那格，如果跟重抽後那隻重複，也要重抽
  for (let i = 0; i < rows.length; i++) {
    for (const t of TRACKS) {
      const r = rows[i][t].rerolled;
      if (!r) continue;
      const target = cellIn(rows, jumpTo(i, t, r.steps));
      if (target && !target.rerolled && isDupe(target, r)) target.rerolled = reroll(pool, target);
    }
  }

  addGuaranteed(pool, rows);
  return rows;
}

// 讓 Node 也能用（測試用）；瀏覽器裡沒有 module，這行不會做事
if (typeof module !== 'undefined') {
  module.exports = { TRACKS, advance, retreat, makePool, pickRarity, rarityOf, bestRarity, rollCat, predictLast, guessLast, isDupe, reroll, jumpTo, cellIn, nextPull, addGuaranteed, tracks };
}
