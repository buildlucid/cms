// @vitest-environment happy-dom
import { createStore, flush } from "solid-js";
import { expect, test } from "vitest";
import cloneStoreValue from "./clone-store-value";

test("copies store values, including ones inside plain arrays and objects", () => {
	const [store, setStore] = createStore({ rows: [{ id: 1, tags: ["a"] }] });
	const copy = cloneStoreValue({ rows: store.rows.filter(() => true) });
	setStore((draft) => {
		draft.rows[0]?.tags.push("b");
	});
	flush();
	expect(copy).toEqual({ rows: [{ id: 1, tags: ["a"] }] });
});
