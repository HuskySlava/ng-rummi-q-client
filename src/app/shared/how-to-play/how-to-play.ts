import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { AnnounceService } from "../a11y/announce.service";
import { TEXT } from "../text";
import { Icon } from "../ui/icon/icon";
import { HOW_CARDS } from "./how-cards";
import { HowIllustration } from "./how-illustration";
import { swipeStep } from "./swipe";

const TEXT_FIELDS = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

/** A finger or a mouse button that is down on the card. */
interface Press {
	readonly pointerId: number;
	readonly x: number;
	readonly y: number;
	readonly time: number;
}

/**
 * Teaches the game with five short cards, one at a time. They are stepped with the buttons, the
 * arrow keys or a swipe. For the page `/how` and for the sheet in the game.
 */
@Component({
	selector: "rq-how-to-play",
	imports: [HowIllustration, Icon],
	templateUrl: "./how-to-play.html",
	styleUrl: "./how-to-play.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { "(document:keydown)": "pressKey($event)" },
})
export class HowToPlay {
	private readonly announce = inject(AnnounceService);

	protected readonly words = TEXT.how;
	protected readonly cards = HOW_CARDS;
	protected readonly at = signal(0);
	/** Whether the last step went back, so the card comes from the other side. */
	protected readonly backwards = signal(false);
	protected readonly isFirst = computed(() => this.at() === 0);
	protected readonly isLast = computed(() => this.at() === HOW_CARDS.length - 1);
	protected readonly place = computed(() => TEXT.how.place(this.at() + 1, HOW_CARDS.length));

	private press: Press | null = null;

	/** Goes to the card before or after this one, if there is one. Returns whether it did. */
	protected step(by: -1 | 0 | 1): boolean {
		const next = this.at() + by;
		if (by === 0 || next < 0 || next >= HOW_CARDS.length) {
			return false;
		}
		this.backwards.set(by < 0);
		this.at.set(next);
		this.announce.say(`${this.place()}. ${HOW_CARDS[next].text}`);
		return true;
	}

	protected pressKey(event: KeyboardEvent): void {
		const by = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
		if (
			by === 0 ||
			event.defaultPrevented ||
			event.ctrlKey ||
			event.altKey ||
			event.metaKey ||
			event.shiftKey ||
			(event.target instanceof Element && event.target.closest(TEXT_FIELDS))
		) {
			return;
		}
		if (this.step(by)) {
			event.preventDefault();
		}
	}

	protected pointerDown(event: PointerEvent, card: HTMLElement): void {
		if (!event.isPrimary || event.button !== 0) {
			return;
		}
		const { pointerId, clientX, clientY, timeStamp } = event;
		this.press = { pointerId, x: clientX, y: clientY, time: timeStamp };
		try {
			// So that the end of a swipe comes here, also when it is beside the card.
			card.setPointerCapture(pointerId);
		} catch {
			// The pointer is gone already, or nothing is drawn, as in the DOM of the tests.
		}
	}

	protected pointerUp(event: PointerEvent): void {
		const press = this.press;
		if (press?.pointerId !== event.pointerId) {
			return;
		}
		this.press = null;
		const { clientX, clientY, timeStamp } = event;
		this.step(swipeStep(clientX - press.x, clientY - press.y, timeStamp - press.time));
	}

	/** The browser took the finger, such as to scroll. */
	protected pointerCancel(): void {
		this.press = null;
	}
}
