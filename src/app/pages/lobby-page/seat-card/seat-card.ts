import {
	afterRenderEffect,
	ChangeDetectionStrategy,
	Component,
	computed,
	DOCUMENT,
	ElementRef,
	inject,
	input,
	output,
	viewChild,
} from "@angular/core";
import { Icon } from "../../../shared/ui/icon/icon";
import type { SeatSlot } from "../lobby-view";

/** One seat of the lobby: who sits there, or that it is free. */
@Component({
	selector: "app-seat-card",
	imports: [Icon],
	templateUrl: "./seat-card.html",
	styleUrl: "./seat-card.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeatCard {
	private readonly document = inject(DOCUMENT);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

	/** The seat to show. */
	readonly slot = input.required<SeatSlot>();
	/** Whether I am the host, who may add and remove bots. */
	readonly canManage = input(false);
	/** Blocks the buttons, for example while there is no connection. */
	readonly disabled = input(false);

	/** The host wants a bot. */
	readonly addBot = output<void>();
	/** The host wants the bot on this seat gone. */
	readonly removeBot = output<void>();

	private readonly addButton = viewChild<ElementRef<HTMLButtonElement>>("addButton");
	/** From pressing the close button until the seat is free. */
	private removing = false;

	protected readonly taken = computed(() => {
		const slot = this.slot();
		return slot.taken ? slot : null;
	});

	/** The first letter, by code point, so an emoji stays whole. */
	protected readonly initial = computed(() =>
		([...(this.taken()?.name.trim() ?? "")][0] ?? "").toUpperCase(),
	);

	constructor() {
		// The close button goes away with the bot, so the focus moves to what replaces it.
		afterRenderEffect(() => {
			const button = this.addButton()?.nativeElement;
			if (button && this.removing) {
				this.removing = false;
				if (this.ownsFocus()) {
					button.focus();
				}
			}
		});
	}

	protected remove(): void {
		this.removing = true;
		this.removeBot.emit();
	}

	/** False when the player has moved on to something outside this seat. */
	private ownsFocus(): boolean {
		const active = this.document.activeElement;
		return (
			active === null ||
			active === this.document.body ||
			this.host.nativeElement.contains(active)
		);
	}
}
