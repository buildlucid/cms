import type { MediaHdr } from "@lucidcms/core/types";

export type ToneMappedHdr = Extract<MediaHdr, "pq" | "hlg">;

const REFERENCE_WHITE_NITS = 203;
const HLG_PEAK_NITS = 1000;
const HLG_GAMMA = 1.2;
const KNEE = 0.75;
const SRGB_STEPS = 16384;

const BT2020_TO_BT709 = [
	[1.6605, -0.5876, -0.0728],
	[-0.1246, 1.1329, -0.0083],
	[-0.0182, -0.1006, 1.1187],
] as const;

const lazy = <T>(create: () => T) => {
	let value: T | undefined;
	return () => {
		value ??= create();
		return value;
	};
};

const pqTable = lazy(() => {
	const m1 = 2610 / 16384;
	const m2 = (2523 / 4096) * 128;
	const c1 = 3424 / 4096;
	const c2 = (2413 / 4096) * 32;
	const c3 = (2392 / 4096) * 32;
	const table = new Float32Array(65536);
	for (let value = 0; value < table.length; value++) {
		const power = (value / 65535) ** (1 / m2);
		const nits =
			10000 * (Math.max(power - c1, 0) / (c2 - c3 * power)) ** (1 / m1);
		table[value] = nits / REFERENCE_WHITE_NITS;
	}
	return table;
});

const hlgTable = lazy(() => {
	const a = 0.17883277;
	const b = 1 - 4 * a;
	const c = 0.5 - a * Math.log(4 * a);
	const table = new Float32Array(65536);
	for (let value = 0; value < table.length; value++) {
		const signal = value / 65535;
		table[value] =
			signal <= 0.5 ? signal ** 2 / 3 : (Math.exp((signal - c) / a) + b) / 12;
	}
	return table;
});

const srgbTable = lazy(() => {
	const table = new Uint8Array(SRGB_STEPS + 1);
	for (let step = 0; step <= SRGB_STEPS; step++) {
		const linear = step / SRGB_STEPS;
		const encoded =
			linear <= 0.0031308
				? 12.92 * linear
				: 1.055 * linear ** (1 / 2.4) - 0.055;
		table[step] = Math.round(encoded * 255);
	}
	return table;
});

const rollOff = (light: number) => {
	if (light <= KNEE) return light;
	const over = light - KNEE;
	return KNEE + ((1 - KNEE) * over) / (over + 1 - KNEE);
};

/**
 * Tone-maps 16-bit BT.2020 PQ or HLG samples to 8-bit sRGB with hue-preserving highlight roll-off.
 */
const toneMapPixels = (props: {
	/** Interleaved RGB or RGBA samples. */
	pixels: Uint16Array;
	channels: 3 | 4;
	transfer: ToneMappedHdr;
}): Uint8Array => {
	const { pixels, channels } = props;
	const decode = props.transfer === "pq" ? pqTable() : hlgTable();
	const encode = srgbTable();
	const [toRed, toGreen, toBlue] = BT2020_TO_BT709;
	const output = new Uint8Array(pixels.length);

	for (let index = 0; index < pixels.length; index += channels) {
		let red = decode[pixels[index] ?? 0] ?? 0;
		let green = decode[pixels[index + 1] ?? 0] ?? 0;
		let blue = decode[pixels[index + 2] ?? 0] ?? 0;

		if (props.transfer === "hlg") {
			const luminance = 0.2627 * red + 0.678 * green + 0.0593 * blue;
			const gain =
				luminance > 0
					? (HLG_PEAK_NITS / REFERENCE_WHITE_NITS) *
						luminance ** (HLG_GAMMA - 1)
					: 0;
			red *= gain;
			green *= gain;
			blue *= gain;
		}

		const r = Math.max(0, toRed[0] * red + toRed[1] * green + toRed[2] * blue);
		const g = Math.max(
			0,
			toGreen[0] * red + toGreen[1] * green + toGreen[2] * blue,
		);
		const b = Math.max(
			0,
			toBlue[0] * red + toBlue[1] * green + toBlue[2] * blue,
		);

		const peak = Math.max(r, g, b);
		const scale = peak > KNEE ? rollOff(peak) / peak : 1;
		output[index] =
			encode[Math.round(Math.min(r * scale, 1) * SRGB_STEPS)] ?? 0;
		output[index + 1] =
			encode[Math.round(Math.min(g * scale, 1) * SRGB_STEPS)] ?? 0;
		output[index + 2] =
			encode[Math.round(Math.min(b * scale, 1) * SRGB_STEPS)] ?? 0;
		if (channels === 4) output[index + 3] = (pixels[index + 3] ?? 0) >> 8;
	}

	return output;
};

export default toneMapPixels;
