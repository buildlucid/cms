import { contextLimits } from "../../../../libs/agent/context.js";
import runnerTools from "../../../../libs/agent/runner-tools.js";
import { toolFailure, toolResult } from "../tool-outcome.js";
import type { RunnerToolInputHandler } from "./types.js";

/** Describes only tools available in this run. Looking one up grants no access. */
const lookup: RunnerToolInputHandler<typeof runnerTools.lookup> = async (
	context,
	{ input, setup },
) => {
	const tools = [];
	for (const name of new Set(input.names)) {
		const tool = setup.deferred.get(name);
		if (!tool) {
			return toolFailure(context.translate("server:agent.tool.unavailable"));
		}
		tools.push(tool);
	}
	const output = { tools };
	//* A partial batch would cut a schema in half and enable history for the next turn.
	//* A single oversized schema is still readable through normal history pagination.
	if (
		tools.length > 1 &&
		JSON.stringify(output).length > contextLimits.messageChars
	) {
		return toolFailure(context.translate("server:agent.tool.lookup.too.large"));
	}

	return toolResult({
		output,
		summary: runnerTools.lookup.label,
	});
};

export default lookup;
