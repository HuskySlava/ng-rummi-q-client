/**
 * Adds `showModal` and `close` to `<dialog>` for a spec, because the DOM of the tests doesn't have
 * them. Call it in `beforeEach`. They only set and remove the `open` attribute.
 */
export function fakeDialog(): void {
	HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
		this.setAttribute("open", "");
	};
	HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
		this.removeAttribute("open");
	};
}
