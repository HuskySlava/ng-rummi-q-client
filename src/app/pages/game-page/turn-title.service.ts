import { DestroyRef, DOCUMENT, inject, Injectable } from "@angular/core";
import { Title } from "@angular/platform-browser";
import { TEXT } from "../../shared/text";

const MY_TURN_TITLE = TEXT.titles.page(TEXT.titles.yourTurn);

/** Calls me back with the page title when my turn starts in a tab I don't see. For one game screen. */
@Injectable()
export class TurnTitle {
	private readonly document = inject(DOCUMENT);
	private readonly title = inject(Title);

	/** The title to go back to, while mine is shown. */
	private before: string | null = null;

	constructor() {
		const { document } = this;
		const update = () => {
			if (!document.hidden) {
				this.restore();
			}
		};
		document.addEventListener("visibilitychange", update);
		inject(DestroyRef).onDestroy(() => {
			document.removeEventListener("visibilitychange", update);
			this.restore();
		});
	}

	/** My turn started. */
	call(): void {
		if (this.document.hidden && this.before === null) {
			this.before = this.title.getTitle();
			this.title.setTitle(MY_TURN_TITLE);
		}
	}

	/** My turn is over, or I am back. */
	restore(): void {
		if (this.before !== null) {
			this.title.setTitle(this.before);
			this.before = null;
		}
	}
}
