/* @refresh reload */
import "./index.css";
import "virtual:lucid-admin-assets";
import { render } from "@solidjs/web";
import "@/store/themeStore/themeStore";
import App from "./App";

const root = document.getElementById("root");

if (import.meta.env.DEV && !(root instanceof HTMLElement)) {
	throw new Error(
		'Root element not found. The admin\'s HTML document must include an element with the id "root".',
	);
}

if (root !== null) render(() => <App />, root);
