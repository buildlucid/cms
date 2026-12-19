/** Only unambiguous public Cache-Control policies with an explicit shared lifetime opt ISR pages in. */
const sharedPageLifetime = (cacheControl: string | undefined) => {
	if (!cacheControl) return;
	const directives = cacheControl
		.toLowerCase()
		.split(",")
		.map((part) => part.trim());
	if (!directives.includes("public")) return;

	let seconds: number | undefined;
	for (const directive of directives) {
		if (
			directive === "public" ||
			directive === "must-revalidate" ||
			directive === "proxy-revalidate" ||
			directive === "no-transform" ||
			/^(?:max-age|stale-while-revalidate|stale-if-error)=\d+$/.test(directive)
		) {
			continue;
		}

		const match = /^s-maxage=(\d+)$/.exec(directive);
		if (!match || seconds !== undefined) return;
		seconds = Number(match[1]);
	}
	if (seconds && Number.isSafeInteger(seconds)) return seconds;
};

export default sharedPageLifetime;
