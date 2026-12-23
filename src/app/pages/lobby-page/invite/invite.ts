import {
	afterNextRender,
	ChangeDetectionStrategy,
	Component,
	computed,
	DestroyRef,
	DOCUMENT,
	ElementRef,
	inject,
	Injector,
	input,
	signal,
	viewChild,
} from "@angular/core";
import { inviteLink } from "../../../shared/lobby-code";
import { TEXT } from "../../../shared/text";
import { Icon } from "../../../shared/ui/icon/icon";

const COPIED_MS = 2000;

/** Gets the link to a lobby to other people: copy it, or share it from a phone. */
@Component({
	selector: "app-invite",
	imports: [Icon],
	templateUrl: "./invite.html",
	styleUrl: "./invite.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Invite {
	private readonly destroyRef = inject(DestroyRef);
	private readonly document = inject(DOCUMENT);
	private readonly injector = inject(Injector);

	/** The code of the lobby. */
	readonly code = input.required<string>();

	private readonly linkField = viewChild<ElementRef<HTMLInputElement>>("linkField");
	private timer: ReturnType<typeof setTimeout> | undefined;

	protected readonly words = TEXT.lobby;
	/** `null` when the code isn't valid. Then there is nothing to share. */
	protected readonly link = computed(() =>
		inviteLink(this.document.location.origin, this.code()),
	);
	/** Whose button says that the link was copied: the one here, or that of a seat. */
	readonly copiedFor = signal<"link" | number | null>(null);
	/** Shows the link itself, to copy by hand. */
	protected readonly byHand = signal(false);
	protected readonly canShare = typeof navigator.share === "function";

	constructor() {
		this.destroyRef.onDestroy(() => clearTimeout(this.timer));
	}

	/** Copies the link, or shows it to copy by hand. The parent gives the seat whose button it was. */
	async copyLink(from: "link" | number = "link"): Promise<void> {
		const link = this.link();
		if (link === null) {
			return;
		}
		// Only there on a secure page, whatever its type says.
		const clipboard: Clipboard | undefined = navigator.clipboard;
		if (!clipboard) {
			this.showLink();
			return;
		}
		try {
			await clipboard.writeText(link);
		} catch {
			this.showLink();
			return;
		}
		if (this.destroyRef.destroyed) {
			return;
		}
		this.byHand.set(false);
		this.copiedFor.set(from);
		clearTimeout(this.timer);
		this.timer = setTimeout(() => this.copiedFor.set(null), COPIED_MS);
	}

	protected async share(link: string): Promise<void> {
		try {
			await navigator.share({ title: TEXT.appName, url: link });
		} catch (error) {
			// Closing the share sheet is a choice, not a failure.
			if (!(error instanceof DOMException && error.name === "AbortError")) {
				this.showLink();
			}
		}
	}

	private showLink(): void {
		if (this.destroyRef.destroyed) {
			return;
		}
		clearTimeout(this.timer);
		this.copiedFor.set(null);
		this.byHand.set(true);
		afterNextRender(
			() => {
				const field = this.linkField()?.nativeElement;
				field?.focus();
				field?.select();
			},
			{ injector: this.injector },
		);
	}
}
