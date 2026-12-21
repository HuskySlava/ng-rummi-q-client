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

	protected readonly link = computed(() => `${this.document.location.origin}/lobby/${this.code()}`);
	protected readonly copied = signal(false);
	/** Shows the link itself, to copy by hand. */
	protected readonly byHand = signal(false);
	protected readonly canShare = typeof navigator.share === "function";

	constructor() {
		this.destroyRef.onDestroy(() => clearTimeout(this.timer));
	}

	protected async copy(): Promise<void> {
		// Only there on a secure page, whatever its type says.
		const clipboard: Clipboard | undefined = navigator.clipboard;
		if (!clipboard) {
			this.showLink();
			return;
		}
		try {
			await clipboard.writeText(this.link());
		} catch {
			this.showLink();
			return;
		}
		if (this.destroyRef.destroyed) {
			return;
		}
		this.byHand.set(false);
		this.copied.set(true);
		clearTimeout(this.timer);
		this.timer = setTimeout(() => this.copied.set(false), COPIED_MS);
	}

	protected async share(): Promise<void> {
		try {
			await navigator.share({ title: "Rummi Q", url: this.link() });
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
		this.copied.set(false);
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
