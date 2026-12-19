import type { DocumentRef, RelationFieldValue } from "@types";
import {
	type Component,
	createMemo,
	createSignal,
	Match,
	Show,
	Switch,
	useContext,
} from "solid-js";
import DrawerSelectInput from "@/components/DrawerSelectInput/DrawerSelectInput";
import { EntityDrawersContext } from "@/components/FilterPanel/EntityDrawersContext";
import MediaIcon from "@/components/MediaPreview/MediaIcon";
import UserDisplay from "@/components/UserDisplay/UserDisplay";
import type { FilterValue } from "@/hooks/useQueryState/useQueryState";
import api from "@/services/api";
import contentLocaleStore from "@/store/contentLocaleStore/contentLocaleStore";
import T from "@/translations";
import {
	type FilterField,
	formatRelationFilterValue,
	parseRelationFilterValue,
} from "@/utils/document-filter-fields";
import { getDocumentPreviewLabel } from "@/utils/document-table-helpers";
import helpers from "@/utils/helpers";
import { LazyPageFallback } from "@/utils/lazy-page";
import { mediaDisplayTitle } from "@/utils/media-file-details";
import type {
	MediaRelationRef,
	UserRelationRef,
} from "@/utils/relation-field-helpers";

type PickedRef =
	| { type: "user"; ref: UserRelationRef }
	| { type: "media"; ref: MediaRelationRef }
	| { type: "relation"; ref: DocumentRef };

/** Picks a single user, media item or document as a filter value. */
export const EntityValue: Component<{
	id: string;
	field: FilterField;
	value: FilterValue;
	onCommit: (value: FilterValue) => void;
	disabled?: boolean;
}> = (props) => {
	const { DocumentSelectDrawer, MediaSelectDrawer, UserSelectDrawer } =
		useContext(EntityDrawersContext);
	const [panelOpen, setPanelOpen] = createSignal(false);
	const [pickedRef, setPickedRef] = createSignal<PickedRef | undefined>();

	// ----------------------------------
	// Queries
	const collections = api.collections.useGetAll({
		queryParams: {
			include: {
				fields: true,
			},
		},
		enabled: () => props.field.type === "relation",
	});

	// ----------------------------------
	// Memos
	const contentLocale = createMemo(
		() => contentLocaleStore.get.contentLocale ?? "",
	);
	const collectionsByKey = createMemo(
		() =>
			new Map(
				(collections.data?.data ?? []).map((collection) => [
					collection.key,
					collection,
				]),
			),
	);
	const valueParts = createMemo<
		{ id: number; collectionKey?: string } | undefined
	>(() => {
		if (props.field.type === "relation") {
			return parseRelationFilterValue(props.value);
		}
		const value = props.value;
		if (typeof value === "number") {
			return Number.isInteger(value) ? { id: value } : undefined;
		}
		if (typeof value === "string" && value.trim() !== "") {
			const parsed = Number(value);
			return Number.isNaN(parsed) ? undefined : { id: parsed };
		}
		return undefined;
	});
	const currentId = createMemo(() => valueParts()?.id);
	const activeRef = createMemo(() => {
		const picked = pickedRef();
		const parts = valueParts();
		if (!picked || !parts) return undefined;
		if (picked.type !== props.field.type) return undefined;
		if (picked.ref.id !== parts.id) return undefined;
		if (
			picked.type === "relation" &&
			parts.collectionKey !== undefined &&
			picked.ref.collectionKey !== parts.collectionKey
		) {
			return undefined;
		}
		return picked;
	});
	const activeDocumentRef = createMemo(() => {
		const picked = activeRef();
		return picked?.type === "relation" ? picked.ref : undefined;
	});
	const activeUserRef = createMemo(() => {
		const picked = activeRef();
		return picked?.type === "user" ? picked.ref : undefined;
	});
	const activeMediaRef = createMemo(() => {
		const picked = activeRef();
		return picked?.type === "media" ? picked.ref : undefined;
	});
	const label = createMemo(() => {
		const parts = valueParts();
		if (!parts) return "";

		if (props.field.type === "relation") {
			const document: DocumentRef | undefined =
				activeDocumentRef() ??
				(parts.collectionKey !== undefined
					? {
							id: parts.id,
							collectionKey: parts.collectionKey,
							route: null,
							fields: null,
						}
					: undefined);
			if (!document) return `#${parts.id}`;
			return getDocumentPreviewLabel({
				document,
				collection: collectionsByKey().get(document.collectionKey),
				contentLocale: contentLocale(),
			});
		}
		const user = activeUserRef();
		if (user) return helpers.formatUserName(user, "name") || `#${parts.id}`;
		const media = activeMediaRef();
		if (media) {
			return mediaDisplayTitle(media, contentLocale()) || `#${parts.id}`;
		}
		return `#${parts.id}`;
	});
	const selectCopy = createMemo(() => {
		switch (props.field.type) {
			case "user":
				return T()("filter.section.entity.select.user");
			case "media":
				return T()("filter.section.entity.select.media");
			default:
				return T()("filter.section.entity.select.document");
		}
	});
	const documentSelectedRefs = createMemo<DocumentRef[]>(() => {
		const picked = activeDocumentRef();
		if (picked) return [picked];
		const parts = valueParts();
		if (parts?.collectionKey === undefined) return [];
		return [
			{
				id: parts.id,
				collectionKey: parts.collectionKey,
				route: null,
				fields: null,
			},
		];
	});

	// ----------------------------------
	// Functions
	const clearValue = () => {
		setPickedRef(undefined);
		props.onCommit("");
	};
	const commitUserSelection = (selection: {
		value: number[];
		refs: UserRelationRef[];
	}) => {
		const id = selection.value[0];
		if (id === undefined) {
			clearValue();
			return;
		}
		const ref = selection.refs.find((user) => user.id === id);
		if (ref) setPickedRef({ type: "user", ref });
		else if (pickedRef()?.ref.id !== id) setPickedRef(undefined);
		props.onCommit(id);
	};
	const commitMediaSelection = (selection: {
		value: number[];
		refs: MediaRelationRef[];
	}) => {
		const id = selection.value[0];
		if (id === undefined) {
			clearValue();
			return;
		}
		const ref = selection.refs.find((media) => media.id === id);
		if (ref) setPickedRef({ type: "media", ref });
		else if (pickedRef()?.ref.id !== id) setPickedRef(undefined);
		props.onCommit(id);
	};
	const commitDocumentSelection = (selection: {
		value: RelationFieldValue[];
		refs: DocumentRef[];
	}) => {
		const value = selection.value[0];
		if (!value) {
			clearValue();
			return;
		}
		const ref = selection.refs.find(
			(document) =>
				document.id === value.id &&
				document.collectionKey === value.collectionKey,
		);
		if (ref) setPickedRef({ type: "relation", ref });
		props.onCommit(
			props.field.relationValue === "id"
				? value.id
				: formatRelationFilterValue({
						collectionKey: value.collectionKey,
						id: value.id,
					}),
		);
	};

	// ----------------------------------
	// Render
	return (
		<div class="relative w-full">
			<DrawerSelectInput
				id={props.id}
				open={panelOpen()}
				onOpen={() => setPanelOpen(true)}
				disabled={props.disabled}
				placeholder={selectCopy()}
				value={label()}
				icon={
					<>
						<Show when={activeUserRef()}>
							{(user) => <UserDisplay user={user()} variant="icon" size="xs" />}
						</Show>
						<Show when={activeMediaRef()}>
							{(media) => <MediaIcon media={media()} />}
						</Show>
					</>
				}
				clearLabel={T()("filter.section.entity.clear")}
				onClear={clearValue}
			/>
			<LazyPageFallback value={() => null}>
				<Switch>
					<Match when={props.field.type === "user"}>
						<UserSelectDrawer
							state={{
								open: panelOpen(),
								setOpen: setPanelOpen,
								multiple: false,
								selected:
									currentId() !== undefined ? [currentId() as number] : [],
								selectedRefs: activeUserRef()
									? [activeUserRef() as UserRelationRef]
									: [],
							}}
							callbacks={{
								onSelect: commitUserSelection,
							}}
						/>
					</Match>
					<Match when={props.field.type === "media"}>
						<MediaSelectDrawer
							state={{
								open: panelOpen(),
								setOpen: setPanelOpen,
								multiple: false,
								extensions: props.field.mediaExtensions,
								type: props.field.mediaType,
								selected:
									currentId() !== undefined ? [currentId() as number] : [],
								selectedRefs: activeMediaRef()
									? [activeMediaRef() as MediaRelationRef]
									: [],
							}}
							callbacks={{
								onSelect: commitMediaSelection,
							}}
						/>
					</Match>
					<Match when={props.field.type === "relation"}>
						<DocumentSelectDrawer
							state={{
								open: panelOpen(),
								setOpen: setPanelOpen,
								multiple: false,
								collectionKeys: props.field.collections,
								selectedRefs: documentSelectedRefs(),
							}}
							callbacks={{
								onSelect: commitDocumentSelection,
							}}
						/>
					</Match>
				</Switch>
			</LazyPageFallback>
		</div>
	);
};
