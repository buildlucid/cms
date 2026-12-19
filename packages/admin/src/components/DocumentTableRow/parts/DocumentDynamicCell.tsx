import type {
	Collection,
	DocumentRef,
	InternalCollectionDocument,
	Refs,
	RelationFieldValue,
} from "@types";
import { type Component, createMemo, Match, Switch } from "solid-js";
import Table from "@/components/Table/Table";
import TableUserStackCell from "@/components/TableUserStackCell/TableUserStackCell";
import contentLocaleStore from "@/store/contentLocaleStore/contentLocaleStore";
import type { CollectionLeafFieldConfig } from "@/types/collection-config";
import brickHelpers from "@/utils/brick-helpers";
import {
	findDocumentUserRef,
	isDocumentRef,
} from "@/utils/document-ref-helpers";
import {
	formatDocumentFieldValue,
	getDocumentPreviewLabel,
} from "@/utils/document-table-helpers";
import ColorCell from "./ColorCell";
import MediaCell from "./MediaCell";

const DocumentDynamicCell: Component<{
	column?: string;
	field: CollectionLeafFieldConfig;
	document: InternalCollectionDocument;
	refs?: Refs;
	collectionLocalized: boolean;
	collectionsByKey?: Map<string, Collection>;
}> = (props) => {
	// ----------------------------------
	// Memos
	const contentLocale = createMemo(
		() => contentLocaleStore.get.contentLocale ?? "",
	);
	const fieldData = createMemo(() => {
		return props.document.fields?.find((f) => f.key === props.field.key);
	});
	const fieldValue = createMemo(() => {
		return brickHelpers.getFieldValue({
			fieldData: fieldData(),
			fieldConfig: props.field,
			contentLocale: contentLocale(),
			collectionLocalized: props.collectionLocalized,
		});
	});
	const datetimeField = createMemo(() =>
		props.field.type === "datetime" ? props.field : undefined,
	);
	const textValue = createMemo(() =>
		formatDocumentFieldValue({
			fieldConfig: props.field,
			fieldData: fieldData(),
			contentLocale: contentLocale(),
			collectionLocalized: props.collectionLocalized,
		}),
	);
	const datetimeValue = createMemo(() => {
		const value = fieldValue();
		return typeof value === "string" || typeof value === "number"
			? String(value)
			: null;
	});
	const referenceIds = createMemo(() => {
		const value = fieldValue();
		if (Array.isArray(value)) {
			return value.filter((id): id is number => typeof id === "number");
		}
		return typeof value === "number" ? [value] : [];
	});
	const users = createMemo(() =>
		referenceIds().map(
			(id) => findDocumentUserRef(props.refs, id) ?? { id, username: `#${id}` },
		),
	);
	const relationFieldValues = createMemo(() => {
		if (props.field.type !== "relation") return null;

		const value = fieldValue();
		return Array.isArray(value)
			? value.filter(
					(item: unknown): item is RelationFieldValue =>
						typeof item === "object" &&
						item !== null &&
						"id" in item &&
						"collectionKey" in item &&
						typeof item.id === "number" &&
						typeof item.collectionKey === "string",
				)
			: [];
	});
	const relationLabels = createMemo(() => {
		const values = relationFieldValues();
		if (!values?.length) return null;
		return values
			.map((value) => {
				const ref = props.refs?.documents?.find(
					(ref): ref is DocumentRef =>
						isDocumentRef(ref) &&
						ref.id === value.id &&
						ref.collectionKey === value.collectionKey,
				);
				return getDocumentPreviewLabel({
					collection: props.collectionsByKey?.get(value.collectionKey),
					document:
						ref ??
						({
							id: value.id,
							collectionKey: value.collectionKey,
							route: null,
							fields: null,
						} satisfies DocumentRef),
					contentLocale: contentLocale(),
				});
			})
			.join(", ");
	});

	// ----------------------------------
	// Render
	return (
		<Switch fallback={<Table.Text column={props.column} text={textValue()} />}>
			<Match when={datetimeField()}>
				{(field) => (
					<Table.Date
						column={props.column}
						date={datetimeValue()}
						includeTime={field().time !== false}
						dateOnly={field().time === false}
					/>
				)}
			</Match>
			<Match when={props.field.type === "checkbox"}>
				<Table.Pill
					column={props.column}
					text={textValue()}
					variant={fieldValue() === true ? "primary-subtle" : "outline"}
				/>
			</Match>
			<Match when={props.field.type === "user"}>
				<TableUserStackCell
					column={props.column}
					users={users()}
					minWidth={200}
				/>
			</Match>
			<Match when={props.field.type === "media"}>
				<MediaCell
					column={props.column}
					ids={referenceIds()}
					media={props.refs?.media}
					contentLocale={contentLocale()}
				/>
			</Match>
			<Match when={props.field.type === "relation"}>
				<Table.Text
					column={props.column}
					text={relationLabels()}
					minWidth={220}
				/>
			</Match>
			<Match when={props.field.type === "color"}>
				<ColorCell column={props.column} value={textValue()} minWidth={160} />
			</Match>
		</Switch>
	);
};

export default DocumentDynamicCell;
