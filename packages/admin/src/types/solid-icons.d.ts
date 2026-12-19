import type { JSX as WebJSX } from "@solidjs/web";

// oxlint-disable-next-line lucid/comments -- solid-icons reads JSX types from the wrong module
// solid-icons reads JSX types from `solid-js`, so bridge them to `@solidjs/web`.
declare module "solid-js" {
	namespace JSX {
		type Element = WebJSX.Element;
		type SVGElementTags = WebJSX.SVGElementTags;
		type CSSProperties = WebJSX.CSSProperties;
	}
}
