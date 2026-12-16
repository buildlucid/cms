import type { InternalCollectionDocument } from "@types";
import { type Component, createMemo } from "solid-js";
import Table from "@/components/Table/Table";
import {
	documentEnvironmentStatusVariants,
	getDocumentEnvironmentStatus,
	getDocumentEnvironmentStatusLabel,
} from "@/utils/document-environment-status";

const DocumentEnvironmentStatusCell: Component<{
	column?: string;
	document: InternalCollectionDocument;
	environmentKey: string;
}> = (props) => {
	// ----------------------------------
	// Memos
	const status = createMemo(() =>
		getDocumentEnvironmentStatus({
			versions: props.document.versions,
			environmentKey: props.environmentKey,
		}),
	);

	// ----------------------------------
	// Render
	return (
		<Table.Pill
			column={props.column}
			dot
			variant={documentEnvironmentStatusVariants[status()]}
			text={getDocumentEnvironmentStatusLabel(status())}
		/>
	);
};

export default DocumentEnvironmentStatusCell;
