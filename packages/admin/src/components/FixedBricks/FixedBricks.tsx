import type { Collection } from "@types";
import classNames from "classnames";
import { type Accessor, type Component, createMemo, For } from "solid-js";
import { BrickBody } from "@/components/BrickBody/BrickBody";
import { BrickHeader } from "@/components/BrickHeader/BrickHeader";
import {
	useBrickDisclosure,
	useBrickStore,
} from "@/hooks/useBrickStore/useBrickStore";
import type { BrickData } from "@/store/brickStore/brickStore";
import type { CollectionBrickConfig } from "@/types/collection-config";
import { getPreviewStructureId } from "@/utils/preview-focus-dom";
import { countFieldErrors } from "@/utils/structural-field-helpers";

interface FixedBricksProps {
	brickConfig: CollectionBrickConfig[];
	collectionMigrationStatus: Collection["migrationStatus"];
	collectionKey?: string;
	documentId?: number;
	hasFollowingSection: boolean;
}

export const FixedBricks: Component<FixedBricksProps> = (props) => {
	// ------------------------------
	// Memos
	const brickStore = useBrickStore();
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
	const fixedBricks = createMemo(() =>
		brickStore.get.bricks
			.filter((brick) => brick.type === "fixed")
			.sort((a, b) => a.order - b.order),
	);

	// ----------------------------------
	// Render
	return (
		<ul>
			<For each={fixedBricks()}>
				{(brick, index) => (
					<FixedBrickRow
						brick={brick}
						configByKey={configByKey}
						brickIndexByRef={brickIndexByRef}
						collectionMigrationStatus={props.collectionMigrationStatus}
						collectionKey={props.collectionKey}
						documentId={props.documentId}
						hasDivider={
							index() < fixedBricks().length - 1 || props.hasFollowingSection
						}
					/>
				)}
			</For>
		</ul>
	);
};

interface FixedBrickRowProps {
	brick: BrickData;
	configByKey: Accessor<Map<string, CollectionBrickConfig>>;
	brickIndexByRef: Accessor<Map<string, number>>;
	collectionMigrationStatus: Collection["migrationStatus"];
	collectionKey?: string;
	documentId?: number;
	hasDivider: boolean;
}

const FixedBrickRow: Component<FixedBrickRowProps> = (props) => {
	// ------------------------------
	// State & Hooks
	const brickStore = useBrickStore();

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
	const contentId = () =>
		`${brickStore.idPrefix}fixed-brick-content-${props.brick.key}`;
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
			class={classNames("w-full", {
				"border-b border-line": props.hasDivider,
				"bg-linear-to-b from-danger-low to-transparent to-30%":
					errorCount() > 0,
			})}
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
