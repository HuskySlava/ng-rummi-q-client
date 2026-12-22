import { afterEveryRender, Directive, DOCUMENT, ElementRef, inject, input } from "@angular/core";
import { isCursorKey, moveCursor } from "../../game/drop-cursor";

const ITEMS = "[data-tile]";

/**
 * Makes the tiles in this element one stop for Tab, and lets the arrow keys, Home and End move
 * between them. A tile that goes gives the focus to its neighbour.
 */
@Directive({
	selector: "[rqRovingFocus]",
	host: {
		"(keydown)": "press($event)",
		"(focusin)": "focused($event)",
		"(focusout)": "blurred()",
	},
})
export class RovingFocus {
	private readonly document = inject(DOCUMENT);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

	/** What holds the tiles of one row. Empty: the rows are read from where the tiles are. */
	readonly rqRovingFocus = input.required<string>();

	/** The tile that Tab goes to, and its place in case it goes. */
	private tile: string | null = null;
	private index = 0;
	/** The focus is here, or it was when its tile went. */
	private inside = false;

	constructor() {
		afterEveryRender({ mixedReadWrite: () => this.refresh() });
	}

	/** Focuses the current tile, or this element when it has none. */
	focus(): void {
		const current = this.items()[this.index];
		if (current) {
			current.focus();
		} else {
			this.host.tabIndex = -1;
			this.host.focus();
		}
	}

	protected press(event: KeyboardEvent): void {
		const { key, defaultPrevented, ctrlKey, altKey, metaKey, shiftKey } = event;
		const item = this.itemOf(event);
		const other = defaultPrevented || ctrlKey || altKey || metaKey || shiftKey;
		if (!item || other || !isCursorKey(key)) {
			return;
		}
		event.preventDefault();
		const rows = this.rows();
		const row = rows.findIndex((one) => one.includes(item));
		const to = moveCursor(rows, { row, column: rows[row].indexOf(item) }, key);
		rows[to.row][to.column].focus();
	}

	protected focused(event: Event): void {
		this.inside = true;
		const item = this.itemOf(event);
		if (item) {
			this.tile = item.getAttribute("data-tile");
			this.refresh();
		}
	}

	/** A tile that is taken off the page is replaced before this runs, and then the focus is back. */
	protected blurred(): void {
		queueMicrotask(() => {
			if (!this.host.contains(this.document.activeElement)) {
				this.inside = false;
			}
		});
	}

	private refresh(): void {
		const items = this.items();
		const found = items.findIndex((one) => one.getAttribute("data-tile") === this.tile);
		this.index = found >= 0 ? found : Math.max(Math.min(this.index, items.length - 1), 0);
		const current = items[this.index];
		this.tile = current?.getAttribute("data-tile") ?? this.tile;
		for (const item of items) {
			const value = item === current ? "0" : "-1";
			if (item.getAttribute("tabindex") !== value) {
				item.setAttribute("tabindex", value);
			}
		}
		this.keepFocus(current);
	}

	private keepFocus(current: HTMLElement | undefined): void {
		const active = this.document.activeElement;
		const nowhere = active === null || active === this.document.body;
		if (!nowhere) {
			this.inside = this.host.contains(active);
		} else if (this.inside) {
			current?.focus({ preventScroll: true });
		}
	}

	private items(): HTMLElement[] {
		return [...this.host.querySelectorAll<HTMLElement>(ITEMS)];
	}

	private itemOf(event: Event): HTMLElement | null {
		return event.target instanceof Element ? event.target.closest<HTMLElement>(ITEMS) : null;
	}

	private rows(): HTMLElement[][] {
		const selector = this.rqRovingFocus();
		if (selector) {
			return [...this.host.querySelectorAll(selector)]
				.map((row) => [...row.querySelectorAll<HTMLElement>(ITEMS)])
				.filter((row) => row.length > 0);
		}
		const rows: HTMLElement[][] = [];
		let top = -Infinity;
		for (const item of this.items()) {
			const rect = item.getBoundingClientRect();
			if (rect.top > top + rect.height / 2) {
				rows.push([]);
				top = rect.top;
			}
			rows.at(-1)?.push(item);
		}
		return rows;
	}
}
