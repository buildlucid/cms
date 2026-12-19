import { copy } from "../../../libs/i18n/index.js";
import { Permissions } from "../../../libs/permission/definitions.js";
import hasAccess from "../../../libs/permission/has-access.js";
import { MediaRepository } from "../../../libs/repositories/index.js";
import type {
	TransferFileSource,
	TransferImportOutcome,
	TransferImportProps,
} from "../../../libs/transfer/types.js";
import {
	getMediaType,
	getUploadLimit,
	type MediaActor,
} from "../../../utils/media/index.js";
import { startTransaction } from "../../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../../utils/services/types.js";
import resolveActorUser from "../../users/helpers/resolve-actor-user.js";
import createMedia from "../create-single.js";
import type { MediaUploadFile } from "../helpers/upload-file.js";
import uploadMedia from "../upload-single.js";
import downloadTransferFile from "./helpers/download-transfer-file.js";
import resolveTransferFolder from "./helpers/resolve-transfer-folder.js";
import type { MediaEntry, MediaFile } from "./schema.js";

/** Reuses matching library media or uploads a bundled or downloaded file. */
const importMedia: ServiceFn<
	[TransferImportProps<MediaEntry>],
	TransferImportOutcome
> = async (context, props) => {
	const { entry } = props;
	if (props.existing !== undefined) {
		return {
			error: undefined,
			data: { status: "unchanged", id: props.existing, warnings: [] },
		};
	}

	const Media = new MediaRepository(context.db);
	const heldRes = await Media.selectSingle({
		select: ["id"],
		where: [
			{
				key: "uid",
				operator: "in",
				value: entry.darkVariant
					? [entry.uid, entry.darkVariant.uid]
					: [entry.uid],
			},
		],
	});
	if (heldRes.error) return heldRes;
	if (heldRes.data || entry.uid === entry.darkVariant?.uid) {
		return {
			error: {
				status: 409,
				message: copy("server:core.transfer.media.unavailable"),
			},
			data: undefined,
		};
	}

	const userRes = await resolveActorUser(context, { actor: props.actor });
	if (userRes.error) return userRes;
	if (
		!hasAccess({
			user: userRes.data,
			requiredPermissions: [Permissions.MediaCreate],
		})
	) {
		return {
			error: {
				status: 403,
				message: copy("server:core.transfer.media.permission"),
			},
			data: undefined,
		};
	}
	const dark = entry.darkVariant;
	if (
		dark &&
		(entry.type !== "image" || getMediaType(dark.mimeType) !== "image")
	) {
		return {
			error: {
				status: 400,
				message: copy("server:core.media.dark.image.only"),
			},
			data: undefined,
		};
	}

	// Finish remote reads before opening a transaction for the pair.
	const primary = await readFile(context, props, entry);
	if (primary.error) return primary;
	const variant = dark ? await readFile(context, props, dark) : undefined;
	if (variant?.error) return variant;
	if (!primary.data) {
		return {
			error: undefined,
			data: { status: "created", id: null, warnings: [] },
		};
	}

	const user = userRes.data;
	const actor: MediaActor =
		user.id === null ? { type: "internal" } : { type: "user", user };
	await using tx = await startTransaction(context);
	const folderRes = await resolveTransferFolder(tx.context, {
		path: entry.folder,
		userId: user.id,
	});
	if (folderRes.error) return folderRes;

	const { defaultLocale, locales } = context.config.localization;
	//* unassigned text fills the default locale, and text in locales this site doesn't have is left out
	const text = (field: keyof MediaEntry["text"]) => {
		const values = entry.text[field] ?? [];
		if (defaultLocale === null) {
			const value =
				values.find((item) => item.localeCode === null) ?? values[0];
			return value ? [{ localeCode: null, value: value.value }] : [];
		}
		return values.filter(
			(item) =>
				item.localeCode === null ||
				locales.some(({ code }) => code === item.localeCode),
		);
	};
	const save = (
		file: MediaFile,
		source: TransferFileSource,
		darkVariantId?: number,
	) => {
		const details = {
			uid: file.uid,
			origin: file.origin,
			actor,
			userId: user.id,
			agentRunId: props.actor.agentRunId,
			width: file.meta.width ?? undefined,
			height: file.meta.height ?? undefined,
			duration: file.meta.duration,
			focalPoint: file.meta.focalPoint ?? undefined,
			blurHash: file.meta.blurHash ?? undefined,
			averageColor: file.meta.averageColor ?? undefined,
			base64: file.meta.base64,
			isDark: file.meta.isDark ?? undefined,
			isLight: file.meta.isLight ?? undefined,

			...(file === entry
				? {
						folderId: folderRes.data,
						title: text("title"),
						alt: text("alt"),
						description: text("description"),
						summary: text("summary"),
						transcript: text("transcript"),
						darkVariantId,
					}
				: { allowedType: "image" as const }),
		};
		return source.type === "upload"
			? createMedia(tx.context, {
					...details,
					key: source.key,
					fileName: file.fileName,
					expectedSize: file.size,
				})
			: uploadMedia(tx.context, {
					...details,
					public: entry.public,
					file: source.file,
				});
	};

	const image =
		dark && variant?.data ? await save(dark, variant.data) : undefined;
	if (image?.error) return image;
	const created = await save(entry, primary.data, image?.data.id);
	if (created.error) return created;
	await tx.commit();
	return {
		error: undefined,
		data: { status: "created", id: String(created.data.id), warnings: [] },
	};
};

/** Checks both files on a dry run and only reads their bytes during import. */
const readFile: ServiceFn<
	[TransferImportProps<MediaEntry>, MediaFile],
	TransferFileSource | null
> = async (context, props, entry) => {
	const maxBytes = getUploadLimit(context.config, getMediaType(entry.mimeType));
	if (entry.size > maxBytes) {
		return {
			error: {
				status: 413,
				message: copy("server:core.transfer.media.too.large"),
			},
			data: undefined,
		};
	}
	const source = props.dryRun
		? undefined
		: entry === props.entry
			? await props.file()
			: entry.file
				? await props.file(entry.file)
				: undefined;
	const bundled = props.dryRun
		? entry.file !== undefined
		: source !== undefined;
	const downloadable =
		entry.url !== null && context.runtimeContext?.fetchPublic !== undefined;
	if (!bundled && !downloadable) {
		return {
			error: {
				status: 422,
				message: copy("server:core.transfer.media.file.missing"),
			},
			data: undefined,
		};
	}
	if (props.dryRun || source?.type === "upload") {
		return { error: undefined, data: source ?? null };
	}

	// Keep the exported name even when the reader supplies a different one.
	let file: MediaUploadFile;
	if (source) {
		const body = source.file;
		file =
			body instanceof File
				? new File([body], entry.fileName, {
						type: body.type || entry.mimeType,
					})
				: {
						...body,
						fileName: entry.fileName,
						mimeType: body.mimeType ?? entry.mimeType,
					};
	} else {
		const download = await downloadTransferFile(context, {
			url: entry.url ?? "",
			maxBytes,
		});
		if (download.error) return download;
		file = {
			fileName: entry.fileName,
			mimeType: entry.mimeType,
			body: download.data,
		};
	}
	return { error: undefined, data: { type: "body", file } };
};

export default importMedia;
