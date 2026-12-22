/** Returns the permanent branch a minor is patched from, such as `release/0.22`. */
const getReleaseBranch = (line: string): string => `release/${line}`;

export default getReleaseBranch;
