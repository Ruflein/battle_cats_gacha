// update_data.js：從 battle-cats-rolls 下載日版資料，整理成網站用的 data.json
// 用法：第一次先 npm ci 裝好套件（js-yaml），之後 npm run update（等於 node update_data.js）
const fs = require('fs');
const yaml = require('js-yaml');

// 原作者專案裡的日版資料（卡池、活動、角色）
const SOURCE = 'https://gitlab.com/godfat/battle-cats-rolls/-/raw/master/build/bc-jp.yaml';

async function main() {
  // 下載失敗（伺服器回錯誤）就直接停下來，不會寫出壞掉的 data.json
  const res = await fetch(SOURCE);
  if (!res.ok) throw new Error(`下載失敗：HTTP ${res.status}`);
  const src = yaml.load(await res.text());

  const today = new Date().toISOString().slice(0, 10);   // 今天，YYYY-MM-DD

  // 1. 活動：只留還沒結束的，欄位縮短成網站用的名字
  //    k 代號、s 開始、e 結束、n 名稱、g 卡池編號、r 稀有/激稀有/超激的機率、
  //    gu 確定超激要幾抽（11 抽、15 抽階梯或沒有）、p 白金/傳說券的種類、sn 卡池名稱
  const events = [];
  for (const [k, e] of Object.entries(src.events)) {
    if (e.end_on < today) continue;
    events.push({
      k,
      s: e.start_on,
      e: e.end_on,
      n: e.name,
      g: e.id,
      r: [e.rare, e.supa, e.uber],
      gu: e.guaranteed ? 11 : (e.step_up ? 15 : 0),
      p: e.platinum || null,
      sn: src.gacha[e.id]?.name || null,
    });
  }

  // 2. 白金和傳說券：每一種只留現在這期（已經開始的裡面最新的那個），還沒開始的也留著
  const current = {};
  for (const ev of events) {
    if (!ev.p || ev.s > today) continue;
    if (!current[ev.p] || ev.s > current[ev.p].s) current[ev.p] = ev;
  }
  const active = events.filter(ev => !ev.p || ev.s > today || current[ev.p] === ev);

  // 3. 留下的活動用到的卡池，和卡池裡每隻角色的 [稀有度, 名字]
  const pools = {};
  const cats = {};
  for (const ev of active) {
    const list = src.gacha[ev.g]?.cats;
    if (!list) continue;
    pools[ev.g] = list;
    for (const id of list) {
      const c = src.cats[id];
      if (c) cats[id] = [c.rarity, c.name[0]];
    }
  }

  // 4. 名字表：卡池結束、從上面拿掉之後，紀錄還是查得到名字
  //    原始資料保留了 2018 年以來所有的卡池，每次都整份重新產生（不用舊的 data.json，在哪裡跑結果都一樣）
  //    cats：任何卡池裡出現過的角色；pools：任何活動用過的卡池（以前結束的也算）
  const names = { cats: {}, pools: {} };
  for (const g of Object.values(src.gacha)) {
    for (const id of g.cats || []) {
      const name = src.cats[id]?.name?.[0];
      if (name) names.cats[id] = name;
    }
  }
  for (const e of Object.values(src.events)) {
    const name = src.gacha[e.id]?.name;
    if (name) names.pools[e.id] = name;
  }

  fs.writeFileSync('data.json', JSON.stringify({ events: active, pools, cats, names }) + '\n');   // 檔案最後留一個換行
  const count = o => Object.keys(o).length;
  console.log(`Events ${active.length}, pools ${count(pools)}, cats ${count(cats)}, `
    + `names: cats ${count(names.cats)}, pools ${count(names.pools)}`);
}

main();
