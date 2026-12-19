/** Reads a slug or path field value, or null when it isn't a string. */
const getStringValue = (value: unknown) =>
	typeof value === "string" ? value : null;

export default getStringValue;
