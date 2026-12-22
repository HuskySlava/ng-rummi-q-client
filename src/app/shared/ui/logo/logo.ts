import { ChangeDetectionStrategy, Component } from "@angular/core";
import { TEXT } from "../../text";

/** The wordmark "Rummi Q", with a small tile as the Q's dot. It takes the font size around it. */
@Component({
	selector: "rq-logo",
	template: `{{ name }}<span class="tile" aria-hidden="true"></span>`,
	styles: `
		:host {
			display: inline-block;
			font-family: var(--font-round);
			font-weight: 700;
			line-height: var(--lh-headline);
			white-space: nowrap;
		}

		/* Sized in em, so it grows with the word. The red circle is the red tile's mark. */
		.tile {
			display: inline-block;
			width: 0.24em;
			height: 0.32em;
			margin-left: 0.04em;
			border: var(--line-w) solid var(--tile-edge);
			border-radius: 0.05em;
			background: radial-gradient(circle, var(--tile-red) 0.06em, var(--tile-face) 0.07em);
			box-shadow: var(--shadow-1);
			transform: rotate(8deg);
		}
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Logo {
	protected readonly name = TEXT.appName;
}
