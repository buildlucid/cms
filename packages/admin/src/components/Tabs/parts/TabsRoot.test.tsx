import { render } from "@solidjs/web";
import { flush } from "solid-js";
import { afterEach, describe, expect, test } from "vitest";
import { TabsRoot } from "./TabsRoot";

const cleanups: Array<() => void> = [];

afterEach(() => {
	for (const cleanup of cleanups.splice(0)) cleanup();
	document.body.innerHTML = "";
});

describe("TabsRoot", () => {
	test("keeps an enabled tab reachable when the selected tab is disabled", () => {
		const root = document.createElement("div");
		document.body.append(root);
		cleanups.push(
			render(
				() => (
					<TabsRoot
						value="draft"
						items={[
							{ value: "draft", label: "Draft", disabled: true },
							{ value: "published", label: "Published" },
							{ value: "history", label: "History" },
						]}
					/>
				),
				root,
			),
		);
		flush();

		const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
		expect(tabs.map((tab) => tab.tabIndex)).toEqual([-1, 0, -1]);
		tabs[1]?.focus();
		tabs[1]?.dispatchEvent(
			new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
		);
		expect(document.activeElement).toBe(tabs[2]);
	});

	test("a null value selects no tab, while Tab still reaches the first", () => {
		const root = document.createElement("div");
		document.body.append(root);
		cleanups.push(
			render(
				() => (
					<TabsRoot
						iconOnly
						label="Preview breakpoint"
						value={null}
						items={[
							{ value: "fit", label: "Fit", icon: <span /> },
							{ value: "mobile", label: "Mobile", icon: <span /> },
						]}
					/>
				),
				root,
			),
		);
		flush();

		const tabs = [...root.querySelectorAll('[role="tab"]')];
		expect(tabs.map((tab) => tab.getAttribute("aria-selected"))).toEqual([
			"false",
			"false",
		]);
		expect(tabs.map((tab) => tab.getAttribute("tabindex"))).toEqual([
			"0",
			"-1",
		]);
		expect(tabs.map((tab) => tab.textContent)).toEqual(["Fit", "Mobile"]);
	});
});
