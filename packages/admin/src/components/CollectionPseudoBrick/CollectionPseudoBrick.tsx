import type { Collection } from "@types";
import classNames from "classnames";
import { type Component, createMemo, Show } from "solid-js";
import { BrickBody } from "@/components/BrickBody/BrickBody";
import { useBrickStore } from "@/hooks/useBrickStore/useBrickStore";
import type { CollectionFieldConfig } from "@/types/collection-config";
import resolveFieldAccess from "@/utils/resolve-field-access";

interface CollectionPseudoBrickProps {
	fields: CollectionFieldConfig[];
	collectionMigrationStatus: Collection["migrationStatus"];
	collectionKey?: string;
	documentId?: number;
	hasFollowingSection: boolean;
}

export const CollectionPseudoBrick: Component<CollectionPseudoBrickProps> = (
	props,
) => {
	// ------------------------------
	// State & Hooks
	const brickStore = useBrickStore();

	// ------------------------------
	// Memos
	const brickIndex = createMemo(() =>
		brickStore.get.bricks.findIndex(
			(brick) => brick.type === "collection-fields",
		),
	);
	const collectionPseudoBrick = createMemo(
		() => brickStore.get.bricks[brickIndex()],
	);
	const hasFields = createMemo(() =>
		props.fields.some(
			(field) => resolveFieldAccess(field.permissions) !== "hidden",
		),
	);

	// ----------------------------------
	// Render
	return (
		<Show when={hasFields() && collectionPseudoBrick()}>
			{(brick) => (
				<div
					class={classNames("p-4 md:p-6", {
						"border-b border-line": props.hasFollowingSection,
					})}
				>
					<BrickBody
						open={true}
						brick={brick()}
						brickIndex={brickIndex()}
						configFields={props.fields}
						fieldErrors={brickStore.get.fieldsErrors}
						missingFieldColumns={
							props.collectionMigrationStatus?.missingColumns[
								"document-fields"
							] ?? []
						}
						collectionKey={props.collectionKey}
						documentId={props.documentId}
					/>
				</div>
			)}
		</Show>
	);
};
