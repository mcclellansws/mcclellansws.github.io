import {
	clearScores,
	createInitialState,
	getRoundStarter,
	getRoundTotal,
	getScoreValueWarning,
	getTeamGameTotal,
	getTeamGameTotalThroughRound,
	validateScoreValue,
	randomizeStartingPlayer,
	randomizeTeams
} from "./score.mjs";
import { loadState, saveState } from "./storage.mjs";

const gameSetup = document.querySelector("#game-setup");
const scoreboard = document.querySelector("#scoreboard");
const roundsArea = document.querySelector("#rounds-area");
const status = document.querySelector("#save-status");
const errorNotice = document.querySelector("#error-notice");
const aboutDialog = document.querySelector("#about-dialog");

let state = createInitialState();
let storage = null;

function escapeHtml(value) {
	return String(value).replace(/[&<>"']/g, (character) => ({
		"&": "&amp;",
		"<": "&lt;",
		">": "&gt;",
		'"': "&quot;",
		"'": "&#39;"
	})[character]);
}

function teamLabel(teamIndex) {
	return `Team ${teamIndex + 1}`;
}

function teamPlayers(teamIndex) {
	return state.teams[teamIndex]
		.map((name) => name.trim())
		.filter(Boolean)
		.join(" & ") || "Players not named";
}

function setError(message) {
	errorNotice.textContent = message;
	errorNotice.hidden = !message;
}

function announce(message, error = false) {
	status.textContent = message;
	status.classList.toggle("status-error", error);
}

function persist(message = "Saved in this browser.") {
	if (!storage) {
		announce("Browser storage is unavailable; changes will not be saved.", true);
		return;
	}

	try {
		saveState(storage, state);
		announce(message);
	} catch (error) {
		announce(`Could not save this game: ${error.message}`, true);
	}
}

function renderScoreboard() {
	scoreboard.classList.toggle("score-summary-grid-three-teams", state.numPlayers / 2 === 3);
	scoreboard.innerHTML = state.teams
		.slice(0, state.numPlayers / 2)
		.map((team, teamIndex) => `
			<article class="score-summary">
				<p class="eyebrow">${teamLabel(teamIndex)}</p>
				<h2>${escapeHtml(teamPlayers(teamIndex))}</h2>
				<p class="score-summary-total">${getTeamGameTotal(state, teamIndex).toLocaleString()}</p>
				<p class="muted">Game total</p>
			</article>
		`).join("");
}

function renderPlayerSetup() {
	gameSetup.innerHTML = `
		<div class="section-heading">
			<div>
				<p class="eyebrow">Game setup</p>
				<h2>Players and teams</h2>
				<p class="muted">Tab or Enter moves around the table. Click another control to leave player entry.</p>
			</div>
			<fieldset class="player-count">
				<legend>Number of players</legend>
				${[4, 6].map((count) => `
					<label class="choice">
						<input type="radio" name="player-count" value="${count}" ${state.numPlayers === count ? "checked" : ""}>
						<span>${count} players</span>
					</label>
				`).join("")}
			</fieldset>
		</div>
		<div class="team-setup-grid${state.numPlayers / 2 === 3 ? " team-setup-grid-three-teams" : ""}">
			${state.teams.slice(0, state.numPlayers / 2).map((team, teamIndex) => `
				<fieldset class="team-setup">
					<legend>${teamLabel(teamIndex)}</legend>
					${team.map((name, playerIndex) => `
						<label>
							<span>Player ${playerIndex + 1}</span>
							<input
								type="text"
								maxlength="40"
								autocomplete="off"
								data-player-team="${teamIndex}"
								data-player-index="${playerIndex}"
								data-focus-key="player-${teamIndex}-${playerIndex}"
								value="${escapeHtml(name)}"
								placeholder="Enter a name"
							>
						</label>
					`).join("")}
				</fieldset>
			`).join("")}
		</div>
		<div class="setup-actions" role="group" aria-label="Game actions">
			<button type="button" class="button button-secondary" data-action="random-start">Random start</button>
			<button type="button" class="button button-secondary" data-action="random-teams">Random teams</button>
			<button type="button" class="button button-secondary" data-action="clear-names">Clear names</button>
			<button type="button" class="button button-secondary" data-action="clear-scores">Clear scores</button>
			<button type="button" class="button button-danger" data-action="reset-game">Reset game</button>
		</div>
	`;
}

function getPlayerInputsInRoundOrder() {
	const teamCount = state.numPlayers / 2;
	const startingPlayer = state.startingPlayer % state.numPlayers;
	return [...gameSetup.querySelectorAll("[data-player-team]")].sort((first, second) => {
		const roundOrder = (input) => {
			const seatIndex =
				Number(input.dataset.playerIndex) * teamCount +
				Number(input.dataset.playerTeam);
			return (seatIndex - startingPlayer + state.numPlayers) % state.numPlayers;
		};

		return roundOrder(first) - roundOrder(second);
	});
}

function onPlayerSetupKeydown(event) {
	const target = event.target;
	if (!(target instanceof HTMLInputElement) || !target.matches("[data-player-team]")) {
		return;
	}

	const orderedInputs = getPlayerInputsInRoundOrder();
	const currentIndex = orderedInputs.indexOf(target);
	const direction = event.shiftKey ? -1 : 1;
	const nextIndex = (currentIndex + direction + orderedInputs.length) % orderedInputs.length;
	const nextInput = orderedInputs[nextIndex];

	if (event.key === "Enter") {
		event.preventDefault();
		nextInput.focus();
		return;
	}

	if (event.key !== "Tab") {
		return;
	}

	const inputsInDomOrder = [...gameSetup.querySelectorAll("[data-player-team]")];
	const domIndex = inputsInDomOrder.indexOf(target);
	if (inputsInDomOrder[domIndex + direction] !== nextInput) {
		event.preventDefault();
		nextInput.focus();
	}
}

function onRoundScoreKeydown(event) {
	const target = event.target;
	if (
		!(target instanceof HTMLInputElement) ||
		target.type !== "number" ||
		!target.dataset.scoreField
	) {
		return;
	}

	const roundIndex = Number(target.dataset.round);
	const scoreInputs = [
		...roundsArea.querySelectorAll(`input[type="number"][data-round="${roundIndex}"]`)
	];
	const currentIndex = scoreInputs.indexOf(target);
	const direction = event.shiftKey ? -1 : 1;
	const nextIndex = (currentIndex + direction + scoreInputs.length) % scoreInputs.length;
	const nextInput = scoreInputs[nextIndex];

	if (event.key === "Enter") {
		event.preventDefault();
		nextInput.focus();
		return;
	}

	if (event.key !== "Tab") {
		return;
	}

	if (scoreInputs[currentIndex + direction] !== nextInput) {
		event.preventDefault();
		nextInput.focus();
	}
}

function renderTeamScore(roundIndex, teamIndex) {
	const score = state.scores[roundIndex][teamIndex];
	const label = teamLabel(teamIndex);
	const idBase = `r${roundIndex}-t${teamIndex}`;
	const field = (name, title, step = "1") => {
		const warning = getScoreValueWarning(name, score[name]);
		const warningId = `${idBase}-${name}-warning`;
		return `
		<label class="score-input${warning ? " score-input-warning" : ""}" for="${idBase}-${name}">
			<span>${title}</span>
			<input
				id="${idBase}-${name}"
				type="number"
				step="${step}"
				${name === "cardPoints" ? "" : 'min="0"'}
				${warning ? `aria-describedby="${warningId}"` : ""}
				data-round="${roundIndex}"
				data-team="${teamIndex}"
				data-score-field="${name}"
				data-focus-key="score-${roundIndex}-${teamIndex}-${name}"
				value="${escapeHtml(score[name])}"
			>
			<span class="score-warning" id="${warningId}" role="tooltip" ${warning ? "" : "hidden"}>${warning ? escapeHtml(warning) : ""}</span>
		</label>
	`;
	};

	return `
		<fieldset class="team-round">
			<legend>${label}</legend>
			<p class="team-round-players">${escapeHtml(teamPlayers(teamIndex))}</p>
			<fieldset class="cut-options">
				<legend>Cut exactly 22 cards</legend>
				${score.cuts.map((checked, playerIndex) => `
					<label class="check-option">
						<input
							type="checkbox"
							tabindex="-1"
							data-round="${roundIndex}"
							data-team="${teamIndex}"
							data-score-field="cuts"
							data-player-index="${playerIndex}"
							data-focus-key="score-${roundIndex}-${teamIndex}-cuts-${playerIndex}"
							${checked ? "checked" : ""}
						>
						Player ${playerIndex + 1}
					</label>
				`).join("")}
			</fieldset>
			<label class="check-option first-out">
				<input
					type="checkbox"
					tabindex="-1"
					data-round="${roundIndex}"
					data-team="${teamIndex}"
					data-score-field="firstOut"
					data-focus-key="score-${roundIndex}-${teamIndex}-firstOut"
					${score.firstOut ? "checked" : ""}
				>
				First team out (+100)
			</label>
			<div class="score-input-grid">
				${field("redThrees", "Red 3s left")}
				${field("cleanBooks", "Clean books")}
				${field("dirtyBooks", "Dirty books")}
				${field("cardPoints", "Net card points", "5")}
			</div>
			<div class="round-totals">
				<p>
					<span>Round total</span>
					<strong>${getRoundTotal(score).toLocaleString()}</strong>
				</p>
				<p>
					<span>Game total</span>
					<strong>${getTeamGameTotalThroughRound(state, teamIndex, roundIndex).toLocaleString()}</strong>
				</p>
			</div>
		</fieldset>
	`;
}

function renderRounds() {
	const teamCount = state.numPlayers / 2;
	roundsArea.innerHTML = Array.from({ length: state.numPlayers }, (_, roundIndex) => `
		<article class="round-card${teamCount === 3 ? " round-card-three-teams" : ""}">
			<header class="round-heading">
				<div>
					<p class="eyebrow">Round ${roundIndex + 1}</p>
					<h2>Minimum meld: ${50 + roundIndex * 20} points</h2>
				</div>
				<p class="starting-player">
					<span>Starts with</span>
					<strong>${escapeHtml(getRoundStarter(state, roundIndex).trim() || "No starting player selected")}</strong>
				</p>
			</header>
			<div class="team-round-grid">
				${Array.from({ length: teamCount }, (_, teamIndex) =>
					renderTeamScore(roundIndex, teamIndex)
				).join("")}
			</div>
		</article>
	`).join("");
}

function render() {
	renderPlayerSetup();
	renderScoreboard();
	renderRounds();
}

function updateRoundTotals(roundIndex) {
	const roundCards = roundsArea.querySelectorAll(".round-card");
	for (let currentRound = roundIndex; currentRound < state.numPlayers; currentRound += 1) {
		const roundCard = roundCards[currentRound];
		for (let teamIndex = 0; teamIndex < state.numPlayers / 2; teamIndex += 1) {
			const teamCard = roundCard.querySelectorAll(".team-round")[teamIndex];
			if (currentRound === roundIndex) {
				teamCard.querySelector(".round-totals p:first-child strong").textContent =
					getRoundTotal(state.scores[currentRound][teamIndex]).toLocaleString();
			}
			teamCard.querySelector(".round-totals p:last-child strong").textContent =
				getTeamGameTotalThroughRound(state, teamIndex, currentRound).toLocaleString();
		}
	}
	renderScoreboard();
}

function onSetupChange(event) {
	const target = event.target;
	if (target.matches('input[name="player-count"]')) {
		state.numPlayers = Number(target.value);
		state.startingPlayer %= state.numPlayers;
		persist();
		render();
	}
}

function onScoreChange(event) {
	const target = event.target;
	if (!(target instanceof HTMLInputElement) || !target.dataset.scoreField) {
		return;
	}

	const roundIndex = Number(target.dataset.round);
	const teamIndex = Number(target.dataset.team);
	const field = target.dataset.scoreField;
	const score = state.scores[roundIndex][teamIndex];

	if (field === "cuts") {
		score.cuts[Number(target.dataset.playerIndex)] = target.checked;
	} else if (field === "firstOut") {
		state.scores[roundIndex].forEach((roundScore, index) => {
			roundScore.firstOut = target.checked && index === teamIndex;
			const winnerInput = roundsArea.querySelector(
				`[data-score-field="firstOut"][data-round="${roundIndex}"][data-team="${index}"]`
			);
			if (winnerInput) {
				winnerInput.checked = roundScore.firstOut;
			}
		});
	} else {
		const validationError = validateScoreValue(field, target.value);
		updateScoreValueFeedback(target, field, target.value, validationError);
		if (validationError) {
			target.setCustomValidity(validationError);
			target.reportValidity();
			return;
		}

		target.setCustomValidity("");
		score[field] = target.value;
	}

	persist();
	updateRoundTotals(roundIndex);
}

function updateScoreValueFeedback(input, field, value, validationError) {
	const message = validationError || getScoreValueWarning(field, value);
	const label = input.closest(".score-input");
	const tooltip = label?.querySelector(".score-warning");
	if (!label || !tooltip) {
		return;
	}

	label.classList.toggle("score-input-warning", Boolean(message));
	label.classList.toggle("score-input-error", Boolean(validationError));
	tooltip.hidden = !message;
	tooltip.textContent = message || "";
	if (message) {
		input.setAttribute("aria-describedby", tooltip.id);
	} else {
		input.removeAttribute("aria-describedby");
	}
	if (validationError) {
		input.setAttribute("aria-invalid", "true");
	} else {
		input.removeAttribute("aria-invalid");
	}
}

function clearScoresAndSave() {
	clearScores(state);
	render();
	persist("Scores cleared.");
}

function clearNamesAndSave() {
	state.teams = state.teams.map(() => ["", ""]);
	persist("Player names cleared.");
	render();
}

function resetGame() {
	const playerCount = state.numPlayers;
	state = createInitialState();
	state.numPlayers = playerCount;
	render();
	persist("Game reset.");
}

function onAction(event) {
	const button = event.target.closest("[data-action]");
	if (!button) {
		return;
	}

	switch (button.dataset.action) {
		case "random-start":
			if (window.confirm("Choose a new starting player? Teams and scores will stay the same.")) {
				try {
					randomizeStartingPlayer(state);
				} catch (error) {
					announce(`Could not choose a random starting player: ${error.message}`, true);
					break;
				}
				persist("Starting player order randomized.");
				render();
			}
			break;
		case "random-teams":
			if (window.confirm("Randomize the teams and clear all scores?")) {
				try {
					randomizeTeams(state);
				} catch (error) {
					announce(`Could not randomize teams: ${error.message}`, true);
					break;
				}
				persist("Teams randomized and scores cleared.");
				render();
			}
			break;
		case "clear-scores":
			if (window.confirm("Clear all scores? Player names will stay the same.")) {
				clearScoresAndSave();
			}
			break;
		case "clear-names":
			if (window.confirm("Clear all player names? Scores will stay the same.")) {
				clearNamesAndSave();
			}
			break;
		case "reset-game":
			if (window.confirm("Reset all player names and scores?")) {
				resetGame();
			}
			break;
		case "about":
			aboutDialog.showModal();
			break;
		case "close-about":
			aboutDialog.close();
			break;
		default:
			break;
	}
}

gameSetup.addEventListener("change", onSetupChange);
gameSetup.addEventListener("keydown", onPlayerSetupKeydown);
gameSetup.addEventListener("input", (event) => {
	if (event.target.matches("[data-player-team]")) {
		const team = Number(event.target.dataset.playerTeam);
		const player = Number(event.target.dataset.playerIndex);
		state.teams[team][player] = event.target.value;
		renderScoreboard();
		renderRounds();
		persist();
	}
});
roundsArea.addEventListener("change", onScoreChange);
roundsArea.addEventListener("keydown", onRoundScoreKeydown);
document.addEventListener("click", onAction);

try {
	storage = window.localStorage;
	const loaded = loadState(storage);
	state = loaded.state;
	if (loaded.errors.length > 0) {
		setError(`Some saved game data could not be read: ${loaded.errors.join(" ")}`);
		announce("Some saved data could not be read. Review the message below.", true);
	}
} catch (error) {
	setError(`Browser storage could not be read: ${error.message}`);
	announce("Changes may not be saved in this browser.", true);
}

if (!errorNotice.textContent) {
	announce(storage ? "Saved in this browser." : "Browser storage is unavailable.", !storage);
}
render();
