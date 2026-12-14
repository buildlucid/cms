import constants from "../../../constants/constants.js";
import { copy } from "../../../libs/i18n/index.js";
import {
	UsersRepository,
	UserTokensRepository,
} from "../../../libs/repositories/index.js";
import type { TwoFactorProof } from "../../../types/response.js";
import { startTransaction } from "../../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../../utils/services/types.js";
import checkProof from "./check-proof.js";

/** Counts attempts outside the transaction that consumes the challenge and proof. */
const verifyChallenge: ServiceFn<
	[
		{
			challengeId: number;
			userId: number;
			proof: TwoFactorProof;
		},
	],
	undefined
> = async (context, data) => {
	const Users = new UsersRepository(context.db);
	const UserTokens = new UserTokensRepository(context.db);

	const reserveRes = await Users.reserveTwoFactorAttempt({
		id: data.userId,
		limit: constants.twoFactor.hourlyAttemptLimit,
		windowMs: 3_600_000,
	});
	if (reserveRes.error) return reserveRes;
	if (!reserveRes.data) {
		return {
			error: {
				type: "rate_limit",
				code: "rate_limit",
				status: 429,
				message: copy("server:core.auth.two.factor.hourly.limit.message"),
			},
			data: undefined,
		};
	}

	const attemptRes = await UserTokens.incrementCodeAttempts({
		id: data.challengeId,
		maxAttempts: constants.twoFactor.maxChallengeAttempts,
	});
	if (attemptRes.error) return attemptRes;
	if (!attemptRes.data) {
		//* the code was never checked, so it shouldn't count against the account
		const refundRes = await Users.refundTwoFactorAttempt({
			id: data.userId,
			resetAt: reserveRes.data.resetAt,
		});
		if (refundRes.error) return refundRes;

		return {
			error: {
				type: "authorization",
				code: "two_factor_expired",
				status: 401,
				message: copy("server:core.auth.two.factor.challenge.attempts.message"),
			},
			data: undefined,
		};
	}

	//* Consume the challenge and its proof together.
	await using tx = await startTransaction(context);
	const Challenges = new UserTokensRepository(tx.context.db);
	const consumeRes = await Challenges.consumeTwoFactorChallenge({
		id: data.challengeId,
	});
	if (consumeRes.data) {
		const checked = await checkProof(tx.context, {
			userId: data.userId,
			proof: data.proof,
		});
		if (checked.error) return checked;
		await tx.commit();
	} else {
		await tx.rollback();
	}

	//* Only wrong proofs count. Refund successful and unchecked attempts outside the transaction.
	const refundRes = await Users.refundTwoFactorAttempt({
		id: data.userId,
		resetAt: reserveRes.data.resetAt,
	});
	if (refundRes.error) return refundRes;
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

	return {
		error: undefined,
		data: undefined,
	};
};

export default verifyChallenge;
