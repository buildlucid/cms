import type { LucidPackage } from "../types.ts";

/** What npm knows about a version that has been published. */
export type PublishedVersion = {
	version: string;
	/** The commit it was published from. */
	commit: string | undefined;
	/** An ISO date and time. */
	publishedAt: string | undefined;
	deprecated: boolean;
};

type Packument = {
	versions?: Record<string, { gitHead?: string; deprecated?: string }>;
	time?: Record<string, string>;
};

const registry =
	process.env.npm_config_registry ?? "https://registry.npmjs.org/";

const readPackage = async (name: string): Promise<PublishedVersion[]> => {
	const response = await fetch(new URL(name.replace("/", "%2f"), registry), {
		headers: { "cache-control": "no-cache" },
	});
	if (response.status === 404) {
		return [];
	}
	if (!response.ok) {
		throw new Error(`npm returned ${response.status} for ${name}.`);
	}

	const packument = (await response.json()) as Packument;
	return Object.entries(packument.versions ?? {}).map(
		([version, manifest]) => ({
			version,
			commit: manifest.gitHead,
			publishedAt: packument.time?.[version],
			deprecated: Boolean(manifest.deprecated),
		}),
	);
};

/** Reads each package's published versions from npm, by package name. */
const readRegistry = async (
	packages: LucidPackage[],
): Promise<Map<string, PublishedVersion[]>> =>
	new Map(
		await Promise.all(
			packages.map(
				async (item) => [item.name, await readPackage(item.name)] as const,
			),
		),
	);

export default readRegistry;
