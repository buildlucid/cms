import {
	Button,
	DetailsList,
	Field,
	StateNote,
} from "@lucidcms/admin/components";
import {
	useDocumentEditor,
	useTranslation,
	useMutation,
} from "@lucidcms/admin/hooks";
import { request } from "@lucidcms/admin/services";
import type { SlotComponent } from "@lucidcms/admin/types";
import { TbOutlineDownload } from "solid-icons/tb";
import { createMemo, For, Show } from "solid-js";
import { routes } from "../../../constants.js";
import readSubmissionValues from "../../../shared/read-submission-values.js";
import stringifyValue from "../../../shared/stringify-value.js";
import type { SubmissionFile } from "../../../types.js";
import parseFileDownload from "../../utils/parse-file-download.js";
import type submissionAnswersConfig from "./config.js";

/**
 * Lists a submission's answers under the labels their fields had when the form was sent. Files
 * download through the plugin's route, as they are private media outside the library.
 */
const SubmissionAnswers: SlotComponent<
	ReturnType<typeof submissionAnswersConfig>
> = (props) => {
	// ----------------------------------
	// State & Hooks
	const { t } = useTranslation();
	const editor = useDocumentEditor();

	// ----------------------------------
	// Mutations
	const download = useMutation(() => ({
		mutationFn: (file: SubmissionFile) =>
			request({
				url: `${routes.files}/${editor.documentId}/files/${file.mediaId}/download`,
				method: "POST",
				parse: parseFileDownload,
				displayErrorToast: true,
			}),
		onSuccess: (data) => {
			window.location.href = data.url;
		},
	}));

	// ----------------------------------
	// Memos
	const answers = createMemo(() => {
		const values = readSubmissionValues(props.field.value);
		if (!values) return [];
		return values.fields.map((field) => {
			const answer = values.data[field.key];
			const files = values.files.filter((file) => file.field === field.key);
			return {
				label: field.label,
				wrap: true,
				value: files.length ? (
					<div class="flex flex-wrap gap-2">
						<For each={files}>
							{(file) => (
								<Button
									variant="outline"
									size="sm"
									aria-label={t("plugin.forms.answers.download", {
										fileName: file.fileName,
									})}
									loading={
										download.isPending &&
										download.variables?.mediaId === file.mediaId
									}
									onClick={() => download.mutate(file)}
								>
									<TbOutlineDownload size={15} aria-hidden="true" />
									<span class="min-w-0 text-start">{file.fileName}</span>
								</Button>
							)}
						</For>
					</div>
				) : typeof answer === "boolean" ? (
					t(answer ? "common.yes" : "common.no")
				) : (
					stringifyValue(answer)
				),
			};
		});
	});

	// ----------------------------------
	// Render
	return (
		<Field.Root field={props.field}>
			<Field.Label />
			<Show
				when={answers().length > 0}
				fallback={<StateNote>{t("plugin.forms.answers.none")}</StateNote>}
			>
				<DetailsList items={answers()} variant="card" layout="columns" />
			</Show>
		</Field.Root>
	);
};

export default SubmissionAnswers;
