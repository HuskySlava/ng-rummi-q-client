import { NgTemplateOutlet } from "@angular/common";
import {
	ChangeDetectionStrategy,
	Component,
	computed,
	DOCUMENT,
	effect,
	ElementRef,
	inject,
	input,
	linkedSignal,
} from "@angular/core";
import { playerName } from "../../../game/spoken";
import { LayoutService } from "../../../shared/layout/layout.service";
import { TEXT } from "../../../shared/text";
import type { TurnTime } from "../../../shared/time/turn-timer";
import { TimerRing } from "../../../shared/timer-ring/timer-ring";
import { Avatar } from "../../../shared/ui/avatar/avatar";
import { MessageText } from "../../../shared/ui/message/message";
import { plainText } from "../../../shared/ui/message/message-parts";
import { PlayerName } from "../../../shared/ui/player-name/player-name";
import type { TablePlayer } from "../game-view";
import { RollingCount } from "../rolling-count/rolling-count";

/**
 * A player in the top bar, me included: name, tile count, whether it is their turn, and the time
 * left. The pill of the player on turn is larger. On a small screen the names of the others, and the
 * word for who is away, show only after a tap. Below 400 px so does the name of the player on turn.
 * A hidden tile count leaves no trace.
 */
@Component({
	selector: "app-player-pill",
	imports: [Avatar, MessageText, NgTemplateOutlet, PlayerName, RollingCount, TimerRing],
	template: `
		@let tiles = player().tiles;
		@if (compact()) {
			<button
				type="button"
				class="player compact press"
				[class.bare]="bare()"
				[class.current]="player().onTurn"
				[class.on-turn]="player().onTurn && !ring()"
				[class.offline]="!player().connected"
				[class.pulse]="pulsing()"
				[attr.aria-label]="label()"
				[attr.aria-expanded]="open()"
				[attr.aria-controls]="open() ? nameId() : null"
				(click)="open.set(!open())"
			>
				<rq-avatar [name]="player().name" [seat]="player().seat" />
				@if (!bare()) {
					<span class="text">
						@if (player().onTurn && !narrow()) {
							<span class="name"><ng-container [ngTemplateOutlet]="name" /></span>
						}
						@if (tiles !== null) {
							<span class="count"
								><rq-rolling-count [value]="tiles" [delay]="countDelay()"
							/></span>
						}
					</span>
				}
				<ng-container [ngTemplateOutlet]="turn" />
			</button>
			@if (open()) {
				<span class="popover" [id]="nameId()"
					><ng-container [ngTemplateOutlet]="name" />
					@if (!player().connected) {
						<span class="away">{{ words.away }}</span>
					}
				</span>
			}
		} @else {
			<div
				class="player"
				[class.current]="player().onTurn"
				[class.on-turn]="player().onTurn && !ring()"
				[class.offline]="!player().connected"
				[class.pulse]="pulsing()"
			>
				<rq-avatar [name]="player().name" [seat]="player().seat" />
				<span class="visually-hidden"><rq-message [message]="spoken()" /></span>
				<p class="text" aria-hidden="true">
					<span class="name" [attr.title]="player().isYou ? null : player().name"
						><ng-container [ngTemplateOutlet]="name"
					/></span>
					@if (tiles !== null) {
						<span class="count"
							><rq-rolling-count [value]="tiles" [delay]="countDelay()" />
							<span class="unit"> {{ words.tileWord(tiles) }}</span></span
						>
					}
					@if (!player().connected) {
						<span class="away">{{ words.away }}</span>
					}
				</p>
				<ng-container [ngTemplateOutlet]="turn" />
			</div>
		}

		<ng-template #name>
			@if (player().isYou) {
				{{ you }}
			} @else {
				<rq-player-name [name]="player().name" />
			}
		</ng-template>
		<ng-template #turn>
			@if (ring(); as time) {
				<rq-timer-ring [fraction]="time.fraction" [urgent]="time.urgent" />
			}
			@if (player().onTurn) {
				<span class="rq-turn-marker" data-motion-key="turn" aria-hidden="true"></span>
			}
		</ng-template>
	`,
	styleUrl: "./player-pill.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerPill {
	private readonly document = inject(DOCUMENT);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
	private readonly layout = inject(LayoutService);

	/** The player to show. */
	readonly player = input.required<TablePlayer>();
	/** What is left of the turn, whoever's turn it is, or `null` without a timer. */
	readonly time = input<TurnTime | null>(null);
	/** How long a new tile count waits, in ms: a drawn tile is still on its way. */
	readonly countDelay = input(0);
	/** The player just won: the pill pulses once when this becomes true. */
	readonly pulsing = input(false);

	protected readonly words = TEXT.game;
	/** What I am called instead of my name. */
	protected readonly you = TEXT.common.you;
	/** Whether there is room only for the avatar and the count, and for one name. */
	protected readonly compact = this.layout.compact;
	/** Whether a compact pill has no room for a name, also on turn. */
	protected readonly narrow = this.layout.narrow;
	/** Whether the name shows under a compact pill. */
	protected readonly open = linkedSignal({ source: this.compact, computation: () => false });

	protected readonly ring = computed(() => (this.player().onTurn ? this.time() : null));
	/** Whether a compact pill has only the avatar. An empty text beside it would leave a gap. */
	protected readonly bare = computed(() => {
		const { tiles, onTurn } = this.player();
		return tiles === null && (!onTurn || this.narrow());
	});
	protected readonly nameId = computed(() => `player-name-${this.player().seat}`);
	/** All of the pill in words. */
	protected readonly spoken = computed(() => playerName(this.player()));
	protected readonly label = computed(() => plainText(this.spoken()));

	constructor() {
		// A press or a focus anywhere else closes the name, so only one is open at a time.
		effect((onCleanup) => {
			if (!this.open()) {
				return;
			}
			const leave = (event: Event) => {
				if (!(
					event.target instanceof Node && this.host.nativeElement.contains(event.target)
				)) {
					this.open.set(false);
				}
			};
			const escape = (event: KeyboardEvent) => {
				if (event.key === "Escape") {
					// Escape does only this, and doesn't also clear the selection.
					event.preventDefault();
					this.open.set(false);
				}
			};
			const { document } = this;
			const types = ["pointerdown", "focusin"];
			types.forEach((type) => document.addEventListener(type, leave, { capture: true }));
			document.addEventListener("keydown", escape, { capture: true });
			onCleanup(() => {
				types.forEach((type) =>
					document.removeEventListener(type, leave, { capture: true }),
				);
				document.removeEventListener("keydown", escape, { capture: true });
			});
		});
	}
}
