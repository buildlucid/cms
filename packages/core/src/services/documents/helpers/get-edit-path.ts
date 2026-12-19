/** Builds the admin editor path for a document, including the version ID for revisions. */
const getEditPath = (
	collectionKey: string,
	version: string,
	id: number,
	versionId?: number,
) =>
	`/admin/collections/${encodeURIComponent(collectionKey)}/${encodeURIComponent(version)}/${id}${versionId === undefined ? "" : `/${versionId}`}`;

export default getEditPath;
