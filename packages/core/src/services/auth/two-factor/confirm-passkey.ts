import type { RegistrationResponseJSON } from "@simplewebauthn/server";
import { copy } from "../../../libs/i18n/index.js";
import { UserTokensRepository } from "../../../libs/repositories/index.js";
import { startTransaction } from "../../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../../utils/services/types.js";
import savePasskey from "../passkeys/save-passkey.js";
import verifyRegistration from "../passkeys/verify-registration.js";

/** Verifies the passkey first, then saves it and consumes the two-factor challenge together. */
const confirmPasskey: ServiceFn<
	[
		{
			challengeId: number;
			userId: number;
			response: RegistrationResponseJSON;
		},
	],
	undefined
> = async (context, data) => {
	const verifyRes = await verifyRegistration(context, {
		userId: data.userId,
		response: data.response,
	});
	if (verifyRes.error) return verifyRes;

	await using tx = await startTransaction(context);
	const UserTokens = new UserTokensRepository(tx.context.db);

	const consumeRes = await UserTokens.consumeTwoFactorChallenge({
		id: data.challengeId,
	});
	if (consumeRes.error) return consumeRes;
	if (!consumeRes.data) {
		return {
			error: {
				type: "authorization",
				code: "two_factor_expired",
				status: 401,
				message: copy("server:core.auth.two.factor.challenge.expired.message"),
			},
			data: undefined,
		};
	}

	const saveRes = await savePasskey(tx.context, {
		userId: data.userId,
		passkey: verifyRes.data,
	});
	if (saveRes.error) return saveRes;

	await tx.commit();
	return {
		error: undefined,
		data: undefined,
	};
};

export default confirmPasskey;
