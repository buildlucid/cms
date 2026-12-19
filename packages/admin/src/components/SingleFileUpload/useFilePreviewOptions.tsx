import {
	type Accessor,
	createContext,
	useContext,
	createMemo,
	createSignal,
	Show,
} from "solid-js";
import ActionMenu, {
	type ActionMenuProps,
} from "@/components/ActionMenu/ActionMenu";
import FocalPointEditorModal from "@/components/FocalPointEditorModal/FocalPointEditorModal";
import T from "@/translations";
import type { SingleFileUploadProps } from "./SingleFileUpload";

/** Shares the HDR preference across previews while the media drawer is open. Previews elsewhere read `null`. */
export const HdrPreviewContext = createContext<{
	supported: Accessor<boolean>;
	show: Accessor<boolean>;
	canToggle: Accessor<boolean>;
	toggle: () => void;
} | null>(null);

type PreviewOptions = Pick<
	SingleFileUploadProps,
	"focalPoint" | "pendingChange" | "mediaGeneration" | "imageCrop"
> & {
	file: SingleFileUploadProps["preview"];
	clearFile?: () => void;
};

/** Keeps the full preview and compact image controls in sync. */
const useFilePreviewOptions = (getOptions: Accessor<PreviewOptions>) => {
	// ----------------------------------------
	// State
	const [focalEditorOpen, setFocalEditorOpen] = createSignal(false);
	const hdr = useContext(HdrPreviewContext);
	const showHdr = () => hdr?.show() ?? true;

	// ----------------------------------------
	// Memos
	const options = createMemo(getOptions);
	const file = () => options().file;
	const isReady = () =>
		file()?.status === undefined || file()?.status === "ready";
	const hdrUrl = () =>
		hdr?.supported() && isReady() ? file()?.hdrUrl : undefined;
	const focalImage = () =>
		isReady() && file()?.type === "image" && options().focalPoint
			? file()
			: undefined;
	const overflowActions = createMemo<ActionMenuProps["actions"]>(() => {
		const { mediaGeneration, imageCrop } = options();
		return [
			{
				label: T()("common.preview"),
				type: "link",
				icon: "eye",
				show: isReady() && Boolean(file()?.fullUrl),
				href: file()?.fullUrl,
				target: "_blank",
				rel: "noopener noreferrer",
				sortOrder: 0,
			},
			{
				label: T()("media.hdr.show"),
				type: "checkbox",
				icon: "hdr",
				checked: showHdr(),
				show: hdrUrl() !== undefined && hdr?.canToggle(),
				onClick: () => hdr?.toggle(),
				sortOrder: 20,
			},
			{
				label: T()("media.focal.point.label"),
				type: "button",
				icon: "bullseye",
				show: Boolean(focalImage()),
				onClick: () => setFocalEditorOpen(true),
				sortOrder: 30,
			},
			{
				label: mediaGeneration?.state.label ?? "",
				type: "button",
				icon: "sparkle",
				show: isReady() && mediaGeneration !== undefined,
				disabled:
					mediaGeneration?.state.disabled &&
					!mediaGeneration.state.disabledClickable,
				loading: mediaGeneration?.state.loading,
				onClick: mediaGeneration?.callbacks.open,
				sortOrder: 35,
			},
			{
				label: T()("media.crop.remove"),
				type: "button",
				icon: "crop",
				show: isReady() && imageCrop?.state.hasCrop === true,
				disabled: imageCrop?.state.disabled,
				onClick: imageCrop?.callbacks.remove,
				sortOrder: 36,
			},
			{
				label: T()("media.file.pending.reset"),
				type: "button",
				icon: "restore",
				show: options().pendingChange !== undefined,
				onClick: () => options().pendingChange?.reset(),
				sortOrder: 40,
			},
			{
				label: T()("common.remove"),
				type: "button",
				icon: "trash",
				show: options().clearFile !== undefined,
				onClick: () => options().clearFile?.(),
				variant: "danger",
				sortOrder: 70,
			},
		];
	});

	// ----------------------------------------
	// Render
	const Menu = (
		props: Pick<ActionMenuProps, "size" | "variant" | "aria-label">,
	) => {
		// ----------------------------------------
		// Render
		return (
			<>
				<Show when={focalImage()}>
					{(image) => (
						<FocalPointEditorModal
							state={{
								open: focalEditorOpen(),
								setOpen: setFocalEditorOpen,
							}}
							src={image().focalPointUrl ?? image().url}
							alt={image().name}
							dimensions={{
								width: image().width,
								height: image().height,
							}}
							value={options().focalPoint?.value ?? null}
							onSave={(value) => options().focalPoint?.setValue(value)}
						/>
					)}
				</Show>
				<ActionMenu
					actions={overflowActions()}
					{...props}
					placement="bottom-end"
				/>
			</>
		);
	};

	return { isReady, hdrUrl, showHdr, Menu };
};

export default useFilePreviewOptions;
