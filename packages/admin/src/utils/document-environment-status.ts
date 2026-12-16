import type {
	DocumentEnvironmentStatus,
	InternalCollectionDocument,
} from "@types";
import type { PillVariant } from "@/components/Pill/Pill";
import T from "@/translations";

/** The pill used for a document's publishing status in each environment. */
export const documentEnvironmentStatusVariants: Record<
	DocumentEnvironmentStatus,
	PillVariant
> = {
	"in-sync": "success-subtle",
	"out-of-sync": "warning-subtle",
	unpublished: "neutral",
};

/** Resolves whether an environment contains the latest saved document content. */
export const getDocumentEnvironmentStatus = (props: {
	versions?: InternalCollectionDocument["versions"];
	environmentKey: string;
	latestContentId?: string;
}): DocumentEnvironmentStatus => {
	const environmentVersion = props.versions?.[props.environmentKey];
	if (!environmentVersion) return "unpublished";

	const latestContentId =
		props.latestContentId ?? props.versions?.latest?.contentId;
	if (
		latestContentId !== undefined &&
		environmentVersion.contentId === latestContentId
	) {
		return "in-sync";
	}

	return "out-of-sync";
};

export const getDocumentEnvironmentStatusLabel = (
	status: DocumentEnvironmentStatus,
): string => {
	switch (status) {
		case "in-sync":
			return T()("common.status.in.sync");
		case "out-of-sync":
			return T()("common.status.out.of.sync");
		case "unpublished":
			return T()("common.status.unpublished");
	}
};
