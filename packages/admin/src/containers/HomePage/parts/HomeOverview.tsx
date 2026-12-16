import { Dynamic } from "@solidjs/web";
import type { HomeWidgetPreference } from "@types";
import classnames from "classnames";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	For,
	Show,
} from "solid-js";
import DragDrop from "@/components/DragDrop/DragDrop";
import EmptyState from "@/components/EmptyState/EmptyState";
import type { HomeWidgetSize } from "@/components/HomeWidgets/types";
import type { HomeWidget } from "@/components/HomeWidgets/widgets";
import { homeWidgets } from "@/components/HomeWidgets/widgets";
import useGetCollections from "@/services/api/collections/useGetAll";
import userPreferencesStore from "@/store/userPreferencesStore/userPreferencesStore";
import T from "@/translations";
import { type HomeLayoutItem, resolveHomeLayout } from "@/utils/home-layout";
import homeMemory from "@/utils/home-memory";
import HomeCustomizeBar from "./HomeCustomizeBar";
import HomeWidgetControls from "./HomeWidgetControls";

const dragKey = "home-widgets";

const spans: Record<HomeWidgetSize, string> = {
	sm: "@2xl/home:col-span-6 @4xl/home:col-span-4",
	md: "@2xl/home:col-span-6",
	lg: "@2xl/home:col-span-12 @4xl/home:col-span-8",
	full: "@2xl/home:col-span-12",
};

/**
 * The widget grid on Home's Overview view. While `editing`, changes go into a
 * draft that is only saved when the user is done.
 */
const HomeOverview: Component<{
	editing: boolean;
	onFinish: () => void;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	let widgetMenu: HTMLElement | undefined;
	//* undefined is unchanged, `{ widgets: undefined }` is a reset to the defaults
	const [draft, setDraft] = createSignal<{
		widgets: HomeWidgetPreference[] | undefined;
	}>();

	// ----------------------------------------
	// Queries
	const collections = useGetCollections({ queryParams: {} });

	// ----------------------------------------
	// Memos
	//* some widgets can't tell whether they are available until collections load. Until then, the
	//* ones shown last time hold their place, so the grid doesn't move when collections land
	const available = createMemo(() => {
		const remembered = collections.isLoading ? homeMemory.widgets() : undefined;
		return homeWidgets.filter(
			(widget) =>
				remembered?.includes(widget.key) ||
				widget.available({ collections: collections.data?.data }),
		);
	});
	const layout = createMemo(() => {
		const current = draft();
		return resolveHomeLayout(
			available(),
			props.editing && current
				? current.widgets
				: userPreferencesStore.getHomeWidgets(),
		);
	});
	const items = createMemo(
		() => new Map(layout().map((item) => [item.widget.key, item])),
	);
	//* keys keep each widget mounted while the layout around it changes
	const shownKeys = createMemo(() =>
		layout()
			.filter((item) => !item.hidden)
			.map((item) => item.widget.key),
	);

	// ----------------------------------------
	// Functions
	const toPreferences = (layoutItems: HomeLayoutItem<HomeWidget>[]) =>
		layoutItems.map((item): HomeWidgetPreference => ({
			key: item.widget.key,
			size: item.size,
			hidden: item.hidden,
		}));
	const change = (
		update: (widgets: HomeWidgetPreference[]) => HomeWidgetPreference[],
	) => {
		setDraft({ widgets: update(toPreferences(layout())) });
	};
	const swap = (key: string, targetKey: string) => {
		change((widgets) => {
			const from = widgets.findIndex((widget) => widget.key === key);
			const to = widgets.findIndex((widget) => widget.key === targetKey);
			if (from === -1 || to === -1) return widgets;
			const next = [...widgets];
			[next[from], next[to]] = [next[to], next[from]];
			return next;
		});
	};
	const update = (key: string, values: Partial<HomeWidgetPreference>) => {
		change((widgets) =>
			widgets.map((widget) =>
				widget.key === key ? { ...widget, ...values } : widget,
			),
		);
	};
	//* widgets turned on go to the end, where they are easy to spot
	const toggle = (key: string, shown: boolean) => {
		if (!shown) {
			update(key, { hidden: true });
			return;
		}
		change((widgets) => [
			...widgets.filter((widget) => widget.key !== key),
			{ ...widgets.find((widget) => widget.key === key), key, hidden: false },
		]);
	};
	const finish = (save: boolean) => {
		const current = draft();
		if (save && current) {
			//* preserve settings for widgets that are temporarily unavailable
			const keys = new Set(current.widgets?.map((widget) => widget.key));
			const unavailable = (userPreferencesStore.getHomeWidgets() ?? []).filter(
				(widget) => !keys.has(widget.key),
			);
			userPreferencesStore.setHomeWidgets(
				current.widgets && [...current.widgets, ...unavailable],
			);
		}
		setDraft(undefined);
		props.onFinish();
	};

	// ----------------------------------------
	// Effects
	createEffect(
		() =>
			collections.isSuccess
				? available().map((widget) => widget.key)
				: undefined,
		(keys) => {
			if (keys) homeMemory.rememberWidgets(keys);
		},
	);

	// ----------------------------------------
	// Render
	return (
		<div class="@container/home flex grow flex-col gap-4">
			<Show when={props.editing}>
				<HomeCustomizeBar
					menuRef={(element) => {
						widgetMenu = element;
						requestAnimationFrame(() => element.focus({ preventScroll: true }));
					}}
					widgets={layout()}
					onToggle={toggle}
					onReset={() => setDraft({ widgets: undefined })}
					onCancel={() => finish(false)}
					onDone={() => finish(true)}
				/>
			</Show>
			<Show
				when={shownKeys().length > 0}
				fallback={
					<EmptyState
						class="grow"
						title={T()("home.overview.empty.title")}
						description={
							props.editing
								? T()("home.customize.empty")
								: T()("home.overview.empty.description")
						}
					/>
				}
			>
				<DragDrop
					order={shownKeys()}
					sortOrder={swap}
					animationMode="web-animation"
				>
					{({ dragDrop }) => (
						<div class="grid grid-cols-1 gap-4 @2xl/home:grid-cols-12">
							<For each={shownKeys()}>
								{(key) => (
									<Show when={items().get(key)}>
										{(item) => (
											<div
												data-dragkey={dragKey}
												data-dragref={key}
												class={classnames(
													"@container/widget flex min-w-0 flex-col gap-1.5",
													spans[item().size],
													{
														"select-none cursor-grab active:cursor-grabbing":
															props.editing,
														"opacity-50": dragDrop.getDragging()?.ref === key,
													},
												)}
												onPointerDown={(event) =>
													props.editing &&
													dragDrop.onPointerDown(event, {
														ref: key,
														key: dragKey,
													})
												}
											>
												<Show when={props.editing}>
													<HomeWidgetControls
														reorder={dragDrop.getReorderProps(key)}
														label={item().widget.label()}
														size={item().size}
														sizes={item().widget.sizes}
														dropTarget={
															dragDrop.getDraggingTarget()?.ref === key &&
															dragDrop.getDragging()?.ref !== key
														}
														onResize={(size) => update(key, { size })}
														onHide={() => {
															update(key, { hidden: true });
															widgetMenu?.focus({ preventScroll: true });
														}}
													/>
												</Show>
												<div
													class={classnames("@container grow", {
														"pointer-events-none opacity-70": props.editing,
													})}
													inert={props.editing}
												>
													<Dynamic
														component={item().widget.component}
														size={item().size}
													/>
												</div>
											</div>
										)}
									</Show>
								)}
							</For>
						</div>
					)}
				</DragDrop>
			</Show>
		</div>
	);
};

export default HomeOverview;
