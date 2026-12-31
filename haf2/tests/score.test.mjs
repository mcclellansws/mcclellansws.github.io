import test from "node:test";
import assert from "node:assert/strict";
import {
	clearScores,
	createInitialState,
	getRoundStarter,
	getRoundTotal,
	getScoreValueWarning,
	getTeamGameTotal,
	getTeamGameTotalThroughRound,
	randomizeStartingPlayer,
	randomizeTeams,
	validateScoreValue
} from "../score.mjs";
import {
	createSavedGame,
	deleteSavedGame,
	getSavedGames,
	loadSavedGame,
	loadState,
	replaceSavedGame,
	saveState
} from "../storage.mjs";
import { suggestSavedGameName } from "../saved-game-name.mjs";

test("round totals include bonuses, book points, red threes, and card points", () => {
	const score = {
		cuts: [true, false],
		firstOut: true,
		redThrees: "2",
		cleanBooks: "1",
		dirtyBooks: "2",
		cardPoints: "-25"
	};

	assert.equal(getRoundTotal(score), 675);
});

test("game totals include saved scores from every round", () => {
	const state = createInitialState();
	state.scores[0][0].cardPoints = "100";
	state.scores[5][0].cardPoints = "50";

	assert.equal(getTeamGameTotal(state, 0), 150);
	assert.equal(getTeamGameTotalThroughRound(state, 0, 0), 100);
});

test("round starters advance through active players without changing teams", () => {
	const state = createInitialState();
	state.teams = [
		["Alex", "Blair"],
		["Casey", "Devon"],
		["Elliot", "Finley"]
	];
	state.numPlayers = 4;

	assert.equal(getRoundStarter(state, 0), "Alex");
	assert.equal(getRoundStarter(state, 1), "Casey");
	assert.equal(getRoundStarter(state, 2), "Blair");
	assert.equal(getRoundStarter(state, 3), "Devon");

	randomizeStartingPlayer(state, () => 0.75);
	assert.equal(state.startingPlayer, 3);
	assert.deepEqual(state.teams[0], ["Alex", "Blair"]);
});

test("random start can select every player on the first draw", () => {
	for (const numPlayers of [4, 6]) {
		for (let player = 0; player < numPlayers; player += 1) {
			const state = createInitialState();
			state.numPlayers = numPlayers;
			randomizeStartingPlayer(state, () => (player + 0.5) / numPlayers);
			assert.equal(state.startingPlayer, player);
		}
	}
});

test("randomizing teams deals every active player once and clears scores", () => {
	const state = createInitialState();
	state.teams = [
		["Alex", "Blair"],
		["Casey", "Devon"],
		["Elliot", "Finley"]
	];
	state.numPlayers = 4;
	state.scores[0][0].firstOut = true;

	randomizeTeams(state, () => 0);

	assert.deepEqual(
		state.teams.slice(0, 2).flat().sort(),
		["Alex", "Blair", "Casey", "Devon"].sort()
	);
	assert.deepEqual(state.teams[2], ["Elliot", "Finley"]);
	assert.equal(state.scores[0][0].firstOut, false);
	assert.equal(state.startingPlayer, 0);
});

test("team shuffling can produce each four-player seating order", () => {
	const orders = new Set();

	for (let firstPick = 0; firstPick < 4; firstPick += 1) {
		for (let secondPick = 0; secondPick < 3; secondPick += 1) {
			for (let thirdPick = 0; thirdPick < 2; thirdPick += 1) {
				const state = createInitialState();
				state.teams = [["Alex", "Blair"], ["Casey", "Devon"], ["", ""]];
				state.numPlayers = 4;
				const picks = [firstPick, secondPick, thirdPick];
				let draw = 0;
				randomizeTeams(state, () => {
					const maxExclusive = 4 - draw;
					const value = (picks[draw] + 0.5) / maxExclusive;
					draw += 1;
					return value;
				});
				orders.add([
					state.teams[0][0],
					state.teams[1][0],
					state.teams[0][1],
					state.teams[1][1]
				].join(","));
			}
		}
	}

	assert.equal(orders.size, 24);
});

test("score validation accepts empty values and signed card points in fives", () => {
	assert.equal(validateScoreValue("cleanBooks", ""), null);
	assert.equal(validateScoreValue("redThrees", "-1"), "Enter zero or a positive number.");
	assert.equal(validateScoreValue("cardPoints", "-25"), null);
	assert.equal(validateScoreValue("cardPoints", "12"), "Card points must be a multiple of 5.");
	assert.equal(validateScoreValue("cardPoints", "2.5"), "Enter a whole number.");
});

test("counts above seven-deck estimates warn but remain valid", () => {
	for (const [field, threshold, aboveThreshold] of [
		["redThrees", "14", "15"],
		["cleanBooks", "44", "45"],
		["dirtyBooks", "42", "43"]
	]) {
		assert.equal(validateScoreValue(field, aboveThreshold), null);
		assert.equal(getScoreValueWarning(field, threshold), null);
		assert.match(getScoreValueWarning(field, aboveThreshold), /appears out of range/);
	}
});

test("clearing scores leaves player names and player count unchanged", () => {
	const state = createInitialState();
	state.numPlayers = 6;
	state.teams[0][0] = "Alex";
	state.scores[0][0].firstOut = true;

	clearScores(state);

	assert.equal(state.numPlayers, 6);
	assert.equal(state.teams[0][0], "Alex");
	assert.equal(state.scores[0][0].firstOut, false);
});

test("refactored saves are isolated from classic browser saves", () => {
	const entries = new Map([
		["hafSaveData_numPlayers", "4"],
		["hafSaveData_names", JSON.stringify(["Alex", "Casey", "Elliot", "Blair", "Devon", "Finley"])],
		["hafSaveData_0_1", JSON.stringify([true, false, true, "1", "2", "3", "45"])],
		["unrelated-setting", "keep"]
	]);
	const storage = {
		getItem: (key) => entries.get(key) ?? null,
		setItem: (key, value) => entries.set(key, value),
		removeItem: (key) => entries.delete(key)
	};

	const loaded = loadState(storage);
	assert.deepEqual(loaded.errors, []);
	assert.equal(loaded.state.numPlayers, 4);
	assert.deepEqual(loaded.state.teams[0], ["", ""]);
	assert.equal(getRoundTotal(loaded.state.scores[0][1]), 0);
	loaded.state.numPlayers = 6;
	loaded.state.teams[0][0] = "New name";
	saveState(storage, loaded.state);
	assert.equal(entries.get("haf2SaveData_numPlayers"), "6");
	assert.equal(JSON.parse(entries.get("haf2SaveData_names"))[0], "New name");
	assert.equal(entries.get("hafSaveData_numPlayers"), "4");
	assert.equal(
		entries.get("hafSaveData_names"),
		JSON.stringify(["Alex", "Casey", "Elliot", "Blair", "Devon", "Finley"])
	);
	assert.equal(
		entries.get("hafSaveData_0_1"),
		JSON.stringify([true, false, true, "1", "2", "3", "45"])
	);
	assert.equal(entries.get("unrelated-setting"), "keep");
});

test("named game slots can be created, loaded, replaced, and deleted", () => {
	const entries = new Map();
	const storage = {
		getItem: (key) => entries.get(key) ?? null,
		setItem: (key, value) => entries.set(key, value)
	};
	const firstGame = createInitialState();
	firstGame.numPlayers = 6;
	firstGame.teams[0][0] = "Alex";
	firstGame.scores[0][0].redThrees = "15";
	saveState(storage, firstGame);

	const savedGame = createSavedGame(storage, " Friday game ");
	assert.equal(savedGame.name, "Friday game");
	assert.equal(getSavedGames(storage).length, 1);

	saveState(storage, createInitialState());
	loadSavedGame(storage, savedGame.id);
	let loaded = loadState(storage).state;
	assert.equal(loaded.numPlayers, 6);
	assert.equal(loaded.teams[0][0], "Alex");
	assert.equal(loaded.scores[0][0].redThrees, "15");

	const updatedGame = createInitialState();
	updatedGame.teams[0][0] = "Jordan";
	updatedGame.scores[0][0].cleanBooks = "45";
	saveState(storage, updatedGame);
	replaceSavedGame(storage, savedGame.id);

	saveState(storage, createInitialState());
	loadSavedGame(storage, savedGame.id);
	loaded = loadState(storage).state;
	assert.equal(loaded.teams[0][0], "Jordan");
	assert.equal(loaded.scores[0][0].cleanBooks, "45");

	deleteSavedGame(storage, savedGame.id);
	assert.deepEqual(getSavedGames(storage), []);
});

test("suggested saved game names include active player names and local date/time", () => {
	const state = createInitialState();
	state.numPlayers = 6;
	state.teams = [
		["Alex", "Blair"],
		["Casey", "Devon"],
		["Elliot", "Finley"]
	];
	const date = new Date(2026, 11, 30, 17, 37);
	const dateText = `${date.toLocaleDateString(undefined, {
		month: "2-digit",
		day: "2-digit",
		year: "2-digit"
	})} ${date.toLocaleTimeString(undefined, {
		hour: "numeric",
		minute: "2-digit"
	})}`;

	assert.equal(
		suggestSavedGameName(state, 60, date),
		`Alex, Blair, Casey, Devon, Elliot, Finley - ${dateText}`
	);
});

test("suggested names fall back when players are unnamed and preserve date/time when truncated", () => {
	const date = new Date(2026, 11, 30, 17, 37);
	const dateText = `${date.toLocaleDateString(undefined, {
		month: "2-digit",
		day: "2-digit",
		year: "2-digit"
	})} ${date.toLocaleTimeString(undefined, {
		hour: "numeric",
		minute: "2-digit"
	})}`;
	const unnamedState = createInitialState();
	assert.equal(
		suggestSavedGameName(unnamedState, 60, date),
		`Hand and Foot - ${dateText}`
	);

	const longNamesState = createInitialState();
	longNamesState.numPlayers = 6;
	longNamesState.teams = [
		["A".repeat(40), "B".repeat(40)],
		["C".repeat(40), "D".repeat(40)],
		["E".repeat(40), "F".repeat(40)]
	];
	const suggestedName = suggestSavedGameName(longNamesState, 60, date);

	assert.equal(suggestedName.length, 60);
	assert.ok(suggestedName.endsWith(` - ${dateText}`));
	assert.ok(suggestedName.includes("..."));
});

test("invalid saved JSON is returned as a visible load error", () => {
	const storage = {
		getItem: (key) => (
			key === "haf2SaveData_numPlayers" || key === "haf2SaveData_names"
				? "{invalid"
				: null
		),
		setItem: () => assert.fail("loadState should not write data")
	};

	const loaded = loadState(storage);
	assert.equal(loaded.errors.length, 2);
	assert.ok(loaded.errors[0].includes("haf2SaveData_numPlayers"));
	assert.ok(loaded.errors[1].includes("haf2SaveData_names"));
});

test("saved score values above the seven-deck estimate load without error", () => {
	const storage = {
		getItem: (key) => (
			key === "haf2SaveData_0_0"
				? JSON.stringify([false, false, false, "17", "", "", ""])
				: null
		),
		setItem: () => assert.fail("loadState should not write data")
	};

	const loaded = loadState(storage);
	assert.deepEqual(loaded.errors, []);
	assert.equal(loaded.state.scores[0][0].redThrees, "17");
});
