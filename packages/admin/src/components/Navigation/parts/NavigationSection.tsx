import { Collapsible } from "@kobalte/core/collapsible";
import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import type { IconTypes } from "solid-icons";
import { TbOutlineChevronRight } from "solid-icons/tb";
import { type Component, children, createMemo, Show } from "solid-js";
import StatusIndicator from "@/components/StatusIndicator/StatusIndicator";
import useUserPreference from "@/hooks/useUserPreference/useUserPreference";
import userPreferencesStore from "@/store/userPreferencesStore/userPreferencesStore";
import T from "@/translations";
import { NavigationCount } from "./NavigationCount";
import { NavigationMenu } from "./NavigationMenu";

interface NavigationSectionProps {
	compact?: boolean;
	icon: IconTypes;
	count?: number;
	ariaLabel?: string;
	id: string;
	title: string;
	/** Whether the current page belongs to this section. */
	active?: boolean;
	capitalize?: boolean;
	/** Keep the heading when the section has one link. */
	keepTitle?: boolean;
	/** Whether the section starts open, until the user changes it. @default true */
	defaultOpen?: boolean;
	children: JSX.Element;
}

export const NavigationSection: Component<NavigationSectionProps> = (props) => (
	<Show when={props.compact} fallback={<ExpandedSection {...props} />}>
		<NavigationMenu
			icon={props.icon}
			title={props.title}
			active={props.active}
			count={props.count}
			ariaLabel={props.ariaLabel}
		>
			{props.children}
		</NavigationMenu>
	</Show>
);

/** Built-in sections use `lucid:` IDs so saved preferences don't clash with custom groups. */
const ExpandedSection: Component<NavigationSectionProps> = (props) => {
	// ----------------------------------
	// State & Hooks
	const [open, setOpen] = useUserPreference({
		value: () => userPreferencesStore.getNavigationGroupOpen(props.id),
		setValue: (value) =>
			userPreferencesStore.setNavigationGroupOpen(props.id, value),
		defaultValue: () => props.active || (props.defaultOpen ?? true),
	});
	//* links hide themselves by permission, so the ones that rendered are counted
	const links = children(() => props.children);

	// ----------------------------------
	// Memos
	const single = createMemo(
		() => !props.keepTitle && links.toArray().length === 1,
	);

	// ----------------------------------
	// Render
	return (
		<Show
			when={!single()}
			fallback={
				//* lone links that follow each other sit together as one group
				<ul
					data-navigation-single
					class="mt-3.5 [[data-navigation-single]+&]:mt-0.5"
				>
					{links()}
				</ul>
			}
		>
			<Collapsible
				open={open()}
				onOpenChange={setOpen}
				class="mt-3.5 [[data-closed]+&]:mt-1"
			>
				<Collapsible.Trigger
					aria-label={!open() ? props.ariaLabel : undefined}
					class={classNames(
						"flex h-10 w-full items-center gap-2 rounded-md px-3 text-start text-sm font-medium navigation-transition hover:bg-background-hover hover:text-title focus-ring-inset md:h-7 md:text-xs",
						props.active && !open() ? "text-title" : "text-muted",
					)}
				>
					<span
						class={classNames("min-w-0 flex-1 truncate", {
							capitalize: props.capitalize,
						})}
					>
						{props.title}
					</span>
					<Show when={!open() && props.count}>
						<NavigationCount count={props.count ?? 0} />
					</Show>
					<Show when={props.active && !open()}>
						<StatusIndicator
							size="xs"
							variant="primary"
							label={T()("navigation.section.current")}
						/>
					</Show>
					<TbOutlineChevronRight
						class={classNames(
							"size-2.5 shrink-0",
							open() ? "rotate-90" : "rtl:rotate-180",
						)}
					/>
				</Collapsible.Trigger>
				<Collapsible.Content>
					<ul class="mt-0.5">{links()}</ul>
				</Collapsible.Content>
			</Collapsible>
		</Show>
	);
};
