import type { ErrorResponse } from "@types";
import T from "@/translations";
import spawnToast from "@/utils/spawn-toast";

/**
 * An error from the Lucid API. `errorRes` holds the status and any field errors.
 *
 * @example
 * ```ts
 * import { LucidError } from "@lucidcms/admin/services";
 *
 * if (error instanceof LucidError && error.errorRes.status === 404) {
 * 	navigate("/admin/redirects");
 * }
 * ```
 */
export class LucidError extends Error {
	errorRes: ErrorResponse;
	/** Whether the request already arranged to report this error. */
	toasted: boolean;
	constructor(message: string, errorRes: ErrorResponse, toasted = false) {
		super(message);
		this.name = this.constructor.name;
		this.errorRes = errorRes;
		this.toasted = toasted;
	}
}

/**
 * A resource is treated as inaccessible when the request fails with a
 * not-found or forbidden status.
 */
export const isInaccessibleError = (error: unknown) => {
	if (error instanceof LucidError) {
		return error.errorRes.status === 403 || error.errorRes.status === 404;
	}
	return false;
};

/** A failed connection or server error tells us nothing about the validity of a link. */
export const isInvalidLinkError = (error: unknown) =>
	error instanceof LucidError &&
	[400, 401, 403, 404, 410, 422].includes(error.errorRes.status);

export const validateSetError = (error: unknown) => {
	if (error instanceof LucidError) {
		return error.errorRes;
	}
	return {
		status: 500,
		name: T()("common.error"),
		message: T()("errors.unknown.message"),
		errors: {},
	};
};

/** Give the form a chance to render the same failure before announcing a toast. */
export const handleSiteErrors = (error: ErrorResponse) => {
	requestAnimationFrame(() => {
		const alerts = document.querySelectorAll(
			":is([data-modal-footer], [data-drawer-footer]) [role=alert]",
		);
		for (const alert of alerts) {
			if (
				alert.textContent === error.message &&
				alert.getClientRects().length &&
				!alert.closest('[aria-hidden="true"], [data-closed]')
			) {
				return;
			}
		}
		spawnToast({
			title: error.name,
			message: error.message,
			status: "error",
		});
	});
};

export const emptyBodyError = () => {
	spawnToast({
		title: T()("common.error"),
		message: T()("errors.empty.body.message"),
		status: "error",
	});
};
