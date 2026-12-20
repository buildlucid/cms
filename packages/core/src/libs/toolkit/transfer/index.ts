import type {
	ServiceContext,
	ServiceResponse,
} from "../../../utils/services/types.js";
import type { TransferExportFile } from "../../transfer/types.js";
import exportFile, { type ToolkitTransferExportInput } from "./export/index.js";
import importFile, {
	type ToolkitTransferImportInput,
	type ToolkitTransferImportResult,
} from "./import/index.js";

/** Exports records to portable files and imports them, on this site or another. */
export type ToolkitTransfer = {
	/**
	 * Builds an export file from records on this site, with the media they link to.
	 *
	 * @example
	 * ```ts
	 * const file = await toolkit.transfer.export({
	 *   actor: { type: "system" },
	 *   select: { documents: [{ collectionKey: "pages", ids: [1, 2] }] },
	 * });
	 * ```
	 */
	export: (
		input: ToolkitTransferExportInput,
	) => ServiceResponse<TransferExportFile>;
	/**
	 * Imports an export file, matching records already on this site by uid.
	 * Successful entries are kept when another fails. For a small group of related
	 * documents, use a transaction and check each result before committing.
	 *
	 * @example
	 * ```ts
	 * await using tx = await toolkit.startTransaction();
	 * const result = await tx.transfer.import({ actor, file });
	 * if (result.error) throw new Error("Import failed");
	 * if (result.data.items.some((item) => item.status === "failed")) {
	 *     throw new Error("Document group failed");
	 * }
	 * await tx.commit();
	 * ```
	 *
	 * @example
	 * ```ts
	 * await toolkit.transfer.import({
	 *   actor: { type: "system" },
	 *   file: JSON.parse(await readFile("./starter/export.json", "utf8")),
	 *   files: async (path) => ({
	 *     fileName: basename(path),
	 *     body: await readFile(join("./starter", path)),
	 *   }),
	 * });
	 * ```
	 */
	import: (
		input: ToolkitTransferImportInput,
	) => ServiceResponse<ToolkitTransferImportResult>;
};

/** Creates transfer helpers for a toolkit instance. */
export const createTransferToolkit = (
	context: ServiceContext,
): ToolkitTransfer => ({
	export: (input) => exportFile(context, input),
	import: (input) => importFile(context, input),
});

export default createTransferToolkit;
