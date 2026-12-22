import { ElementRef, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { type Draft, startDraft } from "../../game/draft";
import type { TileId } from "../../game/tiles";
import { FakeWait } from "../../shared/testing/fake-wait";
import { DragService } from "./drag/drag.service";
import { type DropTarget, GameStore } from "./game-store";
import { KeyboardPlay } from "./keyboard-play.service";

const RUN = ["r05a", "r06a", "r07a"];

describe("KeyboardPlay", () => {
	const draft = signal<Draft | null>(null);
	const connected = signal(true);
	let locked: boolean;
	let place: ReturnType<typeof vi.fn<(ids: readonly TileId[], to: DropTarget) => boolean>>;
	let pressTile: ReturnType<typeof vi.fn<GameStore["pressTile"]>>;
	let carry: ReturnType<typeof vi.fn<DragService["carry"]>>;
	let speech: FakeWait;
	let host: HTMLElement;
	let play: KeyboardPlay;

	beforeEach(() => {
		draft.set(turn());
		connected.set(true);
		locked = false;
		place = vi.fn(() => true);
		pressTile = vi.fn();
		carry = vi.fn();
		speech = new FakeWait();
		host = document.createElement("div");
		for (const id of [...RUN, "b11a", "k01a"]) {
			const tile = document.createElement("button");
			tile.dataset["tile"] = id;
			host.append(tile);
		}
		host.append(document.createElement("input"));
		document.body.append(host);
		const store = {
			draft,
			connected,
			dragIds: (id: TileId) => [id],
			canLift: () => !locked,
			canPlace: () => true,
			place,
			pressTile,
		};
		TestBed.configureTestingModule({
			providers: [
				KeyboardPlay,
				{ provide: ElementRef, useValue: new ElementRef(host) },
				{ provide: GameStore, useValue: store },
				{ provide: DragService, useValue: { carry } },
				speech.provider,
			],
		});
		speech.listen();
		play = TestBed.inject(KeyboardPlay);
		TestBed.tick();
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		document.body.replaceChildren();
	});

	function turn(): Draft {
		return startDraft({ you: { rack: ["k01a"], melded: true }, game: { table: [RUN] } });
	}

	const tile = (id: TileId) => host.querySelector<HTMLElement>(`[data-tile="${id}"]`)!;

	function press(key: string, id = "k01a", more: KeyboardEventInit = {}): KeyboardEvent {
		const init = { key, bubbles: true, cancelable: true, ...more };
		const event = new KeyboardEvent("keydown", init);
		tile(id).focus();
		tile(id).dispatchEvent(event);
		return event;
	}

	it("picks a tile up and drops it where the cursor is", () => {
		press(" ");
		expect(play.holding()).toBe(true);
		expect(carry).toHaveBeenLastCalledWith(["k01a"], { kind: "newMeld" });
		press("ArrowUp");
		press("ArrowRight");
		expect(carry).toHaveBeenLastCalledWith(["k01a"], { kind: "meld", meld: 0, index: 1 });
		expect(speech.heard()).toBe(
			"You picked up black 1. New meld. Meld 1, position 1. Meld 1, position 2.",
		);
		press("Enter");
		expect(place).toHaveBeenCalledExactlyOnceWith(["k01a"], {
			kind: "meld",
			meld: 0,
			index: 1,
		});
		expect(carry).toHaveBeenLastCalledWith([], null);
		expect(play.holding()).toBe(false);
		// The page says where it went.
		expect(speech.heard()).toBe("");
	});

	it("counts the places as they are shown, with the held tile still there", () => {
		const table = [["b11a", "k11a", "p11a"]];
		draft.set(startDraft({ you: { rack: [], melded: true }, game: { table } }));
		TestBed.tick();
		press(" ", "b11a");
		press("ArrowUp", "b11a");
		press("End", "b11a");
		expect(speech.heard()).toMatch(/Meld 1, position 3\.$/);
		expect(carry).toHaveBeenLastCalledWith(["b11a"], { kind: "meld", meld: 0, index: 3 });
	});

	it("uses up the keys, also when they come up again", () => {
		expect(press(" ").defaultPrevented).toBe(true);
		const up = new KeyboardEvent("keyup", { key: " ", bubbles: true, cancelable: true });
		tile("k01a").dispatchEvent(up);
		expect(up.defaultPrevented).toBe(true);
		expect(press("a").defaultPrevented).toBe(false);
	});

	it("doesn't drop because the key is held down", () => {
		press(" ");
		press(" ", "k01a", { repeat: true });
		expect(play.holding()).toBe(true);
		expect(place).not.toHaveBeenCalled();
	});

	it("selects with Shift and Space", () => {
		press(" ", "k01a", { shiftKey: true });
		expect(pressTile).toHaveBeenCalledExactlyOnceWith("k01a", true, "end");
		expect(play.holding()).toBe(false);
	});

	it.each<[string, () => unknown]>([
		["Escape", () => press("Escape")],
		["Tab", () => press("Tab")],
		["the focus on something else", () => host.querySelector("input")?.focus()],
		["a press of the pointer", () => host.dispatchEvent(new PointerEvent("pointerdown"))],
		["another turn", () => draft.set(turn())],
		["the end of the turn", () => draft.set(null)],
		["a lost connection", () => connected.set(false)],
	])("lets go with %s", (_, act) => {
		press(" ");
		speech.heard();
		act();
		TestBed.tick();
		expect(play.holding()).toBe(false);
		expect(carry).toHaveBeenLastCalledWith([], null);
		expect(place).not.toHaveBeenCalled();
		expect(speech.heard()).toBe("Cancelled.");
	});

	it("says why nothing was picked up", () => {
		locked = true;
		press(" ");
		expect(speech.heard()).toBe("You can't move this now.");
		draft.set(null);
		press(" ");
		expect(speech.heard()).toBe("You can move tiles on your turn.");
		expect(play.holding()).toBe(false);
	});

	it("says when a drop changed nothing", () => {
		place.mockReturnValue(false);
		press(" ");
		speech.heard();
		press(" ");
		expect(speech.heard()).toBe("Cancelled.");
	});

	it("leaves the keys to an open dialog, and to shortcuts of the system", () => {
		expect(press(" ", "k01a", { ctrlKey: true }).defaultPrevented).toBe(false);
		const dialog = document.createElement("dialog");
		dialog.setAttribute("open", "");
		document.body.append(dialog);
		expect(press(" ").defaultPrevented).toBe(false);
		expect(play.holding()).toBe(false);
	});

	it("stops listening when the page goes", () => {
		TestBed.resetTestingModule();
		expect(press(" ").defaultPrevented).toBe(false);
	});
});
