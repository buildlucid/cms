import constants from "../constants/constants.js";

/** Task servers and runtime adapters also use this entry without compiling the admin. */
export const buildAdmin: typeof import("@lucidcms/admin/build").buildAdmin =
	async (options) => {
		const admin = await import("@lucidcms/admin/build");
		return admin.buildAdmin(options);
	};

export { default as createAdminClientConfig } from "../libs/admin/create-client-config.js";
export { default as getConfigPath } from "../libs/config/get-config-path.js";
export { default as loadConfigFile } from "../libs/config/load-config-file.js";
export { default as resolveConfigDefinition } from "../libs/config/resolve-config-definition.js";

/** The module ID runtime entries import the built project, a `LucidBuild`, from. */
export const buildModuleId = constants.build.moduleId;
/** The module a host's server imports the runtime's `HostedLucid` from. */
export const hostedModuleId = constants.build.hostedModuleId;
