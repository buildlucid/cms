import { copy, defineRoute, LucidError } from "@lucidcms/core";
import {
	buildDownloadContentDisposition,
	handleServiceResult,
	toWebReadable,
} from "@lucidcms/core/extension";
import { stream } from "hono/streaming";
import { STORAGE_DOWNLOAD_ROUTE, STORAGE_UPLOAD_ROUTE } from "../constants.js";
import { controllerSchemas } from "../schema/storage.js";
import storageDownload from "../services/storage-download.js";
import storageUpload from "../services/storage-upload.js";
import type { PluginOptions } from "../types.js";

/**
 * Registers the plugin's binding-specific transport routes. Keeping these
 * routes inside the plugin avoids teaching core about an R2-only concern.
 */
const routes = (pluginOptions: PluginOptions) => [
	defineRoute({
		method: "get",
		path: STORAGE_DOWNLOAD_ROUTE,
		schema: controllerSchemas.storageDownload,
		docs: {
			description:
				"Download a single media file from the Cloudflare R2 binding using a signed URL.",
			tags: ["cloudflare-r2-plugin"],
			summary: "Download Storage File",
		},
		handler: async ({ hono, context, input }) => {
			const query = input.query;

			const downloadMedia = await handleServiceResult(
				storageDownload(pluginOptions)(context, {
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
							"server:plugin.cloudflare.r2.routes.storage.download.error.name",
						),
						message: copy(
							"server:plugin.cloudflare.r2.routes.storage.download.error.message",
						),
					},
				},
			);
			if (downloadMedia.error) throw new LucidError(downloadMedia.error);
			const downloadData = downloadMedia.data;

			hono.header(
				"Content-Disposition",
				buildDownloadContentDisposition({
					key: query.key,
					fileName: query.fileName,
					extension: query.extension,
				}),
			);
			if (downloadData.contentLength !== undefined) {
				hono.header("Content-Length", String(downloadData.contentLength));
			}
			if (downloadData.contentType) {
				hono.header("Content-Type", downloadData.contentType);
			}

			const body = toWebReadable(downloadData.body);
			return stream(hono, (honoStream) => honoStream.pipe(body));
		},
	}),
	defineRoute({
		method: "put",
		path: STORAGE_UPLOAD_ROUTE,
		schema: controllerSchemas.storageUpload,
		docs: {
			description:
				"Upload a single media file through the Cloudflare R2 binding.",
			tags: ["cloudflare-r2-plugin"],
			summary: "Upload Storage File",
		},
		handler: async ({ hono, context, input }) => {
			const query = input.query;

			const contentLength = hono.req.header("content-length");
			const uploadMedia = await handleServiceResult(
				storageUpload(pluginOptions)(context, {
					key: query.key,
					token: query.token,
					timestamp: query.timestamp,
					extension: query.extension,
					size: Number(query.size),
					contentType: hono.req.header("content-type") ?? undefined,
					contentLength: contentLength
						? Number.parseInt(contentLength, 10)
						: undefined,
					body: hono.req.raw.body,
				}),
				{
					defaultError: {
						type: "basic",
						name: copy(
							"server:plugin.cloudflare.r2.routes.storage.upload.error.name",
						),
						message: copy(
							"server:plugin.cloudflare.r2.routes.storage.upload.error.message",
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
