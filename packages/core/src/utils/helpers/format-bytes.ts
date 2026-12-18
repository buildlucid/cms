/** Formats a byte count for people to read, in steps of 1024, or of 1000 with `decimal`, as database sizes show. */
const formatBytes = (
	bytes: number,
	options?: { decimal?: boolean },
): string => {
	if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";

	const base = options?.decimal ? 1000 : 1024;
	const units = ["B", "KB", "MB", "GB", "TB"];
	const index = Math.min(
		Math.floor(Math.log(bytes) / Math.log(base)),
		units.length - 1,
	);
	const value = bytes / base ** index;

	return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
};

export default formatBytes;
