import {
	getAvailableTools,
	getCapabilityProviders,
} from "../../../libs/agent/capabilities.js";
import buildInstructions from "../../../libs/agent/instructions/index.js";
import type { MemoryContext } from "../../../libs/agent/instructions/memories.js";
import { hiddenInteractionKeys } from "../../../libs/agent/interactions.js";
import getModelTools from "../../../libs/agent/model-tools.js";
import { getRunnerTools } from "../../../libs/agent/runner-tools.js";
import type { AgentDefinition, RunMode } from "../../../libs/agent/types.js";
import { getExternalCapability } from "../../../libs/permission/capabilities.js";
import { Permissions } from "../../../libs/permission/definitions.js";
import hasPermission from "../../../libs/permission/has-permission.js";
import type { AgentToolAuthority } from "../../../libs/tools/types.js";
import type { AgentScreen, AiAccessFeature } from "../../../types/response.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import { deleteMemoryToolKey } from "../tools/memory-delete/constants.js";
import { saveMemoryToolKey } from "../tools/memory-save/constants.js";
import getMemoryScopes from "./get-memory-scopes.js";

const memoryToolKeys: ReadonlySet<string> = new Set([
	saveMemoryToolKey,
	deleteMemoryToolKey,
]);

/**
 * Resolves accessible tools, skills and instructions before each model turn.
 * @remarks System and sub-agent runs omit tools with required interactions and controls that ask a person, and sub-agents get no screen.
 */
const resolveRunSetup = (
	context: Pick<ServiceContext, "config" | "translate">,
	props: {
		agent: AgentDefinition;
		authority: AgentToolAuthority;
		/** Organization AI permissions used to filter available tools. */
		aiAccess: readonly AiAccessFeature[];
		mode: RunMode;
		hasHistory: boolean;
		toolLimit?: number;
		/** The admin screen the person's latest message came from. */
		screen?: AgentScreen;
		/** Memories the run follows, when the agent reads them. */
		memories?: Omit<MemoryContext, "save">;
	},
) => {
	const { agent, authority } = props;
	//* sub-agents work for another agent, so they never get a screen and never ask the person
	const subagent = props.mode === "subagent";
	const screen =
		props.screen && !subagent
			? { type: props.screen.type, builder: agent.features.builder }
			: undefined;
	const attended = authority.principal.type === "user" && !subagent;
	const memoryScopes = getMemoryScopes(
		context.config,
		hasPermission(authority, Permissions.AiManageSharedMemories),
	);
	const tools = getAvailableTools(agent, authority, {
		config: context.config,
		aiAccess: props.aiAccess,
		screen: screen?.type,
		mode: props.mode,
	})
		.filter(
			(tool) =>
				attended ||
				!tool.interaction ||
				tool.interaction.skippable ||
				hiddenInteractionKeys.has(tool.interaction.key),
		)
		//* Hide memory tools when the user has no enabled, writable scope.
		.filter((tool) => memoryScopes.length > 0 || !memoryToolKeys.has(tool.key));

	const skills = agent.skills.filter((skill) =>
		skill.scopes.every((scope) => {
			const capability = getExternalCapability(context.config, scope, "user");
			return (
				capability &&
				(capability.userPermission === null ||
					hasPermission(authority, capability.userPermission))
			);
		}),
	);

	const runnerTools = getRunnerTools({
		mode: props.mode,
		attended,
		hasSkills: skills.length > 0,
		hasHistory: props.hasHistory,
	});
	//* Runner controls first, then task tools in their configured order. Keep this stable between turns.
	const orderedTools = [...runnerTools, ...tools];
	const { definitions, deferred } = getModelTools(orderedTools, {
		mode: props.mode,
		screen: screen?.builder.read ? screen.type : undefined,
		toolLimit: props.toolLimit,
	});

	return {
		tools,
		skills,
		presentation: new Map(
			orderedTools.map((tool) => [
				tool.key,
				{
					label: tool.label,
					describe: (input: Record<string, unknown>) =>
						"describe" in tool ? tool.describe(input) : tool.label,
					//* runner tools show widgets instead of versioned outputs
					outputVersion:
						"outputVersion" in tool ? tool.outputVersion : undefined,
				},
			]),
		),
		definitions,
		deferred,
		instructions: buildInstructions({
			discovery: deferred.size > 0,
			//* the prompt stays the same for everyone, so the label uses the default language
			agent: {
				label: context.translate.forLocale(
					context.config.translations.defaultLocale,
				)(agent.label),
				instructions: agent.instructions,
			},
			siteContext: context.config.ai.context,
			localization: context.config.localization,
			mode: props.mode,
			attended,
			skills,
			capabilities: getCapabilityProviders({ tools }),
			hasHistory: props.hasHistory,
			screen,
			memory: props.memories && {
				...props.memories,
				save: tools.some((tool) => tool.key === saveMemoryToolKey)
					? { scopes: memoryScopes }
					: undefined,
			},
		}),
	};
};

export type RunSetup = ReturnType<typeof resolveRunSetup>;

export default resolveRunSetup;
