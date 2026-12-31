export function suggestSavedGameName(state, maxLength, date = new Date()) {
	const playerNames = state.teams
		.slice(0, state.numPlayers / 2)
		.flat()
		.map((name) => name.trim())
		.filter(Boolean);
	const dateText = `${date.toLocaleDateString(undefined, {
		month: "2-digit",
		day: "2-digit",
		year: "2-digit"
	})} ${date.toLocaleTimeString(undefined, {
		hour: "numeric",
		minute: "2-digit"
	})}`;
	const suffix = ` - ${dateText}`;
	const playerText = playerNames.join(", ") || "Hand and Foot";
	const availableLength = maxLength - suffix.length;

	if (playerText.length <= availableLength) {
		return `${playerText}${suffix}`;
	}

	const shortenedPlayerText = `${playerText.slice(0, Math.max(0, availableLength - 3)).trimEnd()}...`;
	return `${shortenedPlayerText}${suffix}`;
}
