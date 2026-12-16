import classNames from "classnames";
import { type Component, Match, Show, Switch } from "solid-js";
import { PreviewLoading } from "@/components/DocumentPreview/parts/PreviewLoading";
import Skeleton from "@/components/Skeleton/Skeleton";
import FieldsSkeleton from "./FieldsSkeleton";

/** What the builder shows beside its fields, which the skeleton sketches. */
export type DocumentEditorSkeletonLayout = "fields" | "preview" | "compare";

type DocumentEditorSkeletonProps =
	| {
			/** @default "fields" */
			layout?: "fields";
			/** The details column beside the fields, where it shows. */
			details?: "open" | "collapsed";
	  }
	| { layout: "compare" }
	| {
			layout: "preview";
			/** The fields column's width beside the preview. */
			fieldsWidth: number;
	  };

/** Mirrors the editor's single frame, including the split header while previewing. */
const DocumentEditorSkeleton: Component<DocumentEditorSkeletonProps> = (
	props,
) => {
	// ----------------------------------------
	// Memos
	const preview = () => (props.layout === "preview" ? props : undefined);
	const details = () =>
		props.layout === undefined || props.layout === "fields"
			? props.details
			: undefined;

	// ----------------------------------------
	// Render
	return (
		<Skeleton class="flex grow flex-col">
			<Show
				when={preview()}
				fallback={
					<>
						<div class="@container/builder-header">
							<div class="flex flex-wrap items-center gap-x-2 gap-y-3 border-b border-line bg-background px-4 py-3 md:px-6 @3xl/builder-header:h-14 @3xl/builder-header:flex-nowrap @3xl/builder-header:py-0">
								<div class="flex h-8 min-w-0 basis-full items-center @3xl/builder-header:flex-1 @3xl/builder-header:basis-auto">
									<span class="skeleton block h-6 w-44 max-w-full" />
								</div>
								<span class="skeleton block size-7 shrink-0" />
								<span class="skeleton block size-7 shrink-0" />
								<span class="skeleton block h-7 w-14 shrink-0" />
								<span class="skeleton hidden h-8 w-24 shrink-0 @3xl/builder-header:block" />
								<span class="skeleton ms-auto block h-8 w-20 shrink-0 @3xl/builder-header:ms-0" />
							</div>
						</div>
						<div class="flex grow flex-col overflow-hidden bg-background">
							<Switch
								fallback={
									<div class="flex flex-1">
										<div class="min-w-0 flex-1">
											<FieldsSkeleton />
										</div>
										<Show when={details()}>
											{(state) => (
												<div
													class={classNames(
														"hidden shrink-0 border-s border-line bg-card content-lg:block",
														state() === "open" ? "w-82.5" : "w-10",
													)}
												/>
											)}
										</Show>
									</div>
								}
							>
								<Match when={props.layout === "compare"}>
									<div
										aria-hidden="true"
										class="flex h-11 shrink-0 items-center gap-3 border-b border-border px-4 md:px-6"
									>
										<span class="skeleton block h-6 w-36" />
										<span class="skeleton ms-auto block h-6 w-36" />
									</div>
									<div class="flex min-h-0 flex-1">
										<div class="w-1/2 shrink-0">
											<FieldsSkeleton />
										</div>
										<div class="min-w-0 flex-1 border-s border-border">
											<FieldsSkeleton />
										</div>
									</div>
								</Match>
							</Switch>
						</div>
					</>
				}
			>
				{(layout) => (
					<div class="flex grow flex-col overflow-hidden bg-background">
						<div class="flex h-14 shrink-0 border-b border-line">
							<div
								class="flex shrink-0 items-center gap-2 border-e border-border ps-4 pe-2 md:ps-6"
								style={{ width: `${layout().fieldsWidth + 1}px` }}
							>
								<span class="skeleton block h-6 w-44 max-w-full" />
								<span class="skeleton ms-auto block h-7 w-14 shrink-0" />
							</div>
							<div class="flex min-w-0 flex-1 items-center gap-2 ps-2 pe-3 md:pe-4">
								<span class="skeleton block h-7 w-28 shrink-0" />
								<span class="skeleton ms-auto block h-8 w-24 shrink-0" />
								<span class="skeleton block h-8 w-20 shrink-0" />
							</div>
						</div>
						<div class="flex min-h-0 flex-1">
							<div
								class="shrink-0 overflow-hidden"
								style={{ width: `${layout().fieldsWidth}px` }}
							>
								<FieldsSkeleton />
							</div>
							<span aria-hidden="true" class="w-px shrink-0 bg-border" />
							<div aria-hidden="true" class="relative min-w-0 flex-1">
								<PreviewLoading inset />
							</div>
						</div>
					</div>
				)}
			</Show>
		</Skeleton>
	);
};

export default DocumentEditorSkeleton;
