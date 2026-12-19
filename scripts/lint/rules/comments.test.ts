import { RuleTester } from "oxlint/plugins-dev";
import { describe, it } from "vitest";
import comments from "./comments.ts";

RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({
	languageOptions: { parserOptions: { lang: "tsx" } },
});

tester.run("comments", comments, {
	valid: [
		`/** Doc. */
export const fn = (props: {
	/** Member doc. */
	name: string;
}) => props.name;`,
		`/** Doc. */
const later = 1;
export { later };`,
		`export class Store {
	/** Public member. */
	value = 1;
}`,
		`/** Wrapped service. */
const service = () => 1;
export default transactional(service);`,
		`interface Props {
	/** Used by the exported component. */
	open: boolean;
}
export const Modal = (props: Props) => props.open;`,
		`/** The job's handler. */
const handler = () => 1;
export const job = defineJob({ handler });`,
		`export const createStore = () => {
	const [get, set] = createSignal({
		/** Store state. */
		count: 0,
	});
	const store = { get, set };
	return store;
};`,
		`type Params = {
	/** Passed to mutate. */
	id: number;
};
const useCancel = () => useMutation<Params>({});
export default useCancel;`,
		`export const useThing = () => {
	const value = 1;
	return {
		/** Returned to callers. */
		value,
	};
};`,
		`// ----------------------------------------
// State & Hooks
const value = 1;`,
		`const view = () => (
	<div>
		{/* ---------------------------------------------- Tooltip */}
	</div>
);`,
		`// Works around https://github.com/example/repo/issues/1
// until the fix ships.
const value = 1;`,
		`/// <reference types="node" />
// oxlint-disable-next-line no-console -- printed by the CLI
console.log(1);
// @ts-expect-error -- the fixture is partial
const value: string = 1;`,
		{
			filename: "types.d.ts",
			code: `/** Ambient doc. */
declare const value: string;`,
		},
		`declare module "virtual:example" {
	/** Ambient member. */
	export const value: string;
}`,
	],
	invalid: [
		{
			code: `/** Internal doc. */
const value = 1;`,
			errors: [{ messageId: "internalJsDoc" }],
		},
		{
			code: `export const fn = () => {
	/** Inner doc. */
	const value = 1;
	return value;
};`,
			errors: [{ messageId: "internalJsDoc", line: 2 }],
		},
		{
			code: `export const useThing = () => {
	const helpers = {
		/** Never returned. */
		value: 1,
	};
	return helpers.value;
};`,
			errors: [{ messageId: "internalJsDoc", line: 3 }],
		},
		{
			code: `export class Store {
	/** Private member. */
	private value = 1;
}`,
			errors: [{ messageId: "internalJsDoc", line: 2 }],
		},
		{
			code: `// First line
// second line
const value = 1; // trailing`,
			errors: [
				{ messageId: "comment", line: 1, endLine: 2 },
				{ messageId: "comment", line: 3 },
			],
		},
		{
			code: `// ----------------------------------------
// Returns any updated values in the second object
const value = 1;`,
			errors: [{ messageId: "comment", line: 2 }],
		},
		{
			code: `// oxlint-disable-next-line no-console
console.log(1);`,
			errors: [{ messageId: "missingReason" }],
		},
	],
});
