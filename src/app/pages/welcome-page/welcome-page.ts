import {
	afterNextRender,
	afterRenderEffect,
	ChangeDetectionStrategy,
	Component,
	computed,
	DestroyRef,
	DOCUMENT,
	effect,
	ElementRef,
	inject,
	Injector,
	input,
	linkedSignal,
	signal,
	untracked,
	viewChild,
} from "@angular/core";
import { type Params, Router, RouterLink } from "@angular/router";
import { AnnounceService } from "../../shared/a11y/announce.service";
import { ApiError, isUnreachable, toApiError } from "../../shared/api/api-error";
import { LobbyApi } from "../../shared/api/lobby-api";
import type { ErrorCode, TurnSeconds } from "../../shared/api/protocol";
import { SessionService } from "../../shared/api/session.service";
import { LOBBY_CODE_LENGTH, parseLobbyCode } from "../../shared/lobby-code";
import { SettingsService, TURN_TIMES } from "../../shared/services/settings.service";
import { SettingsSheet } from "../../shared/settings/settings-sheet";
import { TEXT } from "../../shared/text";
import { Choice, type ChoiceOption } from "../../shared/ui/choice/choice";
import { EmptyState } from "../../shared/ui/empty-state/empty-state";
import { Icon } from "../../shared/ui/icon/icon";
import { Logo } from "../../shared/ui/logo/logo";
import { CodeField } from "./code-field/code-field";
import { nameProblem } from "./player-name";
import { TileDrift } from "./tile-drift/tile-drift";

type Action = "bots" | "create" | "join";

const BOTS = 2;

const TURN_TIME_OPTIONS: readonly ChoiceOption<TurnSeconds>[] = TURN_TIMES.map((value) => ({
	value,
	label: TEXT.welcome.turnTimes[value],
}));

/** What is wrong with a code, in our own words. */
const CODE_ERRORS: Partial<Record<ApiError["code"], string>> = {
	not_found: TEXT.lobbyErrors.wrongCode,
	lobby_full: TEXT.lobbyErrors.full,
	game_in_progress: TEXT.lobbyErrors.started,
};

function codeError(code: ErrorCode): ApiError {
	return new ApiError(code, CODE_ERRORS[code] ?? "");
}

/** The first screen: enter a name, then play with bots, create a game or join one. */
@Component({
	selector: "app-welcome-page",
	imports: [Choice, CodeField, EmptyState, Icon, Logo, RouterLink, SettingsSheet, TileDrift],
	templateUrl: "./welcome-page.html",
	styleUrl: "./welcome-page.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WelcomePage {
	private readonly announce = inject(AnnounceService);
	private readonly api = inject(LobbyApi);
	private readonly destroyRef = inject(DestroyRef);
	private readonly document = inject(DOCUMENT);
	private readonly injector = inject(Injector);
	private readonly router = inject(Router);
	private readonly session = inject(SessionService);
	protected readonly settings = inject(SettingsService);

	/** What `?join=` says. An address can hold anything, also the same parameter twice. */
	readonly join = input<unknown>();
	/** The code of an invite, or an empty text without a valid one. */
	private readonly invite = computed(() => {
		const join = this.join();
		return typeof join === "string" ? (parseLobbyCode(join) ?? "") : "";
	});

	private readonly nameField = viewChild<ElementRef<HTMLInputElement>>("nameField");

	protected readonly words = TEXT.welcome;
	protected readonly common = TEXT.common;
	protected readonly turnTimes = TURN_TIME_OPTIONS;

	/** What the player typed. Until then the field follows the session. */
	protected readonly draft = signal<string | null>(null);
	protected readonly name = computed(() => this.draft() ?? this.session.player()?.name ?? "");
	protected readonly problem = computed(() => nameProblem(this.name()));

	protected readonly code = linkedSignal(() => this.invite());
	protected readonly codeComplete = computed(() => this.code().length === LOBBY_CODE_LENGTH);

	protected readonly busy = signal<Action | null>(null);
	protected readonly blocked = computed(() => this.busy() !== null || this.problem() !== null);
	protected readonly error = signal<{ message: string; wrongCode: boolean } | null>(null);

	/** Whether the switches for a new game show. */
	protected readonly optionsOpen = signal(false);
	protected readonly settingsOpen = signal(false);

	/** Set while the server can't be reached. It takes the place of the form. */
	protected readonly unreachable = signal<{ readonly takeFocus: boolean } | null>(null);
	/** Whether the server is being asked if it is there. */
	private checking = false;

	constructor() {
		afterRenderEffect(() => {
			if (this.invite() !== "") {
				this.nameField()?.nativeElement.focus();
			}
		});
		effect(() => {
			if (this.join() !== undefined && this.invite() === "") {
				untracked(() => this.dropJoin());
			}
		});
		// The form is there meanwhile: most of the time all is well.
		void this.check().then((there) => {
			// An action that runs finds out by itself.
			if (!there && !this.destroyRef.destroyed && this.busy() === null) {
				this.showUnreachable(this.formHasFocus());
			}
		});
	}

	/** Takes a `?join=` that is no code out of the address, and keeps the rest of it. */
	private dropJoin(): void {
		void this.router.navigate([], {
			queryParams: { join: null },
			queryParamsHandling: "merge",
			preserveFragment: true,
			replaceUrl: true,
		});
	}

	/** Asks the server again, and brings the form back when it answers. */
	protected async tryAgain(): Promise<void> {
		if (this.checking) {
			return;
		}
		const there = await this.check();
		if (this.destroyRef.destroyed) {
			return;
		}
		if (!there) {
			this.announce.say(TEXT.welcome.unreachable);
			return;
		}
		this.unreachable.set(null);
		afterNextRender(() => this.nameField()?.nativeElement.focus(), { injector: this.injector });
	}

	/** Any answer at all means that the server is there. */
	private async check(): Promise<boolean> {
		this.checking = true;
		try {
			await this.api.health();
			return true;
		} catch (thrown) {
			return !isUnreachable(toApiError(thrown));
		} finally {
			this.checking = false;
		}
	}

	private showUnreachable(takeFocus: boolean): void {
		this.unreachable.set({ takeFocus });
		this.announce.say(TEXT.welcome.unreachable);
	}

	private formHasFocus(): boolean {
		return this.document.activeElement?.closest(".actions") != null;
	}

	protected playWithBots(event: Event): Promise<void> {
		return this.run("bots", event, () => this.openNewLobby({ bots: BOTS }));
	}

	protected createGame(event: Event): Promise<void> {
		return this.run("create", event, () => this.openNewLobby());
	}

	/** Without an event when the code field starts it. */
	protected async joinGame(event?: Event): Promise<void> {
		if (!this.codeComplete()) {
			return;
		}
		const code = this.code();
		await this.run("join", event, async () => {
			// The check comes first, so a wrong code creates no player.
			const lobby = await this.api.lobbyInfo(code);
			if (lobby.status !== "waiting") {
				throw codeError("game_in_progress");
			}
			if (lobby.seats_taken >= lobby.seats_total) {
				throw codeError("lobby_full");
			}
			if (this.destroyRef.destroyed) {
				return;
			}
			await this.ensurePlayer();
			await this.open(code);
		});
	}

	/** Enter in the name field. An Enter that only picks a word in an input method doesn't count. */
	protected enterName(event: Event): void {
		if (!(event instanceof KeyboardEvent && event.isComposing)) {
			void this.joinGame();
		}
	}

	protected editCode(code: string): void {
		this.code.set(code);
		this.error.set(null);
	}

	/** Runs one action at a time, shows that it runs, and shows why it failed. */
	private async run(action: Action, event: Event | undefined, work: () => Promise<void>) {
		if (this.blocked()) {
			return;
		}
		const pressed = event?.currentTarget;
		// The field must keep the name when the session forgets the player.
		this.draft.set(this.name());
		this.error.set(null);
		this.busy.set(action);
		try {
			await work();
		} catch (thrown) {
			const error = toApiError(thrown);
			if (isUnreachable(error)) {
				if (!this.destroyRef.destroyed) {
					const active = this.document.activeElement;
					// The pressed button lost the focus when it was disabled.
					this.showUnreachable(this.formHasFocus() || active === this.document.body);
				}
				return;
			}
			this.fail(action, error);
			if (pressed instanceof HTMLButtonElement) {
				this.returnFocus(pressed);
			}
		} finally {
			this.busy.set(null);
		}
	}

	private fail(action: Action, error: ApiError): void {
		if (error.code === "unauthorized") {
			// The server doesn't know this player any more: the next try creates a new one.
			this.session.forget();
		}
		const wrongCode = action === "join" ? CODE_ERRORS[error.code] : undefined;
		const message = wrongCode ?? error.message;
		this.error.set({ message, wrongCode: wrongCode !== undefined });
		this.announce.say(message);
	}

	/** A button loses the focus while it is disabled. Leaves it alone if the player moved on. */
	private returnFocus(button: HTMLButtonElement): void {
		if (this.destroyRef.destroyed) {
			return;
		}
		afterNextRender(
			() => {
				const active = this.document.activeElement;
				if (active === null || active === this.document.body) {
					button.focus();
				}
			},
			{ injector: this.injector },
		);
	}

	private async openNewLobby(queryParams?: Params): Promise<void> {
		await this.ensurePlayer();
		if (this.destroyRef.destroyed) {
			return;
		}
		const { code } = await this.api.createLobby(
			this.settings.turnSeconds(),
			this.settings.hints(),
			this.settings.tileCounts(),
		);
		await this.open(code, queryParams);
	}

	/** Makes sure there is a player with the name in the field. The protocol has no rename. */
	private async ensurePlayer(): Promise<void> {
		const name = this.name().trim();
		const player = this.session.player();
		if (player && player.name !== name) {
			// Keeps the old player when this fails.
			await this.session.replacePlayer(name);
		} else {
			await this.session.ensurePlayer(name);
		}
	}

	/** Goes to the lobby, unless the player has left this page in the meantime. */
	private async open(code: string, queryParams?: Params): Promise<void> {
		if (!this.destroyRef.destroyed) {
			await this.router.navigate(["/lobby", code], { queryParams });
		}
	}
}
