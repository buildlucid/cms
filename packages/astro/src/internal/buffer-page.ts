const MAX_BYTES = 256 * 1024;
const MAX_CHUNKS = 1024;

/** Holds HTML while the page renders. On overflow, replay the prefix and stream the remaining body. */
const bufferPage = async (
	body: ReadableStream<Uint8Array>,
	signal: AbortSignal,
	waitMs: number,
) => {
	const reader = body.getReader();
	const chunks: Uint8Array[] = [];
	let bytes = 0;
	let pending: ReturnType<typeof reader.read> | undefined;
	const timeout = Promise.withResolvers<"timeout">();
	const timer = setTimeout(() => timeout.resolve("timeout"), waitMs);
	const abort = () => {
		reader.cancel(signal.reason).catch(() => {});
	};

	const replay = (complete: boolean) => {
		let index = 0;
		return {
			complete,
			body: new ReadableStream<Uint8Array>({
				async pull(controller) {
					const chunk = chunks[index++];
					if (chunk) {
						controller.enqueue(chunk);
						return;
					}
					if (complete) {
						controller.close();
						return;
					}
					const item = await (pending ?? reader.read());
					pending = undefined;
					if (item.done) controller.close();
					else controller.enqueue(item.value);
				},
				cancel: (reason) => reader.cancel(reason),
			}),
		};
	};

	signal.addEventListener("abort", abort, { once: true });
	try {
		if (signal.aborted) abort();
		signal.throwIfAborted();
		for (;;) {
			pending = reader.read();
			const item = await Promise.race([pending, timeout.promise]);
			signal.throwIfAborted();
			if (item === "timeout") return replay(false);
			pending = undefined;
			if (item.done) return replay(true);

			chunks.push(item.value);
			bytes += item.value.byteLength;
			if (bytes > MAX_BYTES || chunks.length > MAX_CHUNKS) return replay(false);
		}
	} finally {
		clearTimeout(timer);
		signal.removeEventListener("abort", abort);
	}
};

export default bufferPage;
