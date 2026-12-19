import {
	escape as solidEscape,
	scope,
	ssr,
	ssrHydrationKey,
} from "@solidjs/web";
import { type Component, createMemo, lazy } from "solid-js";
import { describe, expect, test } from "vitest";
import renderer from "./server.js";

const Greeting: Component = () => {
	const name = createMemo(async () => "Ada");
	const html = ssr(
		["<p", ">Hello <!--$-->", "<!--/--></p>"],
		ssrHydrationKey(),
		scope(() => solidEscape(name())),
	);
	return html;
};

const render = async (hydrate: boolean) => {
	const rendered = await renderer.render(
		Greeting,
		{},
		{},
		{ id: "test", hydrate },
	);
	return typeof rendered === "string" ? rendered : rendered.html;
};

const LazyGreeting = lazy(async () => ({
	default: (() =>
		ssr(["<p", ">Lazy hello</p>"], ssrHydrationKey())) satisfies Component,
}));

describe("Solid renderer", () => {
	test("waits for async data and sets up hydration state before its serialized data", async () => {
		const html = await render(true);

		expect(html).toContain("Hello <!--$-->Ada");
		expect(html.startsWith("<script>window._$HY||")).toBe(true);
		expect(html.indexOf('_$HY.r["')).toBeGreaterThan(html.indexOf("<p"));
	});

	test("renders hydrated lazy components", async () => {
		const rendered = await renderer.render(
			LazyGreeting,
			{},
			{},
			{ id: "lazy", hydrate: true },
		);
		const html = typeof rendered === "string" ? rendered : rendered.html;

		expect(html).toContain("Lazy hello");
	});

	test("waits for async data in server-only components without adding scripts", async () => {
		const html = await render(false);

		expect(html).toBe("<p>Hello <!--$-->Ada<!--/--></p>");
	});
});
