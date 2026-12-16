import type { Collection, InternalCollectionDocument } from "@types";
import { type Component, createMemo } from "solid-js";
import SelectionMark from "@/components/Checkbox/parts/SelectionMark";
import DocumentReferencePreviewCard from "@/components/DocumentReferencePreviewCard/DocumentReferencePreviewCard";
import EmptyState from "@/components/EmptyState/EmptyState";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import T from "@/translations";
import {
	getDocumentPreviewLabel,
	getDocumentReferencePreviewFields,
} from "@/utils/document-table-helpers";
import helpers from "@/utils/helpers";

interface DocumentSelectSingleProps {
	collection: Collection;
	document?: InternalCollectionDocument;
	contentLocale: string;
	isLoading: boolean;
	isError: boolean;
	onRetry: () => void;
	isExcluded: boolean;
	selected: boolean;
	disabled?: boolean;
	onSelect: () => void;
}

const DocumentSelectSingle: Component<DocumentSelectSingleProps> = (props) => {
	// ----------------------------------------
	// Memos
	const collectionLabel = createMemo(() =>
		helpers.getLocaleValue({
			value: props.collection.details.labels.singular,
			fallback: props.collection.key,
		}),
	);
	const title = createMemo(() =>
		getDocumentPreviewLabel({
			collection: props.collection,
			document: props.document,
			contentLocale: props.contentLocale,
		}),
	);
	const previewFields = createMemo(() =>
		getDocumentReferencePreviewFields({
			collection: props.collection,
			documentRef: props.document,
			contentLocale: props.contentLocale,
			primaryLabel: title(),
		}),
	);

	// ----------------------------------------
	// Render
	return (
		<QueryBoundary
			class="flex-1"
			loading={props.isLoading}
			loadingFallback={<span class="skeleton h-24 rounded-md" />}
			error={props.isError}
			onRetry={props.onRetry}
			empty={!props.document || props.isExcluded}
			emptyFallback={
				<EmptyState
					title={T()("documents.select.single.title")}
					description={
						props.isExcluded
							? T()("documents.select.single.excluded")
							: T()("documents.select.single.empty")
					}
				/>
			}
		>
			<div class="relative rounded-md has-checked:ring-1 has-checked:ring-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus has-disabled:opacity-50">
				<input
					type="checkbox"
					checked={props.selected}
					onChange={props.onSelect}
					disabled={props.disabled}
					class="absolute inset-0 z-1 size-full cursor-pointer opacity-0 disabled:cursor-default"
					aria-label={T()("common.select.named", { name: title() })}
				/>
				<DocumentReferencePreviewCard
					leading={<SelectionMark selected={props.selected} />}
					title={title()}
					subtitle={`${collectionLabel()} · ${T()("common.document")} #${props.document?.id}`}
					fields={previewFields()}
				/>
			</div>
		</QueryBoundary>
	);
};

export default DocumentSelectSingle;
