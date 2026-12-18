import type { ServiceFn } from "@lucidcms/core/types";
import GenerationsRepository from "../repositories/generations.js";
import IndexesRepository from "../repositories/indexes.js";
import WorkRepository from "../repositories/work.js";
import type { IndexOptions, ResolvedOptions } from "../types.js";

/**
 * Returns when an index next needs reconciling, for its schedule's `nextWorkAt`: `after` while it
 * has a first or unfinished build, an error, pending changes or an obsolete collection, otherwise
 * when a held lease expires or its periodic rebuild is due. Writes that add work wake the
 * scheduler themselves.
 */
const getNextReconcileAt: ServiceFn<
	[
		{
			options: Pick<ResolvedOptions, "reconcileIntervalSeconds">;
			index: Pick<IndexOptions, "key">;
			after: string;
		},
	],
	Date | null
> = async (context, data) => {
	const Indexes = new IndexesRepository(context.db);
	const Work = new WorkRepository(context.db);
	const Generations = new GenerationsRepository(context.db);
	const now = new Date(data.after);

	const state = await Indexes.find(data.index.key);
	if (state.error) return state;
	if (
		!state.data?.active_collection ||
		state.data.building_collection !== null ||
		state.data.last_error !== null
	) {
		return { error: undefined, data: now };
	}

	const pending = await Work.next({ indexKey: data.index.key, limit: 1 });
	if (pending.error) return pending;
	if (pending.data.length > 0) return { error: undefined, data: now };

	const obsolete = await Generations.obsolete({
		indexKey: data.index.key,
		retain: [state.data.active_collection],
	});
	if (obsolete.error) return obsolete;
	if (obsolete.data) return { error: undefined, data: now };

	//* a lease still held when it expires means its owner stopped, and the next run rebuilds
	const due = [
		state.data.lock_token !== null && state.data.lock_until
			? Date.parse(state.data.lock_until)
			: Number.NaN,
		state.data.rebuild_completed
			? Date.parse(state.data.rebuild_completed) +
				data.options.reconcileIntervalSeconds * 1000
			: Number.NaN,
	].filter((time) => !Number.isNaN(time));
	if (due.length === 0) return { error: undefined, data: null };

	return { error: undefined, data: new Date(Math.min(...due)) };
};

export default getNextReconcileAt;
