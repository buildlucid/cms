/** Returns offsets for complete 12-byte TIFF IFD entries. Invalid tables return no entries. */
export const readEntries = (
	view: DataView,
	ifd: number,
	littleEndian: boolean,
): number[] => {
	if (ifd < 8 || ifd + 2 > view.byteLength) return [];

	const count = view.getUint16(ifd, littleEndian);
	if (ifd + 2 + count * 12 > view.byteLength) return [];

	return Array.from({ length: count }, (_, index) => ifd + 2 + index * 12);
};
