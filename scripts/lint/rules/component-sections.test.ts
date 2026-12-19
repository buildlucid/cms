import { RuleTester } from "oxlint/plugins-dev";
import { describe, it } from "vitest";
import componentSections from "./component-sections.ts";

RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({
	languageOptions: { parserOptions: { lang: "tsx" } },
});

tester.run("component-sections", componentSections, {
	valid: [
		`const Badge = (props) => {
	// ----------------------------------------
	// Render
	return <span>{props.label}</span>;
};`,
		`const Icon = dynamic(() => icons[props.name]);`,
		`const format = (value) => <b>{value}</b>;`,
		`const Store = () => {
	return { count: 1 };
};`,
	],
	invalid: [
		{
			code: `const Badge = (props) => <span>{props.label}</span>;`,
			output: `const Badge = (props) => {
// ----------------------------------------
// Render
return <span>{props.label}</span>;
};`,
			errors: [{ messageId: "expressionBody" }],
		},
		{
			code: `const Badge = (props) => (
	<span>{props.label}</span>
);`,
			output: `const Badge = (props) => {
// ----------------------------------------
// Render
return <span>{props.label}</span>;
};`,
			errors: [{ messageId: "expressionBody" }],
		},
		{
			code: `export function Badge(props) {
	const label = () => props.label;
	return <span>{label()}</span>;
}`,
			output: `export function Badge(props) {
	const label = () => props.label;
	// ----------------------------------------
// Render
return <span>{label()}</span>;
}`,
			errors: [{ messageId: "missingRender" }],
		},
		{
			code: `const Badge = (props) => {
	// Render
	return <span>{props.label}</span>;
};`,
			output: `const Badge = (props) => {
	// ----------------------------------------
// Render
	return <span>{props.label}</span>;
};`,
			errors: [{ messageId: "missingRender" }],
		},
	],
});
