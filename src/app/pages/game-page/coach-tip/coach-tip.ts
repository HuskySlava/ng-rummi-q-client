import {
	afterRenderEffect,
	ChangeDetectionStrategy,
	Component,
	computed,
	DestroyRef,
	DOCUMENT,
	ElementRef,
	inject,
	input,
	output,
	signal,
	untracked,
} from "@angular/core";
import type { Table } from "../../../game/draft";
import type { Tip } from "../../../game/coach";
import { AnnounceService } from "../../../shared/a11y/announce.service";
import { Coach } from "../../../shared/coach/coach-service";
import { TEXT } from "../../../shared/text";
import { type Box, placeTip } from "./tip-place";

/** The space around a tip, as `--space-8`. */
const GAP = 8;

/**
 * One tip of the first game, next to what it is about. It never takes the focus, and lets a pointer
 * through except on its buttons.
 */
@Component({
	selector: "app-coach-tip",
	template: `
		<p>{{ text() }}</p>
		<div class="buttons">
			<button type="button" class="btn btn-sm" (click)="gotIt.emit()">
				{{ words.gotIt }}
			</button>
			<button type="button" class="btn btn-sm btn-ghost" (click)="skip.emit()">
				{{ words.skip }}
			</button>
		</div>
	`,
	styleUrl: "./coach-tip.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		role: "group",
		"[attr.aria-label]": "words.label",
		"[style.left.px]": "place()?.left",
		"[style.top.px]": "place()?.top",
		"(window:resize)": "moved.set({})",
		// What it is about may still have been on its way before.
		"(animationend)": "moved.set({})",
	},
})
export class CoachTip {
	private readonly document = inject(DOCUMENT);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

	/** Which tip it is. */
	readonly tip = input.required<Tip>();
	/** The melds on the table. A change of them can move what the tip is about. */
	readonly table = input.required<Table>();
	/** The index of the meld that the tip about points or the one about seams is about, or `null`. */
	readonly meld = input<number | null>(null);

	/** I don't need this tip any more. */
	readonly gotIt = output<void>();
	/** I want no tips at all. */
	readonly skip = output<void>();

	protected readonly words = TEXT.tips;
	protected readonly text = computed(() => TEXT.tips[this.tip()]);
	protected readonly place = signal<Pick<Box, "left" | "top"> | null>(null);
	/** Changes when something on the screen may be in another place. */
	protected readonly moved = signal({});

	constructor() {
		const announce = inject(AnnounceService);
		const coach = inject(Coach);
		afterRenderEffect({
			read: () => {
				this.table();
				this.moved();
				this.place.set(this.measure(this.tip(), this.meld()));
			},
		});
		afterRenderEffect(() => {
			const tip = this.tip();
			untracked(() => {
				if (coach.shown(tip)) {
					announce.say(TEXT.tips[tip]);
				}
			});
		});
		// The table scrolls, not the page, and that event doesn't bubble.
		const scrolled = () => this.moved.set({});
		this.document.addEventListener("scroll", scrolled, { capture: true, passive: true });
		inject(DestroyRef).onDestroy(() =>
			this.document.removeEventListener("scroll", scrolled, { capture: true }),
		);
	}

	private measure(tip: Tip, meld: number | null): Pick<Box, "left" | "top"> | null {
		const table = this.find('[data-motion-zone="table"]');
		const shelf = this.find('[data-motion-zone="shelf"]');
		if (!table || !shelf) {
			return null;
		}
		const about = meld === null ? null : this.findMeld(meld);
		const anchors: Record<Tip, Box | null> = {
			drag: null,
			thirty: about,
			seam: about,
			end: this.find('[data-motion-key="main"]'),
		};
		const { clientWidth, clientHeight } = this.document.documentElement;
		const { offsetWidth, offsetHeight } = this.host.nativeElement;
		return placeTip(tip, {
			tip: { width: offsetWidth, height: offsetHeight },
			screen: { width: clientWidth, height: clientHeight },
			gap: GAP,
			table,
			shelf,
			anchor: anchors[tip],
		});
	}

	/** The box of a meld, together with the text of its problem when there is one. */
	private findMeld(index: number): Box | null {
		const meld = this.document.querySelector(`[data-meld="${index}"]`);
		const box = meld?.getBoundingClientRect() ?? null;
		const problem = meld?.parentElement?.querySelector(".problem");
		if (!box || !problem?.textContent) {
			return box;
		}
		const below = problem.getBoundingClientRect();
		const left = Math.min(box.left, below.left);
		const top = Math.min(box.top, below.top);
		return {
			left,
			top,
			width: Math.max(box.right, below.right) - left,
			height: Math.max(box.bottom, below.bottom) - top,
		};
	}

	private find(selector: string): Box | null {
		return this.document.querySelector(selector)?.getBoundingClientRect() ?? null;
	}
}
