import { DOCUMENT } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ApiConfig } from "./api-config";

describe("ApiConfig", () => {
	it.each([
		["http:", "localhost:4200", "ws://localhost:4200/api"],
		["https:", "play.example", "wss://play.example/api"],
	])("follows a page on %s//%s", (protocol, host, wsBase) => {
		TestBed.configureTestingModule({
			providers: [{ provide: DOCUMENT, useValue: { location: { protocol, host } } }],
		});
		expect(TestBed.inject(ApiConfig)).toEqual({ httpBase: "/api", wsBase });
	});
});
