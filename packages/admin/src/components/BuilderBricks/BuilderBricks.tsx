import type { Collection } from "@types";
import classNames from "classnames";
import { TbOutlinePlus, TbOutlineStack2 } from "solid-icons/tb";
import {
	type Accessor,
	type Component,
	createMemo,
	createSignal,
	For,
	Match,
	Show,
	Switch,
} from "solid-js";
import AddBrickModal from "@/components/AddBrickModal/AddBrickModal";
import { BrickBody } from "@/components/BrickBody/BrickBody";
import { BrickHeader } from "@/components/BrickHeader/BrickHeader";
import Button from "@/components/Button/Button";
import ConfirmIconButton from "@/components/ConfirmIconButton/ConfirmIconButton";
import DragDrop, {
	type DragDropControls,
} from "@/components/DragDrop/DragDrop";
import ReorderHandle from "@/components/DragDrop/ReorderHandle";
import {
	useBrickDisclosure,
	useBrickStore,
} from "@/hooks/useBrickStore/useBrickStore";
import { useDocumentLocalization } from "@/hooks/useDocumentLocalization/useDocumentLocalization";
import type { BrickData } from "@/store/brickStore/brickStore";
import T from "@/translations";
import type { CollectionBrickConfig } from "@/types/collection-config";
import helpers from "@/utils/helpers";
import {
	focusAfterStructureAddition,
	focusAfterStructureRemoval,
	getPreviewStructureId,
} from "@/utils/preview-focus-dom";
import resolveFieldAccess from "@/utils/resolve-field-access";
import { countFieldErrors } from "@/utils/structural-field-helpers";

interface BuilderBricksProps {
	brickConfig: CollectionBrickConfig[];
	/** The collection's own wording for the add button, eg. "Add field". */
	addLabel?: Collection["details"]["labels"]["addBrick"];
	collectionMigrationStatus: Collection["migrationStatus"];
	collectionKey?: string;
	documentId?: number;
}

export const BuilderBricks: Component<BuilderBricksProps> = (props) => {
	// ------------------------------
	// State
	const brickStore = useBrickStore();
	const localization = useDocumentLocalization();
	const [getSelectBrickOpen, setSelectBrickOpen] = createSignal(false);

	// ------------------------------
	// Memos
	const addLabel = createMemo(
		() =>
			helpers.getLocaleValue({ value: props.addLabel }) ||
			T()("builder.bricks.add"),
	);
	const configByKey = createMemo(() => {
		return new Map(props.brickConfig.map((b) => [b.key, b]));
	});
	const brickIndexByRef = createMemo(() => {
		const map = new Map<string, number>();
		for (let i = 0; i < brickStore.get.bricks.length; i++) {
			map.set(brickStore.get.bricks[i].ref, i);
		}
		return map;
	});
	const builderBricks = createMemo(() =>
		brickStore.get.bricks
			.filter((brick) => brick.type === "builder")
			.sort((a, b) => a.order - b.order),
	);
	//* locale-limited proposals keep the stored bricks, so they can't add, move or remove any
	const isDisabled = createMemo(() => {
		return brickStore.get.locked || localization.editableLocales() !== null;
	});
	//* bricks the user can't change can be moved, but not added or removed
	const addableBrickConfig = createMemo(() =>
		props.brickConfig.filter(
			(brick) => resolveFieldAccess(brick.permissions) === "editable",
		),
	);

	// ----------------------------------
	// Render
	return (
		<Show when={props.brickConfig.length > 0}>
			<div data-structure-list class="flex grow flex-col p-4 md:p-6">
				<div class="mb-4 flex flex-wrap items-center justify-between gap-2">
					<h2 class="flex items-center gap-2 text-sm font-medium text-title">
						<TbOutlineStack2
							size={16}
							class="shrink-0 text-muted"
							aria-hidden="true"
						/>
						{T()("builder.area.label")}
					</h2>
					<Button
						data-structure-add
						type="button"
						variant="outline"
						size="sm"
						onClick={() => {
							setSelectBrickOpen(true);
						}}
						disabled={isDisabled() || addableBrickConfig().length === 0}
					>
						<TbOutlinePlus size={14} aria-hidden="true" />
						{addLabel()}
					</Button>
				</div>
				<Switch>
					<Match when={builderBricks().length === 0}>
						<div class="p-4 md:p-6 border border-dashed border-border rounded-md min-h-80 grow flex items-center justify-center dotted-background">
							<div class="max-w-sm text-center mx-auto">
								<h3 class="mb-1">{T()("builder.area.title")}</h3>
								<p class="text-sm">{T()("builder.area.empty")}</p>
							</div>
						</div>
					</Match>
					<Match when={builderBricks().length > 0}>
						<DragDrop
							order={builderBricks().map((brick) => brick.ref)}
							sortOrder={(ref, targetRef) => {
								brickStore.get.moveBrick({
									brickRef: ref,
									index: builderBricks().findIndex(
										(brick) => brick.ref === targetRef,
									),
								});
							}}
							onDragChange={(drag) => {
								const refs = builderBricks().map((brick) => brick.ref);
								brickStore.set((store) => {
									store.structureDrag = drag
										? {
												from: refs.indexOf(drag.ref),
												over: refs.indexOf(drag.over),
											}
										: null;
								});
							}}
						>
							{({ dragDrop }) => (
								<ol class="flex w-full flex-col gap-3">
									<For each={builderBricks()}>
										{(brick) => (
											<BuilderBrickRow
												brick={brick}
												configByKey={configByKey}
												brickIndexByRef={brickIndexByRef}
												collectionMigrationStatus={
													props.collectionMigrationStatus
												}
												dragDrop={dragDrop}
												collectionKey={props.collectionKey}
												documentId={props.documentId}
											/>
										)}
									</For>
								</ol>
							)}
						</DragDrop>
					</Match>
				</Switch>
			</div>

			<AddBrickModal
				open={getSelectBrickOpen()}
				onOpenChange={setSelectBrickOpen}
				title={addLabel()}
				bricks={addableBrickConfig()}
				onSelect={(brickConfig) => {
					const ref = brickStore.get.addBrick({
						open: true,
						brickConfig,
						locales: localization.localeCodes(),
					});
					focusAfterStructureAddition(ref);
				}}
			/>
		</Show>
	);
};

interface BuilderBrickRowProps {
	brick: BrickData;
	configByKey: Accessor<Map<string, CollectionBrickConfig>>;
	brickIndexByRef: Accessor<Map<string, number>>;
	collectionMigrationStatus: Collection["migrationStatus"];
	dragDrop: DragDropControls;
	collectionKey?: string;
	documentId?: number;
}

const DRAG_DROP_KEY = "builder-bricks-zone";

const BuilderBrickRow: Component<BuilderBrickRowProps> = (props) => {
	// -------------------------------
	// State & Hooks
	const brickStore = useBrickStore();
	const localization = useDocumentLocalization();

	// ------------------------------
	// Memos
	const config = createMemo(() => {
		return props.configByKey().get(props.brick.key);
	});
	const brickIndex = createMemo(() => {
		return props.brickIndexByRef().get(props.brick.ref) ?? -1;
	});
	const disclosure = useBrickDisclosure(brickIndex);
	const previewTriggerId = createMemo(
		() =>
			brickStore.idPrefix +
			getPreviewStructureId({ brickIndex: brickIndex(), type: "brick" }),
	);
	//* locale-limited proposals keep the stored bricks, so they can't add, move or remove any
	const isDisabled = createMemo(() => {
		return brickStore.get.locked || localization.editableLocales() !== null;
	});
	const contentId = () =>
		`${brickStore.idPrefix}builder-brick-content-${props.brick.ref}`;
	const fieldErrors = createMemo(() => {
		return (
			brickStore.get.brickErrors.find(
				(b) => b.key === props.brick.key && b.ref === props.brick.ref,
			)?.fields || []
		);
	});
	const errorCount = createMemo(() => countFieldErrors(fieldErrors()));
	const missingFieldColumns = createMemo(() => {
		return (
			props.collectionMigrationStatus?.missingColumns[props.brick.key] || []
		);
	});

	// -------------------------------
	// Render
	return (
		<li
			data-dragkey={DRAG_DROP_KEY}
			data-dragref={props.brick.ref}
			style={{
				"view-transition-name": `${brickStore.idPrefix}brick-item-${props.brick.ref}`,
			}}
			class={classNames(
				"drag-item w-full rounded-lg border bg-card ring-inset ring-primary transition-colors",
				errorCount() > 0
					? "border-danger-low-border bg-linear-to-b from-danger-low to-card to-30%"
					: disclosure.open()
						? "border-border"
						: "border-line hover:border-body/25",
				{
					"opacity-60": props.dragDrop.getDragging()?.ref === props.brick.ref,
					"ring-1": props.dragDrop.getDraggingTarget()?.ref === props.brick.ref,
				},
			)}
		>
			<BrickHeader
				id={previewTriggerId()}
				controls={contentId()}
				brick={props.brick}
				config={config()}
				collectionKey={props.collectionKey}
				errors={fieldErrors()}
				errorCount={errorCount()}
				open={disclosure.open()}
				onToggle={disclosure.toggle}
				grip={
					<ReorderHandle
						{...props.dragDrop.getReorderProps(props.brick.ref, DRAG_DROP_KEY)}
						disabled={isDisabled()}
					/>
				}
				actions={
					<ConfirmIconButton
						label={T()("actions.delete.named", {
							name: helpers.getLocaleValue({
								value: config()?.details.label,
								fallback: props.brick.key,
							}),
						})}
						onConfirm={() => {
							focusAfterStructureRemoval(previewTriggerId());
							brickStore.get.removeBrick(brickIndex());
						}}
						disabled={
							isDisabled() ||
							resolveFieldAccess(config()?.permissions) !== "editable"
						}
					/>
				}
			/>
			<BrickBody
				brickConfig={config()}
				id={contentId()}
				open={disclosure.open()}
				brick={props.brick}
				brickIndex={brickIndex()}
				configFields={config()?.fields || []}
				labelledby={previewTriggerId()}
				fieldErrors={fieldErrors()}
				missingFieldColumns={missingFieldColumns()}
				collectionKey={props.collectionKey}
				documentId={props.documentId}
			/>
		</li>
	);
};
