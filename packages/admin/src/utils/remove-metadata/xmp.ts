import type { MetadataSettings } from "./types";

/** Byte range in an XMP packet. */
export type Range = [start: number, end: number];

/** Non-capturing property patterns grouped by metadata kind. */
export const XMP_PROPERTIES: Record<keyof MetadataSettings, string> = {
	location: String.raw`[\w.-]+:gps\w*|photoshop:(?:City|State|Country)|Iptc4xmpCore:(?:Location|CountryCode)|Iptc4xmpExt:(?:LocationCreated|LocationShown|LocationName|LocationId|City|Sublocation|ProvinceState|CountryName|CountryCode|WorldRegion)`,
	serialNumbers: String.raw`aux:(?:SerialNumber|LensSerialNumber|OwnerName)|exifEX:(?:BodySerialNumber|LensSerialNumber|CameraOwnerName)`,
	dateTaken: String.raw`exif:(?:DateTimeOriginal|DateTimeDigitized|GPSTimeStamp)|tiff:DateTime|xmp:(?:CreateDate|ModifyDate|MetadataDate)|photoshop:DateCreated|stEvt:when`,
	people: String.raw`mwg-rs:Name|MPReg:(?:PersonDisplayName|PersonEmailDigest|PersonLiveIdCID)|Iptc4xmpExt:(?:PersonInImage|PersonName|PersonId|PersonDescription)`,
};

/** Finds property values in attributes and elements. Match only name starts to keep scans linear. */
export const findXmpValues = (text: string, names: string): Range[] => {
	const attribute = new RegExp(
		String.raw`(?<![\w.-])(?!xmlns:)(?:${names})\s*=\s*(["'])(.*?)\1`,
		"dgis",
	);
	const element = new RegExp(
		String.raw`<(${names})\b[^>]*(?<!\/)>([\s\S]*?)<\/\1>`,
		"dgi",
	);

	return [...text.matchAll(attribute), ...text.matchAll(element)].flatMap(
		(match) => (match.indices?.[2] ? [match.indices[2]] : []),
	);
};

/** Reads the names of people tagged in XMP. */
export const findTaggedPeople = (text: string): Set<string> =>
	new Set(
		findXmpValues(text, XMP_PROPERTIES.people).flatMap(([start, end]) =>
			text
				.slice(start, end)
				.split(/<[^>]*>/)
				.map((part) => part.trim())
				.filter(Boolean),
		),
	);

/** Matches keywords against tagged names, using the last level of a hierarchical keyword. */
export const isPersonKeyword = (
	keyword: string,
	people: ReadonlySet<string>,
) => {
	const trimmed = keyword.trim();
	return [...people].some(
		(name) =>
			trimmed === name ||
			["|", "/", "."].some((separator) =>
				trimmed.endsWith(`${separator}${name}`),
			),
	);
};
