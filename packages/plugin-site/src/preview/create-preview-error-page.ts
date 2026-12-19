import createErrorDocument from "../http/create-error-document.js";
import readPageQuery from "../http/read-page-query.js";
import escapeHtml from "../utils/escape-html.js";

/** The page a preview link that has expired or isn't valid gets, linking to the same URL without Lucid's preview parameters. */
const createPreviewErrorPage = (url: URL) => {
	const query = readPageQuery(url.search).toString();
	// oxlint-disable-next-line lucid/comments -- security: protocol-relative paths are open redirects
	// A path that starts with `//` would link to another site.
	const path = url.pathname.replace(/^\/+/, "/");
	const published = `${path}${query ? `?${query}` : ""}`;

	return createErrorDocument({
		title: "Preview unavailable",
		body: `<h1>This preview isn't available</h1>
			<p>The preview link has expired or isn't valid. Open a new preview from Lucid.</p>
			<p><a href="${escapeHtml(published)}">View the published page</a></p>`,
	});
};

export default createPreviewErrorPage;
