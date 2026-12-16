import { render } from "@solidjs/web";
import { createSignal, flush } from "solid-js";
import { expect, test } from "vitest";
import Menu from "./Menu";

test("Escape restores focus when an open non-modal menu unmounts", async () => {
	const root = document.createElement("div");
	document.body.append(root);
	const [open, setOpen] = createSignal(true);
	const dispose = render(
		() => (
			<Menu.Root open={open()} onOpenChange={setOpen}>
				<Menu.Trigger>Options</Menu.Trigger>
				<Menu.Content>
					<Menu.Item>Refresh</Menu.Item>
				</Menu.Content>
			</Menu.Root>
		),
		root,
	);
	try {
		flush();
		const item = document.querySelector<HTMLElement>('[role="menuitem"]');
		expect(item).toBeTruthy();
		item?.focus();
		item?.dispatchEvent(
			new KeyboardEvent("keydown", {
				key: "Escape",
				bubbles: true,
				cancelable: true,
			}),
		);
		flush();
		expect(open()).toBe(false);
		await expect
			.poll(() => document.activeElement)
			.toBe(root.querySelector("button"));
	} finally {
		dispose();
		root.remove();
	}
});
