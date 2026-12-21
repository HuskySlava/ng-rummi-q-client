import {
	afterRenderEffect,
	ChangeDetectionStrategy,
	Component,
	DestroyRef,
	type ElementRef,
	inject,
	input,
	linkedSignal,
	signal,
	untracked,
	viewChild,
} from "@angular/core";
import { ANIMATOR, type MotionHandle } from "../../../shared/motion/animator";
import { EASE, T_BASE } from "../../../shared/motion/motion-tokens";
import { MotionService } from "../../../shared/motion/motion.service";

/** A change of the number. */
interface Change {
	/** The number before it, or `null` for the first one. */
	readonly from: number | null;
}

/** A number that rolls to its next value: the old one leaves upward, the new one comes after it. */
@Component({
	selector: "rq-rolling-count",
	template: `
		<span #now class="now">{{ value() }}</span>
		@if (old() !== null) {
			<span #gone class="old" aria-hidden="true">{{ old() }}</span>
		}
	`,
	styleUrl: "./rolling-count.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RollingCount {
	private readonly animator = inject(ANIMATOR);
	private readonly motion = inject(MotionService);
	private readonly now = viewChild.required<ElementRef<HTMLElement>>("now");
	private readonly gone = viewChild<ElementRef<HTMLElement>>("gone");

	/** The number. */
	readonly value = input.required<number>();
	/** How long the old number stays before it rolls, in ms. */
	readonly delay = input(0);

	/** The latest change. A new object for each one. */
	private readonly change = linkedSignal<number, Change>({
		source: this.value,
		computation: (_, previous) => ({ from: previous?.source ?? null }),
	});
	/** The change whose roll is over. */
	private readonly rolled = signal<Change | null>(null);
	/** The number that is leaving, or `null` at rest. */
	protected readonly old = linkedSignal(() => {
		const change = this.change();
		return this.motion.reduced() || this.rolled() === change ? null : change.from;
	});

	private handles: readonly MotionHandle[] = [];

	constructor() {
		afterRenderEffect({
			mixedReadWrite: () => {
				const change = this.change();
				const gone = this.gone()?.nativeElement;
				// At the end the old number is off the page by now, so nothing of it flashes.
				this.stop();
				if (gone) {
					this.roll(change, gone);
				}
			},
		});
		inject(DestroyRef).onDestroy(() => this.stop());
	}

	private roll(change: Change, gone: HTMLElement): void {
		// `both` keeps the old number out of sight until it is taken away.
		const timing: KeyframeAnimationOptions = {
			delay: untracked(this.delay),
			duration: T_BASE,
			easing: EASE,
			fill: "both",
		};
		const rest = { transform: "none", opacity: 1 };
		const up = { transform: "translateY(-100%)", opacity: 0 };
		const down = { transform: "translateY(100%)", opacity: 0 };
		const handles = [
			this.animator.animate(gone, [rest, up], timing),
			this.animator.animate(this.now().nativeElement, [down, rest], timing),
		];
		this.handles = handles;
		void handles[1].finished.then(() => {
			if (this.handles === handles) {
				this.rolled.set(change);
			}
		});
	}

	private stop(): void {
		const handles = this.handles;
		this.handles = [];
		handles.forEach((handle) => handle.cancel());
	}
}
