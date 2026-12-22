import { Resolver, TIMEOUT } from "node:dns/promises";
import type { EnvironmentVariables } from "../../../runtime/types.js";
import type { TelemetryEnvelope } from "../../../telemetry/types.js";
import { getLucidRemoteConfigFromEnv } from "../../origin.js";
import { getLucidRemotePublicClient } from "../../public-client.js";

const TELEMETRY_PATH = "/v1/telemetry/events" as const;

/**
 * Sends one write-only telemetry envelope to Lucid Remote. The public endpoint
 * owns schema validation, rate limiting, deduplication, and forwarding to
 * PostHog with server-held credentials; clients never receive a PostHog key.
 * Sends nothing when DNS doesn't answer, as Node can't cancel the lookup `fetch`
 * makes and waits for it before exiting.
 */
const sendTelemetryEvent = async (
	env: EnvironmentVariables | undefined,
	event: TelemetryEnvelope,
) => {
	const { hostname } = new URL(getLucidRemoteConfigFromEnv(env).issuer);
	const dnsAnswers = await new Resolver({ timeout: 500, tries: 1 })
		.resolve4(hostname)
		.then(
			() => true,
			(error: NodeJS.ErrnoException) => error.code !== TIMEOUT,
		);
	if (!dnsAnswers) return false;

	return getLucidRemotePublicClient(env).post(TELEMETRY_PATH, event, {
		timeoutMs: 750,
	});
};

export default sendTelemetryEvent;
