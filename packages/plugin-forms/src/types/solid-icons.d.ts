import type { JSX as WebJSX } from "@solidjs/web";

// oxlint-disable-next-line lucid/comments -- solid-icons reads JSX types from solid-js, not @solidjs/web
// Bridges the JSX types solid-icons reads from `solid-js` to `@solidjs/web`.
declare module "solid-js" {
	namespace JSX {
		type Element = WebJSX.Element;
		type SVGElementTags = WebJSX.SVGElementTags;
		type CSSProperties = WebJSX.CSSProperties;
	}
}
