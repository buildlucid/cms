const acronyms = new Set([
	"AI",
	"API",
	"CMS",
	"CSS",
	"HTML",
	"ID",
	"JSON",
	"PDF",
	"SEO",
	"SVG",
	"URL",
	"UUID",
]);

/** English fallback for an unlabelled field, whether the key is heroImage or hero_image. */
const keyToTitle = (key: string): string => {
	if (typeof key !== "string") return key;

	return (
		key
			.replace(/[-_]+/g, " ")
			.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
			//* Split "URLTitle" before Title, keeping the final s in "URLs".
			.replace(/([A-Z])([A-Z](?!s\b)[a-z])/g, "$1 $2")
			.trim()
			.split(/\s+/)
			.map((word, index) => {
				const upper = word.toUpperCase();
				if (word === upper || acronyms.has(upper)) return upper;
				if (word.endsWith("s") && acronyms.has(upper.slice(0, -1))) {
					return `${upper.slice(0, -1)}s`;
				}
				return index === 0
					? word.charAt(0).toUpperCase() + word.slice(1)
					: word.toLowerCase();
			})
			.join(" ")
	);
};

export default keyToTitle;
