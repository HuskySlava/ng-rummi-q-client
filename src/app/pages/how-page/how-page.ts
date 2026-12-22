import { ChangeDetectionStrategy, Component } from "@angular/core";
import { RouterLink } from "@angular/router";
import { HowToPlay } from "../../shared/how-to-play/how-to-play";
import { Icon } from "../../shared/ui/icon/icon";

/** Teaches the game, at `/how`. */
@Component({
	selector: "app-how-page",
	imports: [HowToPlay, Icon, RouterLink],
	template: `
		<a class="btn btn-ghost back" routerLink="/"><rq-icon name="back" />Back</a>
		<h1 class="title">How to play</h1>
		<rq-how-to-play class="cards" />
	`,
	styleUrl: "./how-page.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HowPage {}
