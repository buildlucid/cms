import classnames from "classnames";
import {
	TbFillPlayerPause,
	TbFillPlayerPlay,
	TbOutlineVolume,
	TbOutlineVolumeOff,
} from "solid-icons/tb";
import {
	type Component,
	createMemo,
	createSignal,
	For,
	onCleanup,
	Show,
} from "solid-js";
import Button from "@/components/Button/Button";
import T from "@/translations";
import {
	claimAudioPlayback,
	releaseAudioPlayback,
} from "@/utils/audio-playback";
import helpers from "@/utils/helpers";
import spawnToast from "@/utils/spawn-toast";

//* a fixed shape, so every pill reads as audio without decoding the file
const bars = [
	0.35, 0.55, 0.8, 0.5, 0.95, 0.65, 0.4, 0.7, 1, 0.6, 0.45, 0.85, 0.55, 0.3,
	0.7, 0.9, 0.5, 0.65, 0.4, 0.8, 0.6, 0.95, 0.45, 0.7, 0.35, 0.6, 0.85, 0.5,
	0.4, 0.75, 0.55, 0.3,
];
const rates: readonly number[] = [1, 1.5, 2];

/**
 * Plays audio with compact controls or shows generation progress when `src` is absent.
 * @remarks Callers set the width; `paused` stops generation animation, and playback pauses other registered audio.
 */
const AudioPill: Component<
	{
		/** Starts playing once it can. */
		autoplay?: boolean;
		class?: string;
	} & (
		| { src: string; label: string; paused?: never }
		//* left out while the audio is generating, which shows its own text
		| {
				src?: never;
				label?: never;
				/** Stops generation animation and shows the waiting state. */
				paused?: boolean;
		  }
	)
> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [playing, setPlaying] = createSignal(false);
	const [currentTime, setCurrentTime] = createSignal(0);
	const [duration, setDuration] = createSignal(0);
	const [rate, setRate] = createSignal(1);
	const [muted, setMuted] = createSignal(false);
	let audio: HTMLAudioElement | undefined;

	// ----------------------------------------
	// Memos
	const generating = createMemo(() => props.src === undefined);
	const animating = createMemo(() => generating() && !props.paused);
	const generatingLabel = createMemo(() =>
		props.paused
			? T()("ai.media.generate.response.inflight.title")
			: T()("ai.media.audio.generating"),
	);
	const progress = createMemo(() =>
		duration() > 0 ? currentTime() / duration() : 0,
	);
	const position = createMemo(
		() => helpers.formatMediaDuration(currentTime()) ?? "",
	);
	const total = createMemo(() => helpers.formatMediaDuration(duration()) ?? "");
	//* recorded audio can have no known length until it has played through
	const time = createMemo(() => {
		if (duration() > 0) return `${position()} / ${total()}`;
		return currentTime() > 0 ? position() : undefined;
	});
	const speedLabel = createMemo(() =>
		T()("ai.media.audio.player.speed", { name: props.label, rate: rate() }),
	);
	const muteLabel = createMemo(() =>
		T()(
			muted() ? "ai.media.audio.player.unmute" : "ai.media.audio.player.mute",
			{ name: props.label },
		),
	);

	// ----------------------------------------
	// Functions
	const toggle = () => {
		if (!audio) return;
		if (!audio.paused) {
			audio.pause();
			return;
		}
		if (audio.error) audio.load();
		void audio.play().catch((error: unknown) => {
			//* Pausing or replacing a track interrupts an in-flight play request.
			if (error instanceof DOMException && error.name === "AbortError") return;
			setPlaying(false);
			spawnToast({
				title: T()("ai.media.audio.player.error"),
				status: "error",
			});
		});
	};
	const cycleRate = () => {
		if (!audio) return;
		const next = rates.find((value) => value > rate()) ?? 1;
		//* the default carries the speed over when the source reloads
		audio.defaultPlaybackRate = next;
		audio.playbackRate = next;
	};

	// ----------------------------------------
	// Render
	return (
		<div class={classnames("@container/audio min-w-0", props.class)}>
			<div
				class="audio-player relative min-h-14 items-center gap-x-2 overflow-hidden rounded-[1.75rem] border border-border bg-card px-2 py-1.5"
				title={generating() ? generatingLabel() : undefined}
				aria-busy={animating() ? "true" : undefined}
			>
				<Show
					when={props.src}
					fallback={
						<>
							<Show when={animating()}>
								<div
									aria-hidden="true"
									class="skeleton-shimmer pointer-events-none absolute inset-0 opacity-50"
								/>
							</Show>
							<span class="relative [grid-area:play] flex size-9 items-center justify-center rounded-full bg-input text-icon pointer-coarse:size-10">
								<TbOutlineVolume
									size={16}
									class={animating() ? "motion-safe:animate-pulse" : undefined}
									aria-hidden="true"
								/>
							</span>
						</>
					}
				>
					{(src) => {
						let element: HTMLAudioElement | undefined;
						//* Stop playback when the source branch unmounts.
						onCleanup(() => {
							if (element) releaseAudioPlayback(element);
						});

						return (
							<>
								{/* oxlint-disable-next-line jsx-a11y/media-has-caption -- the element only drives the custom controls, and a media item's transcript sits with its details */}
								<audio
									ref={(next) => {
										element = next;
										audio = next;
									}}
									src={src()}
									preload="metadata"
									onEmptied={() => {
										setPlaying(false);
										setDuration(0);
										setCurrentTime(0);
									}}
									autoplay={props.autoplay}
									onPlay={(event) => {
										claimAudioPlayback(event.currentTarget);
										setPlaying(true);
									}}
									onPause={() => setPlaying(false)}
									onEnded={() => setPlaying(false)}
									onTimeUpdate={(event) =>
										setCurrentTime(event.currentTarget.currentTime)
									}
									onDurationChange={(event) => {
										const value = event.currentTarget.duration;
										setDuration(Number.isFinite(value) ? value : 0);
									}}
									onRateChange={(event) =>
										setRate(event.currentTarget.playbackRate)
									}
									onVolumeChange={(event) =>
										setMuted(event.currentTarget.muted)
									}
								/>
								<Button
									shape="circle"
									class="[grid-area:play]"
									aria-label={T()(
										playing()
											? "ai.media.audio.player.pause"
											: "ai.media.audio.player.play",
										{ name: props.label },
									)}
									onClick={toggle}
								>
									<Show
										when={playing()}
										fallback={<TbFillPlayerPlay size={14} />}
									>
										<TbFillPlayerPause size={14} />
									</Show>
								</Button>
							</>
						);
					}}
				</Show>
				<p
					class="min-w-0 truncate pe-1 text-xs text-title [grid-area:title]"
					title={props.label}
				>
					{generating() ? generatingLabel() : props.label}
				</p>
				<Show when={time()}>
					{(value) => (
						<span class="min-w-0 truncate ps-1 text-2xs text-muted tabular-nums [grid-area:time] @2xs/audio:ps-0">
							{value()}
						</span>
					)}
				</Show>
				{/* The slider extends beyond the visible bars to give touch and keyboard users a larger target. */}
				<div class="relative [grid-area:seek] me-1 flex h-4 min-w-0 items-center gap-px rounded-sm has-focus-visible:ring-2 has-focus-visible:ring-focus has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-card @2xs/audio:me-0 @2xs/audio:gap-0.5">
					<For each={bars}>
						{(height, index) => (
							<span
								aria-hidden="true"
								class={classnames(
									"min-w-0 flex-1 rounded-full transition-colors",
									index() / bars.length < progress()
										? "bg-primary"
										: "bg-muted opacity-40",
									{ "motion-safe:animate-wave": animating() },
								)}
								style={{
									height: `${height * 100}%`,
									"animation-delay": `${(index() % 8) * 120}ms`,
								}}
							/>
						)}
					</For>
					<Show when={!generating() && duration() > 0}>
						<input
							type="range"
							min={0}
							max={duration()}
							step={0.1}
							value={currentTime()}
							aria-label={T()("ai.media.audio.player.seek", {
								name: props.label,
							})}
							aria-valuetext={T()("ai.media.audio.player.position", {
								current: position(),
								total: total(),
							})}
							class="absolute inset-x-0 top-1/2 h-7 w-full -translate-y-1/2 cursor-pointer opacity-0 pointer-coarse:h-8"
							onInput={(event) => {
								if (audio) {
									audio.currentTime = Number(event.currentTarget.value);
								}
							}}
						/>
					</Show>
				</div>
				<Show when={!generating()}>
					<div class="mt-1 flex items-center gap-1 [grid-area:controls] @2xs/audio:mt-0">
						<Button
							shape="circle"
							variant="toolbar"
							size="xs"
							aria-label={speedLabel()}
							tooltip={speedLabel()}
							onClick={cycleRate}
						>
							<span class="text-2xs tabular-nums">{rate()}×</span>
						</Button>
						<Button
							shape="circle"
							variant="toolbar"
							size="xs"
							tooltip={muteLabel()}
							onClick={() => {
								if (audio) audio.muted = !audio.muted;
							}}
						>
							<Show
								when={muted()}
								fallback={<TbOutlineVolume size={14} aria-hidden="true" />}
							>
								<TbOutlineVolumeOff size={14} aria-hidden="true" />
							</Show>
						</Button>
					</div>
				</Show>
			</div>
		</div>
	);
};

export default AudioPill;
