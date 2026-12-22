import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { TEXT } from "../text";
import { Icon } from "../ui/icon/icon";
import type { IconName } from "../ui/icon/icons";
import { type Theme, ThemeService } from "./theme-service";

const THEMES: Record<Theme, { readonly icon: IconName; readonly next: Theme }> = {
	system: { icon: "system", next: "light" },
	light: { icon: "sun", next: "dark" },
	dark: { icon: "moon", next: "system" },
};

/** One button that goes through the themes: system, light, dark. */
@Component({
	selector: "rq-theme-button",
	imports: [Icon],
	template: `
		<button
			type="button"
			class="btn btn-ghost"
			[attr.aria-label]="label + ': ' + theme()"
			(click)="change()"
		>
			<rq-icon [name]="icon()" />
		</button>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThemeButton {
	private readonly service = inject(ThemeService);

	protected readonly label = TEXT.settings.theme;
	protected readonly theme = this.service.theme;
	protected readonly icon = computed(() => THEMES[this.theme()].icon);

	protected change(): void {
		this.service.set(THEMES[this.theme()].next);
	}
}
