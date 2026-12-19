import { blankRange, latin1, toView } from "./bytes";
import { readEntries } from "./tiff";
import type { MetadataSettings } from "./types";

const EXIF_IFD_TAG = 0x8769;
const GPS_IFD_TAG = 0x8825;
const SERIAL_NUMBER_TAGS = [0xa430, 0xa431, 0xa435];
const DATE_TAGS = [
	0x0132, 0x882a, 0x9003, 0x9004, 0x9010, 0x9011, 0x9012, 0x9290, 0x9291,
	0x9292,
];
const GPS_TIME_TAGS = [0x0007, 0x001d];
const TYPE_BYTES: Partial<Record<number, number>> = {
	1: 1,
	2: 1,
	3: 2,
	4: 4,
	5: 8,
	6: 1,
	7: 1,
	8: 2,
	9: 4,
	10: 8,
	11: 4,
	12: 8,
	13: 4,
	129: 1,
};
const TEXT_TYPES = [2, 129];

type Range = { start: number; end: number };

type Tiff = {
	bytes: Uint8Array;
	view: DataView;
	littleEndian: boolean;
	tables: Range[];
};

const readTagValue = (
	view: DataView,
	ifd: number,
	tag: number,
	littleEndian: boolean,
): number => {
	const entry = readEntries(view, ifd, littleEndian).find(
		(entry) => view.getUint16(entry, littleEndian) === tag,
	);
	return entry === undefined ? 0 : view.getUint32(entry + 8, littleEndian);
};

const readIfd1 = (view: DataView, ifd0: number, littleEndian: boolean) => {
	const next = ifd0 + 2 + readEntries(view, ifd0, littleEndian).length * 12;
	if (ifd0 < 8 || next + 4 > view.byteLength) return 0;

	const ifd1 = view.getUint32(next, littleEndian);
	const entries = readEntries(view, ifd1, littleEndian);
	const plausible = entries.every(
		(entry) =>
			TYPE_BYTES[view.getUint16(entry + 2, littleEndian)] !== undefined,
	);
	return entries.length > 0 && plausible ? ifd1 : 0;
};

const readValueRange = (
	tiff: Tiff,
	entry: number,
): (Range & { type: number }) | null => {
	const { view, littleEndian } = tiff;
	const type = view.getUint16(entry + 2, littleEndian);
	const size =
		(TYPE_BYTES[type] ?? 0) * view.getUint32(entry + 4, littleEndian);
	if (size <= 4) return { type, start: entry + 8, end: entry + 8 + size };

	const start = view.getUint32(entry + 8, littleEndian);
	const end = start + size;
	const overlapsTable = tiff.tables.some(
		(table) => start < table.end && end > table.start,
	);
	if (start < 8 || end > view.byteLength || overlapsTable) return null;

	return { type, start, end };
};

const blankTags = (tiff: Tiff, ifd: number, tags: readonly number[]) => {
	let changed = false;
	for (const entry of readEntries(tiff.view, ifd, tiff.littleEndian)) {
		if (!tags.includes(tiff.view.getUint16(entry, tiff.littleEndian))) {
			continue;
		}

		const value = readValueRange(tiff, entry);
		if (!value) continue;

		const text = TEXT_TYPES.includes(value.type);
		const end =
			text && tiff.bytes[value.end - 1] === 0 ? value.end - 1 : value.end;
		if (blankRange(tiff.bytes, text ? 0x20 : 0, value.start, end)) {
			changed = true;
		}
	}

	return changed;
};

const emptyIfd = (tiff: Tiff, ifd: number) => {
	const entries = readEntries(tiff.view, ifd, tiff.littleEndian);
	if (entries.length === 0) return false;

	for (const entry of entries) {
		const value = readValueRange(tiff, entry);
		if (value) tiff.bytes.fill(0, value.start, value.end);
	}
	tiff.bytes.fill(0, ifd, ifd + 2 + entries.length * 12);

	return true;
};

/**
 * Blanks selected GPS, serial number and date fields in place. Finds the TIFF header after any
 * container prefix and returns whether bytes changed.
 */
const blankExifMetadata = (
	exif: Uint8Array,
	settings: MetadataSettings,
): boolean => {
	const header = latin1.decode(exif.subarray(0, 32)).search(/II\*\0|MM\0\*/);
	if (header === -1 || header + 8 > exif.length) return false;

	const bytes = exif.subarray(header);
	const littleEndian = bytes[0] === 0x49;
	const view = toView(bytes);
	const ifd0 = view.getUint32(4, littleEndian);
	const ifd1 = readIfd1(view, ifd0, littleEndian);
	const exifIfd = readTagValue(view, ifd0, EXIF_IFD_TAG, littleEndian);
	const gpsIfd = readTagValue(view, ifd0, GPS_IFD_TAG, littleEndian);
	const tiff: Tiff = {
		bytes,
		view,
		littleEndian,
		tables: [ifd0, ifd1, exifIfd, gpsIfd]
			.filter((ifd) => ifd >= 8)
			.map((ifd) => ({
				start: ifd,
				end: ifd + 2 + readEntries(view, ifd, littleEndian).length * 12 + 4,
			})),
	};

	const tags = [
		...(settings.serialNumbers === "remove" ? SERIAL_NUMBER_TAGS : []),
		...(settings.dateTaken === "remove" ? DATE_TAGS : []),
	];
	const changes = [
		...[ifd0, ifd1, exifIfd].map((ifd) => blankTags(tiff, ifd, tags)),
		settings.location === "remove"
			? emptyIfd(tiff, gpsIfd)
			: settings.dateTaken === "remove" &&
				blankTags(tiff, gpsIfd, GPS_TIME_TAGS),
	];
	return changes.some(Boolean);
};

export default blankExifMetadata;
