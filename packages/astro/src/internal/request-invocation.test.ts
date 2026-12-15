import type { LucidInvocation } from "@lucidcms/core/types";
import { expect, test, vi } from "vitest";
import {
	destroyRequestInvocation,
	finishRequestInvocation,
	getRequestToolkit,
} from "./request-invocation.js";

const createHost = () => {
	const getToolkit = vi.fn<LucidInvocation["getToolkit"]>();
	const destroy = vi.fn<LucidInvocation["destroy"]>();
	const createInvocation = vi.fn(async (): Promise<LucidInvocation> => ({
		getToolkit,
		destroy,
		handle: vi.fn(),
		getServiceContext: vi.fn(),
	}));
	return { createInvocation, getToolkit, destroy };
};

test("components share a toolkit until Astro rewrites the request, then finish one invocation", async () => {
	const host = createHost();
	const context = { locals: {}, request: new Request("https://example.com") };
	await Promise.all([
		getRequestToolkit(context, host),
		getRequestToolkit(context, host),
	]);
	await getRequestToolkit(context, host);
	expect(host.getToolkit).toHaveBeenCalledOnce();

	const request = new Request("https://example.com/rewritten");
	await getRequestToolkit({ ...context, request }, host);
	expect(host.getToolkit).toHaveBeenNthCalledWith(2, request);
	expect(host.createInvocation).toHaveBeenCalledOnce();

	await finishRequestInvocation(context.locals);
	expect(host.destroy).toHaveBeenCalledOnce();
	await expect(getRequestToolkit(context, host)).rejects.toThrow(
		"response has finished",
	);
});

test("failed starts and toolkit creation can be retried before Astro renders an error page", async () => {
	const host = createHost();
	const context = { locals: {}, request: new Request("https://example.com") };
	host.createInvocation.mockRejectedValueOnce(new Error("startup"));
	host.getToolkit.mockRejectedValueOnce(new Error("toolkit"));
	await expect(getRequestToolkit(context, host)).rejects.toThrow("startup");
	await expect(getRequestToolkit(context, host)).rejects.toThrow("toolkit");
	await getRequestToolkit(context, host);
	expect(host.createInvocation).toHaveBeenCalledTimes(2);
	expect(host.getToolkit).toHaveBeenCalledTimes(2);

	await destroyRequestInvocation(context.locals);
	await getRequestToolkit(context, host);
	expect(host.createInvocation).toHaveBeenCalledTimes(3);
	await finishRequestInvocation(context.locals);
	expect(host.destroy).toHaveBeenCalledTimes(2);
});
