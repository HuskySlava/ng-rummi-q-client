import {
	type AfterViewInit,
	ChangeDetectionStrategy,
	Component,
	computed,
	DestroyRef,
	ElementRef,
	inject,
	viewChild,
} from "@angular/core";
import { Tile } from "../../../../shared/ui/tile/tile";
import { DragService } from "../drag.service";

/** Shows copies of the dragged tiles over the page. The `DragService` moves them. */
@Component({
	selector: "rq-drag-layer",
	imports: [Tile],
	template: `
		<div #stack class="stack">
			@for (copy of copies(); track copy.id) {
				<div class="copy" [style.--fan]="copy.fan">
					<rq-tile class="tile" [tile]="copy.id" />
				</div>
			}
		</div>
	`,
	styleUrl: "./drag-layer.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { "aria-hidden": "true" },
})
export class DragLayer implements AfterViewInit {
	private readonly drag = inject(DragService);
	private readonly destroyRef = inject(DestroyRef);
	private readonly stack = viewChild.required<ElementRef<HTMLElement>>("stack");

	/** The tiles, each with its place in the fan. The one that the pointer holds has 0. */
	protected readonly copies = computed(() => {
		const ids = this.drag.dragged();
		const held = ids.findIndex((id) => id === this.drag.lead());
		return ids.map((id, index) => ({ id, fan: index - held }));
	});

	ngAfterViewInit(): void {
		this.destroyRef.onDestroy(this.drag.registerOverlay(this.stack().nativeElement));
	}
}
