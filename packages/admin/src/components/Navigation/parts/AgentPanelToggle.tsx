import {
	createFormatForAria,
	createFormatForDisplay,
} from "@tanstack/solid-hotkeys";
import classNames from "classnames";
import { TbOutlineSparkles } from "solid-icons/tb";
import { type Component, createMemo, createUniqueId, Show } from "solid-js";
import { useAgentSession } from "@/hooks/useAgentSession/useAgentSession";
import T from "@/translations";
import { shortcuts } from "@/utils/shortcuts";
import { NavigationHint } from "./NavigationHint";

/** Toggles chat and shows when a background conversation needs attention. */
export const AgentPanelToggle: Component<{
	compact?: boolean;
	onNavigate?: () => void;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const session = useAgentSession();
	const description = createUniqueId();
	const formatForAria = createFormatForAria();
	const formatForDisplay = createFormatForDisplay();

	// ----------------------------------------
	// Memos
	const open = createMemo(
		() => session.panel.available() && session.panel.open(),
	);
	const label = createMemo(() => {
		if (!session.panel.available()) return T()("agent.panel.here");
		return T()(open() ? "agent.panel.close" : "agent.panel.open");
	});

	// ----------------------------------------
	// Render
	return (
		<Show when={session.panel.allowed()}>
			<li>
				<NavigationHint label={props.compact ? label() : undefined}>
					<button
						type="button"
						class="group navigation-item disabled:cursor-not-allowed disabled:text-muted"
						disabled={!session.panel.available()}
						aria-pressed={open() ? "true" : "false"}
						aria-label={props.compact ? T()("navigation.agent.ask") : undefined}
						aria-describedby={description}
						aria-keyshortcuts={formatForAria(shortcuts.toggleAgentPanel.hotkey)}
						onClick={() => {
							props.onNavigate?.();
							session.panel.setOpen(!open());
						}}
					>
						<span class="relative shrink-0 text-muted transition-colors group-aria-pressed:text-primary">
							<TbOutlineSparkles
								class={props.compact ? "size-4" : "size-3.5"}
							/>
							<Show
								when={
									!open() &&
									session.panel.available() &&
									(session.chat.waiting() || session.chat.working())
								}
							>
								<span
									class={classNames(
										"absolute -top-1 -inset-e-1 size-1.5 rounded-full ring-2 ring-sidebar",
										session.chat.waiting()
											? "bg-warning"
											: "bg-primary motion-safe:animate-pulse",
									)}
								/>
							</Show>
						</span>
						<Show when={!props.compact}>
							<span class="truncate">{T()("navigation.agent.ask")}</span>
							<kbd
								aria-hidden="true"
								class="ms-auto hidden shrink-0 font-body text-2xs text-muted md:block"
							>
								{formatForDisplay(shortcuts.toggleAgentPanel.hotkey)}
							</kbd>
						</Show>
					</button>
				</NavigationHint>
				<span id={description} hidden>
					{label()}
				</span>
			</li>
		</Show>
	);
};
