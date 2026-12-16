import { TbOutlineChevronDown } from "solid-icons/tb";
import { type Accessor, type Component, For } from "solid-js";
import Menu from "@/components/Menu/Menu";
import T from "@/translations";
import type { PreviewZoom } from "./PreviewCanvas";

const zoomOptions: PreviewZoom[] = ["fit", 25, 50, 75, 100];

/** The toolbar's zoom menu, labeled with the scale the page is drawn at. */
export const PreviewZoomControl: Component<{
	zoom: Accessor<PreviewZoom>;
	/** The scale the page is drawn at, which fit zoom works out. */
	zoomScale: Accessor<number>;
	onZoom: (zoom: PreviewZoom) => void;
}> = (props) => {
	// ----------------------------------------
	// Functions
	const scale = () => Math.round(props.zoomScale() * 100);
	const zoomLabel = (zoom: PreviewZoom) =>
		zoom === "fit" ? T()("preview.zoom.fit", { zoom: scale() }) : `${zoom}%`;

	// ----------------------------------------
	// Render
	return (
		<Menu.Root placement="bottom-start">
			<Menu.Trigger
				aria-label={`${T()("preview.zoom")} ${scale()}%`}
				title={T()("preview.zoom")}
				variant="toolbar"
				size="xs"
				class="tabular-nums"
			>
				{scale()}%
				<TbOutlineChevronDown size={10} class="text-icon" />
			</Menu.Trigger>
			<Menu.Content>
				<For each={zoomOptions}>
					{(zoom) => (
						<Menu.Item
							selected={props.zoom() === zoom}
							onSelect={() => props.onZoom(zoom)}
						>
							{zoomLabel(zoom)}
						</Menu.Item>
					)}
				</For>
			</Menu.Content>
		</Menu.Root>
	);
};
