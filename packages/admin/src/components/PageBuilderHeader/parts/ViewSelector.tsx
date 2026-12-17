import { useLocation, useNavigate } from "@solidjs/router";
import {
	TbOutlineCaretLeft,
	TbOutlineCaretRight,
	TbOutlineChevronDown,
	TbOutlineHistory,
	TbOutlineLink,
} from "solid-icons/tb";
import { type Accessor, type Component, createMemo, For, Show } from "solid-js";
import Menu from "@/components/Menu/Menu";
import StatusIndicator, {
	type StatusIndicatorVariant,
} from "@/components/StatusIndicator/StatusIndicator";
import T from "@/translations";

export interface ViewSelectorOption {
	label: string;
	disabled: boolean;
	type: "latest" | "environment" | "proposal" | "link";
	location: string;
	/** The side-by-side key for this version, eg. latest, an environment or proposal:1. */
	compareKey?: string;
	hideInDropdown?: boolean;
	icon?: "history";
	status?: {
		isPublished?: boolean;
		upToDate?: boolean;
	};
}

export const ViewSelector: Component<{
	options: Accessor<ViewSelectorOption[]>;
	collectionSingularName: Accessor<string>;
	isDocumentMutated?: Accessor<boolean>;
	currentViewLabel?: Accessor<string | undefined>;
	/** Runs before switching version and returns where to go, or null to stay. */
	onBeforeVersionChange?: (
		option: ViewSelectorOption,
	) => Promise<string | null>;
	/** While comparing, items show which side-by-side column they open in. */
	comparing?: Accessor<boolean>;
}> = (props) => {
	// ----------------------------------
	// Hooks & State
	const navigate = useNavigate();
	const location = useLocation();

	// ----------------------------------
	// Memos
	const versionOptions = (type: "latest" | "environment" | "proposal") =>
		props.options().filter((o) => o.type === type && o.hideInDropdown !== true);
	//* request proposals sit below a separator, apart from latest and its targets
	const versionGroups = createMemo(() => [
		{
			separator: false,
			options: [...versionOptions("latest"), ...versionOptions("environment")],
		},
		{ separator: true, options: versionOptions("proposal") },
	]);
	const linkOptions = createMemo(() =>
		props
			.options()
			.filter((o) => o.type === "link" && o.hideInDropdown !== true),
	);
	const currentOption = createMemo(() =>
		props.options().find((option) => option.location === location.pathname),
	);
	const hasMenu = createMemo(() =>
		props
			.options()
			.some(
				(option) =>
					!option.hideInDropdown && option.location !== location.pathname,
			),
	);
	const collectionLabel = createMemo(() => props.collectionSingularName());

	const optionLabel = (option: ViewSelectorOption) => {
		if (option.type === "proposal") {
			return T()("requests.proposal.option", { request: option.label });
		}
		if (option.type === "latest" || option.type === "environment") {
			return T()("actions.view.selector.document.version", {
				version: option.label,
				collection: collectionLabel(),
			});
		}

		if (option.label === T()("common.revision.history")) return option.label;

		return T()("actions.view.selector.document.link", {
			label: option.label,
			collection: collectionLabel(),
		});
	};

	const currentOptionLabel = createMemo(() => {
		const option = currentOption();
		if (!option) return props.currentViewLabel?.();
		if (option.type === "link") return optionLabel(option);
		if (option.type === "proposal") {
			return T()("requests.proposal.selector", { request: option.label });
		}

		const action =
			option.type === "latest" ? T()("common.edit") : T()("common.view");
		return `${action} ${optionLabel(option)}`;
	});

	const optionStatusVariant = (
		option: ViewSelectorOption,
	): StatusIndicatorVariant => {
		if (option.type === "proposal") return "info-subtle";
		if (option.type === "latest") {
			return currentOption()?.type === "latest" && props.isDocumentMutated?.()
				? "warning-subtle"
				: "success-subtle";
		}
		if (option.type === "environment") {
			if (option.status?.isPublished === false) return "danger-subtle";
			if (option.status?.upToDate === true) return "success-subtle";
			if (option.status?.upToDate === false) return "warning-subtle";
		}
		return "neutral-subtle";
	};
	const currentStatusVariant = createMemo((): StatusIndicatorVariant => {
		const option = currentOption();
		if (option?.type === "link") return "info-subtle";
		if (option === undefined) {
			return props.currentViewLabel?.() !== undefined
				? "info-subtle"
				: "neutral-subtle";
		}
		return optionStatusVariant(option);
	});
	const optionIcon = (option: ViewSelectorOption) => {
		if (option.icon === "history") return <TbOutlineHistory size={14} />;

		return <TbOutlineLink size={14} />;
	};

	// ----------------------------------
	// Render
	const label = () => (
		<>
			<StatusIndicator variant={currentStatusVariant()} />
			{/* long names, eg. a request's proposal, stay on one line on narrow screens */}
			<span
				class="truncate text-start transition-colors group-hover:text-body"
				title={currentOptionLabel()}
			>
				{currentOptionLabel()}
			</span>
		</>
	);
	const menu = () => (
		<Menu.Root>
			<Menu.Trigger class="group flex min-h-8 min-w-0 max-w-full items-center gap-2 text-base font-semibold text-title rounded-md transition-colors focus-ring">
				{label()}
				<TbOutlineChevronDown
					size={11}
					class="shrink-0 text-icon group-hover:text-icon-hover"
				/>
			</Menu.Trigger>
			<Menu.Content class="w-65">
				<For each={versionGroups()}>
					{(group) => (
						<Show when={group.options.length > 0}>
							<Show when={group.separator}>
								<Menu.Separator />
							</Show>
							<For each={group.options}>
								{(item) => (
									<Menu.Item
										textValue={optionLabel(item)}
										current={currentOption()?.location === item.location}
										unavailable={item.disabled}
										onSelect={async () => {
											if (!item.location || item.disabled) return;

											const location = props.onBeforeVersionChange
												? await props.onBeforeVersionChange(item)
												: item.location;
											if (location) navigate(location);
										}}
										end={
											<span class="flex items-center gap-2">
												<Show when={props.comparing?.() && item.compareKey}>
													<Show
														when={item.type === "environment"}
														fallback={
															<TbOutlineCaretLeft
																size={12}
																class="text-icon"
																aria-label={T()("documents.compare.opens.left")}
															/>
														}
													>
														<TbOutlineCaretRight
															size={12}
															class="text-icon"
															aria-label={T()("documents.compare.opens.right")}
														/>
													</Show>
												</Show>
												<StatusIndicator
													variant={optionStatusVariant(item)}
													label={
														item.type === "latest"
															? currentOption()?.type === "latest" &&
																props.isDocumentMutated?.()
																? T()("common.unsaved")
																: undefined
															: item.type === "environment"
																? item.status?.isPublished === false
																	? T()("common.status.unpublished")
																	: item.status?.upToDate
																		? T()("documents.publish.status.up.to.date")
																		: T()(
																				"documents.publish.status.out.of.date",
																			)
																: undefined
													}
												/>
											</span>
										}
									>
										{optionLabel(item)}
									</Menu.Item>
								)}
							</For>
						</Show>
					)}
				</For>
				<Show when={linkOptions().length > 0}>
					<Menu.Separator />
				</Show>
				<For each={linkOptions()}>
					{(item) => (
						<Menu.Item
							textValue={optionLabel(item)}
							current={currentOption()?.location === item.location}
							disabled={item.disabled}
							onSelect={() => {
								if (item.location && !item.disabled) {
									navigate(item.location);
								}
							}}
							end={optionIcon(item)}
						>
							{optionLabel(item)}
						</Menu.Item>
					)}
				</For>
			</Menu.Content>
		</Menu.Root>
	);

	return (
		<Show
			when={hasMenu()}
			fallback={
				<span class="flex min-h-8 min-w-0 items-center gap-2">{label()}</span>
			}
		>
			{menu()}
		</Show>
	);
};
