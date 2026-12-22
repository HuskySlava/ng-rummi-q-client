import {
	type AfterViewInit,
	ChangeDetectionStrategy,
	Component,
	type ElementRef,
	inject,
	viewChild,
} from "@angular/core";
import { RouterOutlet } from "@angular/router";
import { AnnounceService } from "./shared/a11y/announce.service";
import { Toast } from "./shared/ui/toast/toast";

/** The whole app: the page of the current address, the toast, and what is read out. */
@Component({
	selector: "app-root",
	imports: [RouterOutlet, Toast],
	templateUrl: "./app.html",
	styleUrl: "./app.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App implements AfterViewInit {
	private readonly announce = inject(AnnounceService);
	private readonly live = viewChild.required<ElementRef<HTMLElement>>("live");

	ngAfterViewInit(): void {
		this.announce.setHome(this.live().nativeElement);
	}
}
