import { createSignal } from "solid-js";
import type { QueryStateStorageAdapter } from "./types";

export const createMemoryStorageAdapter = (
	initialSearch = "",
): QueryStateStorageAdapter => {
	const [getSearch, setSearch] = createSignal(initialSearch);
	return {
		search: getSearch,
		write: setSearch,
	};
};
