import classnames from "classnames";
import {
	TbOutlineArrowRight,
	TbOutlineArrowUp,
	TbOutlinePencil,
} from "solid-icons/tb";
import {
	type Component,
	createMemo,
	createSignal,
	createUniqueId,
	For,
	flush,
	onSettled,
} from "solid-js";
import AgentInteractionBar from "@/components/AgentInteractionBar/AgentInteractionBar";
import AgentMarkdown from "@/components/AgentMarkdown/AgentMarkdown";
import Button from "@/components/Button/Button";
import T from "@/translations";

export interface AgentQuestionPanelProps {
	question: {
		question: string;
		options?: string[];
	};
	onAnswer: (answer: string) => Promise<boolean>;
	onSubmit: (text: string) => Promise<boolean>;
	onStop?: () => void;
	class?: string;
}

/**
 * Takes the chat box's place while the agent waits on the user. It shows the
 * question and its choices, and anything else can be typed beneath them.
 */
const AgentQuestionPanel: Component<AgentQuestionPanelProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const id = createUniqueId();
	const [text, setText] = createSignal("");
	const [active, setActive] = createSignal(0);
	const [submitting, setSubmitting] = createSignal(false);
	let input: HTMLTextAreaElement | undefined;

	// ----------------------------------------
	// Memos
	const choices = createMemo(() =>
		(props.question.options ?? []).map((value) => ({ value, label: value })),
	);
	const blank = createMemo(() => text().trim().length === 0);
	const placeholder = createMemo(() => {
		return choices().length
			? T()("agent.question.other")
			: T()("agent.composer.placeholder.answer");
	});

	// ----------------------------------------
	// Functions
	const resize = () => {
		if (!input) return;
		input.style.height = "auto";
		input.style.height = `${input.scrollHeight}px`;
	};
	const run = async (send: () => Promise<boolean>) => {
		if (submitting()) return;
		setSubmitting(true);
		try {
			return await send();
		} finally {
			setSubmitting(false);
		}
	};
	const choose = (index: number) => {
		const choice = choices()[index];
		if (choice) void run(() => props.onAnswer(choice.value));
	};
	const submit = async () => {
		const value = text().trim();
		if (!value) return;
		setText("");
		flush();
		resize();
		const accepted = await run(() => props.onSubmit(value));
		if (accepted === false && blank()) {
			setText(value);
			flush();
			resize();
		}
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.isComposing) return;
		const count = choices().length;
		if (blank() && count && event.key === "ArrowDown") {
			event.preventDefault();
			setActive((index) => (index + 1) % count);
		} else if (blank() && count && event.key === "ArrowUp") {
			event.preventDefault();
			setActive((index) => (index - 1 + count) % count);
		} else if (event.key === "Enter" && !event.shiftKey) {
			event.preventDefault();
			if (blank()) choose(active());
			else void submit();
		}
	};

	// ----------------------------------------
	// Effects
	onSettled(() => {
		input?.focus();
	});

	// ----------------------------------------
	// Render
	return (
		<section
			aria-labelledby={`${id}-question`}
			aria-busy={submitting() ? "true" : undefined}
			class={classnames(
				"overflow-hidden rounded-2xl border border-primary-low-border bg-card shadow-raised transition-colors focus-field",
				props.class,
			)}
		>
			<AgentInteractionBar
				id={`${id}-question`}
				title={
					<AgentMarkdown
						text={props.question.question}
						class="text-sm leading-6 text-subtitle"
					/>
				}
				onStop={props.onStop}
			/>

			<div class="px-2 pt-2 pb-2">
				<ul
					class="flex flex-col gap-0.5"
					aria-label={T()("agent.question.choices")}
				>
					<For each={choices()}>
						{(choice, index) => (
							<li>
								<button
									type="button"
									disabled={submitting()}
									class={classnames(
										"flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-start transition-colors focus-ring disabled:opacity-50",
										{ "bg-card-hover": active() === index() },
									)}
									aria-current={active() === index() ? "true" : undefined}
									onPointerEnter={() => setActive(index())}
									onFocus={() => setActive(index())}
									onClick={() => choose(index())}
								>
									<span class="flex size-7 shrink-0 items-center justify-center rounded-full bg-input text-xs text-muted tabular-nums">
										{index() + 1}
									</span>
									<span class="min-w-0 grow wrap-break-words text-sm text-title">
										{choice.label}
									</span>
									<TbOutlineArrowRight
										size={12}
										class={classnames("me-1 shrink-0 text-icon", {
											invisible: active() !== index(),
										})}
									/>
								</button>
							</li>
						)}
					</For>
				</ul>

				<form
					class={classnames("flex items-end gap-3 px-2 py-1.5", {
						"mt-1": choices().length,
					})}
					onSubmit={(event) => {
						event.preventDefault();
						void submit();
					}}
				>
					<span
						aria-hidden="true"
						class="flex size-7 shrink-0 items-center justify-center rounded-full border border-border text-icon pointer-coarse:size-8"
					>
						<TbOutlinePencil size={10} />
					</span>
					<textarea
						ref={input}
						rows={1}
						value={text()}
						disabled={submitting()}
						aria-label={placeholder()}
						placeholder={placeholder()}
						class="max-h-40 min-h-7 min-w-0 flex-1 pointer-coarse:min-h-8 resize-none bg-transparent py-1 text-sm leading-5 text-title outline-hidden placeholder:text-muted"
						onInput={(event) => {
							setText(event.currentTarget.value);
							resize();
						}}
						onKeyDown={onKeyDown}
					/>
					<Button
						type="submit"
						shape="circle"
						size="xs"
						disabled={blank() || submitting()}
						aria-label={T()("agent.composer.send")}
					>
						<TbOutlineArrowUp size={12} />
					</Button>
				</form>
			</div>
		</section>
	);
};

export default AgentQuestionPanel;
