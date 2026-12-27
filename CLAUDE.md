# CLAUDE.md

MakeWords is a 2-player crossword tile game for phones: against the computer, two players on one phone, or online. [README.md](README.md) has the rules, every script section, every field of the state `S`, and the word list format.

## Hard limits

- Everything ships in one file, `index.html`: plain JavaScript, no framework, no build step, no dependencies to install. The only outside resources are the Baloo 2 font and, for online play, Trystero and its signing library from jsDelivr (pinned versions) and the public Nostr relays.
- Mobile first: the whole game screen must fit without scrolling from 360x560 up. Light mode only.
- Never use the name Scrabble or its branding in the game.

## Working with index.html

**The word list and the word meanings are two very long lines near the end of the file** (inside `<script id="dict">` and `<script id="meanings">`). Don't print them:

- Read the file in ranges and stop before those lines.
- Cut long lines when searching: `grep -n 'doMove' index.html | cut -c1-200`
- Change the file with small edits. Never rewrite it whole.

Find your way with the section marks: `grep -n '^// ----\|^/\* ----' index.html`

## Commands

```sh
python -m http.server 8000   # then open http://localhost:8000
```

Syntax check:

```sh
node -e "const h=require('fs').readFileSync('index.html','utf8');new Function(h.split('<script>')[1].split('</script>')[0]);console.log('syntax ok')"
```

Words and meanings (never edit the packed lines by hand; details in README.md):

```sh
node tools/words.js remove try < words.txt   # what would go; without "try" it takes them out
node tools/words.js test                     # after changing the Word list section or the tools
node tools/meanings.js pack                  # after editing tools/meanings.txt: checks it, then packs it
```

There is no test suite in the repo. Check changes in a browser at phone size with touch, for example 360x640 and 390x844. `S` and all functions are global, so you can set up any situation from the console.

## How it works

- `S` holds the whole game and the current screen. Change it, then call `render()`, which also saves the game.
- `showTurn()` opens the screen for whoever's turn it is. `openPage(name)` leaves the game for a page such as the menu.
- `SCREENS[name]()` returns the HTML of a full-screen page. The game itself (`play` and `ai` screens) is drawn by `renderGame()`. The `ai` screen means the other side is playing: the computer or the online rival.
- Tappable elements carry `data-a="name"`, which runs `ACT[name](element)`.
- Every move by every player goes through `doMove()`. It returns `''`, or the reason the move was refused.
- `checkPlay()` holds the placing and scoring rules and changes nothing.
- `refuse(message)` tells the player why something can't be done.
- `store` is the only code that touches `localStorage`.

## Easy to break

- **`rnd()` is only for the bag.** Online, both phones draw from the same seed. Any extra call makes the two games drift apart, so use `Math.random()` for everything else.
- **Don't reorder `pl.rack` in online games.** The order on screen is kept apart, in `S.order`.
- **After every `await`, check that the game is still the same** (`S===g`) before touching it. The player may have left.
- **The board is patched, not rebuilt.** Replacing its elements would kill a drag in progress.
- **Messages from the online rival aren't trusted.** They go through `cleanMsg()`, and nothing from them reaches `innerHTML` unchecked.
- **Online, the rival is often away.** The game must stay playable without a link (`NET.peer` is null). Moves then travel through the mailbox: `boxPut()` sends, `boxTake()` receives.
- **Keep the signing library on the version Trystero loads** (`SECP`), so it is only downloaded once.
- **A reload or an exit to the menu must not send `bye`.** Only End game ends an unfinished online game (`netLeave()`). Exiting keeps it to resume later (`netExit()`).
- **The tools run two sections of `index.html`**, Word list and Word meanings, on their own. Keep those names, and don't use anything from other sections in them (`randomWord()`, which the tools don't call, is the exception).
- **Changing the saved data?** Raise `SAVE_VER` (local games) or the `v` in `netSave()` and `loadNet()` (online games).
- **No app versions.** Assume everyone is on the latest version. Don’t change `APP_ID` or add code to support older versions when the rules, the word list or the online messages change.
- **The computer plays fair.** It must not look at the rival's rack or the order of the bag.
- **One word list for everyone.** Players, the computer and hints all use the same words. If a word isn’t fit for one of them, take it out of the list; don’t flag it or filter it in code. The list must suit an 8 year old, with no letter names (EN), ancient words (LO) or very uncommon foreign words (XU).
- **Meanings must suit an 8 year old too.** One short, plain sentence each. If you aren’t sure of a meaning, use `-` in `tools/meanings.txt` and the game shows no link.

## Style

- Compact code like the rest of the file, in sections marked `// ---- Name ----`.
- Comments are short and simple, readable at a glance. Say why, not what.
- Text in the game: plain, friendly, short, sentence case, curly apostrophes (’).
- Colors only through the CSS variables on `:root`. Respect `prefers-reduced-motion`.
- Update README.md when a section, a state field or a rule changes.
