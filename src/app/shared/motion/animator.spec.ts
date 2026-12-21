import { TestBed } from "@angular/core/testing";
import { ANIMATOR, type Animator, WebAnimator } from "./animator";

const FRAMES = [{ opacity: 0 }, { opacity: 1 }];
const OPTIONS = { duration: 100 };

describe("WebAnimator", () => {
	let animator: Animator;
	let element: HTMLElement;

	beforeEach(() => {
		animator = TestBed.inject(ANIMATOR);
		element = document.createElement("div");
	});

	afterEach(() => vi.restoreAllMocks());

	/** What the browser would have. Cancelling rejects, as in the real API. */
	function fakeApi() {
		let reject: (error: Error) => void = () => undefined;
		let resolve: () => void = () => undefined;
		const finished = new Promise<void>((yes, no) => {
			resolve = yes;
			reject = no;
		});
		const cancel = vi.fn(() => reject(new DOMException("Cancelled", "AbortError")));
		const animate = vi.fn(() => ({ finished, cancel }));
		Object.assign(element, { animate });
		return { animate, cancel, end: () => resolve() };
	}

	it("is the default", () => {
		expect(animator).toBeInstanceOf(WebAnimator);
	});

	it("uses the Web Animations API", async () => {
		const api = fakeApi();
		const handle = animator.animate(element, FRAMES, OPTIONS);
		expect(api.animate).toHaveBeenCalledExactlyOnceWith(FRAMES, OPTIONS);
		api.end();
		await expect(handle.finished).resolves.toBeUndefined();
	});

	it("doesn't reject when it is cancelled", async () => {
		const api = fakeApi();
		const handle = animator.animate(element, FRAMES, OPTIONS);
		handle.cancel();
		expect(api.cancel).toHaveBeenCalledOnce();
		await expect(handle.finished).resolves.toBeUndefined();
	});

	it("is over at once without the API", async () => {
		const handle = animator.animate(element, FRAMES, OPTIONS);
		await expect(handle.finished).resolves.toBeUndefined();
		expect(() => handle.cancel()).not.toThrow();
	});

	it("is over at once on a hidden page", async () => {
		const api = fakeApi();
		vi.spyOn(document, "hidden", "get").mockReturnValue(true);
		await animator.animate(element, FRAMES, OPTIONS).finished;
		expect(api.animate).not.toHaveBeenCalled();
	});
});
