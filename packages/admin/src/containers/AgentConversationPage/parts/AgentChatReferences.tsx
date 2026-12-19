import type { JSX } from "@solidjs/web";
import type { AgentReference } from "@types";
import { TbOutlineLock, TbOutlineX } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	For,
	Match,
	Show,
	Switch,
} from "solid-js";
import AgentReferenceRow from "@/components/AgentReferenceRow/AgentReferenceRow";
import AgentReferenceThumb from "@/components/AgentReferenceThumb/AgentReferenceThumb";
import ConfirmIconButton from "@/components/ConfirmIconButton/ConfirmIconButton";
import DeployReferenceStatus from "@/components/DeployReferenceStatus/DeployReferenceStatus";
import Skeleton from "@/components/Skeleton/Skeleton";
import Tooltip from "@/components/Tooltip/Tooltip";
import ViewMediaDrawer from "@/components/ViewMediaDrawer/ViewMediaDrawer";
import api from "@/services/api";
import T, { translateAdminCopy } from "@/translations";
import helpers from "@/utils/helpers";

const shownMedia = 8;
const shownRows = 4;

/** Lists a chat's linked media, documents, requests and deploys. */
const AgentChatReferences: Component<{
	conversationId: string;
	agentKey: string;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const references = api.agent.useGetReferences({
		id: () => props.conversationId,
	});
	const definitions = api.agent.useGetDefinitions();
	const collections = api.collections.useGetAll({ queryParams: {} });
	const deleteReference = api.agent.useDeleteReference();
	const [mediaId, setMediaId] = createSignal<number>();
	const [showAll, setShowAll] = createSignal(false);
	let section: HTMLElement | undefined;
	let removed: { id: string; index: number } | undefined;

	// ----------------------------------------
	// Memos
	const items = createMemo(() => references.data?.data ?? []);
	const media = createMemo(() =>
		items().flatMap((reference) =>
			reference.type === "media" ? [reference] : [],
		),
	);
	const visibleMedia = createMemo(() =>
		showAll() ? media() : media().slice(0, shownMedia),
	);
	const rows = createMemo(() =>
		items().flatMap((reference) =>
			reference.type === "media" ? [] : [reference],
		),
	);
	const hidden = createMemo(
		() =>
			Math.max(0, media().length - shownMedia) +
			Math.max(0, rows().length - shownRows),
	);
	const toolLabels = createMemo(
		() =>
			new Map(
				definitions.data?.data.agents
					.find((agent) => agent.key === props.agentKey)
					?.tools.map((tool) => [tool.key, translateAdminCopy(tool.label)]) ??
					[],
			),
	);
	const collectionNames = createMemo(
		() =>
			new Map(
				(collections.data?.data ?? []).map((collection) => [
					collection.key,
					helpers.getLocaleValue({
						value: collection.details.labels.singular,
						fallback: collection.key,
					}) || collection.key,
				]),
			),
	);

	// ----------------------------------------
	// Functions
	//* Wait for the refreshed list before choosing the next reference. Leave focus alone if the user has moved on.
	const restoreFocus = (trigger?: Element | null) => {
		if (!removed) return;
		const { index } = removed;
		removed = undefined;
		if (document.activeElement !== document.body || !section?.isConnected) {
			return;
		}
		if (
			trigger instanceof HTMLElement &&
			trigger.isConnected &&
			!trigger.matches(":disabled")
		) {
			trigger.focus({ preventScroll: true });
			return;
		}
		const remaining = section.querySelectorAll<HTMLElement>(
			"[data-chat-reference] > :is(button,a):first-child",
		);
		const target =
			remaining[Math.min(index, remaining.length - 1)] ??
			section.querySelector("h3");
		target?.focus();
	};

	const sourceLabel = (reference: AgentReference) => {
		if (reference.source.type === "message") {
			return T()("agent.references.source.message");
		}
		const tool =
			toolLabels().get(reference.source.toolKey) ?? reference.source.toolKey;
		return reference.managed
			? T()("agent.references.source.managed", { tool })
			: T()("agent.references.source.tool", { tool });
	};
	const remove = (reference: AgentReference) => {
		const targets = Array.from(
			section?.querySelectorAll("[data-chat-reference]") ?? [],
		);
		const index = targets.findIndex(
			(target) => target.getAttribute("data-chat-reference") === reference.id,
		);
		const trigger = document.activeElement;
		removed = { id: reference.id, index };
		deleteReference.action.mutate(
			{
				conversationId: props.conversationId,
				referenceId: reference.id,
			},
			{
				onError: () => requestAnimationFrame(() => restoreFocus(trigger)),
			},
		);
	};
	const referenceAction = (reference: AgentReference) => {
		if (reference.managed) {
			const label = T()("agent.references.managed", { label: reference.label });
			return (
				<span
					role="img"
					class="flex size-7 items-center justify-center rounded-md border border-border bg-input text-icon pointer-coarse:size-8"
					aria-label={label}
					title={label}
				>
					<TbOutlineLock size={14} aria-hidden="true" />
				</span>
			);
		}

		return (
			<ConfirmIconButton
				variant="danger-outline"
				label={T()("agent.references.unlink", { label: reference.label })}
				confirmLabel={T()("common.remove")}
				disabled={deleteReference.action.isPending}
				onConfirm={() => remove(reference)}
			>
				<TbOutlineX size={14} aria-hidden="true" />
			</ConfirmIconButton>
		);
	};
	const rowDetails = (
		reference: Exclude<AgentReference, { type: "media" }>,
	): JSX.Element => {
		switch (reference.type) {
			case "deploy":
				return (
					<DeployReferenceStatus deployKey={reference.deployKey} part="runs" />
				);
			case "request":
				return [T()("common.request"), sourceLabel(reference)].join(" · ");
			case "document":
				return [
					collectionNames().get(reference.collectionKey) ??
						reference.collectionKey,
					reference.versionId === undefined
						? undefined
						: T()("agent.references.pinned"),
					sourceLabel(reference),
				]
					.filter(Boolean)
					.join(" · ");
		}
	};

	// ----------------------------------------
	// Effects
	createEffect(items, (current) => {
		const id = removed?.id;
		if (id && !current.some((item) => item.id === id)) restoreFocus();
	});

	// ----------------------------------------
	// Render
	return (
		<section
			ref={section}
			aria-labelledby="agent-chat-references-title"
			class="flex flex-col gap-2 border-t border-border pt-4"
		>
			<h3
				tabindex="-1"
				id="agent-chat-references-title"
				class="flex items-baseline justify-between rounded-sm text-xs text-muted focus-ring"
			>
				{T()("agent.references.title")}
				<Show when={items().length}>
					<span class="tabular-nums">{items().length}</span>
				</Show>
			</h3>
			<Switch>
				<Match when={references.isError}>
					<p class="text-xs text-muted">
						{T()("agent.chat.details.unavailable")}
					</p>
				</Match>
				<Match when={references.isPending}>
					<Skeleton>
						<span class="skeleton block h-16 w-full" />
					</Skeleton>
				</Match>
				<Match when={items().length === 0}>
					<p class="text-xs text-muted">{T()("agent.references.none")}</p>
				</Match>
				<Match when={true}>
					<Show when={media().length}>
						<ul
							class="grid grid-cols-4 gap-1.5 pointer-coarse:grid-cols-3"
							aria-label={T()("agent.references.media")}
						>
							<For each={visibleMedia()}>
								{(reference) => (
									<li
										data-chat-reference={reference.id}
										class="group/actions relative"
									>
										<Tooltip
											type="button"
											class="block aspect-square w-full overflow-hidden rounded-md border border-border transition-opacity hover:opacity-80 focus-ring"
											content={`${reference.label} · ${sourceLabel(reference)}`}
											onClick={() => setMediaId(reference.mediaId)}
										>
											<AgentReferenceThumb reference={reference} />
											<span class="sr-only">{reference.label}</span>
										</Tooltip>
										<div class="reveal-actions absolute end-1 top-1">
											{referenceAction(reference)}
										</div>
									</li>
								)}
							</For>
						</ul>
					</Show>
					<Show when={rows().length}>
						<ul
							class="flex flex-col gap-0.5"
							aria-label={T()("agent.references.documents")}
						>
							<For each={showAll() ? rows() : rows().slice(0, shownRows)}>
								{(reference) => (
									<AgentReferenceRow
										reference={reference}
										details={rowDetails(reference)}
										class="-mx-1.5 pe-10"
										end={
											<div class="reveal-actions absolute end-0 top-1/2 -translate-y-1/2">
												{referenceAction(reference)}
											</div>
										}
									/>
								)}
							</For>
						</ul>
					</Show>
					<Show when={hidden() > 0}>
						<button
							type="button"
							class="self-start rounded-sm min-h-7 text-xs font-medium text-body hover:text-title focus-ring"
							aria-expanded={showAll() ? "true" : "false"}
							onClick={() => setShowAll((value) => !value)}
						>
							{showAll()
								? T()("common.show_less")
								: T()("agent.tool.group.show", { count: hidden() })}
						</button>
					</Show>
				</Match>
			</Switch>
			<Show when={mediaId() !== undefined}>
				<ViewMediaDrawer
					id={mediaId}
					state={{
						open: true,
						setOpen: (open) => {
							if (!open) setMediaId(undefined);
						},
						parentFolderId: () => undefined,
					}}
				/>
			</Show>
		</section>
	);
};

export default AgentChatReferences;
