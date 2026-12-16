import {
	TbOutlineArrowsHorizontal,
	TbOutlineChevronDown,
	TbOutlineDeviceDesktop,
	TbOutlineDeviceMobile,
	TbOutlineDeviceTablet,
} from "solid-icons/tb";
import { type Accessor, type Component, createMemo, For } from "solid-js";
import Menu from "@/components/Menu/Menu";
import T from "@/translations";
import type {
	PreviewWidthOption,
	PreviewWidthSelection,
} from "./PreviewCanvas";

/** Collections name their own breakpoints, so choose the device by width. */
const widthIcon = (width?: number) => {
	if (width === undefined) return <TbOutlineArrowsHorizontal size={14} />;
	if (width >= 1024) return <TbOutlineDeviceDesktop size={14} />;
	if (width >= 600) return <TbOutlineDeviceTablet size={14} />;
	return <TbOutlineDeviceMobile size={14} />;
};

/** Selects a preview size and allows fine adjustments in pixels on wider toolbars. */
export const PreviewWidthControl: Component<{
	widthOptions: Accessor<PreviewWidthOption[]>;
	selectedWidth: Accessor<PreviewWidthSelection>;
	onSelectWidth: (selection: PreviewWidthSelection) => void;
	/** The width the page lays out at, in its own pixels. */
	layoutWidth: Accessor<number>;
	/** Sets a custom width from the input, clamped once editing ends. */
	onWidth: (value: string, clamp: boolean) => void;
}> = (props) => {
	// ----------------------------------------
	// Memos
	const selected = createMemo(() => {
		const selection = props.selectedWidth();
		if (typeof selection === "string") return undefined;
		return props.widthOptions().find((option) => option.key === selection.key);
	});
	const label = createMemo(
		() =>
			selected()?.label ??
			(props.selectedWidth() === "custom"
				? T()("preview.width.custom")
				: T()("preview.width.fit")),
	);

	// ----------------------------------------
	// Render
	return (
		<>
			<Menu.Root placement="bottom-start">
				<Menu.Trigger
					aria-label={`${T()("preview.width.mode")} ${label()}`}
					variant="toolbar"
					size="xs"
				>
					{widthIcon(selected()?.width)}
					<span class="hidden max-w-28 truncate @lg/preview-bar:block">
						{label()}
					</span>
					<TbOutlineChevronDown size={10} class="text-icon" />
				</Menu.Trigger>
				<Menu.Content>
					<Menu.Item
						icon={widthIcon()}
						selected={props.selectedWidth() === "fit"}
						onSelect={() => props.onSelectWidth("fit")}
					>
						{T()("preview.width.fit")}
					</Menu.Item>
					<For each={props.widthOptions()}>
						{(option) => (
							<Menu.Item
								icon={widthIcon(option.width)}
								end={
									<span class="text-xs tabular-nums text-muted">
										{option.width} px
									</span>
								}
								selected={selected()?.key === option.key}
								onSelect={() =>
									props.onSelectWidth({ type: "breakpoint", key: option.key })
								}
							>
								{option.label}
							</Menu.Item>
						)}
					</For>
				</Menu.Content>
			</Menu.Root>
			<label class="hidden h-7 shrink-0 items-center gap-1 rounded-md px-1.5 text-xs text-muted transition-colors hover:bg-background-hover focus-within:bg-background-hover @xl/preview-bar:flex">
				<span class="sr-only">{T()("preview.width.input")}</span>
				<input
					type="number"
					value={Math.round(props.layoutWidth())}
					class="no-number-spinner w-10 appearance-none bg-transparent text-end font-medium tabular-nums text-subtitle outline-none"
					onInput={(event) => props.onWidth(event.currentTarget.value, false)}
					onChange={(event) => props.onWidth(event.currentTarget.value, true)}
					onKeyDown={(event) => {
						if (event.key === "Enter") event.currentTarget.blur();
					}}
				/>
				<span aria-hidden="true">px</span>
			</label>
		</>
	);
};
