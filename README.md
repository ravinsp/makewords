# MakeWords

A 2-player crossword tile game for phones, made with AI. Play the computer, pass one phone between two people, or play a friend online.

Live page: https://ravinsp.github.io/makewords/

## Rules

- 100 tiles, 7 on each rack, on a 15x15 board with double and triple letter and word squares.
- Every word made in a turn must be in the word list. If one isn't, the play is refused and the player tries again; there is no lost turn.
- Using all 7 tiles in one turn earns 50 extra points. Blanks score 0.
- The Hint button suggests a random word the player's tiles can spell. It doesn't check whether the word fits on the board.
- The Shuffle button mixes the tiles on the rack. While tiles are on the board it becomes Clear, which takes them all back.
- The Try it button lets a player spell a word with their own tiles, see whether it's in the word list, and read its meaning. It never changes the game, so it also works while the rival plays.
- Swapping needs at least 7 tiles in the bag.
- The game ends when the bag is empty and one player has no tiles left, or after six turns in a row without points. Players lose the points left on their rack, and a player who went out gains their rival's. If the scores are level, whoever led before that wins.

## Running locally

There is no build step and no dependencies. Open `index.html` in a browser, or serve the folder:

```sh
python -m http.server 8000
```

Then open http://localhost:8000 in a browser.

The only external resources are the Baloo 2 font from Google Fonts and, for online play only, the [Trystero](https://github.com/dmotz/trystero) library and the [signing library](https://github.com/paulmillr/noble-secp256k1) it uses, both from jsDelivr, and a few public Nostr relays.

It needs a browser from 2023 or later (iOS 16.4+), because the word list is unpacked with `DecompressionStream`.

## Online play

"2 players, online" connects two browsers directly (WebRTC) with Trystero. Trystero finds the other player through free public Nostr relays, so there is no server to deploy and no API key.

- **Host:** taps *Create a game* and types a room name (up to 8 letters or numbers), then tells their friend the name, or taps *Invite a friend* to share a link (*Copy invite link* where the browser can't share).
- **Guest:** taps *Join a game* and types the same room name. The invite link (`#ROOM` at the end of the address) opens this page with the name filled in. If they have a saved online game, the menu opens instead, as that one must be finished or ended first.
- **Sync:** the host picks a random seed. Both browsers fill the bag with that seed, so they hold the same game. After that, each side sends only its moves. Every move that arrives is checked against the rules before it is used.
- **Playing at different times:** the two don't have to be online together. If the link is down, a player still takes their turn and can then exit. The move waits in a mailbox until the rival opens the game (see below). The menu shows whose turn it is.
- **Dropped connections:** the game goes on through the mailbox. Meanwhile each phone rejoins the room by itself, the two compare how many moves they have, and the one behind catches up. A reload or a closed tab also resumes by itself within a day; after that, the game waits on the menu instead. A secret shared by the two players stops anyone else from taking a seat.
- **Rematch:** either player can ask for one; the host deals it, and the first player alternates.
- **Leaving:** *Save and exit* keeps an unfinished game, with no time limit on the phone (though a browser may clear the data of a site that isn't visited for a while). The rival can still play their turn. The *2 players, online* button on the menu then shows the room name and goes back to that game. To start another online game, finish or end the saved one first.
- **Ending:** *End game for both players*, a small link, stops the game for good. It asks for a second tap first. A rival who is away finds out from the mailbox.

### The mailbox

Every move also goes to 8 public Nostr relays (`BOX_RELAYS`), so there is still no server or account of ours.

- **What is stored:** each player has one slot per game, holding their whole move list. A new post replaces the old one. It is encrypted with the secret the two players share, so nobody else can read it, though relays do see IP addresses and times.
- **Sending:** a move stays in the outbox (`makewordsOutbox`) until 2 relays hand it back. If that fails it is tried again, also from the menu or the next time the page opens. Opening a game sends our last move again, in case the relays lost it.
- **Reading:** while the rival is away the game listens to the relays, and so does the menu if there is a saved online game. Moves from the mailbox go through the same checks as moves from the link.
- **Expiry:** posts ask to be removed after 60 days.
- **Changing relays:** they come and go. If moves stop getting through, replace the dead ones in `BOX_RELAYS`. Everyone needs at least a few relays in common.
- **Starting a game or a rematch** still needs both players online at once, as that is when they get their shared secret and the seed.

Online play only works on a secure page: `https://` (like GitHub Pages) or `http://localhost`. To test on one computer, use two browser windows (one private) on localhost.

Limits: it's made for casual play between friends. Both browsers hold the full game state, so someone using the browser's developer tools could see the other player's tiles. Very strict networks (some corporate or mobile networks) can block direct WebRTC connections, because there is no TURN relay, and then a game can't start. There are no alerts when it's your turn. The relays are free and promise nothing, so a move can be late: if they all lose it, it arrives once the player who made it opens the game again.

## Codebase structure

```
makewords/
├── index.html        # The whole game: CSS, JavaScript, the word list and the meanings in one file
├── favicon.png       # Browser tab and home screen icon
├── tools/            # Scripts for the word list and the meanings (not needed to play)
│   ├── words.js      # Lists rare words, and takes words out
│   ├── meanings.js   # Checks the meanings and packs them into index.html
│   ├── meanings.txt  # The meanings as plain text
│   └── shared.js     # What both scripts use
├── CLAUDE.md         # Working rules, checks and pitfalls. Worth reading before changing the code.
└── README.md
```

The script is plain JavaScript (no framework), split into sections marked with `// ---- Section ----` comments. The packed word list and the packed meanings are two very long lines at the end of the file; everything you would edit comes before them.

### Styles (`<style>`)

- Color tokens on `:root`. Light mode only.
- Mobile-first layout capped at 520px wide. From top to bottom: the scores (you, the bag count, your rival) with the exit button, the board, the message, the rack, the buttons. The score of whoever's turn it is is filled in. On taller screens the Play button gets its own row (`--tools`). On a phone on its side, the board is on the left and the rest beside it.
- The board's size comes from one CSS variable for the square size, so letters and corners scale with it.
- Square and tile states: `.tw` `.dw` `.tl` `.dl` (bonus squares), `.tile`, `.new` (placed this turn), `.last` (last word played), `.blank`.

### Script sections

In the order they appear in the file:

| Section | What it does |
| --- | --- |
| **Helpers** | Small functions used everywhere. `store` reads and writes `localStorage`, and copes when it is full, blocked or damaged. |
| **Tiles and board** | Letter points and counts (`LETTERS`) and the bonus squares (`BONUS`). |
| **Word list** | Unpacks the list into a letter tree (`DICT`) once at start-up. `isWord()` looks a word up, and `randomWord()` picks one for the Hint button. |
| **Word meanings** | Unpacked a second after the word list. `meaningOf()` gives a word’s meaning, or null. `baseWords()` is the endings rule (JUMPED: JUMP). |
| **Rules** | `checkPlay(board, tiles)` checks a play and returns its words and score without changing anything. |
| **Win stats** | Win counts per mode, in `localStorage` under `makewordsStats`. Draws aren't counted. |
| **Saved game** | Games on this device are saved on every `render()`, one per mode (`makewordsGameAi`, `makewordsGameDuo`). A game left open reopens with the page. After *Save and exit* (`out`), its button on the menu resumes it. A mode's new game can only start once its saved one is finished or ended. |
| **Game state** | The global state `S`, `newGame()`, and the seeded random numbers (`rnd()`) that only the bag may use. `showTurn()` opens the right screen for whoever's turn it is. |
| **Moves** | `doMove()` is the one way to change a game, for every player: it checks, shares (online), applies and ends the turn. `endGame()` settles the scores. |
| **Computer's turn** | `startAi()` asks for a move, animates it and plays it. |
| **Screens** | `SCREENS` holds one function per full-screen page, and `ICON` the icons. `card()` makes a menu button, `party()` is the confetti at the end of a game. `render()` draws the current screen, and `openPage()` goes to a page outside a game. |
| **Input** | Tappable things carry `data-a="name"`, which runs `ACT[name]`. |
| **Game screen** | `renderGame()` draws the scores, board, rack, message, score preview and buttons. The board is patched, not rebuilt, so a redraw can't interrupt a drag. A word in the message is a link to its meaning (`setHint()`), shown over the game in a bottom sheet. |
| **Placing tiles** | Putting tiles down, taking them back, and what the game's buttons do. |
| **Try a word** | The Try it button's bottom sheet, drawn by `drawTry()`. What is being spelled is kept in `UI.word` and `UI.pick`, not in `S`. |
| **Keyboard** | Arrow keys on the board and rack, and Escape. |
| **Rival's move animation** | Tiles flying from the rival's score to the board. `popScore()`, in Game screen, then shows the points. |
| **Long-press tip** | The hold-for-info bubble. It also gives the last word’s meaning. |
| **Drag and drop** | Pointer handling for moving tiles between the rack and the board, and for sorting the rack. |
| **Computer player** (6 sections) | `aiMove()` finds every legal play and picks one to suit the level. The numbers that set each level's strength are at the top, with comments. It never looks at your rack or at the order of the bag. |
| **Online** (9 sections) | Room names, message checks, the saved online game (`makewordsOnline`), connecting and reconnecting, the mailbox for playing at different times, and the online screens. |
| **Start up** | Loads the word list, then reopens the game that was being played or shows the menu. |

### Game state (`S`)

The game:

| Field | Meaning |
| --- | --- |
| `ai`, `level` | vs-computer mode and its difficulty (`easy`, `normal`, `hard`). |
| `online`, `seat`, `gid`, `rs` | Online games: this browser's player (0 host, 1 guest), the game's seed, and the random generator's state. |
| `bag`, `board` | Tiles left to draw, and the 225 squares (`null` or a tile). |
| `pl[0]`, `pl[1]` | Players: `rack` (tiles) and `score`. |
| `cur`, `first`, `turn` | Whose turn it is, who started, and a turn counter. |
| `zeros` | Turns in a row without points. Six ends the game. |
| `moves` | Every move so far. Online, this and the seed rebuild the whole game. |
| `last`, `best` | The last word played, and the best scoring one. |
| `log` | What just happened, as a sentence. |
| `winner`, `end` | Set when the game is over. `winner` is -1 for a draw. `end` has the points left on each rack, and who went out. |

The turn in progress:

| Field | Meaning |
| --- | --- |
| `put` | Tiles placed on the board so far. |
| `sel` | The selected rack tile. |
| `mode`, `dsel` | `swap` or `pass` while that is being confirmed, and the tiles picked to swap. |
| `ask` | The blank waiting for a letter, and its square. |
| `order` | Each player's rack order on screen. |
| `msg`, `hint` | Why something was refused, and the suggested word. |

The screen:

| Field | Meaning |
| --- | --- |
| `screen`, `prev` | The screen shown, and where Back returns to. |
| `confirm` | What a second tap will do: a mode whose win stats to reset, or `end` to end the game. |
| `why` | Why an online game is over, or `back` while a saved one opens (a key of `GONE`). |
| `form`, `typed`, `err` | The room name form: `host` or `join`, what to show in the box, and what was wrong with it. |
| `status`, `found` | The waiting page before an online game: its message, and whether the room has someone in it. |

A tile is `{id, l}`. A blank has `l: '?'` until it is played; on the board it is `{id, l: 'K', blank: true}`.

A move is `{k:'play', tiles:[{id,pos,l,blank}]}`, `{k:'swap', ids:[…]}` or `{k:'pass'}`.

## Word list

About 154,000 words of 2 to 15 letters:

- [ENABLE](https://github.com/dolph/enable), a public domain word list.
- About 1,300 common words ENABLE lacks, including British and Canadian spellings, from [SCOWL](http://wordlist.aspell.net/) by way of the `wordlist-english` package. Its license is at the [end of this page](#scowl-license).
- A few short words players expect, such as QI and ZA.

The list is meant to suit children from about 8 up. About 2,700 words were taken out: words about sex, sexuality and adult relationships, swearing, slurs, drugs, smoking and drunkenness, and graphic violence. Players, the computer and hints all use this same list.

About 13,300 very uncommon words were taken out too: words from other languages that aren’t used in everyday English (AA, XU), ancient and dialect words (LO, JO), and letter names (EN, NU). Rare words from nature, science, food, music and crafts stay, and so do sounds children know (HM, SH). Rare words of 2 to 8 letters were looked over; longer ones only went if they were made from a word that was taken out.

It is not an official tournament list, so some words will differ.

The `<script id="dict">` line is base64 of a gzipped text. In the text, each word is a capital letter saying how many letters it shares with the word before it (`A` = 0, `B` = 1…), then the remaining letters, then sometimes a digit: `1` very common, `2` common, none for rare. `1` and `2` come from the `wordlist-english` levels: up to 35, and 40 to 55. Words are in alphabetical order. The computer's levels use these digits; people can play any word in the list.

`tools/words.js` changes the list and packs it again:

- `node tools/words.js rare 6 8 400` lists the first 400 rare words of 6 to 8 letters.
- `node tools/words.js remove < words.txt` takes words out, with the forms made from them (JO takes JOS). Use `remove try` first to see what would go. To undo it, use git.
- `node tools/words.js test` unpacks the list, packs it again and compares the two.

## Word meanings

`tools/meanings.txt` has one line per word: the word, a tab, then one of these:

- A sentence of up to 14 words that an 8 year old can read.
- `=other`: use the meaning of another word, for forms the endings rule can’t work out (`mice`, `=mouse`).
- `-`: no meaning, on purpose.

A word without a line borrows the meaning of the word it is made from (JUMPED uses JUMP). Its own line always wins. Words with no meaning at all are fine; the game just doesn’t offer one.

After changing the file, pack it into `index.html`:

```sh
node tools/meanings.js pack
```

To write more, repeat these steps. `meanings.txt` shows what is done, so you can stop at any point.

1. `node tools/meanings.js todo 50` lists the next words that need a line.
2. `node tools/meanings.js add < new.txt` merges new lines in order and checks them.
3. `node tools/meanings.js review` lists words that borrow a meaning. Give the wrong ones their own line. `review jump` starts the list at JUMP.
4. `node tools/meanings.js pack`

## SCOWL license

> Copyright 2000-2016 by Kevin Atkinson
>
> Permission to use, copy, modify, distribute and sell these word lists, the associated scripts, the output created from the scripts, and its documentation for any purpose is hereby granted without fee, provided that the above copyright notice appears in all copies and that both that copyright notice and this permission notice appear in supporting documentation. Kevin Atkinson makes no representations about the suitability of this array for any purpose. It is provided "as is" without express or implied warranty.
