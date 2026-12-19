import type { AgentActor, Media, ResolvedAdminCopy, User } from "@types";
import type { Accessor, Setter } from "solid-js";
import T, { translateAdminCopy } from "@/translations";
import safeDeepEqual from "@/utils/safe-deep-equal";
import { getTranslation } from "./translation-helpers";

// oxlint-disable-next-line typescript/no-explicit-any -- the merge and diff helpers take objects of any shape
type GenericObject = Record<string, any>;

const deepMerge = (obj1: GenericObject, obj2: GenericObject): GenericObject => {
	const result: GenericObject = { ...obj1 };

	for (const key in obj2) {
		if (Object.hasOwn(obj2, key)) {
			if (
				typeof obj2[key] === "object" &&
				obj2[key] !== null &&
				!Array.isArray(obj2[key]) &&
				obj1[key]
			) {
				result[key] = deepMerge(obj1[key], obj2[key]);
			} else {
				result[key] = obj2[key];
			}
		}
	}

	return result;
};

// ---------------------------------------------
// Returns any updated values in obj2 compared to obj1
const deepDiff = <T extends GenericObject>(obj1: T, obj2: T): Partial<T> => {
	const result: Partial<T> = {};

	for (const key in obj1) {
		if (Object.hasOwn(obj1, key)) {
			if (Array.isArray(obj1[key])) {
				if (!safeDeepEqual(obj1[key], obj2[key])) {
					result[key] = obj2[key];
				}
			} else if (typeof obj1[key] === "object" && obj1[key] !== null) {
				if (
					typeof obj2[key] === "object" &&
					obj2[key] !== null &&
					!Array.isArray(obj2[key])
				) {
					const diff = deepDiff(obj1[key], obj2[key]);
					if (Object.keys(diff).length > 0) {
						// @ts-expect-error -- diff is a partial of the object type
						result[key] = diff;
					}
				} else if (!safeDeepEqual(obj1[key], obj2[key])) {
					result[key] = obj2[key];
				}
			} else {
				if (obj1[key] !== obj2[key]) {
					result[key] = obj2[key];
				}
			}
		}
	}

	// go through obj2 and find keys that are not in obj1
	for (const key in obj2) {
		if (Object.hasOwn(obj2, key) && !Object.hasOwn(obj1, key)) {
			result[key] = obj2[key];
		}
	}

	return result;
};
const updateData = <T extends GenericObject>(obj1: T, obj2: T) => {
	const result = deepDiff(obj1, obj2);

	return {
		changed: Object.keys(result).length > 0,
		data: result,
	};
};

// ---------------------------------------------
// Resolve signals and return the value
const resolveValue = <T>(value: Accessor<T> | T): T =>
	typeof value === "function" ? (value as Accessor<T>)() : value;

// ---------------------------------------------
// Bytes to human readable format, in steps of 1024. `decimal` steps in 1000s instead, the units
// providers give database limits in, so Cloudflare's 10 GB limit reads as 10 GB, not 9.3 GB.
const bytesToSize = (
	bytes?: number | null,
	options?: { decimal?: boolean },
): string => {
	if (!bytes || !Number.isFinite(bytes) || bytes < 1) return "0 B";

	const units = ["B", "KB", "MB", "GB", "TB", "PB"];
	const steps = options?.decimal
		? Math.log10(bytes) / 3
		: Math.log2(bytes) / 10;
	const index = Math.min(units.length - 1, Math.floor(steps));
	const size = bytes / (options?.decimal ? 1000 : 1024) ** index;
	const rounded = size < 10 ? Math.round(size * 10) / 10 : Math.round(size);
	return `${rounded} ${units[index]}`;
};

// ---------------------------------------------
const formatMediaFolderSummary = (folderCount: number, mediaCount: number) =>
	`${T()("media.folders.count", { count: folderCount })} · ${T()("media.files.count", { count: mediaCount })}`;

// ---------------------------------------------
// Format media duration as a compact timecode
const formatMediaDuration = (duration?: number | null): string | null => {
	if (
		duration === undefined ||
		duration === null ||
		!Number.isFinite(duration)
	) {
		return null;
	}

	const totalSeconds = Math.max(0, Math.round(duration));
	const hours = Math.floor(totalSeconds / 3600);
	const minutes = Math.floor((totalSeconds % 3600) / 60);
	const seconds = totalSeconds % 60;

	return hours > 0
		? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
		: `${minutes}:${String(seconds).padStart(2, "0")}`;
};

// ---------------------------------------------
// Get media type from mime type
const getMediaType = (mimeType?: string): Media["type"] => {
	if (!mimeType) return "unknown";
	const normalizedMimeType = mimeType.toLowerCase().split(";")[0]?.trim();

	if (!normalizedMimeType) return "unknown";
	if (normalizedMimeType.startsWith("image/")) return "image";
	if (normalizedMimeType.startsWith("video/")) return "video";
	if (normalizedMimeType.startsWith("audio/")) return "audio";
	if (
		normalizedMimeType === "application/pdf" ||
		normalizedMimeType === "application/json" ||
		normalizedMimeType.startsWith("application/vnd") ||
		normalizedMimeType.startsWith("text/")
	) {
		return "document";
	}
	if (
		normalizedMimeType.includes("zip") ||
		normalizedMimeType.includes("tar") ||
		normalizedMimeType.includes("gzip") ||
		normalizedMimeType.includes("diskimage")
	) {
		return "archive";
	}

	return "unknown";
};

// ---------------------------------------------
// Format file name as a readable title
const formatFileNameTitle = (fileName?: string | null): string => {
	if (!fileName) return "";
	const normalized = fileName.split(/[\\/]/).pop()?.trim() ?? "";
	if (!normalized) return "";

	const extensionIndex = normalized.lastIndexOf(".");
	if (extensionIndex <= 0) return normalized;

	return normalized.slice(0, extensionIndex);
};

// ---------------------------------------------
// Format user name
const formatUserName = (
	user:
		| {
				username?: User["username"] | null;
				email?: User["email"] | null;
				firstName?: User["firstName"];
				lastName?: User["lastName"];
		  }
		| null
		| undefined,
	format: "username" | "name" | "username-and-name" = "username-and-name",
): string => {
	if (!user) return "";

	const username = user.username ?? user.email ?? "";
	if (!username) return "";

	if (format === "username") return username;

	const name = [user.firstName, user.lastName].filter(Boolean).join(" ");

	if (format === "name") return name || username;

	return name ? `${username} (${name})` : username;
};

// ---------------------------------------------
// Format actor name
const formatActorName = (
	user: Parameters<typeof formatUserName>[0],
	agent: AgentActor | null | undefined,
): string => {
	const name = formatUserName(user, "name");
	if (!agent) return name;
	if (name) return T()("agent.actor.for", { agent: agent.label, user: name });

	return agent.system
		? agent.label
		: T()("agent.actor.deleted", { agent: agent.label });
};

// ---------------------------------------------
// Format User Initials
const initialSegments = new Intl.Segmenter(undefined, {
	granularity: "grapheme",
});
const formatUserInitials = (user: {
	firstName?: User["firstName"];
	lastName?: User["lastName"];
	username: User["username"];
}): string => {
	const firstName = user.firstName?.trim();
	const lastName = user.lastName?.trim();
	const [first, second] = initialSegments.segment(
		firstName || lastName || user.username.trim(),
	);
	const last =
		firstName && lastName
			? initialSegments.segment(lastName).containing(0)
			: second;

	return (first?.segment ?? "") + (last?.segment ?? "");
};

// ---------------------------------------------
// Translation setter helper
const updateTranslation = (
	setter?: Setter<
		{
			localeCode: string | null;
			value: string | null;
		}[]
	>,
	translation?: {
		localeCode: string | null;
		value: string | null;
	},
) => {
	if (!setter) return;
	if (!translation) return;
	setter((prev) => {
		const index = prev.findIndex(
			(t) => t.localeCode === translation.localeCode,
		);
		if (index === -1) return [...prev, translation];

		return prev.map((item) =>
			item.localeCode === translation.localeCode ? translation : item,
		);
	});
};

const getRecordTranslation = (
	translations?: Record<string, string | null> | null,
	contentLocale?: string,
) => {
	if (!contentLocale) return null;
	if (!translations) return null;
	return translations[contentLocale] ?? null;
};

// ---------------------------------------------
// Content Locale Value
const getLocaleValue = (props: {
	value: ResolvedAdminCopy | string | undefined | null;
	fallback?: string;
}) => {
	if (props.value === undefined || props.value === null) {
		return props.fallback ?? "";
	}
	if (typeof props.value === "string") return props.value;
	if (props.value.type === "lucid.literal") {
		return translateAdminCopy(props.value, { defaultMessage: props.fallback });
	}
	if (props.value.type === "lucid.copy" && props.value.scope === "admin") {
		return translateAdminCopy(props.value, { defaultMessage: props.fallback });
	}
	return props.fallback ?? "";
};

// ---------------------------------------------
// Exports
const helpers = {
	deepMerge,
	deepDiff,
	updateData,
	resolveValue,
	bytesToSize,
	formatMediaDuration,
	formatMediaFolderSummary,
	getMediaType,
	formatFileNameTitle,
	formatUserName,
	formatActorName,
	formatUserInitials,
	updateTranslation,
	getTranslation,
	getRecordTranslation,
	getLocaleValue,
};

export default helpers;
