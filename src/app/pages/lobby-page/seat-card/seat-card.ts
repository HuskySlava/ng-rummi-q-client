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
import { TEXT } from "../../../shared/text";
import { Avatar } from "../../../shared/ui/avatar/avatar";
import { Icon } from "../../../shared/ui/icon/icon";
import { plainText } from "../../../shared/ui/message/message-parts";
import { PlayerName } from "../../../shared/ui/player-name/player-name";
import type { SeatSlot } from "../lobby-view";

/** One seat of the lobby: who sits there, or that it is free. */
@Component({
	selector: "app-seat-card",
	imports: [Avatar, Icon, PlayerName],
	templateUrl: "./seat-card.html",
	styleUrl: "./seat-card.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeatCard {
	private readonly document = inject(DOCUMENT);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

	/** The seat to show. */
	readonly slot = input.required<SeatSlot>();
	/** Whether I am the host, who fills the free seats and may remove bots. */
	readonly canManage = input(false);
	/** Blocks adding and removing bots, for example while there is no connection. */
	readonly disabled = input(false);
	/** Whether the link was just copied with the button of this seat. */
	readonly copied = input(false);
	/** Whether an invite opens the share sheet. Otherwise it copies the link. */
	readonly shares = input(false);

	/** The host wants a bot. */
	readonly addBot = output<void>();
	/** The host wants to share or copy the link, to invite someone. */
	readonly invite = output<void>();
	/** The host wants the bot on this seat gone. */
	readonly removeBot = output<void>();

	private readonly addButton = viewChild<ElementRef<HTMLButtonElement>>("addButton");
	/** From pressing the close button until the seat is free. */
	private removing = false;

	protected readonly taken = computed(() => {
		const slot = this.slot();
		return slot.taken ? slot : null;
	});
	protected readonly words = TEXT.lobby;
	protected readonly you = TEXT.common.you;
	protected readonly removeLabel = computed(() =>
		plainText(TEXT.lobby.removeBot(this.taken()?.name ?? "")),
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
