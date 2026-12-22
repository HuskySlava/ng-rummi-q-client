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
import type { Opponent } from "../game-view";
import { RollingCount } from "../rolling-count/rolling-count";

/**
 * Another player in the top bar: name, tile count, whether it is their turn, and the time left. On
 * a small screen the name shows only after a tap.
 */
@Component({
	selector: "app-player-pill",
	imports: [Avatar, MessageText, NgTemplateOutlet, PlayerName, RollingCount, TimerRing],
	template: `
		@if (compact()) {
			<button
				type="button"
				class="player compact press"
				[class.on-turn]="player().onTurn && !ring()"
				[class.offline]="!player().connected"
				[class.pulse]="pulsing()"
				[attr.aria-label]="label()"
				[attr.aria-expanded]="open()"
				[attr.aria-controls]="open() ? nameId() : null"
				(click)="open.set(!open())"
			>
				<ng-container [ngTemplateOutlet]="picture" />
				<span class="text">
					<span class="count"
						><rq-rolling-count [value]="player().tiles" [delay]="countDelay()"
					/></span>
					@if (!player().connected) {
						<span class="away">{{ words.away }}</span>
					}
				</span>
				<ng-container [ngTemplateOutlet]="marker" />
			</button>
			@if (open()) {
				<span class="popover" [id]="nameId()"
					><rq-player-name [name]="player().name"
				/></span>
			}
		} @else {
			<div
				class="player"
				[class.on-turn]="player().onTurn && !ring()"
				[class.offline]="!player().connected"
				[class.pulse]="pulsing()"
			>
				<ng-container [ngTemplateOutlet]="picture" />
				<span class="visually-hidden"><rq-message [message]="spoken()" /></span>
				<p class="text" aria-hidden="true">
					<span class="name" [title]="player().name"
						><rq-player-name [name]="player().name"
					/></span>
					<span class="count"
						><rq-rolling-count [value]="player().tiles" [delay]="countDelay()" />
						{{ words.tileWord(player().tiles) }}</span
					>
					@if (!player().connected) {
						<span class="away">{{ words.away }}</span>
					}
				</p>
				<ng-container [ngTemplateOutlet]="marker" />
			</div>
		}

		<ng-template #picture>
			<span class="picture">
				<rq-avatar [name]="player().name" [seat]="player().seat" />
				@if (ring(); as time) {
					<rq-timer-ring [fraction]="time.fraction" [urgent]="time.urgent" />
				}
			</span>
		</ng-template>
		<ng-template #marker>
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

	/** The player to show. */
	readonly player = input.required<Opponent>();
	/** What is left of the turn, whoever's turn it is, or `null` without a timer. */
	readonly time = input<TurnTime | null>(null);
	/** How long a new tile count waits, in ms: a drawn tile is still on its way. */
	readonly countDelay = input(0);
	/** The player just won: the pill pulses once when this becomes true. */
	readonly pulsing = input(false);

	protected readonly words = TEXT.game;
	/** Whether there is room only for the avatar and the count. */
	protected readonly compact = inject(LayoutService).compact;
	/** Whether the name shows under a compact pill. */
	protected readonly open = linkedSignal({ source: this.compact, computation: () => false });

	protected readonly ring = computed(() => (this.player().onTurn ? this.time() : null));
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
