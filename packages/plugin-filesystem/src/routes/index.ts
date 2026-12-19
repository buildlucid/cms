import { copy, defineRoute, LucidError } from "@lucidcms/core";
import { handleServiceResult } from "@lucidcms/core/extension";
import {
	buildDownloadContentDisposition,
	toWebReadable,
} from "@lucidcms/core/extension";
import { stream } from "hono/streaming";
import { DOWNLOAD_ROUTE, UPLOAD_ROUTE } from "../constants.js";
import { controllerSchemas } from "../schema/fs.js";
import { downloadSingle, uploadSingle } from "../services/index.js";

const routes = () => [
	defineRoute({
		method: "get",
		path: DOWNLOAD_ROUTE,
		schema: controllerSchemas.download,
		docs: {
			description: "Download a single media file from local storage.",
			tags: ["filesystem-plugin"],
			summary: "Download File",
		},
		handler: async ({ hono, context, input }) => {
			const query = input.query;

			const downloadMedia = await handleServiceResult(
				downloadSingle(context, {
					key: query.key,
					token: query.token,
					timestamp: query.timestamp,
					fileName: query.fileName,
					extension: query.extension,
				}),
				{
					defaultError: {
						type: "basic",
						name: copy(
							"server:plugin.filesystem.media.routes.download.error.name",
						),
						message: copy(
							"server:plugin.filesystem.media.routes.download.error.message",
						),
					},
				},
			);
			if (downloadMedia.error) throw new LucidError(downloadMedia.error);

			const contentDisposition = buildDownloadContentDisposition({
				key: query.key,
				fileName: query.fileName,
				extension: query.extension,
			});
			hono.header("X-Content-Type-Options", "nosniff");
			hono.header("Content-Disposition", contentDisposition);
			if (downloadMedia.data.contentLength !== undefined) {
				hono.header("Content-Length", String(downloadMedia.data.contentLength));
			}
			if (downloadMedia.data.contentType) {
				hono.header("Content-Type", downloadMedia.data.contentType);
			}

			const body = toWebReadable(downloadMedia.data.body);
			// oxlint-disable-next-line lucid/comments -- Hono drops a HEAD body without canceling it
			// Hono drops a HEAD response's body without canceling it, so the file is closed here
			if (hono.req.method === "HEAD") {
				body.cancel().catch(() => {});
				return hono.body(null);
			}

			return stream(hono, (honoStream) => honoStream.pipe(body));
		},
	}),
	defineRoute({
		method: "put",
		path: UPLOAD_ROUTE,
		schema: controllerSchemas.upload,
		docs: {
			description: "Upload a single media file.",
			tags: ["filesystem-plugin"],
			summary: "Upload File",
		},
		handler: async ({ hono, context, input }) => {
			const query = input.query;

			const uploadMedia = await handleServiceResult(
				uploadSingle(context, {
					body: hono.req.raw.body,
					signal: hono.req.raw.signal,
					key: query.key,
					mimeType: query.mimeType,
					extension: query.extension,
					size: Number(query.size),
					token: query.token,
					timestamp: query.timestamp,
				}),
				{
					defaultError: {
						type: "basic",
						name: copy(
							"server:plugin.filesystem.media.routes.upload.error.name",
						),
						message: copy(
							"server:plugin.filesystem.media.routes.upload.error.message",
						),
					},
				},
			);
			if (uploadMedia.error) throw new LucidError(uploadMedia.error);

			hono.status(204);
			return hono.body(null);
		},
	}),
];

export default routes;
