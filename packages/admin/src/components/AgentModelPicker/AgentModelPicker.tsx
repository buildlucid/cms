import type { AiModelSelection } from "@types";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	Show,
} from "solid-js";
import ModelPicker from "@/components/ModelPicker/ModelPicker";
import SliderTrack from "@/components/Slider/SliderTrack";
import useGetAgentModels from "@/services/api/agent/useGetModels";
import T from "@/translations";
import { resolveModelSelection, selectModel } from "@/utils/agent-models";

/** Chooses the model and reasoning effort for a chat's next reply, from the composer toolbar. */
const AgentModelPicker: Component<{
	agentKey: string;
	routineId?: string;
	/** Null follows the routine or agent default. */
	value: AiModelSelection | null;
	/** A returned promise that rejects puts the trigger back to the saved choice. */
	onChange: (selection: AiModelSelection) => unknown;
	disabled?: boolean;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const query = useGetAgentModels({
		agentKey: () => props.agentKey,
		routineId: () => props.routineId,
	});

	const [open, setOpen] = createSignal(false);
	//* choices made while open are kept here and saved on close, so the chat's model changes once
	const [draft, setDraft] = createSignal<AiModelSelection>();
	//* shown on the trigger until the saved value arrives, so it does not flick back while saving
	const [committed, setCommitted] = createSignal<AiModelSelection>();

	// ----------------------------------------
	// Memos
	const catalog = createMemo(() =>
		query.isSuccess ? query.data.data : undefined,
	);
	const saved = createMemo(() =>
		resolveModelSelection(
			catalog(),
			committed() ?? props.value ?? catalog()?.default,
		),
	);
	const shown = createMemo(() => {
		const current = draft();
		return current ? resolveModelSelection(catalog(), current) : saved();
	});
	//* only the first load, so background refreshes do not show a spinner
	const loading = createMemo(() => query.isFetching && !query.isSuccess);
	const efforts = createMemo(() => shown().model?.reasoningEfforts ?? []);
	const effortIndex = createMemo(() => {
		const current = shown().effort;
		return current ? Math.max(efforts().indexOf(current), 0) : 0;
	});

	const effortLabel = () =>
		T()(`agent.models.effort.${efforts()[effortIndex()]}`);

	// ----------------------------------------
	// Functions
	const commit = () => {
		const next = draft();
		setDraft(undefined);
		if (!next) return;
		const current = saved();
		if (
			next.modelId !== current.model?.id ||
			next.reasoningEffort !== current.effort
		) {
			setCommitted(next);
			void Promise.resolve(props.onChange(next)).catch(() =>
				setCommitted(undefined),
			);
		}
	};

	// ----------------------------------------
	// Effects
	createEffect(
		() => props.value,
		() => {
			setCommitted(undefined);
		},
		{ defer: true },
	);

	// ----------------------------------------
	// Render
	return (
		<ModelPicker
			name="agent-model"
			models={catalog()?.models}
			value={shown().model?.id}
			triggerValue={saved().model?.id}
			onSelect={(modelId) => {
				const option = catalog()?.models.find((model) => model.id === modelId);
				if (option) setDraft(selectModel(option, shown().effort));
			}}
			open={open()}
			onOpenChange={(next) => {
				setOpen(next);
				if (!next) commit();
			}}
			loading={loading()}
			error={query.isError}
			onRetry={() => void query.refetch()}
			disabled={props.disabled || query.isPending}
			triggerEnd={
				saved().effort
					? T()(`agent.models.effort.${saved().effort}`)
					: undefined
			}
			notice={
				<Show when={props.value && !saved().model}>
					<p class="px-2 pt-1 pb-1.5 text-xs text-warning">
						{T()("agent.models.removed")}
					</p>
				</Show>
			}
			footer={
				<Show when={efforts().length ? shown().model : undefined}>
					{(current) => (
						<div class="shrink-0 border-t border-border px-3.5 pt-2.5 pb-3.5">
							<div class="flex items-center justify-between gap-2 text-ui">
								<span class="text-body">{T()("agent.models.effort")}</span>
								<span class="font-medium text-title">{effortLabel()}</span>
							</div>
							<SliderTrack
								label={T()("agent.models.effort")}
								valueText={effortLabel()}
								value={[effortIndex()]}
								min={0}
								max={Math.max(efforts().length - 1, 1)}
								step={1}
								disabled={efforts().length < 2}
								onChange={([index]) => {
									const next = efforts()[index ?? 0];
									if (next && next !== shown().effort) {
										setDraft({
											modelId: current().id,
											reasoningEffort: next,
										});
									}
								}}
							/>
						</div>
					)}
				</Show>
			}
		/>
	);
};

export default AgentModelPicker;
