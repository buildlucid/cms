import type { MediaCropState } from "@types";
import type Cropper from "cropperjs";
import { TbOutlineChevronDown } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	flush,
	For,
	Show,
} from "solid-js";
import Button from "@/components/Button/Button";
import Modal from "@/components/Modal/Modal";
import Skeleton from "@/components/Skeleton/Skeleton";
import Slider from "@/components/Slider/Slider";
import T from "@/translations";
import { focusPanel } from "@/utils/focus-panel";
import {
	canvasToFile,
	type ImageCropProvenance,
	type ImageCropSource,
	isSupportedCropMimeType,
} from "@/utils/image-crop";
import mediaFetchUrl from "@/utils/media-fetch-url";
import CropAreaControls from "./CropAreaControls";

type RatioPreset = "free" | "original" | "square" | "16:9" | "4:3" | "3:2";

const RATIO_PRESETS: RatioPreset[] = [
	"free",
	"original",
	"square",
	"16:9",
	"4:3",
	"3:2",
];
const INITIAL_VIEW_SCALE = 0.92;
const SKEW_LIMIT_DEGREES = 45;

const CROPPER_TEMPLATE = `
	<cropper-canvas background scale-step="0.14">
		<cropper-image rotatable scalable skewable translatable></cropper-image>
		<cropper-shade hidden></cropper-shade>
		<cropper-handle action="move" plain></cropper-handle>
		<cropper-selection initial-coverage="0.5" movable resizable>
			<cropper-grid aria-hidden="true" bordered covered></cropper-grid>
			<cropper-crosshair centered></cropper-crosshair>
			<cropper-handle action="move" theme-color="rgba(255, 255, 255, 0.35)"></cropper-handle>
			<cropper-handle action="n-resize"></cropper-handle>
			<cropper-handle action="e-resize"></cropper-handle>
			<cropper-handle action="s-resize"></cropper-handle>
			<cropper-handle action="w-resize"></cropper-handle>
			<cropper-handle action="ne-resize"></cropper-handle>
			<cropper-handle action="nw-resize"></cropper-handle>
			<cropper-handle action="se-resize"></cropper-handle>
			<cropper-handle action="sw-resize"></cropper-handle>
		</cropper-selection>
	</cropper-canvas>
`;

const getFetchUrl = (url: string) => {
	if (!url.includes("?")) return url;
	return url.split("?")[0] || url;
};

const waitForAnimationFrame = () => {
	return new Promise<void>((resolve) => {
		requestAnimationFrame(() => resolve());
	});
};

const ImageCropEditorModal: Component<{
	state: {
		open: boolean;
		setOpen: (_open: boolean) => void;
	};
	source: ImageCropSource | null;
	onApply: (
		_file: File,
		_provenance: ImageCropProvenance,
		_state: MediaCropState,
	) => boolean | undefined | Promise<boolean | undefined>;
}> = (props) => {
	// ------------------------------
	// State
	const [sourceUrl, setSourceUrl] = createSignal<string>();
	const [sourceMimeType, setSourceMimeType] = createSignal<string>();
	const [showArea, setShowArea] = createSignal(false);
	const [isPreparing, setIsPreparing] = createSignal(false);
	const [isReady, setIsReady] = createSignal(false);
	const [isApplying, setIsApplying] = createSignal(false);
	const [clientError, setClientError] = createSignal<string>();
	const [activeRatio, setActiveRatio] = createSignal<RatioPreset>("free");
	const [naturalRatio, setNaturalRatio] = createSignal<number | null>(null);
	const [rotationDegrees, setRotationDegrees] = createSignal(0);
	const [skewXDegrees, setSkewXDegrees] = createSignal(0);
	const [skewYDegrees, setSkewYDegrees] = createSignal(0);

	// ------------------------------
	// Refs
	let stageRef: HTMLDivElement | undefined;

	let cropper: Cropper | undefined;

	// ------------------------------
	// Memos
	const sourceName = createMemo(() => props.source?.name || "image");
	const sourceProvenance = createMemo<ImageCropProvenance>(() => {
		return props.source?.provenance ?? { origin: "human" };
	});
	const canApply = createMemo(() => {
		return (
			props.state.open &&
			isReady() &&
			!isPreparing() &&
			!isApplying() &&
			props.source !== null
		);
	});

	// ------------------------------
	// Functions
	function destroyCropper() {
		cropper?.destroy();
		cropper = undefined;
		if (stageRef) stageRef.innerHTML = "";
	}

	function getRatioValue(preset: RatioPreset) {
		if (preset === "free") return null;
		if (preset === "original") return naturalRatio();
		if (preset === "square") return 1;
		if (preset === "16:9") return 16 / 9;
		if (preset === "4:3") return 4 / 3;
		return 3 / 2;
	}

	function normalizeRotation(degrees: number) {
		if (!Number.isFinite(degrees)) return rotationDegrees();

		let normalized = degrees % 360;
		if (normalized > 180) normalized -= 360;
		if (normalized < -180) normalized += 360;
		return Math.round(normalized);
	}

	function setRotation(degrees: number) {
		const nextRotation = normalizeRotation(degrees);
		const delta = normalizeRotation(nextRotation - rotationDegrees());
		if (delta === 0) {
			setRotationDegrees(nextRotation);
			return;
		}

		cropper?.getCropperImage()?.$rotate(`${delta}deg`);
		setRotationDegrees(nextRotation);
	}

	function getCanvasLocalRect(element: Element) {
		const canvas = cropper?.getCropperCanvas();
		if (!canvas || canvas.offsetWidth <= 0 || canvas.offsetHeight <= 0) {
			return null;
		}

		const canvasRect = canvas.getBoundingClientRect();
		// oxlint-disable-next-line lucid/comments -- unscaled rects offset crop coordinates
		// DOM rects include the modal's opening scale animation; Cropper.js coordinates use local layout space.
		const scaleX = canvasRect.width / canvas.offsetWidth;
		const scaleY = canvasRect.height / canvas.offsetHeight;
		if (
			!Number.isFinite(scaleX) ||
			!Number.isFinite(scaleY) ||
			scaleX <= 0 ||
			scaleY <= 0
		) {
			return null;
		}

		const rect = element.getBoundingClientRect();
		return {
			x: (rect.left - canvasRect.left) / scaleX,
			y: (rect.top - canvasRect.top) / scaleY,
			width: rect.width / scaleX,
			height: rect.height / scaleY,
		};
	}

	function applyInitialViewportTransform() {
		const canvas = cropper?.getCropperCanvas();
		const image = cropper?.getCropperImage();
		if (!canvas || !image) return;
		const initial = getCanvasLocalRect(image);
		if (!initial?.width || !initial.height) return;
		const scale =
			INITIAL_VIEW_SCALE *
			Math.min(
				canvas.offsetWidth / initial.width,
				canvas.offsetHeight / initial.height,
			);
		image.$scale(Math.max(0.05, scale));
		const rect = getCanvasLocalRect(image);
		if (!rect) return;
		const x = (canvas.offsetWidth - rect.width) / 2 - rect.x;
		const y = (canvas.offsetHeight - rect.height) / 2 - rect.y;
		image.$move(x, y);
		cropper?.getCropperSelection()?.$move(x, y);
	}

	function normalizeSkew(degrees: number, fallback: number) {
		if (!Number.isFinite(degrees)) return fallback;
		return Math.max(
			-SKEW_LIMIT_DEGREES,
			Math.min(SKEW_LIMIT_DEGREES, Math.round(degrees)),
		);
	}

	function setSkew(axis: "x" | "y", degrees: number) {
		const currentX = skewXDegrees();
		const currentY = skewYDegrees();
		const nextX = axis === "x" ? normalizeSkew(degrees, currentX) : currentX;
		const nextY = axis === "y" ? normalizeSkew(degrees, currentY) : currentY;
		const deltaX = nextX - currentX;
		const deltaY = nextY - currentY;

		if (deltaX === 0 && deltaY === 0) {
			setSkewXDegrees(nextX);
			setSkewYDegrees(nextY);
			return;
		}

		cropper?.getCropperImage()?.$skew(`${deltaX}deg`, `${deltaY}deg`);
		setSkewXDegrees(nextX);
		setSkewYDegrees(nextY);
	}

	function applyRatioPreset(preset: RatioPreset) {
		const selection = cropper?.getCropperSelection();
		if (!selection) return;

		setActiveRatio(preset);
		const ratio = getRatioValue(preset);
		selection.aspectRatio = ratio ?? Number.NaN;
		if (!ratio || selection.width === 0 || selection.height === 0) return;

		const currentWidth = selection.width;
		const currentHeight = selection.height;
		let width = currentWidth;
		let height = currentWidth / ratio;
		if (height > currentHeight) {
			height = currentHeight;
			width = currentHeight * ratio;
		}

		selection.$change(
			selection.x + (currentWidth - width) / 2,
			selection.y + (currentHeight - height) / 2,
			width,
			height,
			ratio,
			true,
		);
	}

	async function getSourceScaledCropSize() {
		const selection = cropper?.getCropperSelection();
		const cropperImage = cropper?.getCropperImage();
		if (!selection || !cropperImage) return undefined;

		await cropperImage.$ready();
		const [a, b, c, d] = cropperImage.$getTransform();
		if (
			a === undefined ||
			b === undefined ||
			c === undefined ||
			d === undefined
		) {
			return undefined;
		}
		const displayScale = Math.sqrt(Math.abs(a * d - b * c));
		if (!Number.isFinite(displayScale) || displayScale <= 0) return undefined;

		return {
			width: Math.max(1, Math.round(selection.width / displayScale)),
			height: Math.max(1, Math.round(selection.height / displayScale)),
		};
	}

	async function applyCrop() {
		const selection = cropper?.getCropperSelection();
		const cropperImage = cropper?.getCropperImage();
		if (!selection || !cropperImage || !props.source) return;

		try {
			setIsApplying(true);
			setClientError(undefined);
			const canvas = await selection.$toCanvas(await getSourceScaledCropSize());
			const file = await canvasToFile({
				canvas,
				fileName: sourceName(),
				mimeType: sourceMimeType() ?? props.source.mimeType,
				quality: 0.92,
			});

			const imageRect = cropperImage.getBoundingClientRect();
			const selectionRect = selection.getBoundingClientRect();
			if (imageRect.width <= 0 || imageRect.height <= 0) {
				throw new Error(T()("media.crop.export.failed"));
			}
			const x = Math.max(
				0,
				Math.min(1, (selectionRect.left - imageRect.left) / imageRect.width),
			);
			const y = Math.max(
				0,
				Math.min(1, (selectionRect.top - imageRect.top) / imageRect.height),
			);
			const width = Math.max(
				0.000001,
				Math.min(1 - x, selectionRect.width / imageRect.width),
			);
			const height = Math.max(
				0.000001,
				Math.min(1 - y, selectionRect.height / imageRect.height),
			);

			const applied = await props.onApply(file, sourceProvenance(), {
				x,
				y,
				width,
				height,
				rotation: rotationDegrees(),
				skewX: skewXDegrees(),
				skewY: skewYDegrees(),
			});
			if (applied !== false) {
				props.state.setOpen(false);
			}
		} catch (error) {
			setClientError(
				error instanceof Error
					? error.message
					: T()("media.crop.export.failed"),
			);
		} finally {
			setIsApplying(false);
		}
	}

	// ------------------------------
	// Effects
	createEffect(
		() => (props.state.open ? props.source : undefined),
		(source) => {
			if (!source) return;

			const controller = new AbortController();
			let objectUrl: string | undefined;

			setIsPreparing(true);
			setIsReady(false);
			setClientError(undefined);
			setSourceUrl(undefined);
			setSourceMimeType(undefined);
			setNaturalRatio(null);
			setActiveRatio("free");
			setShowArea(false);
			setRotationDegrees(0);
			setSkewXDegrees(0);
			setSkewYDegrees(0);

			void (async () => {
				try {
					let blob: Blob;
					if (source.file) {
						blob = source.file;
					} else if (source.url) {
						const response = await fetch(
							mediaFetchUrl(getFetchUrl(source.url)),
							{
								credentials: "include",
								signal: controller.signal,
							},
						);
						if (!response.ok) {
							throw new Error(T()("media.crop.download.failed"));
						}
						blob = await response.blob();
					} else {
						throw new Error(T()("media.crop.source.missing"));
					}

					const mimeType = blob.type || source.mimeType || undefined;
					if (!isSupportedCropMimeType(mimeType)) {
						throw new Error(T()("media.crop.unsupported"));
					}

					objectUrl = URL.createObjectURL(blob);
					if (controller.signal.aborted) {
						URL.revokeObjectURL(objectUrl);
						return;
					}

					setSourceMimeType(mimeType);
					setSourceUrl(objectUrl);
					setIsPreparing(false);
				} catch (error) {
					if (error instanceof DOMException && error.name === "AbortError") {
						return;
					}

					setClientError(
						error instanceof Error
							? error.message
							: T()("media.crop.download.failed"),
					);
					setIsPreparing(false);
				}
			})();

			return () => {
				controller.abort();
				if (objectUrl) URL.revokeObjectURL(objectUrl);
			};
		},
	);

	createEffect(
		() => (props.state.open ? sourceUrl() : undefined),
		(url) => {
			if (!url || !stageRef) return;

			const stage = stageRef;
			const controller = new AbortController();
			const isAborted = () => controller.signal.aborted;
			setIsReady(false);

			void (async () => {
				const { default: CropperClass } = await import("cropperjs");
				if (isAborted()) return;

				destroyCropper();
				const image = new Image();
				image.src = url;
				image.alt = sourceName();
				cropper = new CropperClass(image, {
					container: stage,
					template: CROPPER_TEMPLATE,
				});

				const cropperImage = cropper.getCropperImage();
				const loadedImage = await cropperImage?.$ready();
				if (isAborted()) return;

				if (loadedImage?.naturalWidth && loadedImage.naturalHeight) {
					setNaturalRatio(loadedImage.naturalWidth / loadedImage.naturalHeight);
				}
				await waitForAnimationFrame();
				if (isAborted()) return;

				const existingCrop = props.source?.crop;
				if (existingCrop) {
					setRotation(existingCrop.rotation);
					setSkew("x", existingCrop.skewX);
					// oxlint-disable-next-line lucid/comments -- removing flush corrupts the y skew
					// setSkew reads both axes, so the x write has to land first.
					flush();
					setSkew("y", existingCrop.skewY);
					await waitForAnimationFrame();
					if (isAborted()) return;
				}

				applyInitialViewportTransform();
				if (existingCrop) {
					await waitForAnimationFrame();
					if (isAborted()) return;
					const selection = cropper.getCropperSelection();
					const imageRect = cropperImage
						? getCanvasLocalRect(cropperImage)
						: null;
					if (selection && imageRect) {
						selection.$change(
							imageRect.x + existingCrop.x * imageRect.width,
							imageRect.y + existingCrop.y * imageRect.height,
							existingCrop.width * imageRect.width,
							existingCrop.height * imageRect.height,
							Number.NaN,
							true,
						);
					}
				}
				setIsReady(true);
			})();

			return () => {
				controller.abort();
				destroyCropper();
				setIsReady(false);
			};
		},
	);

	createEffect(
		() => props.state.open,
		(open) => {
			if (!open) {
				destroyCropper();
				setClientError(undefined);
				setSourceUrl(undefined);
				setIsPreparing(false);
				setIsApplying(false);
				setIsReady(false);
				setRotationDegrees(0);
				setSkewXDegrees(0);
				setSkewYDegrees(0);
			}
		},
	);

	// ------------------------------
	// Render
	return (
		<Modal.Root
			onOpenAutoFocus={focusPanel}
			open={props.state.open}
			onOpenChange={props.state.setOpen}
			size="lg"
		>
			<div class="image-cropper isolate grid md:grid-cols-[18rem_minmax(0,1fr)]">
				<div class="relative z-10 min-w-0 bg-input rectangle-background md:col-start-2 md:row-start-1">
					<div ref={stageRef} class="image-cropper-stage relative z-10" />
					<Show when={isPreparing()}>
						<Skeleton class="absolute inset-0 z-30 bg-background p-4">
							<span class="skeleton block size-full" />
						</Skeleton>
					</Show>
				</div>
				<div class="image-cropper-controls scrollbar min-w-0 overflow-y-auto scroll-py-4 p-4 md:col-start-1 md:row-start-1 md:border-e md:border-line">
					<div class="mb-4">
						<Modal.Title>
							{props.source?.crop
								? T()("media.crop.edit.title")
								: T()("media.crop.title")}
						</Modal.Title>
						<Modal.Description>
							{props.source?.crop
								? T()("media.crop.edit.description")
								: T()("media.crop.description")}
						</Modal.Description>
					</div>
					<div class="space-y-4">
						<fieldset>
							<legend class="mb-1.5 text-sm font-medium text-subtitle">
								{T()("media.crop.ratio.label")}
							</legend>
							<div class="grid grid-cols-3 md:grid-cols-2 gap-2">
								<For each={RATIO_PRESETS}>
									{(preset) => {
										const disabled = createMemo(
											() =>
												!isReady() ||
												(preset === "original" && naturalRatio() === null),
										);
										return (
											<Button
												type="button"
												variant="outline"
												aria-pressed={
													activeRatio() === preset ? "true" : "false"
												}
												size="sm"

												disabled={disabled()}
												onClick={() => applyRatioPreset(preset)}
											>
												{T()(`media.crop.ratio.${preset}`)}
											</Button>
										);
									}}
								</For>
							</div>
						</fieldset>
						<div>
							<Button
								variant="ghost"
								size="sm"
								class="w-full"
								disabled={!isReady()}
								aria-expanded={showArea() ? "true" : "false"}
								onClick={() => setShowArea((open) => !open)}
							>
								{T()("media.crop.area")}
								<TbOutlineChevronDown
									size={14}
									aria-hidden="true"
									class={showArea() ? "rotate-180" : ""}
								/>
							</Button>
							<Show when={showArea() && isReady() && cropper}>
								{(instance) => (
									<CropAreaControls
										cropper={instance()}
										imageRect={getCanvasLocalRect}
									/>
								)}
							</Show>
						</div>
						<Slider
							id="image-crop-rotation"
							name="image-crop-rotation"
							label={T()("media.crop.rotate.angle")}
							value={[rotationDegrees()]}
							min={-180}
							max={180}
							step={1}
							disabled={!isReady()}
							onChange={([degrees]) => {
								if (degrees === undefined) return;
								setRotation(degrees);
							}}
						/>
						<Slider
							id="image-crop-skew-x"
							name="image-crop-skew-x"
							label={T()("media.crop.skew.x")}
							value={[skewXDegrees()]}
							step={1}
							min={-SKEW_LIMIT_DEGREES}
							max={SKEW_LIMIT_DEGREES}
							disabled={!isReady()}
							onChange={([degrees]) => {
								if (degrees === undefined) return;
								setSkew("x", degrees);
							}}
						/>
						<Slider
							id="image-crop-skew-y"
							name="image-crop-skew-y"
							label={T()("media.crop.skew.y")}
							value={[skewYDegrees()]}
							step={1}
							min={-SKEW_LIMIT_DEGREES}
							max={SKEW_LIMIT_DEGREES}
							disabled={!isReady()}
							onChange={([degrees]) => {
								if (degrees === undefined) return;
								setSkew("y", degrees);
							}}
						/>
					</div>
				</div>
			</div>
			<Modal.Footer error={clientError()}>
				<Modal.Actions>
					<Button
						type="button"
						variant="outline"
						size="md"
						onClick={() => props.state.setOpen(false)}
					>
						{T()("common.cancel")}
					</Button>
					<Button
						type="button"
						variant="primary"
						size="md"
						loading={isApplying()}
						disabled={!canApply()}
						onClick={() => {
							void applyCrop();
						}}
					>
						{T()("media.crop.apply")}
					</Button>
				</Modal.Actions>
			</Modal.Footer>
		</Modal.Root>
	);
};

export default ImageCropEditorModal;
