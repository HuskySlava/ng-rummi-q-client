import {
	ChangeDetectionStrategy,
	Component,
	computed,
	effect,
	type ElementRef,
	inject,
	signal,
	untracked,
	viewChild,
} from "@angular/core";
import { Router } from "@angular/router";
import { AnnounceService } from "../../shared/a11y/announce.service";
import { LobbyApi } from "../../shared/api/lobby-api";
import type { LeaderboardEntry } from "../../shared/api/protocol";
import { SessionService } from "../../shared/api/session.service";
import { Avatar } from "../../shared/ui/avatar/avatar";
import { Icon } from "../../shared/ui/icon/icon";
import { PlayerName } from "../../shared/ui/player-name/player-name";

type State =
	| { readonly kind: "loading" | "empty" | "error" }
	| { readonly kind: "ready"; readonly entries: readonly LeaderboardEntry[] };

const EMPTY_TEXT = "No games yet. Be the first.";
const ERROR_TEXT = "Couldn't load the leaderboard. Check your connection.";
/** An avatar has the colour of a seat, and here the colours take turns. */
const SEAT_COLORS = 4;

/** The best players, at `/leaderboard`. */
@Component({
	selector: "app-leaderboard-page",
	imports: [Avatar, Icon, PlayerName],
	templateUrl: "./leaderboard-page.html",
	styleUrl: "./leaderboard-page.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaderboardPage {
	private readonly api = inject(LobbyApi);
	private readonly router = inject(Router);
	private readonly session = inject(SessionService);
	private readonly title = viewChild.required<ElementRef<HTMLElement>>("title");

	protected readonly emptyText = EMPTY_TEXT;
	protected readonly errorText = ERROR_TEXT;
	protected readonly skeletons = Array.from({ length: 6 }, (_, index) => index);

	protected readonly state = signal<State>({ kind: "loading" });

	protected readonly rows = computed(() => {
		const state = this.state();
		const entries = state.kind === "ready" ? state.entries : [];
		// The server sends no ids, so the name must do. The first one with it is the best guess.
		const name = this.session.player()?.name;
		const mine = entries.findIndex((entry) => entry.name === name);
		return entries.map((entry, index) => ({
			...entry,
			rank: index + 1,
			seat: index % SEAT_COLORS,
			isTop: index < 3,
			isYou: index === mine,
		}));
	});

	/** What a screen reader says. */
	private readonly announcement = computed(() => {
		switch (this.state().kind) {
			case "loading":
				return "Loading…";
			case "empty":
				return EMPTY_TEXT;
			case "error":
				return ERROR_TEXT;
			case "ready":
				return "";
		}
	});

	constructor() {
		const announce = inject(AnnounceService);
		effect(() => {
			const text = this.announcement();
			untracked(() => announce.say(text));
		});
		void this.load();
	}

	protected back(): void {
		void this.router.navigate(["/"]);
	}

	protected retry(): void {
		// The button goes, so the focus needs another place.
		this.title().nativeElement.focus();
		void this.load();
	}

	private async load(): Promise<void> {
		this.state.set({ kind: "loading" });
		try {
			const { entries } = await this.api.leaderboard();
			this.state.set(entries.length > 0 ? { kind: "ready", entries } : { kind: "empty" });
		} catch {
			this.state.set({ kind: "error" });
		}
	}
}
