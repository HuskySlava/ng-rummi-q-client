import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import type { MeldBadge as Badge } from "../../../game/badges";
import { TEXT } from "../../../shared/text";
import { Icon } from "../../../shared/ui/icon/icon";

/**
 * A tiny mark on a meld that I changed: what it is worth, or whether it is valid. The look is in
 * `src/styles/_turn.css`.
 */
@Component({
	selector: "app-meld-badge",
	imports: [Icon],
	template: `
		@let shown = badge();
		@if (shown.kind === "value") {
			{{ shown.value }}
		} @else {
			<rq-icon [name]="shown.kind === 'valid' ? 'check' : 'close'" [size]="12" />
		}
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		role: "img",
		"[class]": "'rq-badge rq-badge-' + badge().kind",
		"[attr.aria-label]": "label()",
	},
})
export class MeldBadge {
	/** What the badge says. */
	readonly badge = input.required<Badge>();

	protected readonly label = computed(() => {
		const badge = this.badge();
		return badge.kind === "value" ? TEXT.table.worth(badge.value) : badge.label;
	});
}
