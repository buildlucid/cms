/** Returns the text under a changelog heading, such as `v0.22.0`, or undefined without one. */
const getSection = (content: string, title: string): string | undefined => {
	for (const section of content.split(/^## /m).slice(1)) {
		const [heading, ...lines] = section.split("\n");
		if (heading?.trim() === title) {
			return lines.join("\n").trim();
		}
	}

	return undefined;
};

export default getSection;
