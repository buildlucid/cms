import type { PackageJson, Workspace } from "../types.ts";
import createWorkspace from "../workspace/create-workspace.ts";

type TestPackage = PackageJson & { changelog?: string };

/**
 * Builds a workspace from packages by folder name. Folders in `apps` or `templates` need their
 * full path.
 */
const createTestWorkspace = (
	packages: Record<string, TestPackage>,
): Workspace =>
	createWorkspace(
		Object.entries(packages).map(([folder, { changelog: _, ...json }]) => ({
			path: `${folder.includes("/") ? folder : `packages/${folder}`}/package.json`,
			versioned: !folder.includes("/"),
			json,
		})),
		(_, folder) => ({
			path: `${folder}/CHANGELOG.md`,
			content: packages[folder.replace("packages/", "")]?.changelog ?? "",
		}),
	);

export default createTestWorkspace;
