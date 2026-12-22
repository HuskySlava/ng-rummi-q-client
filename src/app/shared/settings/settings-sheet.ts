import {
	afterNextRender,
	booleanAttribute,
	ChangeDetectionStrategy,
	Component,
	computed,
	DestroyRef,
	ElementRef,
	inject,
	Injector,
	input,
	output,
	signal,
} from "@angular/core";
import { AnnounceService } from "../a11y/announce.service";
import { toApiError } from "../api/api-error";
import { SessionService } from "../api/session.service";
import { Coach } from "../coach/coach-service";
import { MotionService } from "../motion/motion.service";
import { nameProblem } from "../player-name";
import { LastGame } from "../services/last-game.service";
import {
	type MotionSetting,
	SettingsService,
	type TileSizeSetting,
} from "../services/settings.service";
import { SoundButton } from "../sound/sound-button/sound-button";
import { TEXT } from "../text";
import { type Theme, ThemeService } from "../theme/theme-service";
import { Choice, type ChoiceOption } from "../ui/choice/choice";
import { PlayerName } from "../ui/player-name/player-name";
import { Sheet } from "../ui/sheet/sheet";
import { ForgetDevice } from "./forget-device";

const THEMES: readonly ChoiceOption<Theme>[] = [
	{ value: "system", label: TEXT.settings.themes.system },
	{ value: "light", label: TEXT.settings.themes.light },
	{ value: "dark", label: TEXT.settings.themes.dark },
];
const MOTIONS: readonly ChoiceOption<MotionSetting>[] = [
	{ value: "on", label: TEXT.settings.motions.on },
	{ value: "off", label: TEXT.settings.motions.off },
];
const TILE_SIZES: readonly ChoiceOption<TileSizeSetting>[] = [
	{ value: "auto", label: TEXT.settings.tileSizes.auto },
	{ value: "larger", label: TEXT.settings.tileSizes.larger },
];

/**
 * All settings in one sheet. Each one works at once and is remembered. It is open as long as it is
 * on the page, and the parent takes it away.
 */
@Component({
	selector: "rq-settings-sheet",
	imports: [Choice, PlayerName, Sheet, SoundButton],
	templateUrl: "./settings-sheet.html",
	styleUrl: "./settings-sheet.css",
	providers: [ForgetDevice],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsSheet {
	private readonly announce = inject(AnnounceService);
	private readonly coach = inject(Coach);
	private readonly destroyRef = inject(DestroyRef);
	private readonly device = inject(ForgetDevice);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
	private readonly injector = inject(Injector);
	private readonly lastGame = inject(LastGame);
	private readonly session = inject(SessionService);
	protected readonly motion = inject(MotionService);
	protected readonly settings = inject(SettingsService);
	protected readonly theme = inject(ThemeService);

	/** Whether I have a seat now. Another player has none, so the name can't change then. */
	readonly inGame = input(false, { transform: booleanAttribute });

	/** The player wants to close it. */
	readonly dismiss = output<void>();
	/** I am another player now, with another name. */
	readonly renamed = output<void>();

	protected readonly words = TEXT.settings;
	protected readonly common = TEXT.common;
	protected readonly newProfileNote = TEXT.settings.newProfileNote.join(" ");
	protected readonly forgetNote = TEXT.settings.forgetNote.join(" ");
	protected readonly themes = THEMES;
	protected readonly motions = MOTIONS;
	protected readonly tileSizes = TILE_SIZES;
	protected readonly player = this.session.player;
	protected readonly tipsText = signal("");

	/** What the player typed. Until then the field shows the name. */
	private readonly draft = signal<string | null>(null);
	protected readonly name = computed(() => this.draft() ?? this.player()?.name ?? "");
	protected readonly problem = computed(() => nameProblem(this.name()));
	/** Whether the question before a new profile is open. */
	protected readonly asking = signal(false);
	/** Whether the question before I am forgotten is open. */
	protected readonly askingForget = signal(false);
	protected readonly busy = signal(false);
	protected readonly error = signal("");

	protected showTips(): void {
		this.coach.restart();
		this.tipsText.set(TEXT.settings.tipsOn);
		this.announce.say(TEXT.settings.tipsOn);
	}

	protected typeName(name: string): void {
		this.draft.set(name);
		this.error.set("");
	}

	/** Enter in the field. An Enter that only picks a word in an input method doesn't count. */
	protected enterName(event: Event): void {
		if (!(event instanceof KeyboardEvent && event.isComposing)) {
			this.askName();
		}
	}

	/** Asks first, because the old profile can't come back. */
	protected askName(): void {
		if (this.problem() !== null || this.name().trim() === this.player()?.name) {
			return;
		}
		this.error.set("");
		this.asking.set(true);
		this.focus(".no");
	}

	protected cancelName(): void {
		this.asking.set(false);
		this.focus("#settings-name");
	}

	/** The old profile stays until the server has made the new one. */
	protected async changeName(): Promise<void> {
		if (this.busy() || !this.asking()) {
			return;
		}
		this.busy.set(true);
		try {
			await this.session.replacePlayer(this.name());
			// The new player has no seat there.
			this.lastGame.clear();
			if (!this.destroyRef.destroyed) {
				this.draft.set(null);
				this.renamed.emit();
				this.announce.say(TEXT.settings.nameChanged(this.name()));
			}
		} catch (thrown) {
			if (!this.destroyRef.destroyed) {
				const { message } = toApiError(thrown);
				this.error.set(message);
				this.announce.say(message);
			}
		} finally {
			this.busy.set(false);
			this.asking.set(false);
			this.focus("#settings-name");
		}
	}

	/** Asks first, because nobody can get the profile back. */
	protected askForget(): void {
		this.askingForget.set(true);
		this.focus(".keep");
	}

	protected cancelForget(): void {
		this.askingForget.set(false);
		this.focus(".forget-me");
	}

	/** Not while a new player is on the way: that is another profile. */
	protected forget(): void {
		if (this.askingForget() && !this.busy()) {
			this.device.run();
		}
	}

	/** What had the focus goes with the next render. */
	private focus(selector: string): void {
		if (this.destroyRef.destroyed) {
			return;
		}
		afterNextRender(
			() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(),
			{ injector: this.injector },
		);
	}
}
