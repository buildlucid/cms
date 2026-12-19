import { builderFocusToolKey } from "../../services/agent/tools/builder-focus/constants.js";
import { builderReadToolKey } from "../../services/agent/tools/builder-read/constants.js";
import { builderUpdateToolKey } from "../../services/agent/tools/builder-update/constants.js";
import { subagentWaitToolKey } from "../../services/agent/tools/subagent-wait/constants.js";
import toJsonSchema from "../standard-schema/to-json-schema.js";
import allowOptionalNulls from "../tools/allow-optional-nulls.js";
import type {
	AgentToolDefinition,
	AgentToolDescriptionProps,
	ToolSchema,
} from "../tools/types.js";
import { estimateTokens } from "./context.js";
import runnerTools, {
	executeToolInput,
	executeToolName,
	lookupInput,
	runnerToolKeys,
} from "./runner-tools.js";
import type { ModelToolDefinition } from "./types.js";

//* definitions are immutable, so each input schema only needs converting once
const inputSchemas = new WeakMap<
	ToolSchema,
	{
		schema: ModelToolDefinition["inputSchema"];
		tokens: number;
	}
>();
const toInputSchema = (input: ToolSchema) => {
	const existing = inputSchemas.get(input);
	if (existing) return existing;

	const schema = allowOptionalNulls(toJsonSchema(input, "input"));
	const entry = { schema, tokens: estimateTokens(schema) };
	inputSchemas.set(input, entry);
	return entry;
};

//* The runner may add a wait to the model's reply when sub-agents are still working.
const required = new Set([...runnerToolKeys, subagentWaitToolKey]);

//* Keep common reads, the media picker and open-document operations a single call away where possible.
const preferred = new Set([
	"lucid_collections_list",
	"lucid_collections_describe",
	"lucid_documents_find",
	"lucid_documents_get",
	"lucid_media_select",
	builderReadToolKey,
	builderFocusToolKey,
	builderUpdateToolKey,
]);

/** Avoid a discovery round trip for agents with a small catalog. */
const discoveryThreshold = 6000;

/** Lookup results enter the conversation as tool results, keeping the model's tool list stable. */
const getModelTools = (
	tools: readonly Pick<AgentToolDefinition, "key" | "description" | "input">[],
	props: AgentToolDescriptionProps & { toolLimit?: number },
) => {
	const definitions: ModelToolDefinition[] = [];
	const deferred = new Map<string, ModelToolDefinition>();
	let deferredTokens = 0;
	let requiredCount = 0;
	for (const tool of tools) {
		if (tool.key === runnerTools.lookup.key) continue;

		const input = toInputSchema(tool.input);
		const definition = {
			name: tool.key,
			description:
				typeof tool.description === "function"
					? tool.description({ mode: props.mode, screen: props.screen })
					: tool.description,
			inputSchema: input.schema,
		};
		definitions.push(definition);
		if (required.has(tool.key)) {
			requiredCount++;
		} else if (
			!preferred.has(tool.key) &&
			deferredTokens <= discoveryThreshold
		) {
			deferredTokens += input.tokens + estimateTokens(definition.description);
		}
	}

	//* Reserve lookup and execute before choosing which task tools fit. If even those
	//* cannot fit, keep the original list for the runner's normal limit check.
	const limit = props.toolLimit ?? Infinity;
	let slots = limit - requiredCount - 2;
	if (
		slots < 0 ||
		(definitions.length <= limit && deferredTokens <= discoveryThreshold)
	) {
		return { definitions, deferred };
	}

	const direct = definitions.filter((tool) => {
		if (required.has(tool.name)) return true;
		if (slots > 0 && preferred.has(tool.name)) {
			slots--;
			return true;
		}
		deferred.set(tool.name, tool);
		return false;
	});
	direct.push(
		{
			name: runnerTools.lookup.key,
			description: runnerTools.lookup.description,
			inputSchema: toJsonSchema(lookupInput([...deferred.keys()]), "input"),
		},
		{
			name: executeToolName,
			description:
				"Call one tool listed in lucid_tools_lookup. Supply its exact name and an input object matching its schema. Make separate calls for independent operations.",
			inputSchema: toInputSchema(executeToolInput).schema,
		},
	);
	return { definitions: direct, deferred };
};

export default getModelTools;
