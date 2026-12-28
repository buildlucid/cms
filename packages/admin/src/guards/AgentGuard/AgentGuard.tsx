import type { Component } from "solid-js";
import ConditionGuard from "@/guards/ConditionGuard/ConditionGuard";
import { getAgentAccess } from "@/utils/agent-access";

/**
 * Requires agent access, accepting global routine oversight when `routines` is enabled.
 * @remarks `chat` requires chat access to at least one agent.
 * Use `history` for pages that remain accessible when AI is unavailable.
 */
const agentGuard =
	(
		Page: Component,
		options?: { history?: boolean; routines?: boolean; chat?: boolean },
	) =>
	() => (
		<ConditionGuard
			condition={() => {
				const access = getAgentAccess(
					options?.history ? "history" : "available",
				);
				if (options?.chat) return access.chat.length > 0;
				if (options?.routines && access.manageAllRoutines) return true;
				return access.all.length > 0;
			}}
			redirect="/admin"
		>
			<Page />
		</ConditionGuard>
	);

export default agentGuard;
