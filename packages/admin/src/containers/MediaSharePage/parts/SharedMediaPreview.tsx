import { Dynamic } from "@solidjs/web";
import type { ShareLinkAccessGranted } from "@types";
import { TbOutlinePlayerPlay } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createSignal,
	Match,
	Show,
	Switch,
} from "solid-js";
import AudioPill from "@/components/AudioPill/AudioPill";
import Button from "@/components/Button/Button";
import { mediaTypeIcons } from "@/components/MediaPreview/MediaIcon";
import themeStore from "@/store/themeStore/themeStore";
import T from "@/translations";

type SharedMedia = ShareLinkAccessGranted["media"];

const SharedMediaPreview: Component<{ media: SharedMedia; title: string }> = (
	props,
) => {
	// ----------------------------------------
	// State & Hooks
	let preview: HTMLDivElement | undefined;
	const [failed, setFailed] = createSignal<string>();
	const previewable = () =>
		props.media.previewable && failed() !== props.media.shareUrl;

	// ----------------------------------------
	// Render
	return (
		<div
			ref={preview}
			role="group"
			aria-label={T()("common.preview")}
			tabindex={-1}
			class="overflow-hidden rounded-md border border-border bg-card focus-ring"
		>
			<Switch
				fallback={
					<div class="flex flex-col items-center gap-3 p-6 text-center">
						<Dynamic
							component={mediaTypeIcons[props.media.type]}
							size={32}
							class="text-icon"
							aria-hidden="true"
						/>
						<Show
							when={failed() === props.media.shareUrl}
							fallback={
								<p class="text-sm">
									{T()("media.share.route.preview.unavailable")}
								</p>
							}
						>
							<p role="alert" class="text-sm">
								{T()("media.share.route.preview.failed")}
							</p>
							<Button
								size="sm"
								variant="outline"
								onClick={() => {
									preview?.focus({ preventScroll: true });
									setFailed(undefined);
								}}
							>
								{T()("common.try.again")}
							</Button>
						</Show>
					</div>
				}
			>
				<Match when={previewable() && props.media.type === "image"}>
					<div class="rectangle-background flex justify-center">
						<img
							src={
								themeStore.resolved() === "dark" && props.media.darkVariant
									? props.media.darkVariant.shareUrl
									: props.media.shareUrl
							}
							alt={props.title}
							class="relative z-10 max-h-[40dvh] max-w-full object-contain"
							onError={() => setFailed(props.media.shareUrl)}
						/>
					</div>
				</Match>
				<Match when={previewable() && props.media.type === "video"}>
					<VideoPreview
						media={props.media}
						title={props.title}
						onError={() => setFailed(props.media.shareUrl)}
					/>
				</Match>
				<Match when={previewable() && props.media.type === "audio"}>
					<div class="flex justify-center p-4">
						<AudioPill
							src={props.media.shareUrl}
							label={T()("media.share.route.audio.preview")}
							class="w-full max-w-xs"
						/>
					</div>
				</Match>
			</Switch>
		</div>
	);
};

const VideoPreview: Component<{
	media: SharedMedia;
	title: string;
	onError: () => void;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [play, setPlay] = createSignal(false);
	const [posterFailed, setPosterFailed] = createSignal(false);
	let video: HTMLVideoElement | undefined;

	// ----------------------------------------
	// Effects
	//* Only start playback after the visitor activates the poster.
	createEffect(play, (requested) => {
		if (!requested) return;
		video?.focus({ preventScroll: true });
		video?.play().catch(() => {
			//* The native controls remain available if the browser blocks playback.
		});
	});

	// ----------------------------------------
	// Render
	return (
		<div class="aspect-video w-full bg-input">
			<Show
				when={!play() && !posterFailed() && props.media.poster?.shareUrl}
				fallback={
					// oxlint-disable-next-line jsx-a11y/media-has-caption -- the share response has no caption track
					<video
						ref={video}
						src={props.media.shareUrl}
						aria-label={props.title}
						controls
						preload="metadata"
						class="size-full object-contain focus-ring-inset"
						onError={props.onError}
					/>
				}
			>
				{(poster) => (
					<button
						type="button"
						class="group relative grid size-full place-items-center text-white focus-ring-inset"
						aria-label={T()("media.player.video.play")}
						onClick={() => setPlay(true)}
					>
						<img
							src={poster()}
							alt=""
							class="absolute inset-0 size-full object-cover transition-[filter] group-hover:brightness-90"
							onError={() => setPosterFailed(true)}
						/>
						<span class="relative flex size-14 items-center justify-center rounded-full border border-white/25 bg-black/60 transition-colors group-hover:bg-black/75 group-focus-visible:ring-2 group-focus-visible:ring-white">
							<TbOutlinePlayerPlay class="ms-1 size-5" aria-hidden="true" />
						</span>
					</button>
				)}
			</Show>
		</div>
	);
};

export default SharedMediaPreview;
