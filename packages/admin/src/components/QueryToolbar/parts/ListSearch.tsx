import { debounce } from "@solid-primitives/scheduled";
import { createFormatForDisplay, createHotkey } from "@tanstack/solid-hotkeys";
import { TbOutlineSearch, TbOutlineX } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	onCleanup,
	Show,
} from "solid-js";
import type { FilterField } from "@/components/FilterPanel/FilterPanel";
import { formatFilterLabel } from "@/components/FilterPanel/utils/filter-fields";
import Kbd from "@/components/Kbd/Kbd";
import type { QueryStateResponse } from "@/hooks/useQueryState/useQueryState";
import T from "@/translations";
import { inModal, shortcuts } from "@/utils/shortcuts";

/** Edits the same contains condition as the filter builder. */
const ListSearch: Component<{
	field: FilterField;
	queryState: QueryStateResponse;
	advanced: boolean;
	onOpenFilters: () => void;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	let input: HTMLInputElement | undefined;
	const formatForDisplay = createFormatForDisplay();
	const committed = createMemo(() => {
		if (props.advanced) return "";
		const value = props.queryState.getFilter(props.field.key)?.value;
		return typeof value === "string" ? value : "";
	});
	const [value, setValue] = createSignal(committed);

	// ----------------------------------------
	// Memos
	const label = createMemo(() =>
		T()("listing.search", {
			field: formatFilterLabel(props.field.label, "inline"),
		}),
	);

	// ----------------------------------------
	// Functions
	const commit = (text: string) => {
		if (props.advanced || text === committed()) return;
		const value = text.trim() ? text : undefined;
		props.queryState.setParams({
			filters: {
				[props.field.key]: { value, operator: value ? "contains" : undefined },
			},
			pagination: { page: 1, perPage: props.queryState.pagination().perPage },
		});
	};
	const schedule = debounce(commit, 300);
	const flush = () => {
		schedule.clear();
		commit(value());
	};
	const clear = () => {
		schedule.clear();
		setValue("");
		commit("");
		input?.focus();
	};

	// ----------------------------------------
	// Effects
	createHotkey(
		shortcuts.searchList.hotkey,
		() => {
			if (
				inModal() &&
				(!input?.closest('[role="dialog"]') ||
					input.closest("[aria-hidden=true]"))
			) {
				return;
			}
			if (props.advanced) props.onOpenFilters();
			else input?.select();
		},
		{ conflictBehavior: "allow" },
	);
	createEffect(committed, (text) => {
		schedule.clear();
		setValue(text);
	});
	onCleanup(() => schedule.clear());

	// ----------------------------------------
	// Render
	return (
		<div
			data-list-search
			class="@container/search flex h-8 pointer-coarse:h-10 min-w-0 flex-1 items-center rounded-md border field-border bg-input pe-[3px] ps-2.5 focus-field @2xl/header:w-60 @2xl/header:flex-none"
		>
			<TbOutlineSearch
				size={15}
				class="shrink-0 text-icon @max-[11rem]/search:hidden"
			/>
			<input
				ref={input}
				type="text"
				inputmode="search"
				aria-label={label()}
				readonly={props.advanced}
				placeholder={props.advanced ? T()("listing.search.advanced") : label()}
				title={props.advanced ? T()("listing.search.advanced") : label()}
				onClick={() => {
					if (props.advanced) props.onOpenFilters();
				}}
				value={value()}
				class="h-full min-w-0 flex-1 bg-transparent px-2 @max-[11rem]/search:ps-0 text-ui text-title text-ellipsis outline-none read-only:cursor-pointer placeholder:text-muted pointer-coarse:text-base"
				onInput={(event) => {
					const next = event.currentTarget.value;
					setValue(next);
					schedule(next);
				}}
				onBlur={flush}
				onKeyDown={(event) => {
					if (event.isComposing) return;
					if (props.advanced) {
						if (event.key === "Enter") props.onOpenFilters();
						return;
					}
					if (event.key === "Escape" && value()) {
						event.preventDefault();
						clear();
					} else if (event.key === "Enter") {
						flush();
					}
				}}
			/>
			<Show
				when={value()}
				fallback={
					<span
						aria-hidden="true"
						class="hidden size-6 shrink-0 items-center justify-center @2xl/header:flex pointer-coarse:hidden"
					>
						<Kbd>{formatForDisplay(shortcuts.searchList.hotkey)}</Kbd>
					</span>
				}
			>
				<button
					type="button"
					class="flex size-6 pointer-coarse:size-8 shrink-0 items-center justify-center rounded-sm text-muted hover:bg-card-hover hover:text-title focus-ring-inset"
					aria-label={T()("common.clear")}
					onClick={clear}
				>
					<TbOutlineX size={14} />
				</button>
			</Show>
		</div>
	);
};

export default ListSearch;
