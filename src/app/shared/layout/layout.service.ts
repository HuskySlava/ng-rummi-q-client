import {
	computed,
	DestroyRef,
	DOCUMENT,
	inject,
	Injectable,
	type Signal,
	signal,
} from "@angular/core";

/** Which way the screen is longer. */
export type Orientation = "portrait" | "landscape";

const COMPACT = "(max-width: 599.98px)";
const NARROW = "(max-width: 399.98px)";
const PORTRAIT = "(orientation: portrait)";
const TOUCH = "(any-pointer: coarse)";
const TOUCH_FIRST = "(pointer: coarse)";

/** Tells the shape of the screen and whether it takes touch, where CSS alone isn't enough. */
@Injectable({ providedIn: "root" })
export class LayoutService {
	private readonly view = inject(DOCUMENT).defaultView;
	private readonly destroyRef = inject(DestroyRef);
	private readonly portrait = this.matches(PORTRAIT);

	/** Whether the screen is less than 600 px wide, as a phone is. */
	readonly compact = this.matches(COMPACT);

	/** Whether it is less than 400 px wide, so the top bar of the game has no room for a name. */
	readonly narrow = this.matches(NARROW);

	/** Which way the screen is longer. */
	readonly orientation = computed((): Orientation =>
		this.portrait() ? "portrait" : "landscape",
	);

	/** Whether a finger can press the screen, also when there is a mouse or a touchpad too. */
	readonly touch = this.matches(TOUCH);

	/** Whether a finger is the main pointer, as on a phone. Not on a laptop with a touch screen. */
	readonly touchFirst = this.matches(TOUCH_FIRST);

	/** Follows a media query. `matchMedia` is missing where nothing is drawn, such as in specs. */
	private matches(media: string): Signal<boolean> {
		const query = this.view?.matchMedia?.(media);
		const matches = signal(query?.matches ?? false);
		if (query) {
			const update = () => matches.set(query.matches);
			query.addEventListener("change", update);
			this.destroyRef.onDestroy(() => query.removeEventListener("change", update));
		}
		return matches.asReadonly();
	}
}
