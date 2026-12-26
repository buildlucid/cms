import { useQueryClient } from "@tanstack/solid-query";
import type { ErrorResponse, MediaOrigin } from "@types";
import classNames from "classnames";
import { nanoid } from "nanoid";
import {
	TbOutlineAlertTriangle,
	TbOutlineCheck,
	TbOutlineFile,
	TbOutlineUpload,
	TbOutlineX,
} from "solid-icons/tb";
import {
	type Accessor,
	type Component,
	createEffect,
	createMemo,
	createSignal,
	flush,
	For,
	onCleanup,
	Show,
} from "solid-js";
import Button from "@/components/Button/Button";
import Modal from "@/components/Modal/Modal";
import ProgressBar from "@/components/ProgressBar/ProgressBar";
import Select from "@/components/Select/Select";
import UploadPrompt from "@/components/UploadPrompt/UploadPrompt";
import { createSingleReq } from "@/services/api/media/useCreateSingle";
import { createUploadSessionReq } from "@/services/api/media/useCreateUploadSession";
import { queryKeys } from "@/services/query-keys";
import T from "@/translations";
import { validateSetError } from "@/utils/error-handling";
import helpers from "@/utils/helpers";
import { getAudioMeta, getImageMeta, getVideoMeta } from "@/utils/media-meta";
import { mediaOriginOptions } from "@/utils/media-origin";
import { preferredScrollBehavior } from "@/utils/motion";
import { uploadMediaFile } from "@/utils/upload-session";

type UploadStatus = "queued" | "uploading" | "creating" | "success" | "error";

type UploadItem = {
	id: string;
	file: File;
	origin: MediaOrigin;
	status: UploadStatus;
	progress: number;
	error?: ErrorResponse;
};

interface BulkUploadMediaModalProps {
	state: {
		open: boolean;
		setOpen: (_state: boolean) => void;
		parentFolderId: Accessor<number | string | undefined>;
	};
	initialFiles?: Accessor<File[]>;
}

const PARALLEL_UPLOADS = 3;

const fileFingerprint = (file: File) =>
	`${file.name}:${file.size}:${file.lastModified}`;

const BulkUploadMediaModal: Component<BulkUploadMediaModalProps> = (props) => {
	// ----------------------------------
	// State & Hooks
	let inputRef: HTMLInputElement | undefined;
	const rowRefs = new Map<string, HTMLDivElement>();
	const queryClient = useQueryClient();
	const [rows, setRows] = createSignal<UploadItem[]>([]);
	const [dragOver, setDragOver] = createSignal(false);
	const [isProcessing, setIsProcessing] = createSignal(false);

	// ----------------------------------
	// Memos
	const queuedCount = createMemo(
		() => rows().filter((row) => row.status === "queued").length,
	);
	const errorCount = createMemo(
		() => rows().filter((row) => row.status === "error").length,
	);
	const successCount = createMemo(
		() => rows().filter((row) => row.status === "success").length,
	);
	const totalCount = createMemo(() => rows().length);
	const allSuccessful = createMemo(
		() => totalCount() > 0 && successCount() === totalCount(),
	);
	const summary = createMemo(() => {
		const total = totalCount();
		const completed = successCount();
		const failed = errorCount();
		if (!total) return;
		if (failed) {
			return T()("media.upload.bulk.summary", { total, completed, failed });
		}
		if (isProcessing() || completed) {
			return T()("media.upload.bulk.progress", { total, completed });
		}
		return T()("media.files.count", { count: total });
	});
	const primaryLabel = createMemo(() => {
		if (isProcessing()) return T()("common.uploading");
		if (queuedCount() > 0) return T()("common.upload");
		if (errorCount() > 0) return T()("media.upload.retry.failed");
		if (allSuccessful()) return T()("common.done");
		return T()("common.upload");
	});
	const secondaryLabel = createMemo(() => {
		if (!isProcessing() && errorCount() > 0) {
			return T()("common.done");
		}
		return T()("common.close");
	});
	const primaryDisabled = createMemo(() => {
		if (isProcessing()) return true;
		if (allSuccessful()) return false;
		return queuedCount() === 0 && errorCount() === 0;
	});
	const resolvedFolderId = createMemo(() => {
		const folderId = props.state.parentFolderId();
		if (folderId === undefined || folderId === "") return null;
		return typeof folderId === "string"
			? Number.parseInt(folderId, 10)
			: folderId;
	});

	// ----------------------------------
	// Functions
	const resetInput = () => {
		if (inputRef) inputRef.value = "";
	};
	const addFiles = (files: File[]) => {
		if (!files.length || isProcessing()) return;

		setRows((currentRows) => {
			const fingerprints = new Set(
				currentRows.map((row) => fileFingerprint(row.file)),
			);
			const newRows = files
				.filter((file) => {
					const fingerprint = fileFingerprint(file);
					if (fingerprints.has(fingerprint)) return false;
					fingerprints.add(fingerprint);
					return true;
				})
				.map<UploadItem>((file) => ({
					id: nanoid(),
					file,
					origin: "human",
					status: "queued",
					progress: 0,
				}));

			return [...currentRows, ...newRows];
		});
	};
	const openFileBrowser = () => {
		inputRef?.click();
	};
	const removeRow = (id: string) => {
		setRows((currentRows) =>
			currentRows.filter((row) => row.id !== id || row.status !== "queued"),
		);
		rowRefs.delete(id);
	};
	const updateRow = (id: string, data: Partial<UploadItem>) => {
		setRows((currentRows) =>
			currentRows.map((row) =>
				row.id === id
					? {
							...row,
							...data,
						}
					: row,
			),
		);
	};
	const showRow = (id: string) => {
		window.requestAnimationFrame(() => {
			rowRefs.get(id)?.scrollIntoView({
				block: "nearest",
				behavior: preferredScrollBehavior(),
			});
		});
	};
	const invalidateMediaQueries = () => {
		queryClient.invalidateQueries({
			queryKey: queryKeys.media.lists(),
		});
		queryClient.invalidateQueries({
			queryKey: queryKeys.mediaFolders.list(),
		});
	};
	const uploadRow = async (row: UploadItem) => {
		updateRow(row.id, {
			status: "uploading",
			progress: 0,
			error: undefined,
		});
		showRow(row.id);

		const reading = Promise.all([
			getImageMeta(row.file),
			getVideoMeta(row.file),
			getAudioMeta(row.file),
		]);
		const uploadRes = await uploadMediaFile({
			file: row.file,
			scope: "media:bulk:create:true",
			start: () =>
				createUploadSessionReq({
					body: {
						fileName: row.file.name,
						mimeType: row.file.type,
						size: row.file.size,
						public: true,
					},
				}),
			onProgress: (progress) => updateRow(row.id, { progress }),
		});

		if (uploadRes.error) {
			updateRow(row.id, {
				status: "error",
				error: uploadRes.error,
				progress: 0,
			});
			return false;
		}

		updateRow(row.id, {
			status: "creating",
			progress: 100,
		});

		try {
			const [imageMeta, videoMeta, audioMeta] = await reading;

			await createSingleReq({
				key: uploadRes.data,
				fileName: row.file.name,
				origin: row.origin,
				folderId: resolvedFolderId(),
				width: imageMeta?.width ?? videoMeta?.width,
				height: imageMeta?.height ?? videoMeta?.height,
				duration: videoMeta?.duration ?? audioMeta?.duration ?? undefined,
				blurHash: imageMeta?.blurHash,
				averageColor: imageMeta?.averageColor,
				base64: imageMeta?.base64,
				isDark: imageMeta?.isDark,
				isLight: imageMeta?.isLight,
			});

			updateRow(row.id, {
				status: "success",
				progress: 100,
				error: undefined,
			});
			return true;
		} catch (error) {
			updateRow(row.id, {
				status: "error",
				error: validateSetError(error),
				progress: 0,
			});
			return false;
		}
	};
	const processQueuedRows = async () => {
		if (isProcessing()) return;
		setIsProcessing(true);

		const queue = rows().filter((row) => row.status === "queued");
		const results: boolean[] = [];
		const uploadNext = async () => {
			for (let row = queue.shift(); row; row = queue.shift()) {
				results.push(await uploadRow(row));
			}
		};
		try {
			await Promise.all(Array.from({ length: PARALLEL_UPLOADS }, uploadNext));
		} finally {
			setIsProcessing(false);
			if (results.includes(true)) invalidateMediaQueries();
		}
	};
	const retryFailedRows = async () => {
		setRows((currentRows) =>
			currentRows.map((row) =>
				row.status === "error"
					? {
							...row,
							status: "queued",
							progress: 0,
							error: undefined,
						}
					: row,
			),
		);
		flush();
		await processQueuedRows();
	};
	const primaryAction = async () => {
		if (allSuccessful()) {
			props.state.setOpen(false);
			return;
		}
		if (queuedCount() > 0) {
			await processQueuedRows();
			return;
		}
		if (errorCount() > 0) {
			await retryFailedRows();
		}
	};
	const closeModal = () => {
		if (isProcessing()) return;
		props.state.setOpen(false);
	};
	const onDrop = (event: DragEvent) => {
		event.preventDefault();
		setDragOver(false);
		addFiles(Array.from(event.dataTransfer?.files ?? []));
		resetInput();
	};
	const rowStatusLabel = (status: UploadStatus) => {
		if (status === "queued") return T()("common.status.queued");
		if (status === "uploading") return T()("common.uploading");
		if (status === "creating") return T()("common.status.creating.media");
		if (status === "success") return T()("common.status.completed");
		return T()("common.status.failed");
	};
	const rowStatusClasses = (status: UploadStatus) =>
		classNames("text-xs font-medium", {
			"text-muted": status === "queued",
			"text-primary": status === "uploading" || status === "creating",
			"text-success": status === "success",
			"text-danger": status === "error",
		});

	// ----------------------------------
	// Effects
	createEffect(
		() => (props.state.open ? props.initialFiles?.() : undefined),
		(files) => {
			if (files && files.length > 0) addFiles(files);
		},
	);

	createEffect(
		() => props.state.open,
		(open) => {
			if (open) return;
			setRows([]);
			setDragOver(false);
			setIsProcessing(false);
			rowRefs.clear();
			resetInput();
		},
	);

	onCleanup(() => {
		rowRefs.clear();
	});

	// ----------------------------------
	// Render
	return (
		<Modal.Root open={props.state.open} onOpenChange={closeModal}>
			<input
				ref={inputRef}
				type="file"
				tabindex={-1}
				multiple
				class="hidden"
				onChange={(event) => {
					addFiles(Array.from(event.currentTarget.files ?? []));
					resetInput();
				}}
			/>

			<div
				class={classNames("p-4 md:p-6 transition-colors", {
					"bg-primary-low": dragOver(),
				})}
				onDragOver={(event) => {
					event.preventDefault();
					if (!isProcessing()) setDragOver(true);
				}}
				onDragLeave={(event) => {
					event.preventDefault();
					if (event.currentTarget === event.target) setDragOver(false);
				}}
				onDrop={onDrop}
			>
				<div class="flex items-start justify-between gap-4">
					<div class="min-w-0">
						<Modal.Title>{T()("media.upload.bulk.title")}</Modal.Title>
						<Modal.Description class="mt-1">
							{T()("media.upload.bulk.description")}
						</Modal.Description>
					</div>
					<Button
						type="button"
						variant="ghost"
						size="xs"
						shape="square"
						onClick={closeModal}
						disabled={isProcessing()}
						aria-label={T()("common.close")}
					>
						<TbOutlineX size={14} />
					</Button>
				</div>
				<Show
					when={rows().length > 0}
					fallback={
						<div class="mt-4 flex min-h-44 items-center justify-center rounded-lg border border-dashed border-control p-4 md:min-h-56">
							<UploadPrompt multiple onChoose={openFileBrowser} />
						</div>
					}
				>
					<div class="mt-4 flex flex-col gap-2">
						<For each={rows()}>
							{(row) => (
								<div
									ref={(el) => rowRefs.set(row.id, el)}
									class={classNames(
										"relative overflow-hidden rounded-md border border-border bg-card p-3 transition-colors",
										{
											"border-primary": row.status === "uploading",
											"border-danger": row.status === "error",
										},
									)}
								>
									<div class="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-start gap-2 md:gap-3">
										<div class="flex h-8 w-8 items-center justify-center rounded-md bg-input text-icon">
											<Show
												when={row.status === "success"}
												fallback={
													<Show
														when={row.status === "error"}
														fallback={<TbOutlineFile size={14} />}
													>
														<TbOutlineAlertTriangle size={14} />
													</Show>
												}
											>
												<TbOutlineCheck size={14} />
											</Show>
										</div>
										<div class="min-w-0">
											<p class="wrap-anywhere text-ui font-medium text-subtitle">
												{row.file.name}
											</p>
											<div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 wrap-anywhere">
												<span class="text-xs text-body">
													{helpers.bytesToSize(row.file.size)}
												</span>
												<span class="text-xs text-body">
													{row.file.type || T()("media.types.unknown")}
												</span>
												<span class={rowStatusClasses(row.status)}>
													{rowStatusLabel(row.status)}
												</span>
											</div>
											<Show
												when={row.status === "queued" || row.status === "error"}
											>
												<Select
													id={`origin-${row.id}`}
													name="origin"
													aria-label={T()("media.origin.for", {
														name: row.file.name,
													})}
													size="sm"
													class="mt-2 max-w-48"
													options={mediaOriginOptions()}
													value={row.origin}
													disabled={isProcessing()}
													onChange={(origin) => {
														if (origin) updateRow(row.id, { origin });
													}}
												/>
											</Show>
											<Show when={row.error}>
												{(error) => (
													<p class="mt-2 text-xs text-danger">
														{error().message}
													</p>
												)}
											</Show>
										</div>
										<Show when={row.status === "queued"}>
											<Button
												type="button"
												variant="danger-ghost"
												size="xs"
												shape="square"
												onClick={() => removeRow(row.id)}
												disabled={isProcessing()}
												aria-label={T()("media.upload.remove", {
													name: row.file.name,
												})}
											>
												<TbOutlineX size={14} />
											</Button>
										</Show>
									</div>
									<Show
										when={
											row.status === "uploading" || row.status === "creating"
										}
									>
										<div class="absolute right-0 bottom-0 left-0">
											<ProgressBar
												aria-label={row.file.name}
												value={row.progress}
												variant="primary-subtle"
												size="sm"
												square
											/>
										</div>
									</Show>
								</div>
							)}
						</For>
						<Button
							variant="outline"
							size="sm"
							class="mt-1"
							onClick={openFileBrowser}
							disabled={isProcessing()}
						>
							<TbOutlineUpload size={14} aria-hidden="true" />
							{T()("media.upload.add.more.files")}
						</Button>
					</div>
				</Show>
			</div>
			<Modal.Footer>
				<Show when={summary()}>
					<p class="text-ui text-subtitle tabular-nums" role="status">
						{summary()}
					</p>
				</Show>
				<Modal.Actions>
					<Show when={!allSuccessful()}>
						<Button
							variant="outline"
							onClick={closeModal}
							disabled={isProcessing()}
						>
							{secondaryLabel()}
						</Button>
					</Show>
					<Button
						variant={
							errorCount() > 0 && queuedCount() === 0 ? "danger" : "primary"
						}
						onClick={primaryAction}
						loading={isProcessing()}
						disabled={primaryDisabled()}
					>
						{primaryLabel()}
					</Button>
				</Modal.Actions>
			</Modal.Footer>
		</Modal.Root>
	);
};

export default BulkUploadMediaModal;
