import type {
	Collection,
	DocumentVersionUpdateResponse,
	InternalCollectionDocument,
	Refs,
} from "@types";
import classNames from "classnames";
import { type Accessor, type Component, Show } from "solid-js";
import DocumentSidebarSlots from "@/components/DocumentSidebarSlots/DocumentSidebarSlots";
import type { UseDocumentMutations } from "@/hooks/useDocumentMutations/useDocumentMutations";
import { DocumentDetails } from "./parts/DocumentDetails";
import { DocumentRequests } from "./parts/DocumentRequests";
import { Publishing } from "./parts/Publishing";
import { Workflow } from "./parts/Workflow";

export const DocumentSidebar: Component<{
	collection: Accessor<Collection | undefined>;
	collectionKey: Accessor<string>;
	document: Accessor<InternalCollectionDocument | undefined>;
	refs: Accessor<Refs | undefined>;
	autoSaveMetadata: Accessor<DocumentVersionUpdateResponse | null>;
	documentId: Accessor<number | undefined>;
	/** Whether the workflow stage and assignees can't change, eg. for people who can't edit this version. */
	disabled: Accessor<boolean>;
	mutations: UseDocumentMutations;
	requestContext?: boolean;
	onCompare?: (key: string) => void;
	/** `lg` matches the fields' padding, for when it shows in their place. Defaults to `md`. */
	padding?: "md" | "lg";
}> = (props) => {
	// ----------------------------------
	// Memos
	const latestContentId = () => {
		const metadata = props.autoSaveMetadata();
		return metadata?.versionType === "latest" ? metadata.contentId : undefined;
	};

	// ----------------------------------
	// Render
	return (
		<div
			class={classNames(
				"flex min-w-0 flex-col *:min-w-0 *:px-4 *:py-4 [&>:empty]:hidden [&>:not(:empty)~:not(:empty)]:border-t [&>:not(:empty)~:not(:empty)]:border-line",
				props.padding === "lg" ? "md:*:px-6" : "md:*:px-5",
			)}
		>
			<DocumentSidebarSlots
				section="workflow"
				collectionKey={props.collectionKey()}
			>
				<Workflow
					collection={props.collection}
					collectionKey={props.collectionKey}
					document={props.document}
					refs={props.refs}
					documentId={props.documentId}
					disabled={props.disabled}
					mutations={props.mutations}
				/>
			</DocumentSidebarSlots>
			<DocumentSidebarSlots
				section="publishing"
				collectionKey={props.collectionKey()}
			>
				<Publishing
					collection={props.collection()}
					document={props.document()}
					latestContentId={latestContentId()}
					onCompare={props.onCompare}
				/>
			</DocumentSidebarSlots>
			<DocumentSidebarSlots
				section="requests"
				collectionKey={props.collectionKey()}
			>
				<Show when={!props.requestContext}>
					<DocumentRequests
						collectionKey={props.collectionKey}
						documentId={props.documentId}
					/>
				</Show>
			</DocumentSidebarSlots>
			<DocumentSidebarSlots
				section="details"
				collectionKey={props.collectionKey()}
			>
				<DocumentDetails
					collection={props.collection}
					document={props.document}
					refs={props.refs}
					autoSaveMetadata={props.autoSaveMetadata}
					documentId={props.documentId}
				/>
			</DocumentSidebarSlots>
		</div>
	);
};
