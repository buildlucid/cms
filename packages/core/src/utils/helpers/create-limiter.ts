/**
 * Runs at most `max` tasks concurrently, queuing the rest in arrival order. Share one limiter
 * across requests to cap their combined work.
 */
const createLimiter = (max: number) => {
	let active = 0;
	const queue: Array<() => void> = [];

	return async <T>(task: () => Promise<T>): Promise<T> => {
		// oxlint-disable-next-line lucid/comments -- a direct handoff stops new tasks jumping the queue
		// A finishing task hands its slot straight to the next one, so no new task can take it in between.
		if (active < max) active++;
		else await new Promise<void>((resolve) => queue.push(resolve));

		try {
			return await task();
		} finally {
			const next = queue.shift();
			if (next) next();
			else active--;
		}
	};
};

export default createLimiter;
