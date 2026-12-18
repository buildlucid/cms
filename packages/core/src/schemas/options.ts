import z from "zod";

export type MediaStorageOptionName = "media_storage_used";
export type InstanceIdOptionName = "instance_id";
/** The first account's setup token: `value_text` holds its SHA-256 hash and `value_int` when it expires, in milliseconds since the epoch. */
export type SetupTokenOptionName = "setup_token";

export const mediaStorageOptionNameSchema = z.literal("media_storage_used");
export const instanceIdOptionNameSchema = z.literal("instance_id");
export const setupTokenOptionNameSchema = z.literal("setup_token");

export const optionsNameSchema = z.union([
	mediaStorageOptionNameSchema,
	instanceIdOptionNameSchema,
	setupTokenOptionNameSchema,
]);

export type OptionsName = z.infer<typeof optionsNameSchema>;
