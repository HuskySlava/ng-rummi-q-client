import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { type MotionSetting, SettingsService } from "../services/settings.service";
import { FakeAnimator } from "../testing/fake-animator";
import { ANIMATOR } from "./animator";
import type { Box } from "./flip-math";
import { EASE, EASE_SPRING, T_BASE, T_FAST, T_SLOW } from "./motion-tokens";
import { type ItemMotion, MotionService } from "./motion.service";

describe("MotionService", () => {
	let motion: MotionService;
	let animator: FakeAnimator;
	let page: HTMLElement;
	let boxes: Map<Element, Box>;
	const setting = signal<MotionSetting>("on");

	beforeEach(() => {
		animator = new FakeAnimator();
		boxes = new Map();
		setting.set("on");
		page = document.createElement("div");
		for (const name of ["table", "rack"]) {
			const zone = document.createElement("div");
			zone.setAttribute("data-motion-zone", name);
			page.append(zone);
		}
		document.body.append(page);
		vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
			this: Element,
		) {
			const own = boxes.get(this);
			if (own) {
				return new DOMRect(own.left, own.top, own.width, own.height);
			}
			if (this instanceof HTMLElement && this.classList.contains("rq-flight")) {
				const { left, top, width, height } = this.style;
				return new DOMRect(...[left, top, width, height].map(parseFloat));
			}
			return new DOMRect();
		});
		TestBed.configureTestingModule({
			providers: [
				{ provide: ANIMATOR, useValue: animator },
				{ provide: SettingsService, useValue: { motion: setting } },
			],
		});
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		document.body.replaceChildren();
		document.documentElement.removeAttribute("data-motion");
	});

	function start(): void {
		motion = TestBed.inject(MotionService);
		TestBed.tick();
	}

	const box = (left: number, top: number): Box => ({ left, top, width: 40, height: 50 });

	/** Puts a new element with a key into a zone. */
	function add(key: string, zone: string, at: Box): HTMLElement {
		const element = document.createElement("b");
		element.setAttribute("data-motion-key", key);
		element.id = `id-${key}`;
		page.querySelector(`[data-motion-zone="${zone}"]`)?.append(element);
		boxes.set(element, at);
		return element;
	}

	const elements = () =>
		new Map(
			[...page.querySelectorAll<HTMLElement>("[data-motion-key]")].map((one) => [
				one.getAttribute("data-motion-key") ?? "",
				one,
			]),
		);

	function flip(change: () => void, items: Record<string, ItemMotion> = {}): void {
		motion.flip(elements, change, () => new Map(Object.entries(items)));
	}

	/** Makes a change and draws it. */
	function flipNow(change: () => void, items?: Record<string, ItemMotion>): void {
		flip(change, items);
		TestBed.tick();
	}

	const layer = () => document.querySelector(".rq-flights");
	const copies = () => [...document.querySelectorAll<HTMLElement>(".rq-flight")];
	const from = (index: number) => animator.travels[index].frames[0]["transform"];

	/** Nothing may stay on the page once all is over. */
	function expectClean(): void {
		expect(animator.running).toEqual([]);
		expect(layer()).toBeNull();
		expect(page.querySelector("[style]")).toBeNull();
	}

	describe("a move in one zone", () => {
		beforeEach(start);

		it("animates from the old box to the new one", async () => {
			const a = add("a", "rack", box(0, 0));
			add("b", "rack", box(50, 0));
			flip(() => boxes.set(a, box(100, 20)));
			expect(animator.all).toEqual([]);
			TestBed.tick();
			expect(animator.all.length).toBe(1);
			const [move] = animator.all;
			expect(move.element).toBe(a);
			expect(move.frames).toEqual([
				{ transform: "translate(-100px, -20px)" },
				{ transform: "none" },
			]);
			expect(move.options).toEqual({
				delay: 0,
				duration: T_BASE,
				easing: EASE,
				fill: "backwards",
			});
			await animator.finishAll();
			expectClean();
		});

		it("takes delay, duration and easing, asked after the change", () => {
			const a = add("a", "rack", box(0, 0));
			let delay = 0;
			motion.flip(
				elements,
				() => {
					boxes.set(a, box(100, 0));
					delay = 30;
				},
				() => new Map([["a", { delay, duration: 5, easing: EASE_SPRING }]]),
			);
			TestBed.tick();
			expect(animator.all[0].options).toMatchObject({
				delay: 30,
				duration: 5,
				easing: EASE_SPRING,
			});
		});

		it("goes on from where a tile is seen when it is interrupted", async () => {
			const a = add("a", "rack", box(0, 0));
			flipNow(() => boxes.set(a, box(100, 0)));
			// Half way, the animation shows it at 50. The next flip measures that, and then its place.
			boxes.set(a, box(50, 0));
			vi.spyOn(animator.all[0], "cancel").mockImplementation(() => {
				animator.all[0].status = "cancelled";
				boxes.set(a, box(200, 0));
			});
			flipNow(() => undefined);
			expect(animator.all[0].status).toBe("cancelled");
			expect(from(1)).toBe("translate(-150px, 0px)");
			expect(animator.running.length).toBe(1);
			await animator.finishAll();
			expectClean();
		});

		it("lands once, also when it is interrupted or its element goes", async () => {
			const onLand = vi.fn();
			const a = add("a", "rack", box(0, 0));
			flipNow(() => boxes.set(a, box(100, 0)), { a: { onLand } });
			flipNow(() => boxes.set(a, box(200, 0)));
			await Promise.resolve();
			expect(onLand).not.toHaveBeenCalled();
			await animator.finishAll();
			expect(onLand).toHaveBeenCalledOnce();

			flipNow(() => boxes.set(a, box(0, 0)), { a: { onLand } });
			flipNow(() => a.remove());
			await animator.finishAll();
			expect(onLand).toHaveBeenCalledTimes(2);
			expectClean();
		});

		it("counts two changes before a render as one", () => {
			const a = add("a", "rack", box(0, 0));
			flip(() => boxes.set(a, box(100, 0)), { a: { delay: 7 } });
			flip(() => boxes.set(a, box(300, 0)), { a: { easing: EASE_SPRING } });
			TestBed.tick();
			expect(animator.all.length).toBe(1);
			expect(from(0)).toBe("translate(-300px, 0px)");
			expect(animator.all[0].options).toMatchObject({ delay: 7, easing: EASE_SPRING });
		});
	});

	describe("something new", () => {
		beforeEach(start);

		it("fades in at its place", async () => {
			add("a", "rack", box(0, 0));
			flipNow(() => add("b", "rack", box(50, 0)));
			expect(animator.all.length).toBe(1);
			expect(animator.all[0].frames).toEqual([{ opacity: 0, offset: 0 }]);
			expect(animator.all[0].options.duration).toBe(T_FAST);
			await animator.finishAll();
			expectClean();
		});

		it("does nothing when the whole screen is new", () => {
			flipNow(() => add("b", "rack", box(50, 0)));
			expect(animator.all).toEqual([]);
		});
	});

	describe("a flight", () => {
		beforeEach(start);

		/** Moves a tile from the rack to the table, where it is a new element. */
		function toTable(items?: Record<string, ItemMotion>): HTMLElement {
			const old = add("a", "rack", box(0, 400));
			let next = old;
			flipNow(() => {
				old.remove();
				next = add("a", "table", box(200, 100));
			}, items);
			return next;
		}

		it("shows a copy over the page on the way to another zone", async () => {
			const onLand = vi.fn();
			const next = toTable({ a: { onLand } });
			expect(copies().length).toBe(1);
			const [copy] = copies();
			expect(layer()?.getAttribute("aria-hidden")).toBe("true");
			expect(copy.style.left).toBe("200px");
			expect(copy.style.top).toBe("100px");
			expect(copy.style.width).toBe("40px");
			expect(copy.style.height).toBe("50px");
			expect(copy.querySelector("[id], [data-motion-key]")).toBeNull();
			expect(copy.querySelector("b")).not.toBeNull();

			const [move, hide] = animator.all;
			expect(move.element).toBe(copy);
			expect(move.frames[0]).toEqual({ transform: "translate(-200px, 300px)" });
			expect(hide.element).toBe(next);
			expect(hide.frames).toEqual([{ opacity: 0 }, { opacity: 0 }]);
			expect(hide.options.fill).toBe("both");
			expect(next.hasAttribute("style")).toBe(false);
			expect(onLand).not.toHaveBeenCalled();

			move.finish();
			await animator.finishAll();
			expect(hide.status).not.toBe("running");
			expect(onLand).toHaveBeenCalledOnce();
			expectClean();
		});

		it("starts from a given box, also with the back of a tile", () => {
			toTable({ a: { from: () => box(500, 100), copy: "back" } });
			expect(from(0)).toBe("translate(300px, 0px)");
			expect(copies()[0].classList).toContain("rq-tile-back");
			expect(copies()[0].childElementCount).toBe(0);
		});

		it("ends at the edge of a list when its place is scrolled out of it", () => {
			const table = page.querySelector('[data-motion-zone="table"]')!;
			boxes.set(table, { left: 0, top: 0, width: 400, height: 90 });
			toTable();
			expect(copies()[0].style.top).toBe("40px");
		});

		it("ends at its own place outside of the zone when that is on purpose", () => {
			const table = page.querySelector('[data-motion-zone="table"]')!;
			boxes.set(table, { left: 0, top: 0, width: 400, height: 90 });
			toTable({ a: { clamp: false } });
			expect(copies()[0].style.top).toBe("100px");
			expect(from(0)).toBe("translate(-200px, 300px)");
		});

		it("goes on when a change doesn't touch its place", () => {
			toTable();
			const b = add("b", "rack", box(0, 400));
			flipNow(() => boxes.set(b, box(50, 400)));
			expect(animator.all.slice(0, 2).map((one) => one.status)).toEqual([
				"running",
				"running",
			]);
			expect(animator.travels.length).toBe(2);
			expect(copies().length).toBe(1);
		});

		it("turns to a new place from where it is seen, and lands once", async () => {
			const onLand = vi.fn();
			const next = toTable({ a: { onLand, from: () => box(500, 100), copy: "back" } });
			boxes.set(copies()[0], box(300, 100));
			flipNow(() => boxes.set(next, box(0, 100)));
			expect(animator.all[0].status).toBe("cancelled");
			expect(copies().length).toBe(1);
			// Still face down, as it was.
			expect(copies()[0].classList).toContain("rq-tile-back");
			expect(from(1)).toBe("translate(300px, 0px)");
			expect(onLand).not.toHaveBeenCalled();
			await animator.finishAll();
			expect(onLand).toHaveBeenCalledOnce();
			expectClean();
		});

		it("is put down when its element goes", () => {
			const next = toTable();
			flipNow(() => next.remove());
			expectClean();
		});

		it("says where it is seen, and can be finished", () => {
			toTable();
			boxes.set(copies()[0], box(77, 300));
			expect(motion.boxOf("a")).toEqual(box(77, 300));
			motion.finish("a");
			expect(motion.boxOf("a")).toBeNull();
			expectClean();
		});

		it("is cancelled with everything else", () => {
			const onLand = vi.fn();
			toTable({ a: { onLand } });
			motion.shake(page);
			motion.fly(box(0, 0), box(100, 0));
			motion.cancelAll();
			expect(onLand).not.toHaveBeenCalled();
			expectClean();
		});

		it("is cancelled with the app, also before the render", () => {
			const old = add("b", "rack", box(0, 0));
			toTable();
			flip(() => boxes.set(old, box(10, 0)));
			TestBed.resetTestingModule();
			expectClean();
		});
	});

	describe("a copy that nothing waits for", () => {
		beforeEach(start);

		it("flies, fades out and goes", async () => {
			motion.fly(box(0, 0), box(100, 0), { duration: 420 });
			const [fly] = animator.all;
			expect(fly.frames).toEqual([
				{ transform: "translate(-100px, 0px)", opacity: 1 },
				{ opacity: 1, offset: 0.7 },
				{ transform: "none", opacity: 0 },
			]);
			expect(fly.options).toMatchObject({ delay: 0, duration: 420, easing: EASE });
			expect(copies()[0].classList).toContain("rq-tile-back");
			await animator.finishAll();
			expectClean();
		});

		it("can be a copy of an element that fades where it is", () => {
			motion.fly(box(5, 5), box(5, 5), { copy: add("a", "rack", box(0, 0)) });
			expect(copies()[0].querySelector("b")).not.toBeNull();
			expect(animator.all[0].frames[0]).toEqual({ transform: "none", opacity: 1 });
		});
	});

	describe("a shake", () => {
		beforeEach(start);

		it("goes 6 px to both sides, three times in 300 ms", async () => {
			motion.shake(page);
			const [shake] = animator.all;
			expect(shake.frames.map((frame) => frame["transform"])).toEqual([
				"translateX(0px)",
				"translateX(-6px)",
				"translateX(6px)",
				"translateX(0px)",
			]);
			expect(shake.options).toEqual({ duration: 100, iterations: 3 });
			await animator.finishAll();
			expectClean();
		});

		it("starts again, and stops for a move", () => {
			motion.shake(page);
			motion.shake(page);
			expect(animator.all.map((one) => one.status)).toEqual(["cancelled", "running"]);
			flipNow(() => undefined);
			expectClean();
		});
	});

	describe("a pulse", () => {
		it("grows and shrinks back once, after a delay", async () => {
			start();
			motion.pulse(page, 30);
			const [pulse] = animator.all;
			expect(pulse.element).toBe(page);
			expect(pulse.frames).toEqual([
				{ transform: "scale(1)" },
				{ transform: "scale(1.04)" },
				{ transform: "scale(1)" },
			]);
			expect(pulse.options).toEqual({ delay: 30, duration: T_SLOW, easing: EASE });
			await animator.finishAll();
			expectClean();
		});

		it("only fades with reduced motion", () => {
			setting.set("off");
			start();
			motion.pulse(page);
			const [pulse] = animator.all;
			expect(pulse.frames).toEqual([{ opacity: 1 }, { opacity: 0.5 }, { opacity: 1 }]);
			expect(pulse.options).toEqual({ delay: 0, duration: 2 * T_FAST, easing: EASE });
		});

		it("gives way to a shake and to a move", () => {
			start();
			motion.pulse(page);
			motion.shake(page);
			expect(animator.all.map((one) => one.status)).toEqual(["cancelled", "running"]);
			motion.pulse(page);
			expect(animator.running.length).toBe(1);
			flipNow(() => undefined);
			expectClean();
		});
	});

	describe("reduced motion", () => {
		function stubSystem(matches: boolean) {
			const listeners = new Set<() => void>();
			const query = {
				matches,
				addEventListener: (_: string, listener: () => void) => listeners.add(listener),
				removeEventListener: (_: string, listener: () => void) =>
					listeners.delete(listener),
			};
			vi.stubGlobal("matchMedia", () => query);
			return {
				listeners,
				change: (next: boolean) => {
					query.matches = next;
					listeners.forEach((listener) => listener());
					TestBed.tick();
				},
			};
		}

		const attribute = () => document.documentElement.getAttribute("data-motion");

		it("follows the setting", () => {
			start();
			expect(motion.reduced()).toBe(false);
			expect(attribute()).toBeNull();
			setting.set("off");
			TestBed.tick();
			expect(motion.reduced()).toBe(true);
			expect(attribute()).toBe("reduced");
		});

		it("follows the system, also when the setting is on, and lets go of it", () => {
			const system = stubSystem(true);
			start();
			expect(motion.reduced()).toBe(true);
			expect(attribute()).toBe("reduced");
			system.change(false);
			expect(motion.reduced()).toBe(false);
			expect(attribute()).toBeNull();
			TestBed.resetTestingModule();
			expect(system.listeners.size).toBe(0);
		});

		it("fades what would fly, without a delay, and moves the rest at once", async () => {
			setting.set("off");
			start();
			const onLand = vi.fn();
			const a = add("a", "rack", box(0, 400));
			const b = add("b", "rack", box(50, 400));
			flipNow(
				() => {
					a.remove();
					add("a", "table", box(200, 100));
					boxes.set(b, box(0, 400));
				},
				{ a: { delay: 100, duration: 420, onLand } },
			);
			motion.shake(page);
			motion.fly(box(0, 0), box(100, 0));
			expect(animator.all.length).toBe(1);
			expect(animator.all[0].frames).toEqual([{ opacity: 0, offset: 0 }]);
			expect(animator.all[0].options).toEqual({ duration: T_FAST, easing: EASE });
			expect(onLand).toHaveBeenCalledOnce();
			await animator.finishAll();
			expectClean();
		});

		it("ends what is running when it is turned on", () => {
			start();
			const a = add("a", "rack", box(0, 0));
			const onLand = vi.fn();
			flipNow(() => boxes.set(a, box(100, 0)), { a: { from: () => box(9, 9), onLand } });
			motion.shake(page);
			setting.set("off");
			TestBed.tick();
			expect(onLand).toHaveBeenCalledOnce();
			expectClean();
		});
	});

	it("animates nothing but transform and opacity", () => {
		start();
		const a = add("a", "rack", box(0, 0));
		const b = add("b", "rack", box(0, 0));
		flipNow(() => {
			boxes.set(a, box(100, 0));
			b.remove();
			add("b", "table", box(9, 90));
			add("c", "rack", box(0, 90));
		});
		motion.shake(page);
		motion.pulse(page);
		motion.fly(box(0, 0), box(100, 0));
		const names = animator.all.flatMap((one) =>
			one.frames.flatMap((frame) => Object.keys(frame)),
		);
		expect([...new Set(names)].sort()).toEqual(["offset", "opacity", "transform"]);
	});
});
