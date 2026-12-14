import {
	OAuthGrantsRepository,
	OAuthRefreshTokensRepository,
} from "../../libs/repositories/index.js";
import type { OAuthTokenResponse } from "../../schemas/oauth.js";
import { startTransaction } from "../../utils/services/transactions/index.js";
import type { ServiceFn, ServiceResponse } from "../../utils/services/types.js";
import { hashOAuthRefreshToken } from "./helpers/security.js";
import issueOAuthTokens from "./issue-tokens.js";
import revokeConnection from "./revoke-connection.js";

/** Call without an outer transaction so a reused token revokes the whole connection even on rejection. */
const refreshAccessToken: ServiceFn<
	[
		{
			refreshToken: string;
			clientId: string;
			resource?: string;
		},
	],
	OAuthTokenResponse
> = async (context, input) => {
	const StoredRefreshTokens = new OAuthRefreshTokensRepository(context.db);
	const tokenHash = hashOAuthRefreshToken(context, input.refreshToken);
	const tokenRes = await StoredRefreshTokens.selectSingle({
		select: [
			"id",
			"grant_id",
			"client_id",
			"resource",
			"expires_at",
			"consumed_at",
			"revoked_at",
		],
		where: [{ key: "token_hash", operator: "=", value: tokenHash }],
	});
	if (tokenRes.error) return tokenRes;
	if (!tokenRes.data) {
		return {
			error: {
				type: "authorization",
				code: "invalid_grant",
				status: 400,
			},
			data: undefined,
		};
	}

	const token = tokenRes.data;
	//* each connection has one token family, so ending the connection also ends the access tokens it issued
	const revokeGrant = async (): ServiceResponse<OAuthTokenResponse> => {
		const revokeRes = await revokeConnection(context, { id: token.grant_id });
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

	if (
		tokenRes.data.consumed_at !== null ||
		tokenRes.data.revoked_at !== null ||
		new Date(tokenRes.data.expires_at).getTime() <= Date.now()
	) {
		return revokeGrant();
	}
	if (
		tokenRes.data.client_id !== input.clientId ||
		(input.resource !== undefined && tokenRes.data.resource !== input.resource)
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
	const RefreshTokens = new OAuthRefreshTokensRepository(tx.context.db);
	const consumeRes = await RefreshTokens.consume({
		tokenHash,
		consumedAt: new Date().toISOString(),
	});
	if (consumeRes.error) return consumeRes;
	if (!consumeRes.data) {
		//* Another request used the token first. Revoke the grant in a separate transaction.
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
		resource: token.resource,
		familyId: consumeRes.data.family_id,
	});
	if (issued.error) return issued;

	await tx.commit();
	return issued;
};

export default refreshAccessToken;
