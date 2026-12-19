import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import zlib from "node:zlib";

const brotliCompress = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);

const COMPRESSIBLE_FILE = /\.(?:m?js|css|html|svg|json|txt|xml|webmanifest)$/;
const MIN_BYTES = 1024;

/** Writes Brotli and gzip copies of client assets for the static server. */
const precompressAssets = async (directory: string, preview = false) => {
	const entries = await readdir(directory, {
		recursive: true,
		withFileTypes: true,
	}).catch((error: NodeJS.ErrnoException) => {
		if (error.code === "ENOENT") return [];
		throw error;
	});

	await Promise.all(
		entries
			.filter((entry) => entry.isFile() && COMPRESSIBLE_FILE.test(entry.name))
			.map(async (entry) => {
				const file = path.join(entry.parentPath, entry.name);
				const content = await readFile(file);
				if (content.byteLength < MIN_BYTES) return;

				const [brotli, gzipped] = await Promise.all([
					brotliCompress(content, {
						params: {
							[zlib.constants.BROTLI_PARAM_QUALITY]: preview
								? 8
								: zlib.constants.BROTLI_MAX_QUALITY,
							[zlib.constants.BROTLI_PARAM_SIZE_HINT]: content.byteLength,
						},
					}),
					gzip(content, { level: zlib.constants.Z_BEST_COMPRESSION }),
				]);
				await Promise.all([
					writeFile(`${file}.br`, brotli),
					writeFile(`${file}.gz`, gzipped),
				]);
			}),
	);
};

export default precompressAssets;
