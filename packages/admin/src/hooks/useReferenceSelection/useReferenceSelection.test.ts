import { createRoot, flush } from "solid-js";
import { describe, expect, it } from "vitest";
import { useReferenceSelection } from "./useReferenceSelection";

const toRef = ({ id }: { id: number }) => ({ id });

describe("useReferenceSelection", () => {
	it("keeps saved IDs without previews and only adds as many new items as fit", () => {
		const { selection, dispose } = createRoot((dispose) => ({
			selection: useReferenceSelection(
				{
					multiple: true,
					maxItems: 3,
					selected: [5, 2],
					selectedRefs: [{ id: 2 }],
				},
				toRef,
			),
			dispose,
		}));

		selection.set([{ id: 2 }, { id: 7 }, { id: 9 }], true);
		flush();
		expect(selection.result()).toEqual({
			value: [5, 2, 7],
			refs: [{ id: 2 }, { id: 7 }],
		});
		expect(selection.disabled({ id: 9 })).toBe(true);
		expect(selection.disabled({ id: 2 })).toBe(false);

		selection.toggle({ id: 2 });
		flush();
		selection.toggle({ id: 9 });
		flush();
		expect(selection.result()).toEqual({
			value: [5, 7, 9],
			refs: [{ id: 7 }, { id: 9 }],
		});
		dispose();
	});

	it("replaces a single selection and clears it when picked again", () => {
		const { selection, dispose } = createRoot((dispose) => ({
			selection: useReferenceSelection({ selected: [1] }, toRef),
			dispose,
		}));
		selection.toggle({ id: 2 });
		flush();
		expect(selection.result()).toEqual({ value: [2], refs: [{ id: 2 }] });
		selection.toggle({ id: 2 });
		flush();
		expect(selection.result()).toEqual({ value: [], refs: [] });
		dispose();
	});
});
