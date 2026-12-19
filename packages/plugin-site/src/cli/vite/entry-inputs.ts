import path from "node:path";

/** Names client inputs with a `site-` prefix, numbering collisions to keep names unique. */
const entryInputs = (root: string, entries: string[]) => {
	const inputs: Record<string, string> = {};

	for (const entry of entries) {
		const base = `site-${entry.replace(/\.[^./]+$/, "").replaceAll("/", "-")}`;
		let name = base;
		for (let count = 2; name in inputs; count++) {
			name = `${base}-${count}`;
		}

		inputs[name] = path.resolve(root, entry);
	}

	return inputs;
};

export default entryInputs;
