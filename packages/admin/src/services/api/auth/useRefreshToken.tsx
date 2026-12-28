import { clearCsrfSession, csrfReq } from "@/services/api/auth/useCsrf";
import {
	getRequestInterfaceLocale,
	interfaceLocaleHeader,
} from "@/translations";

let refreshPromise: Promise<boolean> | undefined;

const sendRefresh = async () => {
	const csrfToken = await csrfReq();
	const locale = getRequestInterfaceLocale();

	return fetch("/api/v1/auth/token", {
		method: "POST",
		credentials: "include",
		headers: {
			"Lucid-CSRF-Token": csrfToken ?? "",
			...(locale ? { [interfaceLocaleHeader]: locale } : {}),
		},
	});
};

const refresh = async () => {
	let response = await sendRefresh();
	if (response.status === 403) {
		clearCsrfSession();
		response = await sendRefresh();
	}
	return response.status === 204;
};

/**
 * Refreshes the session, and resolves to whether that worked. Calls at the same time share one attempt. Tabs take turns, as
 * using a refresh token twice ends every session, but only over HTTPS or on localhost, where browsers offer locks. Callers
 * limit their own retries.
 */
export const refreshTokenReq = (): Promise<boolean> => {
	refreshPromise ??= (
		window.isSecureContext
			? navigator.locks.request("lucid-refresh-token", refresh)
			: refresh()
	).finally(() => {
		refreshPromise = undefined;
	});
	return refreshPromise;
};
