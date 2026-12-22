import { ChangeDetectionStrategy, Component } from "@angular/core";
import { RouterLink } from "@angular/router";
import { HowToPlay } from "../../shared/how-to-play/how-to-play";
import { TEXT } from "../../shared/text";
import { Icon } from "../../shared/ui/icon/icon";

/** Teaches the game, at `/how`. */
@Component({
	selector: "app-how-page",
	imports: [HowToPlay, Icon, RouterLink],
	template: `
		<a class="btn btn-ghost back" routerLink="/"><rq-icon name="back" />{{ common.back }}</a>
		<h1 class="title">{{ common.how }}</h1>
		<rq-how-to-play class="cards" />
		<a class="btn btn-accent btn-lg" routerLink="/">{{ words.start }}</a>
	`,
	styleUrl: "./how-page.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HowPage {
	protected readonly words = TEXT.how;
	protected readonly common = TEXT.common;
}
