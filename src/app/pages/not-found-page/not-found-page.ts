import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { Router } from "@angular/router";
import { EmptyState } from "../../shared/ui/empty-state/empty-state";

/** Stands at every address that the app doesn't know. */
@Component({
	selector: "app-not-found-page",
	imports: [EmptyState],
	template: `
		<rq-empty-state
			heading="There is nothing at this address."
			actionLabel="Back to start"
			(action)="goHome()"
		/>
	`,
	styleUrl: "./not-found-page.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotFoundPage {
	private readonly router = inject(Router);

	protected goHome(): void {
		void this.router.navigate(["/"]);
	}
}
