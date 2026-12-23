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
import { ShareService } from "../../../shared/share/share.service";
import { TEXT } from "../../../shared/text";
import { Icon } from "../../../shared/ui/icon/icon";
import { ToastService } from "../../../shared/ui/toast/toast.service";

const COPIED_MS = 2000;

/** Gets the link to a lobby to other people: share it from a phone, or copy it. */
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
	private readonly sharing = inject(ShareService);
	private readonly toasts = inject(ToastService);

	/** The code of the lobby. */
	readonly code = input.required<string>();

	private readonly linkField = viewChild<ElementRef<HTMLInputElement>>("linkField");
	private timer: ReturnType<typeof setTimeout> | undefined;

	protected readonly words = TEXT.lobby;
	/** All that other apps get. `null` when the code isn't valid. Then there is nothing to share. */
	protected readonly data = computed(() => {
		const url = inviteLink(this.document.location.origin, this.code());
		return url === null ? null : { title: TEXT.appName, text: TEXT.lobby.shareText, url };
	});
	/** Whether an invite opens the share sheet. Otherwise it copies the link. */
	readonly shares = computed(() => {
		const data = this.data();
		return data !== null && this.sharing.canShare(data);
	});
	/** Whose button says that the link was copied: the one here, or that of a seat. */
	readonly copiedFor = signal<"link" | number | null>(null);
	protected readonly copiedHere = computed(() => this.copiedFor() === "link");
	/** Shows the link itself, to copy by hand. */
	protected readonly byHand = signal(false);

	constructor() {
		this.destroyRef.onDestroy(() => clearTimeout(this.timer));
	}

	/** Shares the link, or copies it. The parent gives the seat whose button it was. */
	async send(from: "link" | number = "link"): Promise<void> {
		const data = this.data();
		if (data === null || !this.shares()) {
			return this.copyLink(from);
		}
		const result = await this.sharing.share(data);
		if (this.destroyRef.destroyed || result === "closed") {
			return;
		}
		if (result === "failed") {
			const copied = await this.sharing.copy(data.url);
			if (this.destroyRef.destroyed) {
				return;
			}
			if (!copied) {
				this.showLink();
				return;
			}
			this.toasts.show(TEXT.lobby.linkCopied);
		}
		this.byHand.set(false);
	}

	/** Copies the link, or shows it to copy by hand. */
	protected async copyLink(from: "link" | number = "link"): Promise<void> {
		const data = this.data();
		if (data === null) {
			return;
		}
		const copied = await this.sharing.copy(data.url);
		if (this.destroyRef.destroyed) {
			return;
		}
		if (!copied) {
			this.showLink();
			return;
		}
		this.byHand.set(false);
		this.copiedFor.set(from);
		clearTimeout(this.timer);
		this.timer = setTimeout(() => this.copiedFor.set(null), COPIED_MS);
	}

	private showLink(): void {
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
