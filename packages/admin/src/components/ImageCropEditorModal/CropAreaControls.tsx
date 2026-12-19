import type Cropper from "cropperjs";
import { type Component, createSignal, For, onSettled, Show } from "solid-js";
import Slider from "@/components/Slider/Slider";
import T from "@/translations";

const dimensions = ["width", "height", "x", "y"] as const;
type Dimension = (typeof dimensions)[number];
type Rectangle = Record<Dimension, number>;

/** An alternative to dragging the crop handles. Percentages refer to the displayed image. */
const CropAreaControls: Component<{
	cropper: Cropper;
	imageRect: (element: Element) => Rectangle | null;
}> = (props) => {
	// ----------------------------------------
	// State
	const [area, setArea] = createSignal<Rectangle>();

	// ----------------------------------------
	// Functions
	const label = (key: Dimension) => {
		if (key === "x") return T()("media.position.horizontal");
		if (key === "y") return T()("media.position.vertical");
		return key === "width" ? T()("media.crop.width") : T()("media.crop.height");
	};
	const bounds = () => {
		const image = props.cropper.getCropperImage();
		return image && props.imageRect(image);
	};
	const limit = (key: Dimension, values: Rectangle) => {
		if (key === "x") return Math.max(0, 100 - values.width);
		if (key === "y") return Math.max(0, 100 - values.height);
		return 100;
	};
	const read = () => {
		const selection = props.cropper.getCropperSelection();
		const image = bounds();
		if (!selection || !image?.width || !image.height) return;
		setArea({
			x: Math.round(((selection.x - image.x) * 100) / image.width),
			y: Math.round(((selection.y - image.y) * 100) / image.height),
			width: Math.round((selection.width * 100) / image.width),
			height: Math.round((selection.height * 100) / image.height),
		});
	};
	const update = (key: Dimension, percent: number) => {
		const selection = props.cropper.getCropperSelection();
		const image = bounds();
		if (!selection || !image) return;
		const ratio = selection.aspectRatio;
		const fraction = percent / 100;
		let { x, y, width, height } = selection;
		if (key === "x") x = image.x + image.width * fraction;
		if (key === "y") y = image.y + image.height * fraction;
		if (key === "width") {
			width = image.width * fraction;
			if (ratio) height = width / ratio;
		}
		if (key === "height") {
			height = image.height * fraction;
			if (ratio) width = height * ratio;
		}
		const scale = Math.min(1, image.width / width, image.height / height);
		width *= scale;
		height *= scale;
		selection.$change(
			Math.max(image.x, Math.min(x, image.x + image.width - width)),
			Math.max(image.y, Math.min(y, image.y + image.height - height)),
			width,
			height,
			ratio,
		);
		read();
	};
	// ----------------------------------------
	// Lifecycle
	onSettled(() => {
		const selection = props.cropper.getCropperSelection();
		const image = props.cropper.getCropperImage();
		if (!selection || !image) return;
		read();
		// oxlint-disable-next-line lucid/comments -- synchronous read sees stale coordinates
		// Cropper dispatches both events before it writes the new coordinates, so read on the next frame.
		let frame: number;
		const sync = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(read);
		};
		selection.addEventListener("change", sync);
		image.addEventListener("transform", sync);
		return () => {
			cancelAnimationFrame(frame);
			selection.removeEventListener("change", sync);
			image.removeEventListener("transform", sync);
		};
	});

	// ----------------------------------------
	// Render
	return (
		<Show when={area()}>
			{(values) => (
				<div class="mt-3 space-y-3">
					<For each={dimensions}>
						{(key) => (
							<Slider
								id={`image-crop-${key}`}
								name={`image-crop-${key}`}
								label={label(key)}
								min={key === "x" || key === "y" ? 0 : 1}
								max={limit(key, values())}
								step={1}
								value={[values()[key]]}
								disabled={limit(key, values()) === 0}
								onChange={([value]) => {
									if (value === undefined) return;
									update(key, value);
								}}
							/>
						)}
					</For>
				</div>
			)}
		</Show>
	);
};
export default CropAreaControls;
