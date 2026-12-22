import {
	afterNextRender,
	afterRenderEffect,
	ChangeDetectionStrategy,
	Component,
	computed,
	DestroyRef,
	DOCUMENT,
	ElementRef,
	inject,
	Injector,
	input,
	linkedSignal,
	signal,
	viewChild,
} from "@angular/core";
import { type Params, Router, RouterLink } from "@angular/router";
import { AnnounceService } from "../../shared/a11y/announce.service";
import { ApiError, toApiError } from "../../shared/api/api-error";
import { LobbyApi } from "../../shared/api/lobby-api";
import type { ErrorCode, TurnSeconds } from "../../shared/api/protocol";
import { SessionService } from "../../shared/api/session.service";
import { cleanLobbyCode, LOBBY_CODE_LENGTH } from "../../shared/lobby-code";
import { SoundButton } from "../../shared/sound/sound-button/sound-button";
import { ThemeButton } from "../../shared/theme/theme-button";
import { Logo } from "../../shared/ui/logo/logo";
import { CodeField } from "./code-field/code-field";
import { nameProblem } from "./player-name";
import { TileDrift } from "./tile-drift/tile-drift";

type Action = "bots" | "create" | "join";

const TURN_SECONDS: TurnSeconds = 60;
const BOTS = 2;

/** What is wrong with a code, in our own words. */
const CODE_ERRORS: Partial<Record<ApiError["code"], string>> = {
	not_found: "No game with this code.",
	lobby_full: "This game is full.",
	game_in_progress: "This game has already started.",
};

function codeError(code: ErrorCode): ApiError {
	return new ApiError(code, CODE_ERRORS[code] ?? "");
}

/** The first screen: enter a name, then play with bots, create a game or join one. */
@Component({
	selector: "app-welcome-page",
	imports: [CodeField, Logo, RouterLink, SoundButton, ThemeButton, TileDrift],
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

	/** The code of an invite, from `?join=`. An address can hold anything, so it is cleaned. */
	readonly join = input("", {
		transform: (value: unknown) => (typeof value === "string" ? cleanLobbyCode(value) : ""),
	});

	private readonly nameField = viewChild.required<ElementRef<HTMLInputElement>>("nameField");

	/** What the player typed. Until then the field follows the session. */
	protected readonly draft = signal<string | null>(null);
	protected readonly name = computed(() => this.draft() ?? this.session.player()?.name ?? "");
	protected readonly problem = computed(() => nameProblem(this.name()));

	protected readonly code = linkedSignal(() => this.join());
	protected readonly codeComplete = computed(() => this.code().length === LOBBY_CODE_LENGTH);

	protected readonly busy = signal<Action | null>(null);
	protected readonly blocked = computed(() => this.busy() !== null || this.problem() !== null);
	protected readonly error = signal<{ message: string; wrongCode: boolean } | null>(null);

	/** The page "How to play" comes later; its link shows as soon as the route exists. */
	protected readonly hasHowToPlay = this.router.config.some((route) => route.path === "how");

	constructor() {
		afterRenderEffect(() => {
			if (this.join() !== "") {
				this.nameField().nativeElement.focus();
			}
		});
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
			this.fail(action, toApiError(thrown));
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
		const { code } = await this.api.createLobby(TURN_SECONDS);
		await this.open(code, queryParams);
	}

	/** Makes sure there is a player with the name in the field. The protocol has no rename. */
	private async ensurePlayer(): Promise<void> {
		const name = this.name().trim();
		const player = this.session.player();
		if (player && player.name !== name) {
			this.session.forget();
		}
		await this.session.ensurePlayer(name);
	}

	/** Goes to the lobby, unless the player has left this page in the meantime. */
	private async open(code: string, queryParams?: Params): Promise<void> {
		if (!this.destroyRef.destroyed) {
			await this.router.navigate(["/lobby", code], { queryParams });
		}
	}
}
