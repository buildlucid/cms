import type { RegistrationResponseJSON } from "@simplewebauthn/server";
import { startTransaction } from "../../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../../utils/services/types.js";
import savePasskey from "./save-passkey.js";
import verifyRegistration from "./verify-registration.js";

/** Verifies the challenge before saving the passkey so a failed check still consumes it. */
const register: ServiceFn<
	[
		{
			userId: number;
			response: RegistrationResponseJSON;
		},
	],
	{
		id: number;
		name: string;
	}
> = async (context, data) => {
	const verifyRes = await verifyRegistration(context, data);
	if (verifyRes.error) return verifyRes;

	await using tx = await startTransaction(context);
	const saved = await savePasskey(tx.context, {
		userId: data.userId,
		passkey: verifyRes.data,
	});
	if (saved.error) return saved;

	await tx.commit();
	return saved;
};

export default register;
