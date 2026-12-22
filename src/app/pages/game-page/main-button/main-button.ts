import {
	afterRenderEffect,
	ChangeDetectionStrategy,
	Component,
	computed,
	DestroyRef,
	type ElementRef,
	inject,
	input,
	linkedSignal,
	output,
	signal,
	viewChild,
} from "@angular/core";
import { ANIMATOR, type MotionHandle } from "../../../shared/motion/animator";
import { EASE, T_BASE } from "../../../shared/motion/motion-tokens";
import { MotionService } from "../../../shared/motion/motion.service";
import { TEXT } from "../../../shared/text";
import type { TurnTime } from "../../../shared/time/turn-timer";
import { TimerRing } from "../../../shared/timer-ring/timer-ring";

/** A change of the label. */
interface Change {
	/** The label before it, or `null` for the first one. */
	readonly from: string | null;
}

/**
 * The main button of my turn: Draw, or End turn. When that changes, the labels cross-fade and the
 * button gets as wide as the new one. The place around it must keep its size.
 */
@Component({
	selector: "app-main-button",
	imports: [TimerRing],
	template: `
		<button
			#button
			type="button"
			class="btn btn-accent btn-lg main"
			aria-describedby="turn-reason"
			[disabled]="blocked() && kind() === 'draw'"
			[attr.aria-disabled]="blocked() && kind() === 'end' ? 'true' : null"
			(click)="pressed.emit()"
		>
			<span #now>{{ label() }}</span>
			@if (old() !== null) {
				<span #gone class="old" aria-hidden="true">{{ old() }}</span>
			}
		</button>
		@if (time(); as left) {
			<rq-timer-ring shape="button" [fraction]="left.fraction" [urgent]="left.urgent" />
		}
	`,
	styleUrl: "./main-button.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { "[class.timed]": "time() !== null" },
})
export class MainButton {
	private readonly animator = inject(ANIMATOR);
	private readonly motion = inject(MotionService);
	private readonly button = viewChild.required<ElementRef<HTMLElement>>("button");
	private readonly now = viewChild.required<ElementRef<HTMLElement>>("now");
	private readonly gone = viewChild<ElementRef<HTMLElement>>("gone");

	/** What it does: draw a tile, or end the turn with the table as it is. */
	readonly kind = input.required<"draw" | "end">();
	/** Whether that can't be done now. To end the turn it can still be pressed, to see why not. */
	readonly blocked = input(false);
	/** What is left of the turn, or `null` without a timer. */
	readonly time = input<TurnTime | null>(null);

	/** The button was pressed. */
	readonly pressed = output<void>();

	protected readonly label = computed(() => TEXT.actions[this.kind()]);
	/** The latest change. A new object for each one. */
	private readonly change = linkedSignal<string, Change>({
		source: this.label,
		computation: (_, previous) => ({ from: previous?.source ?? null }),
	});
	/** The change whose fade is over. */
	private readonly faded = signal<Change | null>(null);
	/** The label that is leaving, or `null` at rest. */
	protected readonly old = linkedSignal(() => {
		const change = this.change();
		return this.motion.reduced() || this.faded() === change ? null : change.from;
	});

	private handles: readonly MotionHandle[] = [];
	/** How wide the button was at rest. */
	private width = 0;

	constructor() {
		afterRenderEffect({
			mixedReadWrite: () => {
				const change = this.change();
				const gone = this.gone()?.nativeElement;
				const button = this.button().nativeElement;
				// A second change in the middle goes on from the width on the screen.
				const from = this.handles.length > 0 ? button.offsetWidth : this.width;
				this.stop();
				this.width = button.offsetWidth;
				if (gone) {
					this.fade(change, gone, from);
				}
			},
		});
		inject(DestroyRef).onDestroy(() => this.stop());
	}

	private fade(change: Change, gone: HTMLElement, from: number): void {
		// `both` keeps the old label out of sight until it is taken away.
		const timing: KeyframeAnimationOptions = { duration: T_BASE, easing: EASE, fill: "both" };
		const handles = [
			this.animator.animate(gone, [{ opacity: 1 }, { opacity: 0 }], timing),
			this.animator.animate(
				this.now().nativeElement,
				[{ opacity: 0 }, { opacity: 1 }],
				timing,
			),
		];
		if (from !== this.width) {
			const frames = [{ width: `${from}px` }, { width: `${this.width}px` }];
			handles.push(this.animator.animate(this.button().nativeElement, frames, timing));
		}
		this.handles = handles;
		void handles[0].finished.then(() => {
			if (this.handles === handles) {
				this.faded.set(change);
			}
		});
	}

	private stop(): void {
		const handles = this.handles;
		this.handles = [];
		handles.forEach((handle) => handle.cancel());
	}
}
