# Hand and Foot Scorecard (Refactor Preview)

This refactored scorecard is being developed in `haf2/` and will be published at <https://mcclellansws.github.io/haf2/>. The original version remains available at <https://mcclellansws.github.io/haf/>; both source projects are in the [`mcclellansws.github.io` repository](https://github.com/mcclellansws/mcclellansws.github.io).

This is a static, browser-based scorecard for four- or six-player Hand and Foot games. It does not implement card dealing or online play. The new version is being developed alongside the original so players can compare them.

## Features

- Record two-, three-team game setups, player names, and round scores.
- Calculate cut, first-out, red-three, clean-book, dirty-book, card-point, and running game totals.
- Use unbiased cryptographic randomness to choose a starting player or shuffle teams; shuffling teams clears scores.
- Counts above 14 red threes, 44 clean books, or 42 dirty books are flagged as out of range for seven standard decks, but remain allowed.
- Clear names, clear scores, or reset the game.
- Autosave the active game and manage named save slots in this browser, separately from the original app.
- Read the house rules on the companion [rules page](rules.html).

## Run locally

The app has no build step or third-party runtime dependencies. Do not open `index.html` directly as a `file://` URL: Chrome blocks the JavaScript modules in that mode. Serve the `haf2/` directory with a local HTTP server instead. From the repository root, with Python installed:

```text
python -m http.server 8000
```

Then visit <http://localhost:8000/haf2/>.

## Tests

Scoring, team assignment, and storage-isolation tests use Node's built-in test runner:

```text
node --test tests/score.test.mjs
```

## Saved game data

The active game and named save slots are stored in this browser's local storage for the site's origin. They are not uploaded or shared, and are not automatically transferred between browsers or devices. Cloud sync is not available. This version uses the separate `haf2SaveData` keys. It does not import, overwrite, or clear scores saved by the original `haf/` version. Clearing browser data can permanently remove either version's saves.

Named games, dated sessions, game history, and player/team statistics are future goals, not features of this preview.

## Project files

- `index.html`, `saves.html`, `rules.html`, and the CSS files define the scorecard and supporting pages.
- `app.mjs` renders the scorecard, handles interaction, and saves changes.
- `saves.mjs` manages named save slots.
- `score.mjs` contains scoring and team-order logic.
- `storage.mjs` reads and writes the isolated `haf2SaveData` browser keys and named save slots.
- `tests/score.test.mjs` covers score calculations, player order, team randomization, storage isolation, and save-slot lifecycle.
