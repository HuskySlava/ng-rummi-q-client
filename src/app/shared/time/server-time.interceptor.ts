import { HttpErrorResponse, type HttpInterceptorFn, HttpResponse } from "@angular/common/http";
import { inject } from "@angular/core";
import { tap } from "rxjs";
import { ServerClock } from "./server-clock";

/**
 * Tells `ServerClock` the time of every HTTP answer, also of errors. From another origin the browser
 * hides the header, unless the server allows it with `Access-Control-Expose-Headers: Date`.
 */
export const serverTimeInterceptor: HttpInterceptorFn = (request, next) => {
	const clock = inject(ServerClock);
	const note = (answer: unknown) => {
		if (answer instanceof HttpResponse || answer instanceof HttpErrorResponse) {
			clock.noteResponse(answer.headers.get("Date"));
		}
	};
	return next(request).pipe(tap({ next: (event) => note(event), error: note }));
};
