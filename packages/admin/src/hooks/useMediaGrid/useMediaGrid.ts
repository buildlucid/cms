import type { Media, MediaFolder } from "@types";
import { type Accessor, createSignal } from "solid-js";
import {
	type DragPoint,
	usePointerDrag,
} from "@/hooks/usePointerDrag/usePointerDrag";
import type { TableSelection } from "@/hooks/useTableSelection/useTableSelection";
import { mediaSelectionRange } from "@/utils/media-selection";

export type MediaMove = {
	mode: "media" | "folder";
	itemId: number;
	target: MediaFolder;
};

type Selection = Pick<TableSelection<Media>, "isSelected" | "set" | "toggle">;

interface MediaGridOptions {
	files: Accessor<Media[]>;
	selection: Selection;
	anchorId: Accessor<number | undefined>;
	/** Restore the previous order when the user cancels a sweep. */
	captureSelection: () => () => void;
	disabled: Accessor<boolean>;
	move?: {
		folders: Accessor<MediaFolder[]>;
		onDrop: (move: MediaMove) => void;
	};
}

const INTERACTIVE =
	"button:not([data-drag-handle]), a, input, select, textarea, [contenteditable], [data-no-drag]";

/** Keep the grid in place while a presentation-only copy tracks the pointer. */
const createPreview = (element: HTMLElement) => {
	const preview = element.cloneNode(true);
	if (!(preview instanceof HTMLElement)) {
		throw new Error("Missing drag preview");
	}
	const bounds = element.getBoundingClientRect();
	preview.inert = true;
	preview.dataset.dragging = "";
	preview.removeAttribute("data-media-folder");
	preview.removeAttribute("data-media-card");
	preview.removeAttribute("id");
	for (const node of preview.querySelectorAll("[id]")) {
		node.removeAttribute("id");
	}
	Object.assign(preview.style, {
		position: "fixed",
		left: `${bounds.left}px`,
		top: `${bounds.top}px`,
		width: `${bounds.width}px`,
		height: `${bounds.height}px`,
		margin: "0",
		listStyle: "none",
		pointerEvents: "none",
		zIndex: "50",
		willChange: "transform",
	});

	element.style.visibility = "hidden";
	document.body.append(preview);
	return preview;
};

/** A stroke always adds or always removes. Crossing a card a second time has no effect. */
const startSelection = (
	grid: HTMLElement,
	origin: DragPoint,
	first: Media,
	options: MediaGridOptions,
	selecting: boolean,
) => {
	const files = new Map(options.files().map((file) => [file.id, file]));
	const restore = options.captureSelection();
	let previous = origin;
	const visit = (file: Media) => {
		files.delete(file.id);
		if (options.selection.isSelected(file) === selecting) return;
		options.selection.set([file], selecting);
	};
	visit(first);

	return {
		move(point: DragPoint) {
			if (files.size === 0) return;
			//* Sample between events so a fast sweep can't skip the middle of a row.
			const dx = point.x - previous.x;
			const dy = point.y - previous.y;
			const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 32));
			for (let i = 1; i <= steps; i++) {
				const card = document
					.elementFromPoint(
						previous.x + (dx * i) / steps,
						previous.y + (dy * i) / steps,
					)
					?.closest<HTMLElement>("[data-media-card]");
				if (!card || !grid.contains(card)) continue;
				const file = files.get(Number(card.dataset.mediaCard));
				if (file) visit(file);
			}
			previous = point;
		},
		end(commit: boolean) {
			if (!commit) restore();
		},
	};
};

/** File checkboxes always sweep. The card itself can move only when it has a destination. */
export const useMediaGrid = (options: MediaGridOptions) => {
	// ----------------------------------------
	// State & Hooks
	const press = usePointerDrag();
	const [overFolder, setOverFolder] = createSignal<number>();

	// ----------------------------------------
	// Handlers
	const startMove = (
		card: HTMLElement,
		origin: DragPoint,
		item: Omit<MediaMove, "target">,
		destinations: MediaFolder[],
	) => {
		const preview = createPreview(card);
		let target: MediaFolder | undefined;
		return {
			move(point: DragPoint) {
				preview.style.transform = `translate3d(${point.x - origin.x}px,${point.y - origin.y}px,0)`;
				const folder = document
					.elementFromPoint(point.x, point.y)
					?.closest<HTMLElement>("[data-media-folder]");
				const id = Number(folder?.dataset.mediaFolder);
				target = destinations.find((folder) => folder.id === id);
				setOverFolder(target?.id);
			},
			end(commit: boolean) {
				preview.remove();
				card.style.visibility = "";
				setOverFolder(undefined);
				if (commit && target && !options.disabled()) {
					options.move?.onDrop({ ...item, target });
				}
			},
		};
	};
	const onSelect = (item: Media, range: boolean) => {
		if (options.disabled()) return;
		if (range) {
			const files = mediaSelectionRange(
				options.files(),
				options.anchorId(),
				item,
			);
			if (files.length > 1) {
				options.selection.set(files, true);
				return;
			}
		}
		options.selection.toggle(item);
	};
	const onPointerDown = (event: PointerEvent) => {
		const grid = event.currentTarget;
		const source = event.target;
		if (
			!(grid instanceof HTMLElement) ||
			!(source instanceof Element) ||
			options.disabled()
		) {
			return;
		}
		const checkbox = source.closest("[data-media-select]");
		if (!checkbox && source.closest(INTERACTIVE)) return;
		const card = source.closest<HTMLElement>(
			"[data-media-card], [data-media-folder]",
		);
		if (!card || card.querySelector("[data-drag-handle]:disabled")) return;
		const mode = card.dataset.mediaFolder ? "folder" : "media";
		const itemId = Number(card.dataset.mediaFolder ?? card.dataset.mediaCard);
		const destinations = options.move
			?.folders()
			.filter((folder) => mode !== "folder" || folder.id !== itemId);
		if (destinations?.length && !checkbox && !event.shiftKey) {
			press(event, grid, (origin) =>
				startMove(card, origin, { mode, itemId }, destinations),
			);
			return;
		}
		if (mode !== "media") return;
		const first = options.files().find((file) => file.id === itemId);
		if (!first) return;
		const toggle = checkbox || event.shiftKey || !options.move;
		const selecting = !toggle || !options.selection.isSelected(first);
		press(event, grid, (origin) =>
			startSelection(grid, origin, first, options, selecting),
		);
	};
	return { onSelect, onPointerDown, overFolder };
};
