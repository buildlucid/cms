import formatter from "../../libs/formatters/index.js";
import { copy } from "../../libs/i18n/index.js";
import {
	OptionsRepository,
	UsersRepository,
} from "../../libs/repositories/index.js";
import generateSecret from "../../utils/helpers/generate-secret.js";
import hashSecret from "../../utils/helpers/hash-secret.js";
import { normalizeEmailInput } from "../../utils/helpers/normalize-input.js";
import { transactional } from "../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../utils/services/types.js";
import checkPasswordRules from "../auth/checks/check-password-rules.js";
import validateSetupToken from "../auth/setup/validate-token.js";

/** Creates the first account as a super admin. It needs the setup token from a setup link, which it removes. */
const createInitialAdmin: ServiceFn<
	[
		{
			email: string;
			username: string;
			firstName?: string;
			lastName?: string;
			password: string;
			/** The token from a setup link. See `authServices.setup.createLink`. */
			token: string;
		},
	],
	number
> = async (context, data) => {
	const Users = new UsersRepository(context.db);
	const Options = new OptionsRepository(context.db);
	const email = normalizeEmailInput(data.email);

	const userCountRes = await Users.count({ where: [] });
	if (userCountRes.error) return userCountRes;

	if (formatter.parseCount(userCountRes.data?.count) > 0) {
		return {
			error: {
				type: "basic",
				message: copy("server:core.setup.already.completed"),
				status: 400,
			},
			data: undefined,
		};
	}

	const tokenRes = await validateSetupToken(context, { token: data.token });
	if (tokenRes.error) return tokenRes;

	const passwordRulesRes = await checkPasswordRules(context, {
		password: data.password,
		field: "password",
	});
	if (passwordRulesRes.error) return passwordRulesRes;

	const { secret, encryptSecret } = generateSecret(
		context.config.secrets.encryption,
	);
	const hashedPassword = await hashSecret(data.password, secret);

	const newUserRes = await Users.createSingle({
		data: {
			email: email,
			username: data.username,
			first_name: data.firstName,
			last_name: data.lastName,
			super_admin: true,
			triggered_password_reset: false,
			is_locked: false,
			password: hashedPassword,
			secret: encryptSecret,
			invitation_accepted: true,
		},
		returning: ["id"],
		validation: { enabled: true },
	});
	if (newUserRes.error) return newUserRes;

	// oxlint-disable-next-line lucid/comments -- concurrent use of the same link rolls back here
	// a request that used the same link at the same time finds the token gone here and rolls back
	const deleteTokenRes = await Options.deleteSingle({
		where: [
			{
				key: "name",
				operator: "=",
				value: "setup_token",
			},
		],
		returning: ["name"],
	});
	if (deleteTokenRes.error) return deleteTokenRes;

	if (deleteTokenRes.data === undefined) {
		return {
			error: {
				type: "authorization",
				status: 401,
				message: copy("server:core.setup.token.invalid.message"),
			},
			data: undefined,
		};
	}

	return {
		error: undefined,
		data: newUserRes.data.id,
	};
};

export default transactional(createInitialAdmin);
