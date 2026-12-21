import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { Router } from "@angular/router";
import { Icon } from "../../shared/ui/icon/icon";

/** The table of the best players. */
@Component({
	selector: "app-leaderboard-page",
	imports: [Icon],
	templateUrl: "./leaderboard-page.html",
	styleUrl: "./leaderboard-page.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaderboardPage {
	private router = inject(Router);

	back() {
		this.router.navigate([""]);
	}
}
