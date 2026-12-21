import { DOCUMENT, inject, Injectable, signal } from "@angular/core";

/** `system` follows the device; the other two force one theme. */
export type Theme = "system" | "light" | "dark";

// The inline script in `src/index.html` reads the same key.
const STORAGE_KEY = "rq-theme";

/** Holds the chosen theme, remembers it, and applies it to `<html>`. */
@Injectable({ providedIn: "root" })
export class ThemeService {
	private readonly document = inject(DOCUMENT);
	private readonly current = signal<Theme>(this.load());

	/** The chosen theme. */
	readonly theme = this.current.asReadonly();

	constructor() {
		this.apply(this.current());
	}

	/** Changes the theme now and remembers it for the next visit. */
	set(theme: Theme): void {
		this.current.set(theme);
		this.apply(theme);
		this.save(theme);
	}

	private apply(theme: Theme): void {
		const root = this.document.documentElement;
		if (theme === "system") {
			root.removeAttribute("data-theme");
		} else {
			root.setAttribute("data-theme", theme);
		}
	}

	private load(): Theme {
		try {
			const saved = this.document.defaultView?.localStorage.getItem(STORAGE_KEY);
			return saved === "light" || saved === "dark" ? saved : "system";
		} catch {
			return "system";
		}
	}

	private save(theme: Theme): void {
		try {
			this.document.defaultView?.localStorage.setItem(STORAGE_KEY, theme);
		} catch {
			// Storage is blocked or full: the theme still holds until the page closes.
		}
	}
}
