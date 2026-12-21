import { DOCUMENT, inject, InjectionToken } from "@angular/core";

/** Where the server is. Both bases include `/api` and have no slash at the end. */
export interface ApiConfig {
	readonly httpBase: string;
	readonly wsBase: string;
}

/** Injects the server's addresses. By default the server is on the same host as the page. */
export const ApiConfig = new InjectionToken<ApiConfig>("ApiConfig", {
	providedIn: "root",
	factory: () => {
		const { protocol, host } = inject(DOCUMENT).location;
		return {
			httpBase: "/api",
			wsBase: `${protocol === "https:" ? "wss:" : "ws:"}//${host}/api`,
		};
	},
});
