import { TbOutlineChevronDown } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createSignal,
	createUniqueId,
	Show,
} from "solid-js";
import Button from "@/components/Button/Button";
import T from "@/translations";

interface ExpandableTextProps {
	id?: string;
	text: string;
	lines?: number;
}

/** Reveals long text in place, including on devices without hover. */
const ExpandableText: Component<ExpandableTextProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [expanded, setExpanded] = createSignal(false);
	const [expandable, setExpandable] = createSignal(false);
	const fallbackId = createUniqueId();
	const id = () => props.id ?? fallbackId;
	const lines = () => props.lines ?? 2;
	let content!: HTMLDivElement;

	// ----------------------------------------
	// Effects
	createEffect(
		() => props.text,
		() => {
			setExpanded(false);
		},
	);
	createEffect(lines, (count) => {
		//* Measure the unclipped text, including after the font or available width changes.
		const measure = () => {
			const lineHeight = Number.parseFloat(
				getComputedStyle(content).lineHeight,
			);
			const overflows = content.scrollHeight > lineHeight * count + 1;
			setExpandable(overflows);
			if (!overflows) setExpanded(false);
		};
		const observer = new ResizeObserver(measure);
		observer.observe(content);
		measure();
		return () => observer.disconnect();
	});

	// ----------------------------------------
	// Render
	return (
		<div class="min-w-0 text-sm leading-5 wrap-anywhere">
			<div
				id={id()}
				class="overflow-hidden"
				style={{ "max-height": expanded() ? undefined : `${lines()}lh` }}
			>
				<div ref={content}>{props.text}</div>
			</div>
			<Show when={expandable()}>
				<Button
					type="button"
					variant="ghost"
					size="xs"
					class="-ms-2 mt-0.5"
					aria-expanded={expanded() ? "true" : "false"}
					aria-controls={id()}
					onClick={() => setExpanded((value) => !value)}
				>
					{T()(expanded() ? "common.show_less" : "common.show_more")}
					<TbOutlineChevronDown
						size={13}
						aria-hidden="true"
						class={{ "rotate-180": expanded() }}
					/>
				</Button>
			</Show>
		</div>
	);
};

export default ExpandableText;
