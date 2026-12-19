import type { Collection, DocumentRef, RelationFieldValue } from "@types";
import { TbOutlineAlertTriangle, TbOutlineFileText } from "solid-icons/tb";
import { type Component, createMemo, Show } from "solid-js";
import DocumentReferencePreviewCard from "@/components/DocumentReferencePreviewCard/DocumentReferencePreviewCard";
import ReferenceField, {
	type ReferenceFieldProps,
} from "@/components/ReferenceField/ReferenceField";
import { usePageBuilderState } from "@/hooks/usePageBuilderState/usePageBuilderState";
import api from "@/services/api";
import contentLocaleStore from "@/store/contentLocaleStore/contentLocaleStore";
import pageBuilderModalsStore from "@/store/pageBuilderModalsStore/pageBuilderModalsStore";
import T from "@/translations";
import {
	getDocumentPreviewLabel,
	getDocumentReferencePreviewFields,
} from "@/utils/document-table-helpers";
import helpers from "@/utils/helpers";
import { getDocumentKey } from "@/utils/relation-field-helpers";

interface DocumentSelectProps extends ReferenceFieldProps<
	DocumentRef,
	RelationFieldValue
> {
	collectionKeys: string[];
}

export const DocumentSelect: Component<DocumentSelectProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const pageBuilderState = usePageBuilderState();

	// ----------------------------------------
	// Functions
	const openDocumentSelectModal = () => {
		if (
			props.disabled ||
			props.canBrowse === false ||
			!props.collectionKeys.length
		) {
			return;
		}

		const sourceCollectionKey = pageBuilderState.documentState?.collectionKey();
		const sourceDocumentId = pageBuilderState.documentState?.documentId();

		pageBuilderModalsStore.open("documentSelect", {
			data: {
				collectionKeys: props.collectionKeys,
				multiple: props.multiple,
				maxItems: props.maxItems,
				selected: props.value,
				selectedRefs: props.refs(),
				excludeDocument:
					sourceCollectionKey !== undefined && sourceDocumentId !== undefined
						? {
								collectionKey: sourceCollectionKey,
								id: sourceDocumentId,
							}
						: undefined,
			},
			onCallback: (selection) => {
				props.onChange(selection.value, selection.refs);
			},
		});
	};

	// ----------------------------------------
	// Memos
	const contentLocale = createMemo(
		() => contentLocaleStore.get.contentLocale || "",
	);
	const pageBuilderCollections = createMemo(() =>
		pageBuilderState.documentState?.collections?.(),
	);

	// ----------------------------------------
	// Queries
	const collectionsQuery = api.collections.useGetAll({
		queryParams: {
			include: {
				fields: true,
			},
		},
		enabled: () =>
			pageBuilderCollections() === undefined && !!props.value?.length,
	});
	const collections = createMemo<Collection[]>(
		() => pageBuilderCollections() ?? collectionsQuery.data?.data ?? [],
	);
	const collectionsByKey = createMemo(() => {
		return new Map(
			collections().map((collection) => [collection.key, collection]),
		);
	});

	// ----------------------------------------
	// Functions
	const relationVersionLabel = createMemo(() => {
		const relationVersionType = pageBuilderState.relationVersionType?.();

		if (!relationVersionType) return undefined;
		if (relationVersionType === "latest") return T()("common.status.latest");
		if (relationVersionType === "revision") return T()("common.revision");
		return relationVersionType;
	});

	// ----------------------------------------
	// Render
	return (
		<ReferenceField
			{...props}
			refKey={getDocumentKey}
			canBrowse={props.canBrowse !== false && props.collectionKeys.length > 0}
			icon={TbOutlineFileText}
			selectLabel={T()("documents.select.action")}
			onSelect={openDocumentSelectModal}
		>
			{(value, ref, row) => {
				const collection = () => collectionsByKey().get(value.collectionKey);
				const name = () =>
					helpers.getLocaleValue({
						value: collection()?.details.labels.singular,
						fallback: value.collectionKey,
					});
				const title = createMemo(() =>
					getDocumentPreviewLabel({
						collection: collection(),
						document: ref() ?? { ...value, route: null, fields: null },
						contentLocale: contentLocale(),
					}),
				);
				return (
					<DocumentReferencePreviewCard
						row={row}
						title={title()}
						subtitle={`${name()} · ${T()("common.document")} #${value.id}`}
						fields={
							ref()
								? getDocumentReferencePreviewFields({
										collection: collection(),
										documentRef: ref(),
										contentLocale: contentLocale(),
										primaryLabel: title(),
									})
								: undefined
						}
						footer={
							ref() ? undefined : (
								<div class="border-t border-border p-2">
									<MissingDocumentRefNotice
										document={value}
										singularName={name()}
										versionLabel={relationVersionLabel()}
									/>
								</div>
							)
						}
					/>
				);
			}}
		</ReferenceField>
	);
};

const MissingDocumentRefNotice: Component<{
	document?: RelationFieldValue;
	singularName?: string;
	versionLabel?: string;
}> = (props) => {
	// ----------------------------------------
	// Memos
	const documentLabel = createMemo(
		() => props.singularName ?? T()("media.types.document"),
	);

	// ----------------------------------------
	// Render
	return (
		<div class="rounded-md border border-warning-low-border bg-warning-low px-3 py-2.5">
			<div class="flex items-start gap-2.5">
				<div class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-warning-low-border bg-warning-low text-warning-low-foreground">
					<TbOutlineAlertTriangle size={9} />
				</div>
				<div class="min-w-0 flex-1">
					<p class="text-xs font-semibold leading-5 text-title">
						<Show
							when={props.document}
							fallback={T()("documents.relations.unavailable.label")}
						>
							{(document) =>
								props.versionLabel
									? T()("documents.relations.unavailable.version.title", {
											document: documentLabel(),
											id: document().id,
											version: props.versionLabel,
										})
									: T()("documents.relations.unavailable.title", {
											document: documentLabel(),
											id: document().id,
										})
							}
						</Show>
					</p>
					<p class="mt-1 text-xs leading-5 text-body">
						{props.versionLabel
							? T()("documents.relations.unavailable.version.description", {
									version: props.versionLabel,
								})
							: T()("documents.relations.unavailable.description")}
					</p>
				</div>
			</div>
		</div>
	);
};
