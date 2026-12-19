import { defineUiIntegration, type UiFilter } from "@lucidcms/site/ui";

/** Renders Solid components through the site's `ui` option; set `include` alongside another JSX library, such as React. */
export const solid = (filter: UiFilter = {}) =>
	defineUiIntegration({
		key: "solid",
		extensions: [".jsx", ".tsx"],
		...filter,
		vite: "@lucidcms/site-solid/vite",
		props: "Parameters<typeof import($file).default>[0]",
		server: "@lucidcms/site-solid/server",
		client: "@lucidcms/site-solid/client",
	});
