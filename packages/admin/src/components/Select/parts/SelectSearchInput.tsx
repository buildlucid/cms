import { debounce } from "@solid-primitives/scheduled";
import { TbOutlineX } from "solid-icons/tb";
import {
	type Component,
	createMemo,
	createSignal,
	onSettled,
	Show,
} from "solid-js";
import Spinner from "@/components/Spinner/Spinner";
import T from "@/translations";
import type { SelectSearch } from "../Select";

const SelectSearchInput: Component<{ search: SelectSearch }> = (props) => {
	// ----------------------------------------
	// State
	let input: HTMLInputElement | undefined;
	const value = createMemo(() => props.search.value);
	const [draft, setDraft] = createSignal(value);

	// ----------------------------------------
	// Functions
	const update = debounce((query: string) => props.search.onChange(query), 300);
	const onKeyDown = (event: KeyboardEvent) => {
		if (
			event.key !== "Escape" &&
			event.key !== "ArrowDown" &&
			event.key !== "ArrowUp"
		) {
			event.stopPropagation();
		}
	};
	const clear = () => {
		update.clear();
		setDraft("");
		props.search.onChange("");
		input?.focus();
	};

	// ----------------------------------------
	// Effects
	onSettled(() => () => {
		update.clear();
		if (props.search.value) props.search.onChange("");
	});

	// ----------------------------------------
	// Render
	return (
		<div
			data-select-search
			class="sticky -top-1.5 z-10 -mx-1.5 -mt-1.5 bg-popover p-1.5"
		>
			<div class="relative">
				<input
					ref={input}
					type="text"
					class="field-control h-8 ps-2.5 pe-8 pointer-coarse:pe-10"
					placeholder={props.search.placeholder || T()("common.search")}
					aria-label={props.search.placeholder || T()("common.search")}
					value={draft()}
					onKeyDown={onKeyDown}
					onInput={(event) => {
						setDraft(event.currentTarget.value);
						update(event.currentTarget.value);
					}}
				/>
				<div class="absolute inset-y-0 end-1 flex w-6 items-center justify-center pointer-coarse:w-8">
					<Show
						when={props.search.loading}
						fallback={
							<Show when={draft()}>
								<button
									type="button"
									class="focus-ring flex size-6 pointer-coarse:size-8 items-center justify-center rounded text-icon transition-colors hover:bg-card-hover hover:text-icon-hover"
									aria-label={T()("common.clear")}
									onClick={clear}
									onKeyDown={onKeyDown}
								>
									<TbOutlineX size={14} />
								</button>
							</Show>
						}
					>
						<Spinner size="sm" />
					</Show>
				</div>
			</div>
		</div>
	);
};
export default SelectSearchInput;
