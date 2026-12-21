/**
 * Adds `showModal` to `<dialog>` for a spec, because the DOM of the tests doesn't have it. Call it
 * in `beforeEach`. It only sets the `open` attribute.
 */
export function fakeDialog(): void {
	HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
		this.setAttribute("open", "");
	};
}
