import {
	booleanAttribute,
	ChangeDetectionStrategy,
	Component,
	computed,
	input,
	model,
	output,
} from "@angular/core";
import { cleanLobbyCode, LOBBY_CODE_LENGTH } from "../../../shared/lobby-code";

/**
 * The field for a lobby code: six boxes to the eye, one real input to the keyboard,
 * the clipboard and screen readers.
 */
@Component({
	selector: "app-code-field",
	templateUrl: "./code-field.html",
	styleUrl: "./code-field.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CodeField {
	/** The code so far, always clean. */
	readonly value = model("");

	/** Shows the code but lets nobody change it. */
	readonly readonly = input(false, { transform: booleanAttribute });

	/** Marks the code as wrong. */
	readonly invalid = input(false, { transform: booleanAttribute });

	/** The player has just filled the last box. Not sent when the parent sets the value. */
	readonly completed = output<string>();

	protected readonly boxes = computed(() => {
		const code = this.value();
		// The box that the next character goes to; the last one when all are full.
		const active = Math.min(code.length, LOBBY_CODE_LENGTH - 1);
		return Array.from({ length: LOBBY_CODE_LENGTH }, (_, index) => ({
			char: code[index] ?? "",
			active: index === active,
		}));
	});

	protected onInput(field: HTMLInputElement): void {
		const code = cleanLobbyCode(field.value);
		// A refused character leaves the signal as it was, so Angular wouldn't take it out.
		field.value = code;
		this.change(code);
	}

	protected onPaste(event: ClipboardEvent): void {
		event.preventDefault();
		if (this.readonly()) {
			return;
		}
		const code = cleanLobbyCode(event.clipboardData?.getData("text") ?? "");
		if (code !== "") {
			this.change(code);
		}
	}

	/** Keeps the caret behind the last character, where the highlighted box is. */
	protected caretToEnd(field: HTMLInputElement): void {
		const end = field.value.length;
		if (field.selectionStart !== end) {
			field.setSelectionRange(end, end);
		}
	}

	private change(code: string): void {
		if (code === this.value()) {
			return;
		}
		this.value.set(code);
		if (code.length === LOBBY_CODE_LENGTH) {
			this.completed.emit(code);
		}
	}
}
