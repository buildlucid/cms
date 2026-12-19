import type { JSX as WebJSX } from "@solidjs/web";

declare module "solid-js" {
	namespace JSX {
		type Element = WebJSX.Element;
		type SVGElementTags = WebJSX.SVGElementTags;
		type CSSProperties = WebJSX.CSSProperties;
	}
}
