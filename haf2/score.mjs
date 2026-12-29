export const MAX_ROUNDS = 6;
export const MAX_TEAMS = 3;
export const PLAYERS_PER_TEAM = 2;
export const SCORE_COUNT_WARNING_THRESHOLDS = {
	redThrees: 14,
	cleanBooks: 44,
	dirtyBooks: 42
};

export function createInitialState() {
	return {
		numPlayers: 4,
		startingPlayer: 0,
		teams: Array.from({ length: MAX_TEAMS }, () => ["", ""]),
		scores: Array.from({ length: MAX_ROUNDS }, () =>
			Array.from({ length: MAX_TEAMS }, createEmptyScore)
		)
	};
}

export function createEmptyScore() {
	return {
		cuts: [false, false],
		firstOut: false,
		redThrees: "",
		cleanBooks: "",
		dirtyBooks: "",
		cardPoints: ""
	};
}

export function getActiveTeams(state) {
	return state.teams.slice(0, state.numPlayers / PLAYERS_PER_TEAM);
}

export function getPlayerOrder(state) {
	const activeTeams = getActiveTeams(state);
	return [
		...activeTeams.map((team) => team[0]),
		...activeTeams.map((team) => team[1])
	];
}

export function getRoundStarter(state, round) {
	const players = getPlayerOrder(state);
	if (players.length === 0) {
		return "";
	}

	const index = (state.startingPlayer + round) % players.length;
	return players[index];
}

export function validateScoreValue(field, value) {
	if (value === "") {
		return null;
	}

	const number = Number(value);
	if (!Number.isInteger(number)) {
		return "Enter a whole number.";
	}

	if (field === "cardPoints") {
		return number % 5 === 0 ? null : "Card points must be a multiple of 5.";
	}

	if (!["redThrees", "cleanBooks", "dirtyBooks"].includes(field)) {
		return "This score field is not supported.";
	}

	if (number < 0) {
		return "Enter zero or a positive number.";
	}

	return null;
}

export function getScoreValueWarning(field, value) {
	const threshold = SCORE_COUNT_WARNING_THRESHOLDS[field];
	if (value === "" || threshold === undefined) {
		return null;
	}

	const number = Number(value);
	if (!Number.isInteger(number) || number <= threshold) {
		return null;
	}

	return `This count appears out of range for seven standard decks (expected maximum: ${threshold}). Check your count.`;
}

export function getRoundTotal(score) {
	return (
		score.cuts.filter(Boolean).length * 100 +
		(score.firstOut ? 100 : 0) -
		Number(score.redThrees || 0) * 300 +
		Number(score.cleanBooks || 0) * 500 +
		Number(score.dirtyBooks || 0) * 300 +
		Number(score.cardPoints || 0)
	);
}

export function getTeamRoundTotals(state, team) {
	return state.scores.map((round) => getRoundTotal(round[team]));
}

export function getTeamGameTotal(state, team) {
	return getTeamRoundTotals(state, team).reduce((total, round) => total + round, 0);
}

export function getTeamGameTotalThroughRound(state, team, roundIndex) {
	return getTeamRoundTotals(state, team)
		.slice(0, roundIndex + 1)
		.reduce((total, round) => total + round, 0);
}

function randomIndex(maxExclusive, random) {
	if (random) {
		const value = random();
		if (!Number.isFinite(value) || value < 0 || value >= 1) {
			throw new RangeError("Random source must return a number from 0 up to, but not including, 1.");
		}
		return Math.floor(value * maxExclusive);
	}

	const cryptoSource = globalThis.crypto;
	if (!cryptoSource || typeof cryptoSource.getRandomValues !== "function") {
		throw new Error("Secure random number generation is unavailable in this browser.");
	}

	const uint32Range = 0x100000000;
	const limit = uint32Range - (uint32Range % maxExclusive);
	const values = new Uint32Array(1);
	do {
		cryptoSource.getRandomValues(values);
	} while (values[0] >= limit);
	return values[0] % maxExclusive;
}

export function clearScores(state) {
	state.scores = Array.from({ length: MAX_ROUNDS }, () =>
		Array.from({ length: MAX_TEAMS }, createEmptyScore)
	);
}

export function randomizeStartingPlayer(state, random) {
	const playerCount = getPlayerOrder(state).length;
	state.startingPlayer = randomIndex(playerCount, random);
}

export function randomizeTeams(state, random) {
	const activeTeamCount = state.numPlayers / PLAYERS_PER_TEAM;
	const playerOrder = getPlayerOrder(state);

	for (let index = playerOrder.length - 1; index > 0; index -= 1) {
		const swapIndex = randomIndex(index + 1, random);
		[playerOrder[index], playerOrder[swapIndex]] = [
			playerOrder[swapIndex],
			playerOrder[index]
		];
	}

	for (let team = 0; team < activeTeamCount; team += 1) {
		state.teams[team][0] = playerOrder[team];
		state.teams[team][1] = playerOrder[team + activeTeamCount];
	}

	state.startingPlayer = 0;
	clearScores(state);
}
