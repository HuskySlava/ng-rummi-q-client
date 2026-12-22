import { inject, Injectable } from "@angular/core";
import { Title } from "@angular/platform-browser";
import { type ResolveFn, type RouterStateSnapshot, TitleStrategy } from "@angular/router";
import { AnnounceService } from "./announce.service";
import { TEXT } from "../text";

/** Titles the page after its route, such as "Leaderboard · Rummi Q", and reads a new title out. */
@Injectable({ providedIn: "root" })
export class PageTitle extends TitleStrategy {
	private readonly announce = inject(AnnounceService);
	private readonly title = inject(Title);

	private last: string | null = null;

	override updateTitle(snapshot: RouterStateSnapshot): void {
		const name = this.buildTitle(snapshot) ?? TEXT.appName;
		this.title.setTitle(name === TEXT.appName ? name : TEXT.titles.page(name));
		// A screen reader reads the first title by itself.
		if (this.last !== null && this.last !== name) {
			this.announce.say(name);
		}
		this.last = name;
	}
}

/** A title with the lobby's code from the address, such as "Lobby K7QM2P". */
export function titleWithCode(name: string): ResolveFn<string> {
	return (route) => `${name} ${(route.paramMap.get("code") ?? "").toUpperCase()}`.trim();
}
