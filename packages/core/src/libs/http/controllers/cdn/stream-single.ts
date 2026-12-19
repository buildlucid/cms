import { createFactory } from "hono/factory";
import constants from "../../../../constants/constants.js";
import { controllerSchemas } from "../../../../schemas/cdn.js";
import { cdnServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import { getBaseUrl } from "../../../../utils/helpers/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import cacheKeys from "../../../kv/cache-keys.js";
import rateLimiter from "../../middleware/rate-limiter.js";
import validate from "../../middleware/validate.js";
import openApi from "../../openapi/index.js";
import applySharedCache from "../../utils/apply-shared-cache.js";
import authorizeMediaStream from "../../utils/authorize-media-stream.js";
import createServiceContext from "../../utils/create-service-context.js";
import {
	applyRangeHeaders,
	applyStreamingHeaders,
	parseRangeHeader,
	streamBody,
} from "../../utils/streaming.js";

const factory = createFactory();

/** Streams media by key. */
const streamSingleController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description:
			"Streams a piece of media based on its uid, which stays the same when its file is replaced. If its an image, you can resize and format it on request. These will count towards the processed image usage that is unique to each image. This limit is configurable on a per project bases. Once it has been hit, instead of returning the processed image, it will return the original image. This is to prevent abuse of the endpoint.",
		tags: ["cdn"],
		summary: "Stream Media",
		parameters: openApi.parameters({
			params: controllerSchemas.streamSingle.params,
			query: controllerSchemas.streamSingle.query.string,
		}),
		responses: {
			200: {
				description: "Successfully streamed media content",
				content: {
					"*/*": {
						schema: {
							type: "string",
							format: "binary",
						},
					},
				},
				headers: {
					"Content-Type": {
						schema: {
							type: "string",
						},
					},
					"Content-Length": {
						schema: {
							type: "integer",
						},
					},
					"Content-Disposition": {
						schema: {
							type: "string",
						},
					},
					"Cache-Control": {
						schema: {
							type: "string",
						},
					},
					"Accept-Ranges": {
						schema: {
							type: "string",
						},
					},
				},
			},
			206: {
				description: "Partial content - range request response",
				content: {
					"*/*": {
						schema: {
							type: "string",
							format: "binary",
						},
					},
				},
				headers: {
					"Content-Type": {
						schema: {
							type: "string",
						},
					},
					"Content-Length": {
						schema: {
							type: "integer",
						},
					},
					"Content-Range": {
						schema: {
							type: "string",
						},
					},
					"Accept-Ranges": {
						schema: {
							type: "string",
						},
					},
				},
			},
			404: {
				description: "Media not found - returns an error image",
				content: {
					"image/*": {
						schema: {
							type: "string",
							format: "binary",
						},
					},
				},
			},
			416: {
				...openApi.errorResponse(),
				description: "Range Not Satisfiable",
			},
			default: openApi.errorResponse(),
		},
	})),
	rateLimiter({
		mode: "ip",
		scope: constants.rateLimit.scopes.stream.scopeKey,
		limit: constants.rateLimit.scopes.stream.limit,
		windowMs: 60_000,
	}),
	validate("param", controllerSchemas.streamSingle.params),
	validate("query", controllerSchemas.streamSingle.query.string),
	async (c) => {
		const params = c.req.valid("param");
		const query = c.req.valid("query");

		const uid = params.path.split("/")[0] ?? "";
		const access = await authorizeMediaStream(c, uid);
		const media = access?.file;

		const context = createServiceContext(c);
		// oxlint-disable-next-line lucid/comments -- cross-origin sites embed public files, redirects get policy checked
		// websites on other origins embed public files, whatever policy the CMS's own responses have,
		// and browsers check a redirect's policy before following it
		if (media?.public) c.header("Cross-Origin-Resource-Policy", "cross-origin");

		const redirectUrl =
			media &&
			(await context.mediaDelivery.redirect?.(context, {
				url: getBaseUrl(context),
				file: media,
				source: query.source,
			}));
		if (redirectUrl) {
			c.header("Cache-Control", "private, no-store");
			return c.redirect(redirectUrl, 302);
		}

		const range = parseRangeHeader(c.req.header("range"));
		const ifNoneMatch = c.req.header("if-none-match");
		const visible = media?.public === true;
		const cacheControl = visible
			? constants.media.publicCacheControl
			: "private, max-age=0, must-revalidate";

		const negotiated =
			context.config.media.images.allowFormatQuery && !query.format;
		if (negotiated) {
			c.header("Vary", "Accept", { append: true });
		}

		const streaming =
			media && !query.source
				? handleServiceResult(
						cdnServices.streamMedia(context, {
							key: media.key,
							adapterKey: media.storage.adapterKey,
							mimeType: media.mimeType,
							focalPoint: media.focalPoint,
							hdr: media.hdr,
							query: query,
							accept: c.req.header("accept"),
							ifNoneMatch: !range ? ifNoneMatch : undefined,
							range,
						}),
					)
				: undefined;
		// oxlint-disable-next-line lucid/comments -- Workers cancel the variant work without waitUntil
		// requests for a variant being made wait on this one, so it finishes even if its client leaves
		if (streaming) c.get("ctx")?.waitUntil(streaming);

		const response = streaming
			? await streaming
			: ({
					error: {
						type: "basic",
						status: 404,
						name: copy("server:core.media.not.found.name"),
						code: "media_not_found",
						message: copy("server:core.media.not.found.message"),
					},
					data: undefined,
				} as const);

		if (response.error) {
			c.header("Cache-Control", "private, no-store");
			const streamFallbackMedia = await handleServiceResult(
				cdnServices.streamFallbackMedia(context, {
					fallback: query?.fallback ? Boolean(query?.fallback) : undefined,
					secFetchDest: c.req.header("sec-fetch-dest"),
					error: response.error,
				}),
			);
			if (streamFallbackMedia.error) {
				throw new LucidError(streamFallbackMedia.error);
			}

			return c.redirect(streamFallbackMedia.data.redirectUrl, 302);
		}

		const etag = response.data.etag ?? undefined;

		if (response.data.notModified) {
			applyRangeHeaders(c, { cacheControl });
			applyStreamingHeaders(c, {
				key: response.data.key,
				contentType: response.data.contentType,
				etag,
			});
			c.status(304);
			return c.body(null);
		}

		const shared =
			visible &&
			!response.data.isPartialContent &&
			!response.data.servedOriginal &&
			!(negotiated && media?.type === "image");
		applyRangeHeaders(c, {
			isPartial: response.data.isPartialContent,
			range: response.data.range,
			totalSize: response.data.totalSize,
			cacheControl:
				visible && !shared ? constants.media.browserCacheControl : cacheControl,
		});
		applyStreamingHeaders(c, {
			key: response.data.key,
			contentLength: response.data.contentLength,
			contentType: response.data.contentType,
			etag,
		});
		if (shared && access) {
			applySharedCache(c, context, {
				ttlSeconds: constants.media.sharedCacheTtlSeconds,
				tags: [
					cacheKeys.sharedCache.media,
					...access.mediaIds.map(cacheKeys.sharedCache.mediaSingle),
				],
			});
		}

		return streamBody(c, response.data.body);
	},
);

export default streamSingleController;
