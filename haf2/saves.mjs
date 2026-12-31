import { suggestSavedGameName } from "./saved-game-name.mjs";
import {
	createSavedGame,
	deleteSavedGame,
	getSavedGames,
	loadSavedGame,
	loadState,
	replaceSavedGame
} from "./storage.mjs";

const form = document.querySelector("#save-game-form");
const gameName = document.querySelector("#save-game-name");
const list = document.querySelector("#saved-games-list");
const status = document.querySelector("#save-manager-status");

let storage;

function setStatus(message, error = false) {
	status.textContent = message;
	status.classList.toggle("status-error", error);
}

function makeButton(label, action, id, buttonClass, accessibleName) {
	const button = document.createElement("button");
	button.type = "button";
	button.className = `button ${buttonClass}`;
	button.dataset.saveAction = action;
	button.dataset.savedGameId = id;
	button.setAttribute("aria-label", accessibleName);
	button.textContent = label;
	return button;
}

function renderSavedGames() {
	const savedGames = getSavedGames(storage);
	list.replaceChildren();

	if (savedGames.length === 0) {
		const empty = document.createElement("li");
		empty.className = "saved-games-empty";
		empty.textContent = "No saved games yet.";
		list.append(empty);
		return;
	}

	for (const savedGame of savedGames) {
		const item = document.createElement("li");
		item.className = "saved-game-card";

		const details = document.createElement("div");
		details.className = "saved-game-details";
		const title = document.createElement("h3");
		title.textContent = savedGame.name;
		const updated = document.createElement("time");
		updated.dateTime = savedGame.updatedAt;
		updated.textContent = `Last saved ${new Date(savedGame.updatedAt).toLocaleString()}`;
		details.append(title, updated);

		const actions = document.createElement("div");
		actions.className = "saved-game-actions";
		actions.append(
			makeButton("Load", "load", savedGame.id, "button-primary", `Load ${savedGame.name}`),
			makeButton(
				"Replace with current",
				"replace",
				savedGame.id,
				"button-secondary",
				`Replace ${savedGame.name} with the current game`
			),
			makeButton("Delete", "delete", savedGame.id, "button-danger", `Delete ${savedGame.name}`)
		);
		item.append(details, actions);
		list.append(item);
	}
}

function requireStorage() {
	if (!storage) {
		throw new Error("Browser storage is unavailable; saved games cannot be managed.");
	}
	return storage;
}

function prefillGameName() {
	const loaded = loadState(requireStorage());
	gameName.value = suggestSavedGameName(loaded.state, gameName.maxLength);
	return loaded.errors;
}

form.addEventListener("submit", (event) => {
	event.preventDefault();
	try {
		const savedGame = createSavedGame(requireStorage(), gameName.value);
		renderSavedGames();
		const errors = prefillGameName();
		if (errors.length > 0) {
			setStatus(`Saved "${savedGame.name}". Some current game data could not be read: ${errors.join(" ")}`, true);
		} else {
			setStatus(`Saved "${savedGame.name}".`);
		}
	} catch (error) {
		setStatus(`Could not save the game: ${error.message}`, true);
	}
});

list.addEventListener("click", (event) => {
	const button = event.target instanceof Element
		? event.target.closest("button[data-save-action]")
		: null;
	if (!button) {
		return;
	}

	const id = button.dataset.savedGameId;
	try {
		const savedGame = getSavedGames(requireStorage()).find((game) => game.id === id);
		if (!savedGame) {
			setStatus("That saved game could not be found. Refresh the page and try again.", true);
			return;
		}

		switch (button.dataset.saveAction) {
			case "load":
				if (window.confirm(`Load "${savedGame.name}"? This replaces the current scorecard on this browser.`)) {
					loadSavedGame(requireStorage(), id);
					window.location.href = "index.html";
				}
				break;
			case "replace":
				if (window.confirm(`Replace "${savedGame.name}" with the current scorecard?`)) {
					replaceSavedGame(requireStorage(), id);
					renderSavedGames();
					setStatus(`Updated "${savedGame.name}".`);
				}
				break;
			case "delete":
				if (window.confirm(`Delete "${savedGame.name}"? This cannot be undone.`)) {
					deleteSavedGame(requireStorage(), id);
					renderSavedGames();
					setStatus(`Deleted "${savedGame.name}".`);
				}
				break;
			default:
				break;
		}
	} catch (error) {
		setStatus(`Could not manage the saved game: ${error.message}`, true);
	}
});

try {
	storage = window.localStorage;
	const errors = prefillGameName();
	renderSavedGames();
	if (errors.length > 0) {
		setStatus(`Some current game data could not be read: ${errors.join(" ")}`, true);
	}
} catch (error) {
	setStatus(`Could not read saved games: ${error.message}`, true);
}
