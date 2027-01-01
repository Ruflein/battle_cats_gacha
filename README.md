# <img src="favicon.svg" width="32" align="absmiddle"> Nya Gacha Forecast

**English** · [繁體中文](README.zh-TW.md)

A gacha roll predictor for the Japanese version of The Battle Cats

Website: https://battle-cats-gacha.ruflein.workers.dev (in Chinese, named 喵戰轉蛋預報)

## Features

- **Roll prediction:** enter your seed, pick an event and see what every upcoming roll gives you
- **Cart:** tap cells in the table to plan your route, then check out to save it to your history
- **History:** keeps the cats you have rolled, and the next visit picks up where you left off

## How to get your seed

Use [Battle Cats Rolls](https://bc.godfat.org/) by godfat

1. Open Battle Cats Rolls and go to the Seek page
2. Select the event you rolled most recently
3. Enter the last 10 cats you got from that event, in order

Paste the seed into this site and check that the first few rolls match before you trust the rest

## Run it on your computer

The page has to be opened through a local server

- **Mac / Linux:** `python3 -m http.server 8000`
- **Windows:** `py -m http.server 8000`
- **Node.js:** `npx serve -l 8000`

Then open http://localhost:8000 in your browser

## Update the event data

The event data is in `data.json`, which `update_data.js` generates from the data of Battle Cats Rolls

To update it by hand, install [Node.js](https://nodejs.org/) and run this in the project folder

```sh
npm install
node update_data.js
```

## Files

| File | What it does |
| --- | --- |
| `index.html` | the page itself |
| `style.css` | styles |
| `app.js` | interface, cart and history |
| `core.js` | roll prediction |
| `update_data.js` | generates `data.json` |
| `data.json` | event and cat data |

## Credits and license

- The prediction algorithm and the event data come from [battle-cats-rolls](https://gitlab.com/godfat/battle-cats-rolls) by godfat, with the algorithm reimplemented in JavaScript
- This project uses the [Apache License 2.0](LICENSE), the same as the original
- The font is [jf open 粉圓 (Huninn)](https://github.com/justfont/open-huninn-font), under the SIL Open Font License 1.1

## Disclaimer

This is an unofficial tool and is not affiliated with PONOS Corp.  
The Battle Cats and its names and characters are copyrighted by PONOS Corp.  
Predictions are for reference only
