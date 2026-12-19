import {
	OAuthAuthorizationCodesRepository,
	OAuthGrantsRepository,
} from "../../libs/repositories/index.js";
import type { OAuthTokenResponse } from "../../schemas/oauth.js";
import { startTransaction } from "../../utils/services/transactions/index.js";
import type { ServiceFn, ServiceResponse } from "../../utils/services/types.js";
import { hashOAuthAuthorizationCode, verifyPkce } from "./helpers/security.js";
import issueOAuthTokens from "./issue-tokens.js";
import revokeConnection from "./revoke-connection.js";

/** Call without an outer transaction so revocation on code reuse survives rejection (RFC 6749 4.1.2). */
const exchangeAuthorizationCode: ServiceFn<
	[
		{
			code: string;
			clientId: string;
			redirectUri: string;
			resource: string;
			codeVerifier: string;
		},
	],
	OAuthTokenResponse
> = async (context, input) => {
	const StoredCodes = new OAuthAuthorizationCodesRepository(context.db);
	const codeHash = hashOAuthAuthorizationCode(context, input.code);
	const codeRes = await StoredCodes.selectSingle({
		select: [
			"id",
			"grant_id",
			"client_id",
			"redirect_uri",
			"resource",
			"code_challenge",
			"expires_at",
			"consumed_at",
		],
		where: [{ key: "code_hash", operator: "=", value: codeHash }],
	});
	if (codeRes.error) return codeRes;
	if (!codeRes.data) {
		return {
			error: {
				type: "authorization",
				code: "invalid_grant",
				status: 400,
			},
			data: undefined,
		};
	}

	const grantId = codeRes.data.grant_id;
	const revokeGrant = async (): ServiceResponse<OAuthTokenResponse> => {
		const revokeRes = await revokeConnection(context, { id: grantId });
		if (revokeRes.error) return revokeRes;
		return {
			error: {
				type: "authorization",
				code: "invalid_grant",
				status: 400,
			},
			data: undefined,
		};
	};

	if (codeRes.data.consumed_at !== null) return revokeGrant();
	if (
		new Date(codeRes.data.expires_at).getTime() <= Date.now() ||
		codeRes.data.client_id !== input.clientId ||
		codeRes.data.redirect_uri !== input.redirectUri ||
		codeRes.data.resource !== input.resource ||
		!verifyPkce(input.codeVerifier, codeRes.data.code_challenge)
	) {
		return {
			error: {
				type: "authorization",
				code: "invalid_grant",
				status: 400,
			},
			data: undefined,
		};
	}

	await using tx = await startTransaction(context);
	const Codes = new OAuthAuthorizationCodesRepository(tx.context.db);
	const consumeRes = await Codes.consume({
		codeHash,
		consumedAt: new Date().toISOString(),
	});
	if (consumeRes.error) return consumeRes;
	if (!consumeRes.data) {
		// oxlint-disable-next-line lucid/comments -- revocation must commit outside the rolled back transaction
		// Another request used the code first. Revoke the grant in a separate transaction.
		await tx.rollback();
		return revokeGrant();
	}

	const Grants = new OAuthGrantsRepository(tx.context.db);
	const grantRes = await Grants.selectSingleWithScopes({
		id: consumeRes.data.grant_id,
		validation: {
			enabled: true,
			defaultError: {
				type: "authorization",
				code: "invalid_grant",
				status: 400,
			},
		},
	});
	if (grantRes.error) return grantRes;

	const issued = await issueOAuthTokens(tx.context, {
		grant: grantRes.data,
		resource: input.resource,
	});
	if (issued.error) return issued;

	await tx.commit();
	return issued;
};

export default exchangeAuthorizationCode;
