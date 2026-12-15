import getAuthProviderAdapter from "../../../libs/auth-providers/get-adapter.js";
import getAvailableProviders from "../../../libs/auth-providers/get-available-providers.js";
import buildCallbackRedirectUrl from "../../../libs/auth-providers/helpers/build-callback-redirect-url.js";
import { copy } from "../../../libs/i18n/index.js";
import { AuthStatesRepository } from "../../../libs/repositories/index.js";
import { getBaseUrl } from "../../../utils/helpers/index.js";
import runHandler from "../../../utils/services/run-handler.js";
import { startTransaction } from "../../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../../utils/services/types.js";
import type { ConsumedProviderState } from "./consume-state.js";
import processProviderAuth from "./process-provider-auth.js";

/** Verifies the provider identity before reserving a connection for the account changes. */
const callback: ServiceFn<
	[
		{
			providerKey: string;
			code: string;
			authState: ConsumedProviderState;
		},
	],
	{
		redirectUrl: string;
		userId: number;
		grantAuthentication: boolean;
	}
> = async (context, data) => {
	const availableProviders = getAvailableProviders(context.config);
	const provider = availableProviders.providers.find(
		(p) => p.key === data.providerKey,
	);
	if (!provider) {
		return {
			error: {
				type: "basic",
				status: 404,
				name: copy("server:core.auth.providers.not.found.name"),
				message: copy("server:core.auth.providers.not.found.message"),
			},
			data: undefined,
		};
	}

	const userInfoRes = await runHandler(() =>
		getAuthProviderAdapter(provider).handleCallback(context, {
			code: data.code,
			redirectUri: buildCallbackRedirectUrl(
				getBaseUrl(context),
				data.providerKey,
			),
			codeVerifier: data.authState.codeVerifier,
			nonce: data.authState.nonce ?? undefined,
		}),
	);
	if (userInfoRes.error) return userInfoRes;

	await using tx = await startTransaction(context);
	const processAuthRes = await processProviderAuth(tx.context, {
		providerKey: data.providerKey,
		providerUserId: userInfoRes.data.userId,
		firstName: userInfoRes.data.firstName,
		lastName: userInfoRes.data.lastName,
		invitationTokenId: data.authState.invitationTokenId ?? undefined,
		redirectPath: data.authState.redirectPath ?? undefined,
		actionType: data.authState.actionType,
		authenticatedUserId: data.authState.authenticatedUserId ?? undefined,
	});
	if (processAuthRes.error) return processAuthRes;

	const AuthStates = new AuthStatesRepository(tx.context.db);
	const deleted = await AuthStates.deleteSingle({
		where: [{ key: "id", operator: "=", value: data.authState.id }],
	});
	if (deleted.error) return deleted;

	await tx.commit();
	return processAuthRes;
};

export default callback;
