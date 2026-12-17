import z from "zod";
import { transferEntrySchema } from "../../../libs/transfer/schema.js";
import { mediaOriginSchema } from "../../../schemas/media.js";

const textSchema = z
	.array(
		z.object({
			localeCode: z.string().nullable(),
			value: z.string().nullable(),
		}),
	)
	.optional();

const mediaFileSchema = transferEntrySchema
	.pick({ uid: true, file: true })
	.extend({
		fileName: z.string().min(1),
		origin: mediaOriginSchema.default("human"),
		mimeType: z.string().min(1),
		size: z.number().int().nonnegative(),
		meta: z.object({
			width: z.number().nullable(),
			height: z.number().nullable(),
			duration: z.number().nullable(),
			focalPoint: z.object({ x: z.number(), y: z.number() }).nullable(),
			blurHash: z.string().nullable(),
			averageColor: z.string().nullable(),
			base64: z.string().nullable(),
			isDark: z.boolean().nullable(),
			isLight: z.boolean().nullable(),
		}),
		url: z.string().nullable(),
	});

export const mediaEntrySchema = transferEntrySchema.extend({
	...mediaFileSchema.shape,
	type: z.enum(["image", "video", "audio", "document", "archive", "unknown"]),
	public: z.boolean(),
	folder: z.array(z.string().min(1)),
	darkVariant: mediaFileSchema.optional(),
	text: z.object({
		title: textSchema,
		alt: textSchema,
		description: textSchema,
		summary: textSchema,
		transcript: textSchema,
	}),
});

export type MediaFile = z.infer<typeof mediaFileSchema>;
export type MediaEntry = z.infer<typeof mediaEntrySchema>;

/** Media to export by ID. */
export const mediaSelectionSchema = z
	.array(z.number().int().positive())
	.min(1)
	.transform((ids) => ids.map(String));
