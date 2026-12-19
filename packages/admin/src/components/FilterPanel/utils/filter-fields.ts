/** Keeps initialisms such as IP and API intact in both headings and search prompts. */
export const formatFilterLabel = (
	subject: string,
	position: "heading" | "inline",
): string => {
	return subject
		.trim()
		.split(/\s+/)
		.map((word, index) => {
			const hasLetters = word.toLocaleLowerCase() !== word.toLocaleUpperCase();
			const isAcronym =
				hasLetters && word === word.toLocaleUpperCase() && word.length > 1;
			if (isAcronym) return word;

			const lower = word.toLocaleLowerCase();
			if (position === "inline" || index > 0 || lower.length === 0) {
				return lower;
			}
			return `${lower[0]?.toLocaleUpperCase() ?? ""}${lower.slice(1)}`;
		})
		.join(" ");
};
