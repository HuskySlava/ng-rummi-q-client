import {
	afterNextRender,
	type AfterRenderRef,
	computed,
	DestroyRef,
	DOCUMENT,
	effect,
	inject,
	Injectable,
	Injector,
	signal,
	untracked,
} from "@angular/core";
import { SettingsService } from "../services/settings.service";
import { ANIMATOR, type MotionHandle } from "./animator";
import { type Box, boxOf, flipFrames, nearestInside, sameBox } from "./flip-math";
import {
	EASE,
	PULSE_SCALE,
	SHAKE_MS,
	SHAKE_PX,
	SHAKE_TIMES,
	T_BASE,
	T_FAST,
	T_SLOW,
} from "./motion-tokens";

/** The elements that can move, by a key that stays the same when the element is a new one. */
export type ElementsByKey = () => ReadonlyMap<string, HTMLElement>;

/** How one element moves. Everything has a default. */
export interface ItemMotion {
	/** Where it starts, instead of where it was. Asked after the render. */
	readonly from?: () => Box | null;
	/** In ms. */
	readonly delay?: number;
	/** In ms. The default is `--t-base`, or `--t-fast` for a fade. */
	readonly duration?: number;
	readonly easing?: string;
	/** What flies: the element as it looks, or the back of a tile. */
	readonly copy?: "face" | "back";
	/** `false` keeps the new size on the way. */
	readonly scale?: boolean;
	/**
	 * A flight to a place that is scrolled out of its zone ends at the edge of the zone. `false` is
	 * for what lies outside of its zone on purpose.
	 */
	readonly clamp?: boolean;
	/** Called once it is there, or at once when nothing travels. */
	readonly onLand?: () => void;
}

/** How a copy flies between two places where no element waits for it. */
export interface FlyOptions {
	readonly delay?: number;
	readonly duration?: number;
	readonly easing?: string;
	/** What flies: a copy of this element, or the back of a tile. */
	readonly copy?: HTMLElement | "back";
}

/** Something that moves now. */
interface Run {
	readonly kind: "move" | "flight" | "fade";
	readonly element: HTMLElement;
	/** Where the element really is. */
	readonly rest: Box;
	readonly handles: readonly MotionHandle[];
	/** What flies instead of the element. */
	readonly copy?: HTMLElement;
	readonly face?: "face" | "back";
	readonly onLand?: () => void;
}

/** A change that is made but not yet drawn. */
interface Pending {
	readonly before: ReadonlyMap<string, { readonly box: Box; readonly zone: string | null }>;
	elements: ElementsByKey;
	readonly items: Map<string, ItemMotion>;
	readonly render: AfterRenderRef;
}

const NO_ITEMS = (): ReadonlyMap<string, ItemMotion> => new Map();

/**
 * Lets everything move from where it was to where it is (FLIP). It never changes the style of an
 * element: all it does goes away with the animation.
 *
 * An element that goes to another `data-motion-zone`, or comes from elsewhere, is shown by a copy
 * over the page, because a list that scrolls would cut it off.
 */
@Injectable({ providedIn: "root" })
export class MotionService {
	private readonly animator = inject(ANIMATOR);
	private readonly document = inject(DOCUMENT);
	private readonly injector = inject(Injector);
	private readonly settings = inject(SettingsService);

	private readonly systemAsks = signal(false);
	/** Whether the device asks for reduced motion. The setting can't turn that off. */
	readonly systemReduced = this.systemAsks.asReadonly();
	/** Whether to fade instead of travel: the system or the player asks for it. */
	readonly reduced = computed(() => this.systemReduced() || this.settings.motion() === "off");

	private readonly running = new Map<string, Run>();
	/** What shakes or pulses. An element does only one of them at a time. */
	private readonly shaking = new Map<Element, MotionHandle>();
	/** Copies that no element waits for. */
	private readonly loose = new Map<HTMLElement, MotionHandle>();
	private pending: Pending | null = null;
	private layer: HTMLElement | null = null;

	constructor() {
		const destroyRef = inject(DestroyRef);
		// `matchMedia` is missing where nothing is drawn, such as in specs.
		const query = this.document.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)");
		if (query) {
			const update = () => this.systemAsks.set(query.matches);
			update();
			query.addEventListener("change", update);
			destroyRef.onDestroy(() => query.removeEventListener("change", update));
		}
		effect(() => {
			const reduced = this.reduced();
			// For the styles.
			const root = this.document.documentElement;
			if (reduced) {
				root.setAttribute("data-motion", "reduced");
				untracked(() => this.finishAll());
			} else {
				root.removeAttribute("data-motion");
			}
		});
		destroyRef.onDestroy(() => this.cancelAll());
	}

	/**
	 * Runs a change, and after the next render moves each element from its old box to its new one.
	 * `items` is asked after the change, and says what is special about some of them. Several calls
	 * before one render count as one change.
	 */
	flip(elementsByKey: ElementsByKey, change: () => void, items = NO_ITEMS): void {
		const pending = this.pending ?? {
			before: this.measure(elementsByKey(), true),
			elements: elementsByKey,
			items: new Map<string, ItemMotion>(),
			render: afterNextRender(
				{ mixedReadWrite: () => this.play() },
				{ injector: this.injector },
			),
		};
		this.pending = pending;
		pending.elements = elementsByKey;
		change();
		for (const [key, item] of items()) {
			pending.items.set(key, { ...pending.items.get(key), ...item });
		}
	}

	/** Lets a copy fly between two places and fade out there. Reduced motion shows nothing. */
	fly(from: Box, to: Box, options: FlyOptions = {}): void {
		if (untracked(this.reduced)) {
			return;
		}
		const { copy: source = "back", delay = 0, duration = T_BASE, easing = EASE } = options;
		const copy = this.makeCopy(source, to);
		const [start, end] = flipFrames(from, to) ?? [{ transform: "none" }, { transform: "none" }];
		const frames = [
			{ ...start, opacity: 1 },
			{ opacity: 1, offset: 0.7 },
			{ ...end, opacity: 0 },
		];
		// It stays gone until the copy is taken away.
		const handle = this.animator.animate(copy, frames, {
			delay,
			duration,
			easing,
			fill: "both",
		});
		this.loose.set(copy, handle);
		void handle.finished.then(() => {
			if (this.loose.delete(copy)) {
				this.removeCopy(copy);
			}
		});
	}

	/** Shakes an element that is wrong. Reduced motion leaves it still. */
	shake(element: Element): void {
		this.stopShakingOf(element);
		if (untracked(this.reduced)) {
			return;
		}
		const at = (x: number): Keyframe => ({ transform: `translateX(${x}px)` });
		const handle = this.animator.animate(element, [at(0), at(-SHAKE_PX), at(SHAKE_PX), at(0)], {
			duration: SHAKE_MS / SHAKE_TIMES,
			iterations: SHAKE_TIMES,
		});
		this.trackShaking(element, handle);
	}

	/** Lets an element grow and shrink back once, to show where it is. Reduced motion fades it. */
	pulse(element: Element, delay = 0): void {
		this.stopShakingOf(element);
		const reduced = untracked(this.reduced);
		const frames: Keyframe[] = reduced
			? [1, 0.5, 1].map((opacity) => ({ opacity }))
			: [1, PULSE_SCALE, 1].map((scale) => ({ transform: `scale(${scale})` }));
		const duration = reduced ? 2 * T_FAST : T_SLOW;
		const handle = this.animator.animate(element, frames, { delay, duration, easing: EASE });
		this.trackShaking(element, handle);
	}

	private stopShakingOf(element: Element): void {
		this.shaking.get(element)?.cancel();
		this.shaking.delete(element);
	}

	/** Remembers what shakes or pulses until it ends. */
	private trackShaking(element: Element, handle: MotionHandle): void {
		this.shaking.set(element, handle);
		void handle.finished.then(() => {
			if (this.shaking.get(element) === handle) {
				this.shaking.delete(element);
			}
		});
	}

	/** Where a moving element is seen now, or `null` when it is at rest. */
	boxOf(key: string): Box | null {
		const run = this.running.get(key);
		return run ? boxOf(run.copy ?? run.element) : null;
	}

	/** Puts a moving element at its place at once. */
	finish(key: string): void {
		const run = this.running.get(key);
		if (run) {
			this.stop(key, run);
			run.onLand?.();
		}
	}

	/** Stops everything, for a screen that goes away. */
	cancelAll(): void {
		this.pending?.render.destroy();
		this.pending = null;
		this.running.forEach((run, key) => this.stop(key, run));
		this.stopShaking();
		this.stopLoose();
	}

	private finishAll(): void {
		[...this.running.keys()].forEach((key) => this.finish(key));
		this.stopShaking();
		this.stopLoose();
	}

	/** The second half of `flip`: the change is drawn, but not yet on the screen. */
	private play(): void {
		if (!this.pending) {
			return;
		}
		const { before, elements: elementsByKey, items } = this.pending;
		this.pending = null;
		const elements = elementsByKey();
		// Nothing may be moving when the new places are measured. A flying tile isn't: its copy is.
		this.stopShaking();
		// What waits for the end of a stopped move. The new move goes on with it.
		const waiting = new Map<string, () => void>();
		for (const [key, run] of this.running) {
			if (!elements.has(key)) {
				this.finish(key);
			} else if (run.kind === "move") {
				this.stop(key, run);
				if (run.onLand) {
					waiting.set(key, run.onLand);
				}
			}
		}
		// Reads all before the first write, so the page is laid out only once.
		const after = this.measure(elements, false);
		const areas = new Map<string, Box>();
		for (const [key, element] of elements) {
			const zone = after.get(key)?.zone;
			const area = element.closest("[data-motion-zone]");
			if (zone && area && !areas.has(zone)) {
				areas.set(zone, boxOf(area));
			}
		}
		for (const [key, element] of elements) {
			const now = after.get(key);
			if (!now) {
				continue;
			}
			const run = this.running.get(key);
			const item = items.get(key) ?? {};
			if (run && !item.from && run.element === element && sameBox(run.rest, now.box)) {
				// Its place didn't change, so it is still on the right way.
				continue;
			}
			if (run) {
				this.stop(key, run);
			}
			const old = before.get(key);
			this.start(key, element, {
				...item,
				copy: item.copy ?? run?.face,
				onLand: item.onLand ?? run?.onLand ?? waiting.get(key),
				from: item.from?.() ?? old?.box ?? null,
				to: now.box,
				area: areas.get(now.zone ?? "") ?? null,
				flies:
					item.from !== undefined ||
					run?.kind === "flight" ||
					(old !== undefined && old.zone !== now.zone),
				fresh: before.size === 0,
			});
		}
	}

	/** Starts what one element does after a change. */
	private start(
		key: string,
		element: HTMLElement,
		way: Omit<ItemMotion, "from"> & {
			readonly from: Box | null;
			readonly to: Box;
			/** The zone it goes to. */
			readonly area: Box | null;
			readonly flies: boolean;
			/** The whole screen is new, so nothing has a place to come from. */
			readonly fresh: boolean;
		},
	): void {
		const { from, to, flies, onLand } = way;
		const reduced = untracked(this.reduced);
		if (from === null || (reduced && flies)) {
			if (from !== null || !way.fresh) {
				this.fade(key, element, to, reduced || from ? T_FAST : (way.duration ?? T_FAST));
			}
			onLand?.();
			return;
		}
		const clamps = flies && way.clamp !== false;
		const end = clamps && way.area ? nearestInside(to, way.area) : to;
		const frames = reduced ? null : flipFrames(from, end, { scale: way.scale });
		if (!frames) {
			onLand?.();
			return;
		}
		const { delay = 0, duration = T_BASE, easing = EASE } = way;
		// `backwards` holds the old place during the delay, and leaves nothing behind at the end.
		const timing: KeyframeAnimationOptions = { delay, duration, easing, fill: "backwards" };
		if (!flies) {
			const handles = [this.animator.animate(element, frames, timing)];
			this.track(key, { kind: "move", element, rest: to, handles, onLand });
			return;
		}
		const face = way.copy ?? "face";
		const copy = this.makeCopy(face === "back" ? "back" : element, end);
		const handles = [
			this.animator.animate(copy, frames, timing),
			// The copy stands in for the element until it lands.
			this.animator.animate(element, [{ opacity: 0 }, { opacity: 0 }], {
				duration: delay + duration,
				fill: "both",
			}),
		];
		this.track(key, { kind: "flight", element, rest: to, handles, copy, face, onLand });
	}

	private fade(key: string, element: HTMLElement, rest: Box, duration: number): void {
		const frames = [{ opacity: 0, offset: 0 }];
		const handles = [this.animator.animate(element, frames, { duration, easing: EASE })];
		this.track(key, { kind: "fade", element, rest, handles });
	}

	/** Remembers a run until its first animation ends. */
	private track(key: string, run: Run): void {
		this.running.set(key, run);
		void run.handles[0].finished.then(() => {
			// Something else may move the element by now.
			if (this.running.get(key) === run) {
				this.finish(key);
			}
		});
	}

	private stop(key: string, run: Run): void {
		this.running.delete(key);
		run.handles.forEach((handle) => handle.cancel());
		if (run.copy) {
			this.removeCopy(run.copy);
		}
	}

	private stopShaking(): void {
		this.shaking.forEach((handle) => handle.cancel());
		this.shaking.clear();
	}

	private stopLoose(): void {
		this.loose.forEach((handle, copy) => {
			handle.cancel();
			this.removeCopy(copy);
		});
		this.loose.clear();
	}

	/** Where things are now. With `seen`, a flying element is where its copy is. */
	private measure(elements: ReadonlyMap<string, HTMLElement>, seen: boolean) {
		return new Map(
			[...elements].map(([key, element]) => {
				const zone =
					element.closest("[data-motion-zone]")?.getAttribute("data-motion-zone") ?? null;
				const copy = seen ? this.running.get(key)?.copy : undefined;
				return [key, { box: boxOf(copy ?? element), zone }] as const;
			}),
		);
	}

	private makeCopy(source: HTMLElement | "back", box: Box): HTMLElement {
		const copy = this.document.createElement("div");
		copy.className = "rq-flight";
		if (source === "back") {
			copy.classList.add("rq-tile-back");
		} else {
			const clone = source.cloneNode(true);
			if (clone instanceof HTMLElement) {
				for (const one of [clone, ...clone.querySelectorAll("*")]) {
					for (const name of ["id", "data-motion-key", "data-motion-zone", "data-tile"]) {
						one.removeAttribute(name);
					}
				}
				copy.append(clone);
			}
		}
		copy.style.left = `${box.left}px`;
		copy.style.top = `${box.top}px`;
		copy.style.width = `${box.width}px`;
		copy.style.height = `${box.height}px`;
		// A tile sizes itself from this, and the copy is outside of what set it.
		copy.style.setProperty("--tile-w", `${box.width}px`);
		this.openLayer().append(copy);
		return copy;
	}

	private openLayer(): HTMLElement {
		if (!this.layer) {
			this.layer = this.document.createElement("div");
			this.layer.className = "rq-flights";
			this.layer.setAttribute("aria-hidden", "true");
			this.document.body.append(this.layer);
		}
		return this.layer;
	}

	private removeCopy(copy: HTMLElement): void {
		copy.remove();
		if (this.layer?.childElementCount === 0) {
			this.layer.remove();
			this.layer = null;
		}
	}
}
