import type { Message } from "./ui/message/message-parts";

const APP_NAME = "Rummi Q";

const tileCount = (count: number): string => `${count} ${count === 1 ? "tile" : "tiles"}`;

/** What someone did. `null` stands for me. */
const did = (name: string | null, what: string): Message =>
	name === null ? `You ${what}` : [{ name }, ` ${what}`];

/**
 * Every text of the app, by screen, so that they can be read together and have one voice. They
 * follow "Words" in `docs/DESIGN.md`, and `text.spec.ts` checks that. A text with a value in it is a
 * function. One with the name of a player gives a `Message`, so the name is shown as a name. A text
 * of more than 60 characters is a list of sentences.
 */
export const TEXT = {
	appName: APP_NAME,

	/** The titles of the pages. */
	titles: {
		page: (name: string) => `${name} · ${APP_NAME}`,
		lobby: "Lobby",
		game: "Game",
		leaderboard: "Leaderboard",
		how: "How to play",
		notFound: "Page not found",
		yourTurn: "Your turn",
	},

	/** Used on more than one screen. */
	common: {
		back: "Back",
		backToStart: "Back to start",
		cancel: "Cancel",
		close: "Close",
		dismiss: "Dismiss",
		how: "How to play",
		leave: "Leave",
		leaderboard: "Leaderboard",
		settings: "Settings",
		sound: "Sound",
		tryAgain: "Try again",
		you: "You",
		yourName: "Your name",
		connecting: "Connecting…",
		reconnecting: "Reconnecting…",
		offline: "You're offline",
		backOnline: "Back online",
		waitingFor: (name: string): Message => ["Waiting for ", { name }],
	},

	/** Errors without a message from the server, by their code. */
	errors: {
		network: "Can't reach the server. Check your connection.",
		bad_request: "Check what you entered and try again.",
		unauthorized: "Enter your name to play.",
		not_found: "Nothing found. Check the code and try again.",
		rate_limited: "Too many tries. Wait a moment and try again.",
		internal: "Something went wrong. Try again.",
	},

	/** Why a player can't go to a lobby. */
	lobbyErrors: {
		wrongCode: "No game with this code.",
		full: "This game is full.",
		started: "This game has already started.",
		missing: (code: string) => `There is no game at ${code}.`,
		missingHelp: "Check the code, or start a new game.",
		endedAway: "This game ended while you were away.",
		connectionLost: "Connection lost. Go back and join again.",
	},

	/** What is wrong with the name of a player. */
	name: {
		empty: "Enter your name to play.",
		hidden: "Remove the hidden characters.",
		tooLong: (max: number) => `Use ${max} characters or fewer.`,
	},

	welcome: {
		intro: "A tile game for 2 to 4 players.",
		unreachable: "Can't reach the game server.",
		settingsFailed: "Can't open the settings. Reload the page.",
		turnTime: "Time per turn",
		turnTimes: { 30: "30 s", 60: "1 min", 120: "2 min", 0: "No timer" },
		options: "Game options",
		hints: "Hints",
		tileCounts: "Show tile counts",
		playWithBots: "Play with bots",
		create: "Create a game",
		joinTitle: "Join with a code",
		code: "Game code",
		join: "Join",
		more: "More",
	},

	lobby: {
		settingUp: "Setting up your game…",
		opening: "Opening the game…",
		players: (taken: number, seats: number, ready: number) =>
			`${taken} of ${seats} players, ${ready} ready`,
		turnTime: (seconds: number) => {
			if (seconds === 0) {
				return "No turn timer";
			}
			const minutes = seconds / 60;
			return minutes < 1
				? `${seconds} seconds per turn`
				: `${minutes} ${minutes === 1 ? "minute" : "minutes"} per turn`;
		},
		/** The line with the time per turn, in a game without hints. */
		withoutHints: (line: string) => `${line} · No hints`,
		/** The same line, in a game that hides how many tiles the others hold. */
		hiddenCounts: (line: string) => `${line} · Hidden tile counts`,
		ready: "Ready",
		notReady: "Not ready",
		start: "Start game",
		needPlayers: "Add a bot or invite a player",
		waitingForReady: "Waiting for everyone to be ready",
		host: "Host",
		bot: "Bot",
		addBot: "Add bot",
		removeBot: (name: string): Message => ["Remove ", { name }],
		freeSeat: "Waiting…",
		invite: "Invite",
		copyLink: "Copy invite link",
		copied: "Copied",
		share: "Share invite",
		/** What the share sheet sends along with the link. */
		shareText: `Join my game of ${APP_NAME}`,
		/** Beside "Share invite". */
		copyQuiet: "Copy link",
		linkCopied: "Link copied",
		/** The label of the link itself, where the browser can't copy it. */
		copyByHand: "Copy this link",
	},

	game: {
		opening: "Opening the lobby…",
		skipToRack: "Skip to your rack",
		topBar: "Top bar",
		players: "Players",
		pool: "Pool",
		table: "Table",
		rack: "Rack",
		actions: "Actions",
		showResult: "Show result",
		keysHelp: [
			"Arrow keys move between tiles.",
			"Space picks a tile up.",
			"Then the arrow keys choose a place.",
			"Space drops the tile and Escape cancels.",
			"Shift and Space select more tiles.",
			"Shift and Enter split a meld before a tile.",
		],
		drawQuestion: "Take your tiles back and draw?",
		drawYes: "Take back and draw",
		drawNo: "Keep playing",
		away: "away",
		tileWord: (count: number) => (count === 1 ? "tile" : "tiles"),
	},

	/** The table and the rack. */
	table: {
		empty: "Drag tiles here to start a meld",
		newMeld: "New meld",
		melds: "Melds",
		meldsOnTable: "Melds on the table",
		splitHere: "Split here",
		splitBetween: (before: string, after: string) => `Split between ${before} and ${after}`,
		moveMeld: "Move this meld",
		yourTiles: "Your tiles",
		insertBetween: (before: string, after: string) => `Insert between ${before} and ${after}`,
		rackStart: "Put at the start of the rack",
		rackEnd: "Put at the end of the rack",
		worth: (points: number) => `Worth ${points}`,
		validMeld: "Valid meld",
		invalidMeld: "This meld isn't valid.",
	},

	/** What I can do in my turn: the buttons, and the same in the menu. */
	actions: {
		draw: "Draw",
		end: "End turn",
		undo: "Undo",
		sort: "Sort",
		hint: "Hint",
		playHint: "Play the hint",
		clear: "Clear selection",
		sortByColor: "Sort by colour",
		sortByNumber: "Sort by number",
		sortIntoSets: "Sort into sets",
		firstMeld: (points: number, needed: number) => `First meld: ${points} of ${needed}`,
		toFix: (melds: number) => `${melds} ${melds === 1 ? "meld" : "melds"} to fix`,
	},

	/** What is written on the keys. */
	keys: { draw: "D", end: "Enter", undo: "Z", sort: "S", hint: "H", clear: "Esc" },

	menu: {
		title: "Menu",
		reset: "Reset",
		leave: "Leave game",
		close: "Close menu",
	},

	/** What stops my turn from ending. */
	problems: {
		short: "This meld needs 3 tiles.",
		bigGroup: "A group has at most 4 tiles.",
		groupColors: "A group needs different colours.",
		runColors: "A run is one colour.",
		runNumbers: "These numbers don't follow each other.",
		nothingPlayed: "Play a tile from your rack.",
		firstMeldLow: (points: number) => `Your first meld needs ${points} points.`,
		firstMeldTouches: "Play your first meld without changing the table.",
		other: "Reset your turn and try again.",
	},

	/** What a hint says to do. `src/app/game/hint-text.ts` puts the tiles in. */
	hints: {
		none: "Nothing to play. Draw a tile.",
		run: (tiles: string, points: number) => `Try ${tiles} as a run: ${points} points.`,
		group: (tiles: string, points: number) => `Try ${tiles} as a group: ${points} points.`,
		joker: "a joker",
		addToRun: (tile: string, color: string) => `Add ${tile} to the ${color} run.`,
		/** With the numbers, when there are several runs of this colour. */
		addToOneRun: (tile: string, color: string, from: number, to: number) =>
			`Add ${tile} to the ${color} run ${from} to ${to}.`,
		addToGroup: (tile: string, number: number) => `Add ${tile} to the group of ${number}s.`,
	},

	/** The tips of the first game. */
	tips: {
		label: "Tip",
		drag: "Drag tiles to the table to make a meld.",
		thirty: "Your first play needs 30 points. Add more or draw.",
		seam: "Press a dot under a long meld to split it.",
		end: "Looks good. End your turn.",
		gotIt: "Got it",
		skip: "Skip tips",
	},

	/** What just happened, in one line. */
	news: {
		someone: "A player",
		someoneInside: "a player",
		played: (name: string, count: number) => did(name, `played ${tileCount(count)}`),
		drew: (name: string) => did(name, "drew a tile"),
		passed: (name: string) => did(name, "passed"),
		timedOut: (name: string) => did(name, "ran out of time"),
		moving: (name: string) => did(name, "is moving tiles"),
		timeoutDrew: "Time ran out. You drew a tile.",
		timeoutPassed: "Time ran out. You passed.",
	},

	/** What only a screen reader says. */
	spoken: {
		joker: "joker",
		tile: (color: string, number: number) => `${color} ${number}`,
		hiddenTile: "hidden tile",
		hiddenTiles: (count: number) => `${count} hidden ${count === 1 ? "tile" : "tiles"}`,
		rack: (count: number) => `Your rack, ${tileCount(count)}`,
		/** A `name` of `null` stands for me. `tiles` is `null` when the count is hidden. */
		player: (
			name: string | null,
			tiles: number | null,
			connected: boolean,
			onTurn: boolean,
		): Message => {
			const about = [
				...(tiles === null ? [] : [tileCount(tiles)]),
				...(connected ? [] : ["away"]),
				...(onTurn ? ["playing now"] : []),
			]
				.map((part) => `, ${part}`)
				.join("");
			if (name === null) {
				return `You${about}`;
			}
			return about === "" ? [{ name }] : [{ name }, about];
		},
		run: (meld: number, color: string, from: number, to: number) =>
			`Meld ${meld}, run, ${color} ${from} to ${to}, valid`,
		group: (meld: number, tiles: string) => `Meld ${meld}, group, ${tiles}, valid`,
		invalid: (meld: number, tiles: string) => `Meld ${meld}, not valid, ${tiles}`,
		problem: (meld: number, reason: string) =>
			`Meld ${meld} is not valid: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`,
		placeInMeld: (meld: number, position: number) => `Meld ${meld}, position ${position}.`,
		placeNewMeld: "New meld.",
		placeRack: "Your rack.",
		droppedInRack: "Back in your rack.",
		droppedInNewMeld: (meld: number) => `Dropped in a new meld, meld ${meld}.`,
		droppedInMeld: (meld: number, position: number) =>
			`Dropped in meld ${meld}, position ${position}.`,
		split: "Split.",
		/** A meld that isn't one yet: a part of a split, or one that another player is building. */
		shortPart: (meld: number, tiles: string) => `Meld ${meld}, ${tiles}`,
		pickedUp: (tiles: string) => `You picked up ${tiles}.`,
		notYourTurn: "You can move tiles on your turn.",
		cantMove: "You can't move this now.",
		cancelled: "Cancelled.",
		yourTurn: "Your turn.",
		turnOf: (name: string): Message => [{ name }, "'s turn."],
		youWin: "You win.",
		wins: (name: string): Message => [{ name }, " wins."],
		played: (name: string | null, tiles: string) => did(name, `played ${tiles}.`),
		drew: (name: string | null, tiles: string) => did(name, `drew ${tiles}.`),
		aTile: "a tile",
		passed: (name: string | null) => did(name, "passed."),
		timedOut: (name: string) => did(name, "ran out of time."),
		timeOut: "Time ran out.",
	},

	result: {
		youWin: "You win!",
		wins: (name: string): Message => [{ name }, " wins"],
		youPlayedAll: "You played every tile.",
		playedAll: (name: string): Message => [{ name }, " played every tile."],
		poolEmpty: "The pool ran out. Lowest rack wins.",
		playAgain: "Play again",
		waitingForHost: "Waiting for the host…",
		showTable: "Show table",
	},

	leaderboard: {
		label: "Best players",
		loading: "Loading…",
		empty: "No games yet. Be the first.",
		error: "Couldn't load the leaderboard. Check your connection.",
		won: (wins: number, games: number) => `${wins} of ${games} won`,
		score: "Score",
	},

	settings: {
		theme: "Theme",
		themes: { system: "System", light: "Light", dark: "Dark" },
		motion: "Motion",
		motions: { on: "On", off: "Reduced" },
		motionNote: "Your device asks for reduced motion.",
		tileSize: "Tile size",
		tileSizes: { auto: "Auto", larger: "Larger" },
		showTips: "Show first-game tips again",
		tipsOn: "Tips are on again.",
		nameInGame: "Leave the game to change your name.",
		changeName: "Change name",
		newProfileNote: ["This starts a new profile.", "Your scores stay with the old one."],
		newProfile: "Start new profile",
		nameChanged: (name: string): Message => ["Your name is ", { name }, "."],
		forget: "Forget me on this device",
		forgetNote: [
			"This removes your name and settings from this device.",
			"You can't get this profile back.",
		],
		forgetYes: "Forget me",
	},

	how: {
		start: "Start playing",
		previous: "Previous",
		next: "Next",
		place: (card: number, cards: number) => `${card} of ${cards}`,
		melds: "Make melds of 3 or more tiles.",
		run: "A run: one colour, numbers in a row.",
		group: "A group: one number, different colours.",
		thirty: "Your first play needs 30 points.",
		rearrange: "After that, rearrange anything. Empty your rack to win.",
		joker: "The joker stands for black 10.",
	},

	notFound: { heading: "There is nothing at this address." },
} as const;
