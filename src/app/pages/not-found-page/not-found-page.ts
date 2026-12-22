import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { Router } from "@angular/router";
import { TEXT } from "../../shared/text";
import { EmptyState } from "../../shared/ui/empty-state/empty-state";

/** Stands at every address that the app doesn't know. */
@Component({
	selector: "app-not-found-page",
	imports: [EmptyState],
	template: `
		<rq-empty-state
			[heading]="heading"
			[actionLabel]="backToStart"
			(action)="goHome()"
		/>
	`,
	styleUrl: "./not-found-page.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotFoundPage {
	private readonly router = inject(Router);

	protected readonly heading = TEXT.notFound.heading;
	protected readonly backToStart = TEXT.common.backToStart;

	protected goHome(): void {
		void this.router.navigate(["/"]);
	}
}
