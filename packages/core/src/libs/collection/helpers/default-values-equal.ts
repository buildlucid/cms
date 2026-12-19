/**
 * Determines if the default values are equal for the collection/brick columns and the DB Adapter columns
 */
const defaultValuesEqual = (
	newDefault: unknown,
	existingDefault: unknown,
): boolean => {
	if (newDefault === existingDefault) return true;

	if (newDefault == null || existingDefault == null) {
		return newDefault === existingDefault;
	}

	if (typeof newDefault === "number" && typeof existingDefault === "number") {
		if (Number.isNaN(newDefault) && Number.isNaN(existingDefault)) return true;
	}

	if (Array.isArray(newDefault) && Array.isArray(existingDefault)) {
		if (newDefault.length !== existingDefault.length) return false;
		return newDefault.every((val, index) =>
			defaultValuesEqual(val, existingDefault[index]),
		);
	}

	if (
		typeof newDefault === "object" &&
		typeof existingDefault === "object" &&
		!Array.isArray(newDefault) &&
		!Array.isArray(existingDefault)
	) {
		const newKeys = Object.keys(newDefault).sort();
		const existingKeys = Object.keys(existingDefault).sort();

		if (newKeys.length !== existingKeys.length) return false;
		if (!newKeys.every((key, i) => key === existingKeys[i])) return false;

		return newKeys.every((key) =>
			defaultValuesEqual(
				(newDefault as Record<string, unknown>)[key],
				(existingDefault as Record<string, unknown>)[key],
			),
		);
	}

	return false;
};

export default defaultValuesEqual;
