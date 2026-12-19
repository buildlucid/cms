import type { Media } from "@types";
import { TbOutlineChevronLeft, TbOutlineChevronRight } from "solid-icons/tb";
import { type Component, createMemo, Match, Show, Switch } from "solid-js";
import Button from "@/components/Button/Button";
import Modal from "@/components/Modal/Modal";
import VideoPlayer from "@/components/VideoPlayer/VideoPlayer";
import T from "@/translations";
import { mediaAlt, mediaLabel } from "../helpers";

/** Previews a gallery image or video with arrow-key navigation. */
const AgentPreviewLightbox: Component<{
	items: Media[];
	activeId: number | undefined;
	onActiveChange: (id: number | undefined) => void;
}> = (props) => {
	// ----------------------------------------
	// Memos
	const index = createMemo(() =>
		props.items.findIndex((media) => media.id === props.activeId),
	);
	const active = createMemo(() => props.items[index()]);

	// ----------------------------------------
	// Functions
	const step = (by: number) => {
		const next =
			props.items[(index() + by + props.items.length) % props.items.length];
		if (next) props.onActiveChange(next.id);
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (
			event.defaultPrevented ||
			event.ctrlKey ||
			event.metaKey ||
			event.altKey ||
			props.items.length <= 1
		) {
			return;
		}
		//* players and inputs, such as seek sliders, use arrow keys themselves
		const target = event.target;
		if (
			target instanceof HTMLMediaElement ||
			target instanceof HTMLInputElement
		) {
			return;
		}
		if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
		event.preventDefault();
		const forward = document.dir === "rtl" ? "ArrowLeft" : "ArrowRight";
		step(event.key === forward ? 1 : -1);
	};

	// ----------------------------------------
	// Render
	return (
		<Modal.Root
			open={active() !== undefined}
			onOpenChange={(open) => {
				if (!open) props.onActiveChange(undefined);
			}}
			size="lg"
			variant="lightbox"
		>
			<Show when={active()}>
				{(media) => (
					<div
						class="flex h-[min(56rem,calc(100dvh-2rem))] flex-col items-center gap-3"
						onKeyDown={onKeyDown}
						role="group"
					>
						<div class="pointer-events-auto flex w-full max-w-xl shrink-0 items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5 shadow-floating">
							<Modal.Title class="min-w-0 flex-1">
								<span
									class="block truncate text-sm font-medium"
									title={mediaLabel(media())}
									aria-live="polite"
								>
									{mediaLabel(media())}
								</span>
							</Modal.Title>
							<Show when={props.items.length > 1}>
								<div class="flex items-center gap-1">
									<Button
										shape="square"
										variant="toolbar"
										size="xs"
										tooltip={T()("agent.preview.previous")}
										onClick={() => step(-1)}
									>
										<TbOutlineChevronLeft size={14} class="rtl:rotate-180" />
									</Button>
									<span class="text-xs whitespace-nowrap text-body tabular-nums">
										{T()("agent.preview.position", {
											current: index() + 1,
											total: props.items.length,
										})}
									</span>
									<Button
										shape="square"
										variant="toolbar"
										size="xs"
										tooltip={T()("agent.preview.next")}
										onClick={() => step(1)}
									>
										<TbOutlineChevronRight size={14} class="rtl:rotate-180" />
									</Button>
								</div>
							</Show>
							<Modal.CloseButton />
						</div>
						<Modal.Body
							padding="none"
							class="flex min-h-0 w-full flex-1 items-center justify-center *:pointer-events-auto"
						>
							{/* Only the media takes clicks so the space around it closes the preview. */}
							{/* keyed, so players reload their sources when the item changes */}
							<Show when={media()} keyed>
								{(item) => (
									<Switch>
										<Match when={item.type === "image"}>
											<img
												src={item.url}
												alt={mediaAlt(item)}
												class="max-h-full max-w-full rounded-lg object-contain"
											/>
										</Match>
										<Match when={item.type === "video"}>
											<VideoPlayer
												src={item.url}
												sources={
													item.type === "video" ? item.sources : undefined
												}
												controls
												autoplay
												playsinline
												class="max-h-full max-w-full rounded-lg"
												aria-label={mediaLabel(item)}
											/>
										</Match>
									</Switch>
								)}
							</Show>
						</Modal.Body>
					</div>
				)}
			</Show>
		</Modal.Root>
	);
};

export default AgentPreviewLightbox;
