import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { Router } from "@angular/router";
import { Logo } from "../../shared/ui/logo/logo";

/** The first screen: start a game or open the leaderboard. */
@Component({
	selector: "app-welcome-page",
	imports: [Logo],
	templateUrl: "./welcome-page.html",
	styleUrl: "./welcome-page.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WelcomePage {
	private router = inject(Router);

	public navigate(route: string) {
		this.router.navigate([route]);
	}
}
