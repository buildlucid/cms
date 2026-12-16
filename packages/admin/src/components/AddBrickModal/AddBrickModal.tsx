import { TbOutlineBox } from "solid-icons/tb";
import {
	type Component,
	createMemo,
	createSignal,
	createUniqueId,
	For,
	Show,
} from "solid-js";
import BrickPreview from "@/components/BrickPreview/BrickPreview";
import Input from "@/components/Input/Input";
import Modal from "@/components/Modal/Modal";
import T from "@/translations";
import type { CollectionBrickConfig } from "@/types/collection-config";
import helpers from "@/utils/helpers";

/** Picks from the bricks the builder or rich text field allows. */
const AddBrickModal: Component<{
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title?: string;
	bricks: CollectionBrickConfig[];
	onSelect: (brick: CollectionBrickConfig) => void;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const searchId = createUniqueId();
	let results: HTMLDivElement | undefined;
	const [query, setQuery] = createSignal("");
	const [resultsHeight, setResultsHeight] = createSignal<string>();

	// ----------------------------------------
	// Memos
	const options = createMemo(() =>
		props.bricks.map((brick) => ({
			brick,
			label: helpers.getLocaleValue({
				value: brick.details.label,
				fallback: brick.key,
			}),
			description: helpers.getLocaleValue({ value: brick.details.description }),
		})),
	);
	//* Keep the cards aligned in collections where only some bricks have thumbnails.
	const showPreviews = createMemo(() =>
		props.bricks.some((brick) => brick.thumbnail),
	);
	const matches = createMemo(() => {
		const search = query().trim().toLowerCase();
		if (!search) return options();
		return options().filter(({ brick, label, description }) =>
			[label, brick.key, description].some((value) =>
				value.toLowerCase().includes(search),
			),
		);
	});

	// ----------------------------------------
	// Functions
	const search = (value: string) => {
		//* Keep the centred dialog in place as the results shrink.
		if (!query() && results) setResultsHeight(getComputedStyle(results).height);
		results?.scrollTo(0, 0);
		setQuery(value);
	};
	const setOpen = (open: boolean) => {
		if (!open) setQuery("");
		props.onOpenChange(open);
	};
	const select = (brick: CollectionBrickConfig) => {
		props.onSelect(brick);
		setOpen(false);
	};

	// ----------------------------------------
	// Render
	return (
		<Modal.Root open={props.open} onOpenChange={setOpen} class="flex flex-col">
			<div class="shrink-0">
				<Modal.Header>
					<Modal.Title>{props.title ?? T()("builder.bricks.add")}</Modal.Title>
				</Modal.Header>
				<div class="mx-4 pb-4 md:mx-6">
					<Input
						id={searchId}
						name="brick-search"
						type="search"
						autocomplete="off"
						aria-label={T()("builder.bricks.search")}
						placeholder={T()("builder.bricks.search")}
						value={query()}
						onChange={search}
						onKeyDown={(event) => {
							if (event.key !== "Enter" || event.isComposing) return;
							event.preventDefault();
							const [first, second] = matches();
							if (first && !second) select(first.brick);
						}}
					/>
				</div>
			</div>
			<div
				ref={results}
				class="scrollbar overflow-y-auto overscroll-contain"
				style={{ height: query() ? resultsHeight() : undefined }}
			>
				<Modal.Body
					padding="none"
					class="@container/bricks px-4 pb-4 md:px-6 md:pb-5"
				>
					<div class="grid grid-cols-1 gap-3 @xs/bricks:grid-cols-2">
						<For
							each={matches()}
							fallback={
								<p
									role="status"
									class="col-span-full py-6 text-center text-sm text-muted"
								>
									{T()("preview.edit.bricks.empty")}
								</p>
							}
						>
							{(option) => (
								<button
									type="button"
									class="group flex min-w-0 flex-col rounded-lg border border-border p-2.5 text-start wrap-anywhere transition-colors hover:border-body/25 hover:bg-card-hover focus-ring"
									onClick={() => select(option.brick)}
								>
									<Show when={showPreviews()}>
										<BrickPreview image={option.brick.thumbnail} />
									</Show>
									<span class="flex items-start gap-1.5 text-sm font-medium text-title">
										<TbOutlineBox
											size={16}
											aria-hidden="true"
											class="mt-0.5 shrink-0 text-muted transition-colors group-hover:text-primary group-focus-visible:text-primary"
										/>
										{option.label}
									</span>
									<Show when={option.description}>
										<span class="mt-1 text-xs text-muted">
											{option.description}
										</span>
									</Show>
								</button>
							)}
						</For>
					</div>
				</Modal.Body>
			</div>
		</Modal.Root>
	);
};

export default AddBrickModal;
