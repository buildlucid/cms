import { defineUiVite } from "@lucidcms/site/ui";
import reactPlugin from "@vitejs/plugin-react";

const PACKAGES = ["react", "react-dom"];

/** plugin-react, with Fast Refresh in development, and one copy of React for every component. */
export default defineUiVite((files) => [
	reactPlugin({
		include: files.include ?? /\.[jt]sx$/,
		exclude: files.exclude,
	}),
	{
		name: "lucid:react",
		config: () => ({
			resolve: { dedupe: PACKAGES },
			optimizeDeps: { include: ["react-dom/client"] },
		}),
	},
]);
