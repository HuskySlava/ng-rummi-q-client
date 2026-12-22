import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { TileId } from "../../game/tiles";
import { DragService } from "./drag/drag.service";
import { type ShortcutAction, SHORTCUTS, ShortcutsService } from "./shortcuts.service";

describe("ShortcutsService", () => {
	let dragged: ReturnType<typeof signal<readonly TileId[]>>;
	let actions: ShortcutAction[];

	beforeEach(() => {
		dragged = signal<readonly TileId[]>([]);
		actions = [];
		TestBed.configureTestingModule({
			providers: [ShortcutsService, { provide: DragService, useValue: { dragged } }],
		});
		TestBed.inject(ShortcutsService).listen((action) => actions.push(action));
	});

	afterEach(() => document.body.replaceChildren());

	function press(key: string, init: KeyboardEventInit = {}, target?: Element): KeyboardEvent {
		const event = new KeyboardEvent("keydown", {
			key,
			bubbles: true,
			cancelable: true,
			...init,
		});
		(target ?? document.body).dispatchEvent(event);
		return event;
	}

	/** Adds an element to the page. */
	function add(html: string): HTMLElement {
		const holder = document.createElement("div");
		document.body.append(holder);
		const element = document.createElement(html);
		holder.append(element);
		return element;
	}

	it.each<[string, ShortcutAction]>([
		["d", "draw"],
		["D", "draw"],
		["Enter", "end"],
		["z", "undo"],
		["s", "sort"],
		["h", "hint"],
		["Escape", "clear"],
	])("%s is %s", (key, action) => {
		press(key);
		expect(actions).toEqual([action]);
	});

	it("has every action once", () => {
		const all = SHORTCUTS.map((one) => one.action).sort();
		expect(all).toEqual(["clear", "draw", "end", "hint", "sort", "undo"]);
	});

	it("knows the place of a key when the keyboard has other letters", () => {
		press("в", { code: "KeyD" });
		press("я", { code: "KeyZ" });
		press("ф", { code: "KeyA" });
		expect(actions).toEqual(["draw", "undo"]);
	});

	it("goes by the letter, not the place, when that is Latin", () => {
		press("y", { code: "KeyZ" });
		press("z", { code: "KeyY" });
		expect(actions).toEqual(["undo"]);
	});

	function pressAll(init: KeyboardEventInit = {}, target?: Element): void {
		SHORTCUTS.forEach(({ key }) => press(key, init, target));
	}

	it.each(["input", "textarea", "select"])("does nothing in a text field: %s", (name) => {
		pressAll({}, add(name));
		expect(actions).toEqual([]);
	});

	it("does nothing in an element that can be edited", () => {
		const element = add("div");
		element.setAttribute("contenteditable", "true");
		pressAll({}, element);
		expect(actions).toEqual([]);
	});

	it.each<[string, KeyboardEventInit]>([
		["Ctrl", { ctrlKey: true }],
		["Alt", { altKey: true }],
		["Meta", { metaKey: true }],
		["a key that is held", { repeat: true }],
	])("does nothing with %s", (_, init) => {
		pressAll(init);
		expect(actions).toEqual([]);
	});

	it("does nothing while a dialog is open", () => {
		add("dialog").setAttribute("open", "");
		pressAll();
		expect(actions).toEqual([]);
	});

	it("does nothing during a drag", () => {
		dragged.set(["r07a"]);
		pressAll();
		expect(actions).toEqual([]);
	});

	it("does nothing when something else took the key", () => {
		const button = add("button");
		button.addEventListener("keydown", (event) => event.preventDefault());
		pressAll({}, button);
		expect(actions).toEqual([]);
	});

	describe("Enter on a button", () => {
		let button: HTMLElement;

		beforeEach(() => (button = add("button")));

		it("presses the button when the focus came by the keyboard", () => {
			press("Tab");
			button.focus();
			expect(press("Enter", {}, button).defaultPrevented).toBe(false);
			expect(actions).toEqual([]);
			// Other keys mean nothing to a button.
			press("s", {}, button);
			expect(actions).toEqual(["sort"]);
		});

		it("ends the turn when the focus came by a pointer, also after another key", () => {
			button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
			button.focus();
			press("s", {}, button);
			expect(press("Enter", {}, button).defaultPrevented).toBe(true);
			expect(actions).toEqual(["sort", "end"]);
		});

		it("leaves Enter with shift alone", () => {
			expect(press("Enter", { shiftKey: true }).defaultPrevented).toBe(false);
			expect(actions).toEqual([]);
		});
	});

	it("stops with the page", () => {
		TestBed.resetTestingModule();
		pressAll();
		expect(actions).toEqual([]);
	});
});
