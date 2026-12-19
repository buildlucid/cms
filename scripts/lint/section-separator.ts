/** Matches a `// ----` section separator, with an optional short label after the dashes. */
export const separatorPattern = /^\s*-{3,}(?:\s+(?<label>\S.*?))?\s*$/;
