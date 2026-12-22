import {
	afterRenderEffect,
	booleanAttribute,
	ChangeDetectionStrategy,
	Component,
	computed,
	DestroyRef,
	type ElementRef,
	inject,
	input,
	untracked,
	viewChild,
} from "@angular/core";
import { ANIMATOR, type MotionHandle } from "../../motion/animator";
import { DIP_PX, EASE, T_BASE } from "../../motion/motion-tokens";
import { MotionService } from "../../motion/motion.service";
import { TEXT } from "../../text";
import { Tile } from "../tile/tile";

const MAX_FAN = 3;

/** A small fan of face-down tiles with a count, for the pool. */
@Component({
	selector: "rq-tile-stack",
	imports: [Tile],
	templateUrl: "./tile-stack.html",
	styleUrl: "./tile-stack.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		role: "img",
		"[attr.aria-label]": "label()",
	},
})
export class TileStack {
	private readonly animator = inject(ANIMATOR);
	private readonly motion = inject(MotionService);
	private readonly fan = viewChild.required<ElementRef<HTMLElement>>("fan");

	/** How many tiles there are. The fan shows three at most. */
	readonly count = input.required<number>();
	/** Whether the fan dips when a tile leaves it. */
	readonly dips = input(false, { transform: booleanAttribute });

	protected readonly label = computed(() => TEXT.spoken.hiddenTiles(this.count()));

	/** One entry per tile in the fan: how many steps it is turned from upright. */
	protected readonly turns = computed(() => {
		const length = Math.min(this.count(), MAX_FAN);
		return Array.from({ length }, (_, index) => index - (length - 1) / 2);
	});

	/** The count before this one, or `null` at first. */
	private last: number | null = null;
	private handle: MotionHandle | null = null;

	constructor() {
		afterRenderEffect(() => {
			const count = this.count();
			const fewer = this.last !== null && count < this.last;
			this.last = count;
			if (fewer && untracked(() => this.dips() && !this.motion.reduced())) {
				this.dip();
			}
		});
		inject(DestroyRef).onDestroy(() => this.handle?.cancel());
	}

	private dip(): void {
		this.handle?.cancel();
		const rest = { transform: "none" };
		const low = { transform: `translateY(${DIP_PX}px)` };
		this.handle = this.animator.animate(untracked(this.fan).nativeElement, [rest, low, rest], {
			duration: T_BASE,
			easing: EASE,
		});
	}
}
