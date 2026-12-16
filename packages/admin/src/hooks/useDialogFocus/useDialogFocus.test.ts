import { createRoot, createSignal, flush } from "solid-js";
import { expect, test } from "vitest";
import { useDialogFocus } from "./useDialogFocus";

test("closing a gallery returns focus to its opener after changing items", ({
	onTestFinished,
}) => {
	const opener = document.createElement("button");
	const panel = document.createElement("div");
	const next = document.createElement("button");
	panel.append(next);
	document.body.append(opener, panel);
	const [item, setItem] = createSignal<number>();
	const { focus, dispose } = createRoot((dispose) => ({
		dispose,
		focus: useDialogFocus({
			get open() {
				return item() !== undefined;
			},
		}),
	}));
	onTestFinished(() => {
		dispose();
		opener.remove();
		panel.remove();
	});
	panel.addEventListener("close", focus.onCloseAutoFocus);
	opener.focus();
	setItem(1);
	flush();
	next.focus();
	setItem(2);
	flush();
	setItem(undefined);
	flush();
	panel.dispatchEvent(new Event("close"));
	expect(document.activeElement).toBe(opener);
});
