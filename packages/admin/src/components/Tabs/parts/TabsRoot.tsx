import type { JSX } from "@solidjs/web";
import {
	createEffect,
	createMemo,
	createSignal,
	For,
	onCleanup,
	onSettled,
	Show,
} from "solid-js";
import Tooltip from "@/components/Tooltip/Tooltip";
import {
	tabsItemClasses,
	tabsListClasses,
	tabsRootClasses,
	tabsScrollerClasses,
	type TabsSize,
	type TabsVariant,
} from "../tabsClasses";
import { TabsScrollButton } from "./TabsScrollButton";

//* the scroll buttons' fade, which a tab scrolled into view keeps clear of
const SCROLL_FADE_WIDTH = 48;

export interface TabsItem<TValue extends string = string> {
	value: TValue;
	label: JSX.Element;
	/** Shown before the label. */
	icon?: JSX.Element;
	/** Renders the tab as a link. */
	href?: string;
	id?: string;
	onClick?: () => void;
	/** @default true */
	show?: boolean;
	disabled?: boolean;
	/** Uses the danger style. */
	invalid?: boolean;
	class?: string;
}

/** An icon-only tab with a label for its tooltip and accessible name. */
export type TabsIconItem<TValue extends string = string> = TabsItem<TValue> & {
	label: string;
	icon: JSX.Element;
};

interface TabsRootBaseProps<TValue extends string> {
	/** Defaults to the first tab. `null` selects none. */
	value?: TValue | null;
	onChange?: (_value: NoInfer<TValue>) => void;
	/** Names the tabs for screen readers. */
	label?: string;
	/**
	 * `underline` suits tabs that section the content below them, as its labels line up with that
	 * content. It always fills its row.
	 * @default "segmented"
	 */
	variant?: TabsVariant;
	/**
	 * For segmented tabs, `xs` suits toolbars and `sm` page headers.
	 * Underline tabs use "sm" in drawers and "md" below page headers.
	 * @default "md" for segmented tabs, "sm" for underline tabs.
	 */
	size?: TabsSize;
	fullWidth?: boolean;
	/** Makes each tab the same width. Implies `fullWidth`. */
	stretch?: boolean;
	class?: string;
}

/** Infers tab values for `onChange` from `items` and `value`. */
export type TabsRootProps<TValue extends string = string> =
	TabsRootBaseProps<TValue> &
		(
			| { items: TabsItem<TValue>[]; iconOnly?: false }
			| {
					items: TabsIconItem<TValue>[];
					/** Shows icons with tooltips. */
					iconOnly: true;
			  }
		);

/** Tabs for switching between views. Arrow keys move between them. */
export const TabsRoot = <TValue extends string>(
	props: TabsRootProps<TValue>,
): JSX.Element => {
	// ----------------------------------------
	// State
	const [canScrollStart, setCanScrollStart] = createSignal(false);
	const [canScrollEnd, setCanScrollEnd] = createSignal(false);

	let scrollerRef!: HTMLDivElement;
	let listRef!: HTMLUListElement;
	const itemRefs = new Map<TValue, HTMLElement>();

	// ----------------------------------------
	// Memos
	const variant = createMemo(() => props.variant ?? "segmented");
	const underline = createMemo(() => variant() === "underline");
	const size = createMemo(() => props.size ?? (underline() ? "sm" : "md"));
	const stretch = createMemo(() => props.stretch === true);
	const fill = createMemo(() => props.fullWidth === true || stretch());
	const items = createMemo(() => {
		const all: TabsItem<TValue>[] = props.items;
		return all.filter((item) => item.show !== false);
	});
	//* links navigate rather than show a panel, so they skip the tab roles
	const isNavigation = createMemo(() => items().some((item) => item.href));
	const activeKey = createMemo(() => {
		const requestedKey = props.value;
		if (requestedKey === null) return undefined;
		if (requestedKey && items().some((item) => item.value === requestedKey)) {
			return requestedKey;
		}
		return items().find((item) => !item.disabled)?.value;
	});
	//* Keep one tab reachable even when the selected option becomes unavailable.
	const focusKey = createMemo(() => {
		const active = activeKey();
		return items().some((item) => item.value === active && !item.disabled)
			? active
			: items().find((item) => !item.disabled)?.value;
	});

	// ----------------------------------------
	// Functions
	//* scrollLeft runs negative right to left, so the distance scrolled is its size
	const updateScrollEdges = () => {
		const scrolled = Math.abs(scrollerRef.scrollLeft);
		setCanScrollStart(scrolled > 1);
		setCanScrollEnd(
			scrolled + scrollerRef.clientWidth < scrollerRef.scrollWidth - 1,
		);
	};
	//* Keep the selected tab clear of the scroll controls, including after a resize.
	const scrollToItem = (key: TValue | undefined, instant = false) => {
		const item = key ? itemRefs.get(key) : undefined;
		if (!item || scrollerRef.scrollWidth <= scrollerRef.clientWidth) return;

		const scrollerRect = scrollerRef.getBoundingClientRect();
		const itemRect = item.getBoundingClientRect();
		const before = itemRect.left - (scrollerRect.left + SCROLL_FADE_WIDTH);
		const after = itemRect.right - (scrollerRect.right - SCROLL_FADE_WIDTH);
		const left = before < 0 ? before : Math.max(after, 0);

		//* An absolute target replaces an in-progress scroll, even with zero offset.
		scrollerRef.scrollTo({
			left: scrollerRef.scrollLeft + left,
			behavior: instant ? "instant" : undefined,
		});
	};
	const isRtl = () => getComputedStyle(scrollerRef).direction === "rtl";
	const scrollPage = (edge: "start" | "end") => {
		const towardsStart = edge === "start";
		const distance = scrollerRef.clientWidth * 0.75;
		scrollerRef.scrollBy({
			left: towardsStart !== isRtl() ? -distance : distance,
		});
	};
	//* arrow keys select the next tab, wrapping round, as tabs do
	const moveFocus = (event: KeyboardEvent, value: TValue) => {
		const enabled = items().filter((item) => !item.disabled);
		const index = enabled.findIndex((item) => item.value === value);
		const count = enabled.length;
		if (index === -1) return;

		const forward = isRtl() ? "ArrowLeft" : "ArrowRight";
		const backward = isRtl() ? "ArrowRight" : "ArrowLeft";
		const next = {
			[forward]: (index + 1) % count,
			[backward]: (index - 1 + count) % count,
			Home: 0,
			End: count - 1,
		}[event.key];
		const item = next === undefined ? undefined : enabled[next];
		if (!item) return;

		event.preventDefault();
		handleSelect(item);
		//* Keep focus from interrupting the tab's scroll.
		itemRefs.get(item.value)?.focus({ preventScroll: true });
	};
	const handleSelect = (item: TabsItem<TValue>) => {
		if (item.disabled) return;
		props.onChange?.(item.value);
		item.onClick?.();
	};

	// ----------------------------------------
	// Effects
	onSettled(() => {
		const measure = () => {
			scrollToItem(activeKey(), true);
			updateScrollEdges();
		};
		measure();
		if (typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(measure);
		observer.observe(scrollerRef);
		observer.observe(listRef);
		return () => observer.disconnect();
	});
	createEffect(
		activeKey,
		(key) => {
			scrollToItem(key);
		},
		{ defer: true },
	);

	// ----------------------------------------
	// Render
	return (
		<div
			data-tabs
			data-tabs-variant={variant()}
			class={tabsRootClasses(variant(), size(), fill(), props.class)}
		>
			<div
				ref={scrollerRef}
				data-tabs-scroller
				class={tabsScrollerClasses(variant())}
				onScroll={updateScrollEdges}
			>
				<ul
					ref={listRef}
					data-tabs-list
					class={tabsListClasses(variant(), stretch())}
					role={isNavigation() ? undefined : "tablist"}
					aria-label={props.label}
				>
					<For each={items()}>
						{(item) => {
							const setItemRef = (element: HTMLElement) => {
								itemRefs.set(item.value, element);
							};
							onCleanup(() => {
								itemRefs.delete(item.value);
							});
							const itemClass = () =>
								tabsItemClasses(
									variant(),
									size(),
									stretch(),
									activeKey() === item.value,
									item.invalid === true,
									item.class,
								);
							const content = () => (
								<>
									{item.icon}
									<Show when={props.iconOnly} fallback={item.label}>
										<span class="sr-only">{item.label}</span>
									</Show>
								</>
							);
							const tabProps = {
								ref: setItemRef,
								get id() {
									return item.id;
								},
								"data-tabs-item": "",
								get class() {
									return itemClass();
								},
								get disabled() {
									return item.disabled;
								},
								onClick: () => handleSelect(item),
								onFocus: () => scrollToItem(item.value, true),
								onKeyDown: (event: KeyboardEvent) =>
									moveFocus(event, item.value),
								role: "tab",
								get "aria-selected"() {
									return activeKey() === item.value ? "true" : "false";
								},
								get tabindex() {
									return focusKey() === item.value ? 0 : -1;
								},
							} satisfies JSX.ButtonHTMLAttributes<HTMLButtonElement>;

							return (
								<li role={isNavigation() ? undefined : "presentation"}>
									<Show
										when={item.href}
										fallback={
											props.iconOnly ? (
												<Tooltip
													content={
														typeof item.label === "string"
															? item.label
															: undefined
													}
													{...tabProps}
												>
													{content()}
												</Tooltip>
											) : (
												<button type="button" {...tabProps}>
													{content()}
												</button>
											)
										}
									>
										{(href) => (
											<a
												ref={setItemRef}
												id={item.id}
												data-tabs-item
												class={itemClass()}
												href={item.disabled ? undefined : href()}
												role={item.disabled ? "link" : undefined}
												aria-disabled={item.disabled ? "true" : undefined}
												onClick={() => handleSelect(item)}
												onFocus={() => scrollToItem(item.value, true)}
												aria-current={
													activeKey() === item.value ? "page" : undefined
												}
											>
												{content()}
											</a>
										)}
									</Show>
								</li>
							);
						}}
					</For>
				</ul>
			</div>
			<Show when={canScrollStart()}>
				<TabsScrollButton
					edge="start"
					variant={variant()}
					size={size()}
					onClick={() => scrollPage("start")}
				/>
			</Show>
			<Show when={canScrollEnd()}>
				<TabsScrollButton
					edge="end"
					variant={variant()}
					size={size()}
					onClick={() => scrollPage("end")}
				/>
			</Show>
		</div>
	);
};
