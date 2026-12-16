import type { JSX } from "@solidjs/web";
import classnames from "classnames";
import { children, type Component, createEffect, Show } from "solid-js";
import Button from "@/components/Button/Button";
import Modal from "@/components/Modal/Modal";
import T from "@/translations";

/** Keeps the brief beside its results, stacking them in one scroll area on a phone. */
const AiGenerationDialog: Component<{
	open: boolean;
	onOpenChange: (_open: boolean) => void;
	stacked?: boolean;
	title: string;
	form: JSX.Element;
	history: JSX.Element;
	/** Only shown on wider screens while there are no results to review. */
	empty?: JSX.Element;
	selectedId?: string;
	/** Reveal a newly requested generation without interrupting edits when it finishes. */
	revealPending?: boolean;
	error?: string;
	action: JSX.Element;
	children: JSX.Element;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const empty = children(() => props.empty);
	let results: HTMLDivElement | undefined;

	// ----------------------------------------
	// Effects
	createEffect(
		() => props.open && props.selectedId,
		(id) => {
			if (!id) return;
			const reveal = props.revealPending;
			const frame = requestAnimationFrame(() => {
				if (!results?.isConnected) return;
				results.scrollTop = 0;
				if (!reveal) return;
				results.focus({ preventScroll: true });
				results.scrollIntoView({
					block: "nearest",
					inline: "nearest",
					behavior: "instant",
				});
			});
			return () => cancelAnimationFrame(frame);
		},
	);

	// ----------------------------------------
	// Render
	return (
		<Modal.Root
			open={props.open}
			onOpenChange={props.onOpenChange}
			size="lg"
			stacked={props.stacked}
		>
			<Modal.Header>
				<Modal.Title>{props.title}</Modal.Title>
			</Modal.Header>
			<div class="grid min-w-0 border-t border-line md:grid-cols-[minmax(21rem,40%)_minmax(0,1fr)]">
				<div class="min-w-0 bg-card p-4 md:border-e md:border-line lg:p-6">
					{props.form}
				</div>
				<div
					class={classnames(
						"dotted-background @container/preview min-w-0 border-line md:min-h-100",
						empty()
							? "hidden md:flex md:items-center md:justify-center"
							: "border-t md:border-t-0",
					)}
				>
					<Show when={!empty()} fallback={empty()}>
						<div class="relative flex min-w-0 flex-col gap-4 p-4 md:absolute md:inset-0 lg:p-6 @xl/preview:grid @xl/preview:grid-cols-[9rem_minmax(0,1fr)]">
							{props.history}
							<div
								ref={results}
								role={props.revealPending !== undefined ? "group" : "region"}
								aria-label={T()("common.preview")}
								tabindex={props.revealPending !== undefined ? 0 : undefined}
								class="relative min-h-0 min-w-0 rounded-md focus-ring md:overflow-y-auto"
							>
								{props.children}
							</div>
						</div>
					</Show>
				</div>
			</div>
			<Modal.Footer error={props.error}>
				<Modal.Actions>
					<Button variant="outline" onClick={() => props.onOpenChange(false)}>
						{T()("common.cancel")}
					</Button>
					{props.action}
				</Modal.Actions>
			</Modal.Footer>
		</Modal.Root>
	);
};

export default AiGenerationDialog;
