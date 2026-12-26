import { aiAccessFeatureSchema } from "../../libs/lucid-remote/schema/connection.js";
import type { ConnectionStatus } from "../../types/response.js";

/** Supplies a verified connection for tests that mock the Lucid API. */
const getVerifiedConnection = async () => ({
	error: undefined,
	data: {
		status: "connected",
		ai: { eligible: true, features: aiAccessFeatureSchema.options },
	} satisfies Pick<ConnectionStatus, "status" | "ai">,
});

export default getVerifiedConnection;
