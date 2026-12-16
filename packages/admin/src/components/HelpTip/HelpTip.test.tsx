import { render } from "@solidjs/web";
import { flush } from "solid-js";
import { expect, test, vi } from "vitest";
import HelpTip from "./HelpTip";

test("field help opens on hover and closes when the pointer moves away", () => {
	vi.useFakeTimers();
	const container = document.createElement("div");
	document.body.append(container);
	const dispose = render(() => <HelpTip copy="Translated field" />, container);
	try {
		const button = container.querySelector("button");
		button?.dispatchEvent(
			new PointerEvent("pointerenter", { pointerType: "mouse" }),
		);
		vi.runOnlyPendingTimers();
		flush();
		expect(document.querySelector('[role="tooltip"]')?.textContent).toBe(
			"Translated field",
		);

		document.body.dispatchEvent(
			new PointerEvent("pointermove", {
				bubbles: true,
				clientX: 100,
				clientY: 100,
			}),
		);
		vi.runOnlyPendingTimers();
		flush();
		expect(button?.getAttribute("aria-expanded")).toBe("false");
	} finally {
		dispose();
		container.remove();
		vi.useRealTimers();
	}
});
