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
 * Concurrent requests share one refresh attempt, and tabs take turns because using a refresh token
 * twice ends every session. Browsers only offer locks over HTTPS and on localhost. Request retries
 * are bounded by the caller.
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
