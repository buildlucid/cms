import { untrack } from "solid-js";
import userStore from "@/store/userStore/userStore";

const STORAGE_KEY = "lucid_home_overview";

type HomeMemory = {
	/** Whose overview this was, as another person on the device may see different widgets. */
	userId: number;
	/** The widgets that were available, by key. */
	widgets?: string[];
	/** How many rows each widget's list held, by widget key. */
	rows: Record<string, number>;
};

let memory: HomeMemory | undefined;
let restored = false;

//* storage can be blocked or hold something unexpected, and the memory is only a hint
const restore = (): HomeMemory | undefined => {
	const userId = userStore.get.user?.id;
	if (userId === undefined) return undefined;

	if (!restored) {
		restored = true;
		try {
			const stored: unknown = JSON.parse(
				localStorage.getItem(STORAGE_KEY) ?? "null",
			);
			if (
				typeof stored === "object" &&
				stored !== null &&
				"userId" in stored &&
				typeof stored.userId === "number" &&
				"rows" in stored &&
				typeof stored.rows === "object" &&
				stored.rows !== null
			) {
				memory = {
					userId: stored.userId,
					widgets:
						"widgets" in stored && Array.isArray(stored.widgets)
							? stored.widgets.filter((key) => typeof key === "string")
							: undefined,
					rows: Object.fromEntries(
						Object.entries(stored.rows).filter(
							(entry): entry is [string, number] =>
								typeof entry[1] === "number",
						),
					),
				};
			}
		} catch {}
	}

	return memory?.userId === userId ? memory : { userId, rows: {} };
};

const remember = (next: HomeMemory) => {
	memory = next;
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
	} catch {}
};

/** Remembers visible widgets and row counts per user to size the next loading state. */
const homeMemory = {
	/** How many rows a widget's list held last time, or undefined on a first visit. */
	rows: (widgetKey: string) => untrack(restore)?.rows[widgetKey],
	rememberRows: (widgetKey: string, count: number) => {
		const current = untrack(restore);
		if (!current || current.rows[widgetKey] === count) return;
		remember({
			...current,
			rows: { ...current.rows, [widgetKey]: count },
		});
	},
	/** The widgets that were available last time, or undefined on a first visit. */
	widgets: () => restore()?.widgets,
	rememberWidgets: (keys: string[]) => {
		const current = untrack(restore);
		if (!current) return;
		const { widgets } = current;
		if (
			widgets?.length === keys.length &&
			widgets.every((key, index) => key === keys[index])
		) {
			return;
		}
		remember({ ...current, widgets: keys });
	},
};

export default homeMemory;
