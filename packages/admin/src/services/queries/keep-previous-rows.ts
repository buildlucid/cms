/** Keep real rows while the next page, sort or search loads. An old empty result would report no matches for a query that hasn't settled. */
export const keepPreviousRows = <T extends { data: readonly unknown[] }>(
	previous: T | undefined,
): T | undefined => (previous?.data.length ? previous : undefined);
