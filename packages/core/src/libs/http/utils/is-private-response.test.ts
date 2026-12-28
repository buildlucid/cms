import { expect, test } from "vitest";
import isPrivateResponse from "./is-private-response.js";

test.each([
	["a cookie", { "Set-Cookie": "theme=dark" }, true],
	["Cache-Control: private", { "Cache-Control": "private, max-age=60" }, true],
	["a CDN's no-store", { "Example-CDN-Cache-Control": "no-store" }, true],
	["a public policy", { "Cache-Control": "public, s-maxage=60" }, false],
	["no policy", {}, false],
])("reads %s", (_name, headers, expected) => {
	expect(isPrivateResponse(new Headers(headers))).toBe(expected);
});
