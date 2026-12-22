import { PACKAGE_SCOPE } from "../constants.ts";

/** Returns a package's name without the scope, such as `sharp`. */
const getShortName = (name: string): string =>
	name.startsWith(PACKAGE_SCOPE) ? name.slice(PACKAGE_SCOPE.length) : name;

export default getShortName;
