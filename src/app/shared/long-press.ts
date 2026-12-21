import { DestroyRef, Directive, ElementRef, inject, output } from "@angular/core";

/** How long a finger must stay down. */
export const LONG_PRESS_MS = 450;

/** A finger that moves further than this scrolls or drags. */
export const MOVE_LIMIT_PX = 8;

/**
 * Tells when a finger stays on the element. Only for touch: a mouse has shift-click for the same.
 * The click and the context menu that a browser adds to a long press don't reach the element.
 */
@Directive({
	selector: "[rqLongPress]",
	host: {
		"(pointerdown)": "down($event)",
		"(pointermove)": "move($event)",
		"(pointerup)": "up()",
		"(pointercancel)": "cancel()",
		"(contextmenu)": "menu($event)",
	},
})
export class LongPress {
	/** The finger was down long enough. Gives the event with which the press began. */
	readonly longPress = output<PointerEvent>();

	private start: PointerEvent | null = null;
	private timer: ReturnType<typeof setTimeout> | undefined;
	/** From the long press until its click is over. */
	private fired = false;
	private forgetTimer: ReturnType<typeof setTimeout> | undefined;

	constructor() {
		const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
		// In the capture phase, so it comes before the click handlers of the template.
		const swallow = (event: Event) => this.swallowClick(event);
		element.addEventListener("click", swallow, { capture: true });
		inject(DestroyRef).onDestroy(() => {
			element.removeEventListener("click", swallow, { capture: true });
			this.cancel();
		});
	}

	protected down(event: PointerEvent): void {
		this.cancel();
		if (event.pointerType !== "touch" || !event.isPrimary) {
			return;
		}
		this.start = event;
		this.timer = setTimeout(() => {
			this.fired = true;
			this.longPress.emit(event);
		}, LONG_PRESS_MS);
	}

	protected move(event: PointerEvent): void {
		const start = this.start;
		if (
			start &&
			Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > MOVE_LIMIT_PX
		) {
			clearTimeout(this.timer);
		}
	}

	protected up(): void {
		clearTimeout(this.timer);
		this.start = null;
		if (this.fired) {
			// The click follows at once, if at all. A later one is a new press.
			this.forgetTimer = setTimeout(() => (this.fired = false), LONG_PRESS_MS);
		}
	}

	protected cancel(): void {
		clearTimeout(this.timer);
		clearTimeout(this.forgetTimer);
		this.start = null;
		this.fired = false;
	}

	/** Some browsers open a menu before the time is up, so any touch in progress counts. */
	protected menu(event: Event): void {
		if (this.start || this.fired) {
			event.preventDefault();
		}
	}

	private swallowClick(event: Event): void {
		if (this.fired) {
			this.cancel();
			event.preventDefault();
			event.stopImmediatePropagation();
		}
	}
}
