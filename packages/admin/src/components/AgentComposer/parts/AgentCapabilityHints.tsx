import { Popover } from "@kobalte/core/popover";
import type { JSX } from "@solidjs/web";
import type { AgentCapabilities } from "@types";
import classnames from "classnames";
import {
	TbOutlineEye,
	TbOutlineEyeOff,
	TbOutlineInfoCircle,
	TbOutlinePhotoAi,
	TbOutlineVolume,
	TbOutlineWorld,
	TbOutlineX,
} from "solid-icons/tb";
import { type Component, createMemo, Show } from "solid-js";
import { composerIconTriggerClasses } from "@/components/ComposerTriggerLabel/classes";
import T from "@/translations";
import {
	describeReadableMedia,
	readableMimeTypes,
} from "@/utils/agent-references";

const CapabilityHint: Component<{
	active: boolean;
	title: string;
	description: string;
	icon: JSX.Element;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<li class="flex items-start gap-3">
			<span
				aria-hidden="true"
				class={classnames(
					"flex size-6 shrink-0 items-center justify-center rounded-md",
					props.active
						? "bg-primary-low text-primary-low-foreground"
						: "bg-soft text-muted",
				)}
			>
				{props.icon}
			</span>
			<div class="min-w-0">
				<p class="text-ui font-medium text-title">{props.title}</p>
				<p class="mt-0.5 text-ui text-body">{props.description}</p>
			</div>
		</li>
	);
};

/** Shows capabilities declared by the agent's tools. */
const AgentCapabilityHints: Component<{ capabilities?: AgentCapabilities }> = (
	props,
) => {
	// ----------------------------------------
	// Memos
	const mimeTypes = createMemo(() =>
		props.capabilities ? readableMimeTypes(props.capabilities) : [],
	);
	const web = createMemo(() => {
		const capabilities = props.capabilities;
		if (capabilities?.web.search && capabilities.web.read) {
			return T()("agent.capabilities.web.both");
		}
		if (capabilities?.web.search) return T()("agent.capabilities.web.search");
		if (capabilities?.web.read) return T()("agent.capabilities.web.read");
		return undefined;
	});

	// ----------------------------------------
	// Render
	return (
		<Show when={props.capabilities}>
			<Popover modal placement="top-start" gutter={8}>
				<Popover.Trigger
					type="button"
					aria-label={T()("agent.capabilities.title")}
					class={composerIconTriggerClasses}
				>
					<TbOutlineInfoCircle size={16} />
				</Popover.Trigger>
				<Popover.Portal>
					<Popover.Content class="floating-panel scrollbar z-70 max-h-(--kb-popper-content-available-height) w-80 max-w-[calc(100vw-2rem)] overflow-y-auto p-4 focus:outline-hidden">
						<div class="mb-3 flex items-center justify-between gap-2">
							<Popover.Title class="text-sm font-medium text-title">
								{T()("agent.capabilities.title")}
							</Popover.Title>
							<Popover.CloseButton
								aria-label={T()("common.close")}
								class={composerIconTriggerClasses}
							>
								<TbOutlineX size={16} />
							</Popover.CloseButton>
						</div>
						<ul class="grid gap-3">
							<CapabilityHint
								active={mimeTypes().length > 0}
								icon={
									<Show
										when={mimeTypes().length > 0}
										fallback={<TbOutlineEyeOff size={14} />}
									>
										<TbOutlineEye size={14} />
									</Show>
								}
								title={T()(
									mimeTypes().length
										? "agent.capabilities.media"
										: "agent.capabilities.media.none",
								)}
								description={
									mimeTypes().length
										? T()("agent.capabilities.media.description", {
												kinds: describeReadableMedia(mimeTypes()),
											})
										: T()("agent.capabilities.media.none.description")
								}
							/>
							<CapabilityHint
								active={web() !== undefined}
								icon={<TbOutlineWorld size={14} />}
								title={web() ?? T()("agent.capabilities.web.none")}
								description={T()(
									web() === undefined
										? "agent.capabilities.web.none.description"
										: "agent.capabilities.web.description",
								)}
							/>
							<CapabilityHint
								active={props.capabilities?.media.generate.image === true}
								icon={<TbOutlinePhotoAi size={14} />}
								title={T()(
									props.capabilities?.media.generate.image
										? "agent.capabilities.image"
										: "agent.capabilities.image.none",
								)}
								description={T()(
									props.capabilities?.media.generate.image
										? "agent.capabilities.image.description"
										: "agent.capabilities.image.none.description",
								)}
							/>
							<CapabilityHint
								active={props.capabilities?.media.generate.audio === true}
								icon={<TbOutlineVolume size={14} />}
								title={T()(
									props.capabilities?.media.generate.audio
										? "agent.capabilities.audio"
										: "agent.capabilities.audio.none",
								)}
								description={T()(
									props.capabilities?.media.generate.audio
										? "agent.capabilities.audio.description"
										: "agent.capabilities.audio.none.description",
								)}
							/>
						</ul>
					</Popover.Content>
				</Popover.Portal>
			</Popover>
		</Show>
	);
};

export default AgentCapabilityHints;
