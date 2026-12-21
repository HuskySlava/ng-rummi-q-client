import { DestroyRef, DOCUMENT, inject, Injectable } from "@angular/core";
import { DragService } from "./drag/drag.service";

/** What a key does in the game. */
export type ShortcutAction = "draw" | "end" | "undo" | "sort" | "hint" | "clear";

/** A key, and how the menu shows it. */
export interface Shortcut {
	readonly action: ShortcutAction;
	/** As in `KeyboardEvent.key`. Letters are in lower case. */
	readonly key: string;
	/** What is written on the key. */
	readonly keyLabel: string;
	readonly label: string;
}

/** All keys of the game, in the order of the menu. */
export const SHORTCUTS: readonly Shortcut[] = [
	{ action: "draw", key: "d", keyLabel: "D", label: "Draw" },
	{ action: "end", key: "Enter", keyLabel: "Enter", label: "End turn" },
	{ action: "undo", key: "z", keyLabel: "Z", label: "Undo" },
	{ action: "sort", key: "s", keyLabel: "S", label: "Sort" },
	{ action: "hint", key: "h", keyLabel: "H", label: "Hint" },
	{ action: "clear", key: "Escape", keyLabel: "Esc", label: "Clear selection" },
];

const TEXT_FIELDS = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const CONTROLS = 'button, a[href], summary, [role="button"]';

/** Listens to the keyboard for the whole page. For one game screen. */
@Injectable()
export class ShortcutsService {
	private readonly document = inject(DOCUMENT);
	private readonly drag = inject(DragService);

	private run: ((action: ShortcutAction) => void) | null = null;
	/** What was used last, which is what moves the focus. */
	private lastInput: "key" | "pointer" = "key";
	/** How the focus came to where it is. */
	private focusedBy: "key" | "pointer" = "key";

	constructor() {
		const { document } = this;
		document.addEventListener("keydown", this.onKey);
		document.addEventListener("pointerdown", this.onPointer, { capture: true });
		document.addEventListener("focusin", this.onFocus);
		inject(DestroyRef).onDestroy(() => {
			document.removeEventListener("keydown", this.onKey);
			document.removeEventListener("pointerdown", this.onPointer, { capture: true });
			document.removeEventListener("focusin", this.onFocus);
		});
	}

	/** Sets what a key does. It decides itself whether the action is possible now. */
	listen(run: (action: ShortcutAction) => void): void {
		this.run = run;
	}

	private readonly onPointer = (): void => {
		this.lastInput = "pointer";
		// Also what had the focus before counts now as left by the keyboard.
		this.focusedBy = "pointer";
	};

	private readonly onFocus = (): void => {
		this.focusedBy = this.lastInput;
	};

	private readonly onKey = (event: KeyboardEvent): void => {
		this.lastInput = "key";
		if (
			event.defaultPrevented ||
			event.repeat ||
			event.ctrlKey ||
			event.altKey ||
			event.metaKey ||
			this.drag.dragged().length > 0 ||
			this.document.querySelector("dialog[open]")
		) {
			return;
		}
		const target = event.target instanceof Element ? event.target : null;
		if (target?.closest(TEXT_FIELDS)) {
			return;
		}
		const key = keyOf(event);
		const shortcut = SHORTCUTS.find((one) => one.key === key);
		if (!shortcut) {
			return;
		}
		if (shortcut.action === "end") {
			// With shift it is about the tile that has the focus.
			if (event.shiftKey || (this.focusedBy === "key" && target?.closest(CONTROLS))) {
				return;
			}
			// Or it would also press the button that was clicked last.
			event.preventDefault();
		}
		this.run?.(shortcut.action);
	};
}

/** The key as in `SHORTCUTS`. On a keyboard with other letters, the place of the key counts. */
function keyOf({ key, code }: KeyboardEvent): string {
	if (key.length > 1) {
		return key;
	}
	const letter = /^[a-z]$/i.test(key) ? key : (/^Key([A-Z])$/.exec(code)?.[1] ?? "");
	return letter.toLowerCase();
}
