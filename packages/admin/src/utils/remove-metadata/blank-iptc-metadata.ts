import { blankRange, latin1, toView } from "./bytes";
import type { MetadataSettings } from "./types";
import { isPersonKeyword } from "./xmp";

const RESOURCE_SIGNATURES = ["8BIM", "PHUT", "AgHg", "DCSR", "MeSa"];
const IPTC_RESOURCE = 0x0404;
const LOCATION_DATASETS = [26, 27, 90, 92, 95, 100, 101];
const DATE_DATASETS = [55, 60, 62, 63];
const KEYWORD_DATASET = 25;

const blankIimDatasets = (
	bytes: Uint8Array,
	start: number,
	end: number,
	isRemoved: (dataset: number, value: string) => boolean,
) => {
	const view = toView(bytes);
	let changed = false;
	let position = start;
	while (position + 5 <= end && view.getUint8(position) === 0x1c) {
		const compactLength = view.getUint16(position + 3);
		const lengthBytes = compactLength & 0x8000 ? compactLength & 0x7fff : 0;
		if (lengthBytes > 4 || position + 5 + lengthBytes > end) break;

		const length = lengthBytes
			? Array.from(
					bytes.subarray(position + 5, position + 5 + lengthBytes),
				).reduce((total, byte) => total * 256 + byte, 0)
			: compactLength;
		const value = position + 5 + lengthBytes;
		const valueEnd = Math.min(value + length, end);
		if (
			view.getUint8(position + 1) === 2 &&
			isRemoved(
				view.getUint8(position + 2),
				latin1.decode(bytes.subarray(value, valueEnd)),
			) &&
			blankRange(bytes, 0x20, value, valueEnd)
		) {
			changed = true;
		}
		position = value + length;
	}

	return changed;
};

/**
 * Blanks selected IPTC-IIM place names, dates and tagged-person keywords in Photoshop APP13 resources.
 * Returns whether the buffer changed.
 */
const blankIptcMetadata = (
	data: Uint8Array,
	settings: MetadataSettings,
	people: ReadonlySet<string> = new Set(),
): boolean => {
	const isRemoved = (dataset: number, value: string) =>
		(settings.location === "remove" && LOCATION_DATASETS.includes(dataset)) ||
		(settings.dateTaken === "remove" && DATE_DATASETS.includes(dataset)) ||
		(settings.people === "remove" &&
			dataset === KEYWORD_DATASET &&
			isPersonKeyword(value, people));

	const view = toView(data);
	let changed = false;
	let position = 0;
	while (position + 12 <= data.length) {
		const signature = latin1.decode(data.subarray(position, position + 4));
		if (!RESOURCE_SIGNATURES.includes(signature)) break;

		const id = view.getUint16(position + 4);
		const nameLength = view.getUint8(position + 6);
		const sizeOffset = position + 6 + nameLength + 1 + ((nameLength + 1) % 2);
		if (sizeOffset + 4 > data.length) break;

		const size = view.getUint32(sizeOffset);
		const start = sizeOffset + 4;
		const end = Math.min(start + size, data.length);
		if (id === IPTC_RESOURCE && blankIimDatasets(data, start, end, isRemoved)) {
			changed = true;
		}
		position = start + size + (size % 2);
	}

	return changed;
};

export default blankIptcMetadata;
