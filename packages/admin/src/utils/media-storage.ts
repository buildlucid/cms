import type { Settings } from "@types";

/** Only draw a meter when the used space and a positive storage limit are known. */
export const getStorageMeter = (
	storage: NonNullable<Settings["media"]>["storage"] | undefined,
) => {
	if (storage?.used == null || storage.total == null || storage.total <= 0) {
		return;
	}
	const { used, total } = storage;
	const percent = Math.max(0, Math.min(100, Math.floor((used / total) * 100)));
	return {
		used,
		total,
		percent,
		variant: percent >= 100 ? "danger" : percent >= 90 ? "warning" : "primary",
	} as const;
};
