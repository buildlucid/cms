import isPlainObject from "../../utils/helpers/is-plain-object.js";
import type { AdminCopyDescriptor } from "./types.js";

type AdminTranslationBundle = Record<string, string>;

const isAdminCopyDescriptor = (
	value: Record<string, unknown>,
): value is AdminCopyDescriptor => {
	return (
		value.type === "lucid.copy" &&
		value.scope === "admin" &&
		typeof value.key === "string"
	);
};

const hydrateValue = (
	value: unknown,
	adminTranslations: AdminTranslationBundle,
): unknown => {
	if (Array.isArray(value)) {
		let changed = false;
		const hydratedItems = value.map((item) => {
			const hydratedItem = hydrateValue(item, adminTranslations);
			if (hydratedItem !== item) changed = true;
			return hydratedItem;
		});

		return changed ? hydratedItems : value;
	}

	if (!isPlainObject(value)) return value;

	if (isAdminCopyDescriptor(value)) {
		if (value.defaultMessage !== undefined) return value;
		if (!Object.hasOwn(adminTranslations, value.key)) return value;

		const defaultMessage = adminTranslations[value.key];
		if (defaultMessage === undefined) return value;

		return {
			...value,
			defaultMessage,
		};
	}

	let changed = false;
	const hydratedEntries = Object.entries(value).map(([key, entryValue]) => {
		const hydratedEntryValue = hydrateValue(entryValue, adminTranslations);
		if (hydratedEntryValue !== entryValue) changed = true;
		return [key, hydratedEntryValue] as const;
	});

	return changed ? Object.fromEntries(hydratedEntries) : value;
};

/**
 * Adds `defaultMessage` values to admin copy descriptors from an admin translation bundle. Use it
 * before returning descriptors across API or plugin boundaries so consumers have fallback text.
 * Explicit defaults are kept and missing keys are left untouched.
 *
 * @example
 * ```ts
 * import { copy } from "@lucidcms/core";
 * import { hydrateAdminCopyDefaults } from "@lucidcms/core/extension";
 *
 * const details = hydrateAdminCopyDefaults(
 *   { label: copy("admin:collections.blog.label") },
 *   { "collections.blog.label": "Blog" },
 * );
 * ```
 */
export const hydrateAdminCopyDefaults = <T>(
	value: T,
	adminTranslations?: AdminTranslationBundle,
): T => {
	if (!adminTranslations) return value;

	return hydrateValue(value, adminTranslations) as T;
};
