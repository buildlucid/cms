import { TbOutlineExternalLink } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import Tooltip from "@/components/Tooltip/Tooltip";
import siteStore from "@/store/siteStore/siteStore";
import T, { getDirection } from "@/translations";

/** Opens the configured website in a new tab. */
export const SiteLink: Component<{ compact?: boolean }> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Show when={siteStore.get.siteUrl}>
			{(url) => (
				<Tooltip
					as="span"
					class={props.compact ? "mb-0.5 block" : undefined}
					content={T()("navigation.site.view")}
					placement={
						props.compact
							? getDirection() === "rtl"
								? "left"
								: "right"
							: "bottom"
					}
				>
					<a
						href={url()}
						target="_blank"
						rel="noreferrer"
						class={
							props.compact
								? "navigation-item"
								: "flex size-10 items-center justify-center rounded-md text-muted navigation-transition hover:bg-background-hover hover:text-title focus-ring md:size-8"
						}
						aria-label={T()("navigation.site.view")}
					>
						<TbOutlineExternalLink class="size-3.5" />
					</a>
				</Tooltip>
			)}
		</Show>
	);
};
