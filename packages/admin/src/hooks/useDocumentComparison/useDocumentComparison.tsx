import { useNavigate, useSearchParams } from "@solidjs/router";
import type { InternalCollectionDocument, Refs, ResponseBody } from "@types";
import {
	type Accessor,
	createEffect,
	createMemo,
	createSignal,
	snapshot,
	untrack,
} from "solid-js";
import { useBuilderSideBySide } from "@/hooks/useBuilderSideBySide/useBuilderSideBySide";
import api from "@/services/api";
import { createBrickStore } from "@/store/brickStore/brickStore";
import contentLocaleStore from "@/store/contentLocaleStore/contentLocaleStore";
import T from "@/translations";
import { formatRelationFilterValue } from "@/utils/document-filter-fields";
import helpers from "@/utils/helpers";
import { getLocaleLabel } from "@/utils/locale-label";
import { getDocumentProposals } from "@/utils/requests";
import { getDocumentRoute, getRequestRoute } from "@/utils/route-helpers";
import type { UseDocumentState } from "../useDocumentState/useDocumentState";

export type ComparisonOption = {
	/** latest, an environment key or proposal:{requestId}. */
	key: string;
	label: string;
	versionId: number | null;
	/** Latest and proposals open on the left, environments on the right. */
	editable: boolean;
	/** Where an editable option is edited. */
	location?: string;
	/** Shows the option in this locale instead of the editor's, eg. the source text beside a translation. */
	locale?: string;
};

const rememberedViews = new Map<string, string>();

/**
 * Stores the comparison version in `compare` across editable-version navigation. Pins displayed
 * content while checking for updates, showing a notice instead of replacing it.
 */
export const useDocumentComparison = (props: {
	state: UseDocumentState;
	available: Accessor<boolean>;
	/** The side-by-side key of the editable document on the left. */
	currentKey: Accessor<string | undefined>;
	/** Opens with the source locale first, eg. for translation requests. */
	preferSource?: Accessor<boolean>;
}) => {
	// ----------------------------------------
	// State & Hooks
	const navigate = useNavigate();
	const [search, setSearch] = useSearchParams();
	const rightStore = createBrickStore("comparison-");
	const [pinned, setPinned] =
		createSignal<ResponseBody<InternalCollectionDocument, Refs>>();
	const [pinnedKey, setPinnedKey] = createSignal<string>();
	const wide = useBuilderSideBySide();

	// ----------------------------------------
	// Queries
	const proposals = api.requests.useGetMultiple({
		queryParams: {
			filters: {
				status: () => "open",
				document: () => {
					const id = props.state.documentId();
					if (id === undefined) return undefined;
					return formatRelationFilterValue({
						collectionKey: props.state.collectionKey(),
						id,
					});
				},
			},
			perPage: 100,
		},
		enabled: () => props.available() && props.state.documentId() !== undefined,
	});

	// ----------------------------------------
	// Memos
	const available = createMemo(() => props.available() && wide());
	const documentKey = createMemo(
		() => `${props.state.collectionKey()}:${props.state.documentId()}`,
	);
	const options = createMemo<ComparisonOption[]>(() => {
		const document = props.state.document();
		if (!document) return [];

		const options: ComparisonOption[] = [];
		const localization = props.state.collection()?.localized;
		if (
			localization &&
			contentLocaleStore.get.contentLocale !== localization.defaultLocale
		) {
			options.push({
				key: "source",
				label: T()("translations.compare.source", {
					locale: getLocaleLabel(localization.defaultLocale),
				}),
				versionId: document.versionId,
				editable: false,
				locale: localization.defaultLocale,
			});
		}
		options.push({
			key: "latest",
			label: T()("common.status.latest"),
			versionId: document.versions.latest?.id ?? null,
			editable: true,
			location: getDocumentRoute("edit", {
				collectionKey: props.state.collectionKey(),
				documentId: document.id,
			}),
		});
		for (const environment of props.state.collection()?.publishing
			.environments ?? []) {
			options.push({
				key: environment.key,
				label: helpers.getLocaleValue({
					value: environment.label,
					fallback: environment.key,
				}),
				versionId: document.versions[environment.key]?.id ?? null,
				editable: false,
			});
		}
		for (const proposal of getDocumentProposals(proposals.data?.data ?? [], {
			collectionKey: props.state.collectionKey(),
			documentId: props.state.documentId(),
		})) {
			options.push({
				key: `proposal:${proposal.request.id}`,
				label: T()("requests.proposal.option", {
					request: proposal.request.title,
				}),
				versionId: proposal.versionId,
				editable: true,
				location: getRequestRoute({
					requestId: proposal.request.id,
					content: proposal.document,
				}),
			});
		}
		return options;
	});
	const selectedKey = createMemo(() =>
		typeof search.compare === "string" &&
		available() &&
		search.compare !== props.currentKey()
			? search.compare
			: undefined,
	);
	const selected = createMemo(() =>
		options().find((option) => option.key === selectedKey()),
	);
	const selectionId = createMemo(() => `${documentKey()}:${selectedKey()}`);
	const query = api.documents.useGetSingle({
		queryParams: {
			location: {
				collectionKey: props.state.collectionKey,
				id: props.state.documentId,
				version: () => {
					const option = selected();
					if (option?.key === "source" && props.currentKey() === "latest") {
						return "latest";
					}
					return option?.key.startsWith("proposal:") || option?.key === "source"
						? (option.versionId ?? undefined)
						: option?.key;
				},
			},
			include: { bricks: true, refs: true },
		},
		enabled: () =>
			selected()?.versionId !== null && selected()?.versionId !== undefined,
		refetchOnWindowFocus: true,
	});
	const displayed = createMemo(() =>
		pinnedKey() === selectionId() ? pinned() : undefined,
	);
	const changed = createMemo(() => {
		const current = query.data?.data;
		const displayedDocument = displayed()?.data;
		if (!displayedDocument) return false;
		if (query.isError) return true;
		if (!current) return false;

		return (
			current.versionId !== displayedDocument.versionId ||
			current.contentId !== displayedDocument.contentId
		);
	});

	// ----------------------------------------
	// Functions
	const select = (key: string | undefined) => {
		setPinned(undefined);
		setPinnedKey(undefined);
		setSearch({ compare: key }, { replace: true });
	};
	const openFirst = () => {
		const others = options().filter(
			(option) =>
				option.versionId !== null && option.key !== props.currentKey(),
		);
		const first = props.preferSource?.()
			? others[0]
			: (others.find((option) => option.key !== "source") ?? others[0]);
		if (first) select(first.key);
	};
	const close = () => {
		const remembered = rememberedViews.get(documentKey());
		rememberedViews.delete(documentKey());
		if (remembered) {
			navigate(remembered);
			return;
		}
		select(undefined);
	};
	const toggle = () => {
		if (selected()) {
			close();
			return;
		}
		openFirst();
	};
	const rememberView = (location: string | undefined) => {
		if (location) {
			rememberedViews.set(documentKey(), location);
			return;
		}
		rememberedViews.delete(documentKey());
	};
	const refresh = async () => {
		const response = await query.refetch();
		if (response.data && !response.isError) {
			setPinned(response.data);
			setPinnedKey(selectionId());
		}
	};

	// ----------------------------------------
	// Effects
	createEffect(wide, (isWide) => {
		if (!isWide && typeof untrack(() => search.compare) === "string") {
			untrack(() => select(undefined));
		}
	});
	createEffect(
		() => {
			const key = selectedKey();
			const versionId = selected()?.versionId;
			const response = query.data;
			if (!key) return { clear: true } as const;
			if (!query.isFetchedAfterMount || query.isFetching) return;
			if (!response || response.data.id !== props.state.documentId()) return;
			if (
				key.startsWith("proposal:") || key === "source"
					? response.data.versionId !== versionId
					: response.data.version !== key
			) {
				return;
			}
			const id = selectionId();
			if (pinnedKey() !== id) return { response, id };
		},
		(next) => {
			if (!next) return;
			if ("clear" in next) {
				setPinned(undefined);
				setPinnedKey(undefined);
				return;
			}
			// oxlint-disable-next-line lucid/comments -- Query patches its own data in place on refetch
			// a copy, as Query patches its own data in place when it refetches
			setPinned(snapshot(next.response));
			setPinnedKey(next.id);
		},
	);
	createEffect(
		() => ({ response: displayed(), collection: props.state.collection() }),
		({ response, collection }) => {
			if (!response) return;

			rightStore.set((state) => {
				state.collectionLocalized = collection?.localized !== false;
			});
			untrack(() => {
				rightStore.get.setBricks(response.data, collection);
				rightStore.get.setRefs(response.refs);
			});
			rightStore.set((state) => {
				state.locked = true;
				state.autoSavePaused = true;
			});
		},
	);
	createEffect(
		() => selected()?.versionId,
		() => {
			if (untrack(displayed)) void query.refetch();
		},
		{ defer: true },
	);

	return {
		available,
		options,
		selected,
		selectedKey,
		open: () => selected() !== undefined,
		select,
		toggle,
		close,
		rememberView,
		query,
		pinned: displayed,
		rightStore,
		changed,
		refresh,
	};
};

export type UseDocumentComparison = ReturnType<typeof useDocumentComparison>;
