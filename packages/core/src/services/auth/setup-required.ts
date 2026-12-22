import formatter from "../../libs/formatters/index.js";
import { UsersRepository } from "../../libs/repositories/index.js";
import type { ServiceFn } from "../../utils/services/types.js";

const setupRequired: ServiceFn<[], { setupRequired: boolean }> = async (
	context,
) => {
	const Users = new UsersRepository(context.db);

	const userCountRes = await Users.count({ where: [] });
	if (userCountRes.error) return userCountRes;

	return {
		error: undefined,
		data: {
			setupRequired: formatter.parseCount(userCountRes.data?.count) === 0,
		},
	};
};

export default setupRequired;
