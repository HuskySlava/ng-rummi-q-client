import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { TEXT } from "../../text";
import { Icon } from "../../ui/icon/icon";
import { SoundService } from "../sound.service";

/** One switch that turns sound and vibration on and off. */
@Component({
	selector: "rq-sound-button",
	imports: [Icon],
	template: `
		<button
			type="button"
			role="switch"
			class="btn btn-ghost"
			[attr.aria-label]="label"
			[attr.aria-checked]="on()"
			(click)="toggle()"
		>
			<rq-icon [name]="on() ? 'sound-on' : 'sound-off'" />
		</button>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SoundButton {
	private readonly service = inject(SoundService);

	protected readonly label = TEXT.common.sound;
	protected readonly on = this.service.on;

	protected toggle(): void {
		this.service.toggle();
	}
}
