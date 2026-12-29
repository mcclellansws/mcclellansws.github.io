import {
	MAX_ROUNDS,
	MAX_TEAMS,
	createEmptyScore,
	createInitialState,
	validateScoreValue
} from "./score.mjs";

const STORAGE_PREFIX = "haf2SaveData";
const STARTING_PLAYER_KEY = `${STORAGE_PREFIX}_startingPlayer`;
const SAVED_GAMES_KEY = `${STORAGE_PREFIX}_savedGames`;
const GAME_STATE_KEYS = [
	`${STORAGE_PREFIX}_numPlayers`,
	`${STORAGE_PREFIX}_names`,
	STARTING_PLAYER_KEY,
	...Array.from({ length: MAX_ROUNDS }, (_, round) =>
		Array.from({ length: MAX_TEAMS }, (_, team) => `${STORAGE_PREFIX}_${round}_${team}`)
	).flat()
];

function readJson(storage, key, errors) {
	const value = storage.getItem(key);
	if (value === null) {
		return null;
	}

	try {
		return JSON.parse(value);
	} catch (error) {
		errors.push(`Saved data for "${key}" could not be read: ${error.message}`);
		return null;
	}
}

function isPlayerCount(value) {
	return value === 4 || value === 6;
}

export function loadState(storage) {
	const state = createInitialState();
	const errors = [];
	const savedPlayerCount = readJson(storage, `${STORAGE_PREFIX}_numPlayers`, errors);
	if (isPlayerCount(savedPlayerCount)) {
		state.numPlayers = savedPlayerCount;
	} else if (savedPlayerCount !== null) {
		errors.push("Saved player count must be 4 or 6.");
	}

	const savedNames = readJson(storage, `${STORAGE_PREFIX}_names`, errors);
	if (Array.isArray(savedNames)) {
		if (
			savedNames.length !== MAX_TEAMS * 2 ||
			savedNames.some((name) => typeof name !== "string")
		) {
			errors.push("Saved player names have an unexpected format.");
		}
		for (let team = 0; team < MAX_TEAMS; team += 1) {
			state.teams[team][0] = typeof savedNames[team] === "string" ? savedNames[team] : "";
			state.teams[team][1] =
				typeof savedNames[team + MAX_TEAMS] === "string"
					? savedNames[team + MAX_TEAMS]
					: "";
		}
	} else if (savedNames !== null) {
		errors.push("Saved player names must be a list.");
	}

	for (let round = 0; round < MAX_ROUNDS; round += 1) {
		for (let team = 0; team < MAX_TEAMS; team += 1) {
			const key = `${STORAGE_PREFIX}_${round}_${team}`;
			const savedScore = readJson(storage, key, errors);
			if (!Array.isArray(savedScore)) {
				if (savedScore !== null) {
					errors.push(`Saved score for "${key}" must be a list.`);
				}
				continue;
			}
			if (
				savedScore.length !== 7 ||
				typeof savedScore[0] !== "boolean" ||
				typeof savedScore[1] !== "boolean" ||
				typeof savedScore[2] !== "boolean"
			) {
				errors.push(`Saved score for "${key}" has an unexpected format.`);
			}

			const score = createEmptyScore();
			score.cuts[0] = savedScore[0] === true;
			score.cuts[1] = savedScore[1] === true;
			score.firstOut = savedScore[2] === true;
			for (const [field, value] of [
				["redThrees", savedScore[3]],
				["cleanBooks", savedScore[4]],
				["dirtyBooks", savedScore[5]],
				["cardPoints", savedScore[6]]
			]) {
				const savedValue = String(value ?? "");
				const validationError = validateScoreValue(field, savedValue);
				if (validationError) {
					errors.push(`Saved value for "${key}" (${field}) is invalid: ${validationError}`);
				} else {
					score[field] = savedValue;
				}
			}
			state.scores[round][team] = score;
		}
	}

	const savedStartingPlayer = readJson(storage, STARTING_PLAYER_KEY, errors);
	if (Number.isInteger(savedStartingPlayer) && savedStartingPlayer >= 0) {
		state.startingPlayer = savedStartingPlayer;
	} else if (savedStartingPlayer !== null) {
		errors.push("Saved starting player is invalid.");
	}

	return { state, errors };
}

export function saveState(storage, state) {
	storage.setItem(`${STORAGE_PREFIX}_numPlayers`, JSON.stringify(state.numPlayers));

	const names = [];
	for (let player = 0; player < 2; player += 1) {
		for (let team = 0; team < MAX_TEAMS; team += 1) {
			names.push(state.teams[team][player]);
		}
	}

	storage.setItem(`${STORAGE_PREFIX}_names`, JSON.stringify(names));
	storage.setItem(STARTING_PLAYER_KEY, JSON.stringify(state.startingPlayer));

	for (let round = 0; round < MAX_ROUNDS; round += 1) {
		for (let team = 0; team < MAX_TEAMS; team += 1) {
			const score = state.scores[round][team];
			const savedScore = [
				score.cuts[0],
				score.cuts[1],
				score.firstOut,
				score.redThrees,
				score.cleanBooks,
				score.dirtyBooks,
				score.cardPoints
			];
			storage.setItem(
				`${STORAGE_PREFIX}_${round}_${team}`,
				JSON.stringify(savedScore)
			);
		}
	}
}

function isSavedGame(value) {
	return (
		value !== null &&
		typeof value === "object" &&
		!Array.isArray(value) &&
		typeof value.id === "string" &&
		typeof value.name === "string" &&
		value.name.trim() !== "" &&
		typeof value.createdAt === "string" &&
		!Number.isNaN(Date.parse(value.createdAt)) &&
		typeof value.updatedAt === "string" &&
		!Number.isNaN(Date.parse(value.updatedAt)) &&
		value.state !== null &&
		typeof value.state === "object" &&
		!Array.isArray(value.state) &&
		GAME_STATE_KEYS.every((key) => typeof value.state[key] === "string")
	);
}

export function getSavedGames(storage) {
	const savedGamesValue = storage.getItem(SAVED_GAMES_KEY);
	if (savedGamesValue === null) {
		return [];
	}

	let savedGames;
	try {
		savedGames = JSON.parse(savedGamesValue);
	} catch (error) {
		throw new Error(`Saved games could not be read: ${error.message}`);
	}

	if (
		!Array.isArray(savedGames) ||
		savedGames.some((savedGame) => !isSavedGame(savedGame)) ||
		new Set(savedGames.map((savedGame) => savedGame.id)).size !== savedGames.length
	) {
		throw new Error("Saved games have an unexpected format. Existing data was left unchanged.");
	}

	return savedGames;
}

function captureGameState(storage) {
	const { state, errors } = loadState(storage);
	if (errors.length > 0) {
		throw new Error(`The current game cannot be saved: ${errors.join(" ")}`);
	}

	const entries = new Map();
	saveState({
		setItem: (key, value) => entries.set(key, value)
	}, state);
	return Object.fromEntries(entries);
}

function writeSavedGames(storage, savedGames) {
	storage.setItem(SAVED_GAMES_KEY, JSON.stringify(savedGames));
}

export function createSavedGame(storage, name) {
	if (typeof name !== "string") {
		throw new Error("Enter a name for this saved game.");
	}
	const trimmedName = name.trim();
	if (!trimmedName) {
		throw new Error("Enter a name for this saved game.");
	}
	if (trimmedName.length > 60) {
		throw new Error("Saved game names can be no longer than 60 characters.");
	}

	const savedGames = getSavedGames(storage);
	const idBase = Date.now().toString(36);
	let id = idBase;
	let suffix = 1;
	while (savedGames.some((savedGame) => savedGame.id === id)) {
		id = `${idBase}-${suffix}`;
		suffix += 1;
	}

	const timestamp = new Date().toISOString();
	const savedGame = {
		id,
		name: trimmedName,
		createdAt: timestamp,
		updatedAt: timestamp,
		state: captureGameState(storage)
	};
	writeSavedGames(storage, [savedGame, ...savedGames]);
	return savedGame;
}

export function replaceSavedGame(storage, id) {
	const savedGames = getSavedGames(storage);
	const index = savedGames.findIndex((savedGame) => savedGame.id === id);
	if (index < 0) {
		throw new Error("That saved game could not be found.");
	}

	const savedGame = {
		...savedGames[index],
		updatedAt: new Date().toISOString(),
		state: captureGameState(storage)
	};
	savedGames[index] = savedGame;
	writeSavedGames(storage, savedGames);
	return savedGame;
}

export function loadSavedGame(storage, id) {
	const savedGame = getSavedGames(storage).find((game) => game.id === id);
	if (!savedGame) {
		throw new Error("That saved game could not be found.");
	}

	const loaded = loadState({
		getItem: (key) => savedGame.state[key] ?? null
	});
	if (loaded.errors.length > 0) {
		throw new Error(`Saved game "${savedGame.name}" is invalid: ${loaded.errors.join(" ")}`);
	}

	saveState(storage, loaded.state);
	return savedGame;
}

export function deleteSavedGame(storage, id) {
	const savedGames = getSavedGames(storage);
	const remainingGames = savedGames.filter((savedGame) => savedGame.id !== id);
	if (remainingGames.length === savedGames.length) {
		throw new Error("That saved game could not be found.");
	}

	writeSavedGames(storage, remainingGames);
}

