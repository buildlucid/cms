const normalizeNavigationPath = (path: string) => {
	const pathOnly = path.split(/[?#]/, 1)[0] || "/";
	let decodedPath = pathOnly;

	try {
		decodedPath = decodeURI(pathOnly);
	} catch {
		// Keep malformed paths comparable instead of breaking navigation rendering.
	}

	const normalizedPath = decodedPath.toLowerCase().replace(/\/+$/, "");
	return normalizedPath || "/";
};

export const isNavigationLinkActive = (
	pathname: string,
	href: string,
	exact = false,
) => {
	const currentPath = normalizeNavigationPath(pathname);
	const linkPath = normalizeNavigationPath(href);

	if (exact || linkPath === "/admin") return currentPath === linkPath;

	return currentPath === linkPath || currentPath.startsWith(`${linkPath}/`);
};

/** The in-app path a link points at when it stays in this admin, or undefined when it leaves it. */
export const adminLinkPath = (
	href: string,
	origin = window.location.origin,
) => {
	if (!URL.canParse(href, origin)) return undefined;

	const url = new URL(href, origin);
	if (url.origin !== origin) return undefined;
	if (url.pathname !== "/admin" && !url.pathname.startsWith("/admin/")) {
		return undefined;
	}

	return `${url.pathname}${url.search}${url.hash}`;
};

/** Whether a click asks for a link somewhere other than in place, eg. in a new tab. */
export const isModifiedClick = (event: MouseEvent) =>
	event.button !== 0 ||
	event.metaKey ||
	event.ctrlKey ||
	event.shiftKey ||
	event.altKey;
