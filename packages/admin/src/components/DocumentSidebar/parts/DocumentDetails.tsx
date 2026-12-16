import type {
	Collection,
	DocumentVersionUpdateResponse,
	InternalCollectionDocument,
	Refs,
} from "@types";
import { TbOutlineFileText } from "solid-icons/tb";
import { type Accessor, type Component, createMemo } from "solid-js";
import DateText from "@/components/DateText/DateText";
import DetailsList, {
	type DetailsListProps,
} from "@/components/DetailsList/DetailsList";
import DocumentAuthor from "@/components/DocumentAuthor/DocumentAuthor";
import DocumentSidebarSection from "@/components/DocumentSidebarSection/DocumentSidebarSection";
import T from "@/translations";
import { formatTargetName } from "@/utils/document-sidebar";
import helpers from "@/utils/helpers";

export const DocumentDetails: Component<{
	collection: Accessor<Collection | undefined>;
	document: Accessor<InternalCollectionDocument | undefined>;
	refs: Accessor<Refs | undefined>;
	autoSaveMetadata: Accessor<DocumentVersionUpdateResponse | null>;
	documentId: Accessor<number | undefined>;
}> = (props) => {
	// ----------------------------------
	// Memos
	const collectionName = createMemo(() => {
		const collection = props.collection();
		return helpers.getLocaleValue({
			value: collection?.details.labels.plural,
			fallback: collection?.key,
		});
	});
	const updatedAt = () =>
		props.autoSaveMetadata()?.updatedAt ?? props.document()?.updatedAt;
	const status = createMemo(() => {
		const document = props.document();
		if (!document) return T()("common.unsaved");
		if (document.isDeleted) return T()("common.status.deleted");
		switch (document.version) {
			case null:
				return T()("common.unsaved");
			case "latest":
				return T()("common.status.latest");
			case "revision":
				return T()("common.revision");
			case "proposal":
				return T()("requests.target.proposal");
			case "snapshot":
				return T()("common.snapshot");
			default:
				return formatTargetName({
					collection: props.collection(),
					target: document.version,
				});
		}
	});
	const details = createMemo<DetailsListProps["items"]>(() => {
		const document = props.document();

		return [
			{ label: T()("common.collection"), value: collectionName() },
			{
				label: T()("common.status"),
				value: status(),
				type: "pill",
				pillVariant: document?.isDeleted ? "danger-subtle" : "neutral",
			},
			{
				label: T()("common.document.id"),
				value: <span class="tabular-nums">#{props.documentId()}</span>,
				show: props.documentId() !== undefined,
			},
			{
				label: T()("common.created.by"),
				value: (
					<DocumentAuthor
						userId={document?.createdBy ?? null}
						runId={document?.createdByRunId ?? null}
						refs={props.refs()}
					/>
				),
				show: document !== undefined,
			},
			{
				label: T()("common.updated.by"),
				value: (
					<DocumentAuthor
						userId={document?.updatedBy ?? null}
						runId={document?.updatedByRunId ?? null}
						refs={props.refs()}
					/>
				),
				show: document !== undefined,
			},
			{
				label: T()("common.created.at"),
				value: <DateText date={document?.createdAt ?? null} />,
				show: Boolean(document?.createdAt),
			},
			{
				label: T()("common.updated.at"),
				value: <DateText date={updatedAt() ?? null} />,
				show: Boolean(updatedAt()),
			},
		];
	});

	// ----------------------------------
	// Render
	return (
		<DocumentSidebarSection
			title={T()("common.document.details")}
			icon={<TbOutlineFileText />}
			preferenceKey="pageBuilder.sidebar.documentDetails"
		>
			<DetailsList layout="columns" padding="sm" items={details()} />
		</DocumentSidebarSection>
	);
};
