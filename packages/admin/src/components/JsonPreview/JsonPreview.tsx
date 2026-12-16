import { json } from "@codemirror/lang-json";
import { EditorView } from "@codemirror/view";
import { basicSetup } from "codemirror";
import {
	createCodeMirror,
	createEditorControlledValue,
	createEditorReadonly,
} from "solid-codemirror";
import { type Component, createMemo } from "solid-js";
import themeStore from "@/store/themeStore/themeStore";
import T from "@/translations";
import { getCodeMirrorTheme } from "@/utils/codemirror-theme";

interface JsonPreviewProps {
	json: unknown;
}

const JsonPreview: Component<JsonPreviewProps> = (props) => {
	// ----------------------------------------
	// CodeMirror
	const code = createMemo(() => JSON.stringify(props.json, null, 2));

	const { ref: editorRef, editorView, createExtension } = createCodeMirror();

	//* the data these previews show arrives after mount, so it has to track it
	createEditorControlledValue(editorView, code);
	createEditorReadonly(editorView, () => true);

	createExtension(basicSetup);
	createExtension(json());
	createExtension(() => getCodeMirrorTheme(themeStore.resolved()));
	createExtension(EditorView.lineWrapping);
	createExtension(() =>
		EditorView.contentAttributes.of({
			"aria-label": T()("fields.code.preview", { language: "JSON" }),
			"aria-readonly": "true",
		}),
	);
	createExtension(
		EditorView.theme({
			".cm-cursor": { display: "none !important" },
		}),
	);

	// ----------------------------------------
	// Render
	return (
		<div
			ref={editorRef}
			data-code-block
			class="overflow-hidden rounded-md border border-border bg-input focus-field"
		/>
	);
};

export default JsonPreview;
