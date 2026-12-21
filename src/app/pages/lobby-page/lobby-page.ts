import { ChangeDetectionStrategy, Component, input } from "@angular/core";

/** The lobby at `/lobby/:code`. For now it only shows the code. */
@Component({
	selector: "app-lobby-page",
	template: `<h1>{{ code() }}</h1>`,
	styles: `
		:host {
			display: block;
			padding: var(--space-48) var(--space-16);
			text-align: center;
		}
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LobbyPage {
	/** The lobby's code, from the address. An address may have it in lower case. */
	readonly code = input.required({ transform: (code: string) => code.toUpperCase() });
}
