import { expect, test } from "vitest";
import z from "zod";
import getModelTools from "./model-tools.js";
import runnerTools from "./runner-tools.js";

const tool = (key: string) => ({ key, description: key, input: z.object({}) });

test("fits discovery below the preferred tool count without losing controls or access to reads", () => {
	const tools = [
		runnerTools.ask,
		tool("lucid_collections_list"),
		tool("lucid_documents_get"),
		tool("lucid_subagents_wait"),
		tool("search"),
		tool("update"),
	];
	const { definitions, deferred } = getModelTools(tools, {
		mode: "chat",
		toolLimit: 5,
	});
	expect(definitions.map((tool) => tool.name)).toEqual([
		"lucid_user_ask",
		"lucid_collections_list",
		"lucid_subagents_wait",
		"lucid_tools_lookup",
		"lucid_tools_execute",
	]);
	expect([...deferred.keys()]).toEqual([
		"lucid_documents_get",
		"search",
		"update",
	]);
	expect(
		definitions.find((tool) => tool.name === "lucid_tools_lookup")?.inputSchema,
	).toMatchObject({
		properties: { names: { items: { enum: [...deferred.keys()] } } },
	});
});

test("keeps a large schema direct when the two discovery tools would exceed the limit", () => {
	const large = {
		...tool("import_data"),
		input: z.object({ data: z.string().describe("x".repeat(25000)) }),
	};
	const tools = [runnerTools.ask, large];
	expect(getModelTools(tools, { mode: "chat" }).deferred.has(large.key)).toBe(
		true,
	);
	const { definitions, deferred } = getModelTools(tools, {
		mode: "chat",
		toolLimit: 2,
	});
	expect(definitions.map((tool) => tool.name)).toEqual([
		"lucid_user_ask",
		large.key,
	]);
	expect(deferred.size).toBe(0);
});
