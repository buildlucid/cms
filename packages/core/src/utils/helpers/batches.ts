/** Splits work into groups without copying the full input. */
function* batches<T>(items: readonly T[], size: number) {
	if (!Number.isSafeInteger(size) || size < 1) {
		throw new RangeError("Batch size must be a positive integer.");
	}
	for (let offset = 0; offset < items.length; offset += size) {
		yield items.slice(offset, offset + size);
	}
}

export default batches;
