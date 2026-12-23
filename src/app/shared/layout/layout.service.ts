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
const PORTRAIT = "(orientation: portrait)";
const TOUCH = "(any-pointer: coarse)";

/** Tells the shape of the screen and whether it takes touch, where CSS alone isn't enough. */
@Injectable({ providedIn: "root" })
export class LayoutService {
	private readonly view = inject(DOCUMENT).defaultView;
	private readonly destroyRef = inject(DestroyRef);
	private readonly portrait = this.matches(PORTRAIT);

	/** Whether the screen is less than 600 px wide, as a phone is. */
	readonly compact = this.matches(COMPACT);
	/** Which way the screen is longer. */
	readonly orientation = computed((): Orientation =>
		this.portrait() ? "portrait" : "landscape",
	);

	/** Whether a finger can press the screen, also when there is a mouse or a touchpad too. */
	readonly touch = this.matches(TOUCH);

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
