import { SqliteAdapter } from "@lucidcms/sqlite";
import {
	afterAll,
	afterEach,
	beforeEach,
	describe,
	expect,
	test,
	vi,
} from "vitest";
import constants from "../../constants/constants.js";
import testingConstants from "../../constants/testing-constants.js";
import createLucidDatabase from "../../libs/db/create-lucid-database.js";
import type {
	ConnectionGrant,
	ConnectionRegistration,
	RemoteConnectionData,
} from "../../libs/lucid-remote/types.js";
import {
	AiGenerationsRepository,
	LucidRemoteConnectionsRepository,
} from "../../libs/repositories/index.js";
import type { ResolvedLucidConfig } from "../../types/config.js";
import type { ServiceContext } from "../../utils/services/types.js";
import checkConnectedFeature from "../ai/checks/check-connected-feature.js";
import getAvailability from "../ai/features/get-availability.js";
import callback from "./callback.js";
import connect from "./connect.js";
import disconnect from "./disconnect.js";
import getAiAccess from "./get-ai-access.js";
import handleRemoteError from "./helpers/handle-remote-error.js";
import reset from "./reset.js";
import status from "./status.js";
import {
	claimConnectionCheck,
	getConnectionGrant,
	getConnectionRegistration,
	persistConnectionGrantState,
	replaceConnectionRegistration,
	resolveEffectiveConnection,
	resolveWritableConnection,
} from "./storage.js";
import getAccessToken from "./token-manager.js";
import verify from "./verify.js";

const issuer = "https://api.lucid.test";
const resource = `${issuer}/v1/cms`;
const callbackUrl = "https://cms.example.test/api/v1/connection/callback";
const browserBinding = "browser-binding".repeat(4);
const now = () => Math.floor(Date.now() / 1000);

const registration: ConnectionRegistration = {
	clientId: "registered-client",
	clientSecret: "registered-secret",
	clientSecretExpiresAt: 0,
	redirectUri: callbackUrl,
	issuer,
	resource,
};

const grant = (overrides: Partial<ConnectionGrant> = {}): ConnectionGrant => ({
	accessToken: "access-token",
	refreshToken: "refresh-token",
	accessTokenExpiresAt: now() + 900,
	issuer,
	resource,
	...overrides,
});

const remoteConnection: RemoteConnectionData = {
	connection: {
		id: "connection-1",
		name: "Example CMS",
		status: "active",
		clientName: "Example CMS",
		clientOrigin: "https://cms.example.test",
	},
	organization: {
		id: "organization-1",
		name: "Example Organization",
	},
	ai: {
		eligible: true,
		features: ["agent", "chat_titles", "web_research", "custom_generation"],
	},
	scope: "cms",
	resource,
};

const adapter = new SqliteAdapter({ database: ":memory:" });
const database = await adapter.connect();
await adapter.migrateCoreToLatest(database);
const lucidDatabase = createLucidDatabase({
	client: database.client,
	adapter,
});

const makeConfig = (
	connection?: ResolvedLucidConfig["connection"],
): ResolvedLucidConfig =>
	// @ts-expect-error -- partial object is enough for this test
	({
		db: adapter,
		tables: [],
		url: "https://cms.example.test",
		secrets: {
			encryption: testingConstants.key,
			signing: testingConstants.key,
			accessToken: testingConstants.key,
			refreshToken: testingConstants.key,
		},
		brand: { name: "Example CMS" },
		connection,
	}) as ResolvedLucidConfig;

const makeContext = (
	connection?: ResolvedLucidConfig["connection"],
): ServiceContext =>
	// @ts-expect-error -- partial object is enough for this test
	({
		db: lucidDatabase,
		config: makeConfig(connection),
		env: {
			LUCID_CMS_INTERNAL_REMOTE_API_URL_OVERRIDE: issuer,
		},
		request: {
			url: "https://cms.example.test/api/v1/connection/status",
			locale: "en",
		},
	}) as ServiceContext;

const jsonResponse = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});

const installOAuthFetch = () => {
	const fetchMock = vi.fn<typeof fetch>(async (input) => {
		const url = new URL(String(input));

		switch (url.pathname) {
			case "/.well-known/oauth-authorization-server":
				return jsonResponse({
					issuer,
					authorization_endpoint: `${issuer}/oauth/authorize`,
					token_endpoint: `${issuer}/v1/oauth/token`,
					registration_endpoint: `${issuer}/v1/oauth/register`,
					revocation_endpoint: `${issuer}/v1/oauth/revoke`,
					scopes_supported: ["cms"],
					response_types_supported: ["code"],
					grant_types_supported: ["authorization_code", "refresh_token"],
					token_endpoint_auth_methods_supported: ["client_secret_basic"],
					code_challenge_methods_supported: ["S256"],
					authorization_response_iss_parameter_supported: true,
					protected_resources: [resource],
				});
			case "/.well-known/oauth-protected-resource/v1/cms":
				return jsonResponse({
					resource,
					authorization_servers: [issuer],
					scopes_supported: ["cms"],
				});
			case "/v1/oauth/register":
				return jsonResponse({
					client_id: registration.clientId,
					client_secret: registration.clientSecret,
					client_secret_expires_at: 0,
					redirect_uris: [callbackUrl],
					token_endpoint_auth_method: "client_secret_basic",
					grant_types: ["authorization_code", "refresh_token"],
					response_types: ["code"],
					client_name: "Example CMS",
					application_type: "web",
				});
			case "/v1/oauth/token":
				return jsonResponse({
					access_token: "exchanged-access-token",
					token_type: "Bearer",
					expires_in: 900,
					refresh_token: "exchanged-refresh-token",
					scope: "cms",
					resource,
				});
			case "/v1/cms/connection":
				return jsonResponse({ data: remoteConnection });
			default:
				throw new Error(`Unexpected request: ${url.toString()}`);
		}
	});
	vi.stubGlobal("fetch", fetchMock);
	return fetchMock;
};

describe("Lucid remote connection", () => {
	beforeEach(async () => {
		await database.client.deleteFrom("lucid_ai_generations").execute();
		await database.client.deleteFrom("lucid_remote_connections").execute();
		await database.client.deleteFrom("lucid_options").execute();
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	afterAll(async () => {
		await database.destroy();
	});

	test("uses one shared connection row", async () => {
		const context = makeContext();
		const writable = await resolveWritableConnection(context);
		expect(writable.error).toBeUndefined();
		expect(writable.data).toBeDefined();
		expect((await resolveEffectiveConnection(context)).data?.id).toBe(
			writable.data?.id,
		);
		expect((await resolveWritableConnection(context)).data?.id).toBe(
			writable.data?.id,
		);
	});

	test("connects with PKCE and consumes the callback once", async () => {
		installOAuthFetch();
		const context = makeContext();
		const started = await connect(context, { browserBinding });
		expect(started.error).toBeUndefined();
		if (started.error) return;

		const authorizationUrl = new URL(started.data.authorizationUrl);
		expect(authorizationUrl.searchParams.get("code_challenge_method")).toBe(
			"S256",
		);
		const state = authorizationUrl.searchParams.get("state");
		expect(state).toBeTruthy();

		const storedBeforeCallback = await resolveEffectiveConnection(context);
		expect(storedBeforeCallback.data?.registration_encrypted).not.toContain(
			registration.clientSecret,
		);
		expect(storedBeforeCallback.data?.pending_state_hash).not.toBe(state);

		const completed = await callback(context, {
			state: state ?? "",
			issuer,
			code: "authorization-code",
			browserBinding,
			parametersValid: true,
		});
		expect(completed.error).toBeUndefined();
		const completedUrl = new URL(
			completed.error ? callbackUrl : completed.data.location,
		);
		expect(completedUrl.pathname).toBe("/admin/system/operations");
		expect(completedUrl.searchParams.get("result")).toBe("connected");

		const stored = await resolveEffectiveConnection(context);
		expect(stored.data?.status).toBe("connected");
		if (!stored.data) return;
		expect(getConnectionGrant(context, stored.data)?.accessToken).toBe(
			"exchanged-access-token",
		);

		const replay = await callback(context, {
			state: state ?? "",
			issuer,
			code: "authorization-code",
			browserBinding,
			parametersValid: true,
		});
		expect(replay.error).toBeUndefined();
		expect(
			new URL(
				replay.error ? callbackUrl : replay.data.location,
			).searchParams.get("error"),
		).toBe("callback_state_invalid");
	});

	test("returns the connection identity with cached and refreshed access tokens", async () => {
		const context = makeContext();
		const row = await resolveWritableConnection(context);
		expect(row.data).toBeDefined();
		if (!row.data) return;

		await replaceConnectionRegistration(context, row.data.id, registration);
		await persistConnectionGrantState(context, row.data.id, grant(), {
			status: "connected",
		});

		expect(await getAccessToken(context, {})).toEqual({
			error: undefined,
			data: {
				accessToken: "access-token",
				lucidRemoteConnectionId: row.data.id,
				refreshed: false,
				grantEncrypted: expect.any(String),
			},
		});

		await persistConnectionGrantState(
			context,
			row.data.id,
			grant({ accessTokenExpiresAt: now() }),
		);
		vi.stubGlobal(
			"fetch",
			vi.fn<typeof fetch>(async () =>
				jsonResponse({
					access_token: "refreshed-access-token",
					token_type: "Bearer",
					expires_in: 900,
					scope: "cms",
					resource,
				}),
			),
		);

		const refreshed = await getAccessToken(context, {});
		expect(refreshed.data).toEqual({
			accessToken: "refreshed-access-token",
			lucidRemoteConnectionId: row.data.id,
			refreshed: true,
			grantEncrypted: expect.any(String),
		});
		const stored = await resolveEffectiveConnection(context);
		expect(stored.data).toBeDefined();
		if (!stored.data) return;
		expect(getConnectionGrant(context, stored.data)?.refreshToken).toBe(
			"refresh-token",
		);
	});

	test("refreshes stale organization access, forcing refreshes at most once per cooldown", async () => {
		const fetchMock = installOAuthFetch();
		const context = makeContext();
		const row = await resolveWritableConnection(context);
		if (!row.data) throw new Error("Missing connection");
		const checkedAt = now() - constants.connection.statusRecheckIntervalSeconds;
		await replaceConnectionRegistration(context, row.data.id, registration);
		await persistConnectionGrantState(context, row.data.id, grant(), {
			status: "connected",
			display: { ...remoteConnection, ai: { eligible: true, features: [] } },
			lastAttempt: checkedAt,
			lastVerified: checkedAt,
		});

		expect((await getAiAccess(context, {})).data).toEqual(
			remoteConnection.ai.features,
		);
		const verifiedCalls = fetchMock.mock.calls.length;
		expect(verifiedCalls).toBeGreaterThan(0);

		await getAiAccess(context, {});
		await getAiAccess(context, { refresh: true });
		expect(fetchMock).toHaveBeenCalledTimes(verifiedCalls);
	});

	test("runs one check against Lucid when status requests overlap", async () => {
		const fetchMock = installOAuthFetch();
		const context = makeContext();
		const row = await resolveWritableConnection(context);
		if (!row.data) throw new Error("Missing connection");
		const checkedAt =
			now() - constants.connection.statusRecheckIntervalSeconds - 1;
		await replaceConnectionRegistration(context, row.data.id, registration);
		await persistConnectionGrantState(context, row.data.id, grant(), {
			status: "connected",
			display: remoteConnection,
			lastAttempt: checkedAt,
			lastVerified: checkedAt,
		});

		const results = await Promise.all(
			Array.from({ length: 5 }, () => status(context)),
		);
		expect(results.every((result) => result.data?.status === "connected")).toBe(
			true,
		);
		expect(
			fetchMock.mock.calls.filter(
				([url]) => new URL(String(url)).pathname === "/v1/cms/connection",
			),
		).toHaveLength(1);
	});

	test("keeps AI usage when its remote connection is removed", async () => {
		const connection = await resolveWritableConnection(makeContext());
		expect(connection.data).toBeDefined();
		if (!connection.data) return;

		const AiGenerations = new AiGenerationsRepository(lucidDatabase);
		const created = await AiGenerations.createSingle({
			data: {
				request_id: "request-1",
				feature_key: "media.alt.generate",
				feature_version: "v1",
				lucid_remote_connection_id: connection.data.id,
				session_type: "media-alt",
				session_id: "request-1",
				status: "success",
			},
		});
		expect(created.error).toBeUndefined();
		await database.client
			.deleteFrom("lucid_remote_connections")
			.where("id", "=", connection.data.id)
			.execute();

		const usage = await database.client
			.selectFrom("lucid_ai_generations")
			.select(["request_id", "lucid_remote_connection_id"])
			.executeTakeFirstOrThrow();
		expect(usage).toEqual({
			request_id: "request-1",
			lucid_remote_connection_id: null,
		});
	});

	test("reset forgets stale credentials locally and registers again on connect", async () => {
		const fetchMock = installOAuthFetch();
		const context = makeContext();
		expect((await connect(context, { browserBinding })).error).toBeUndefined();
		const before = await resolveEffectiveConnection(context);
		if (!before.data) throw new Error("Missing connection");
		await persistConnectionGrantState(context, before.data.id, grant(), {
			status: "connected",
		});
		fetchMock.mockClear();
		expect((await reset(context)).error).toBeUndefined();
		expect(fetchMock).not.toHaveBeenCalled();
		const after = await resolveEffectiveConnection(context);
		expect(after.data).toMatchObject({
			id: before.data.id,
			status: "disconnected",
			registration_encrypted: null,
			grant_encrypted: null,
			pending_encrypted: null,
			pending_state_hash: null,
			pending_expires_at: null,
			display: null,
			error_key: null,
		});
		expect((await connect(context, { browserBinding })).error).toBeUndefined();
		expect(
			fetchMock.mock.calls.some(([url]) =>
				String(url).endsWith("/v1/oauth/register"),
			),
		).toBe(true);
	});

	test.each([
		{ answer: "confirms the connection", status: 200 },
		{ answer: "rejects the token", status: 401 },
	])(
		"a check and token refresh that finish after Reset leave the connection reset when Lucid $answer",
		async ({ status: answerStatus }) => {
			const context = makeContext();
			const row = await resolveWritableConnection(context);
			if (!row.data) throw new Error("Missing connection");
			await replaceConnectionRegistration(context, row.data.id, registration);
			await persistConnectionGrantState(
				context,
				row.data.id,
				grant({ accessTokenExpiresAt: now() }),
				{ status: "connected", display: remoteConnection },
			);

			const answer = Promise.withResolvers<void>();
			const fetchMock = installOAuthFetch();
			const respond = fetchMock.getMockImplementation();
			if (!respond) throw new Error("Missing fetch");
			fetchMock.mockImplementation(async (input, init) => {
				await answer.promise;
				if (
					answerStatus === 401 &&
					new URL(String(input)).pathname === "/v1/cms/connection"
				) {
					return new Response(null, { status: 401 });
				}
				return respond(input, init);
			});

			const checking = verify(context, {});
			await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
			expect((await reset(context)).error).toBeUndefined();
			answer.resolve();

			expect((await checking).data?.status).toBe("disconnected");
			expect((await resolveEffectiveConnection(context)).data).toMatchObject({
				status: "disconnected",
				grant_encrypted: null,
				display: null,
				last_verified_at: null,
			});
		},
	);

	test("a status check can't be claimed for a grant Reset removed", async () => {
		const context = makeContext();
		const row = await resolveWritableConnection(context);
		if (!row.data) throw new Error("Missing connection");
		await replaceConnectionRegistration(context, row.data.id, registration);
		await persistConnectionGrantState(context, row.data.id, grant(), {
			status: "connected",
		});
		const before = await resolveEffectiveConnection(context);
		if (!before.data?.grant_encrypted) throw new Error("Missing grant");

		expect((await reset(context)).error).toBeUndefined();

		expect(
			(
				await claimConnectionCheck(
					context,
					before.data.id,
					before.data.grant_encrypted,
				)
			).data,
		).toBe(false);
		expect(
			(await resolveEffectiveConnection(context)).data?.last_attempt_at,
		).toBeNull();
	});

	describe("with a key in the config", () => {
		const key = "connection-key";
		const managed = () => makeContext({ key });

		const connectionCalls = (fetchMock: ReturnType<typeof installOAuthFetch>) =>
			fetchMock.mock.calls.filter(
				([url]) => new URL(String(url)).pathname === "/v1/cms/connection",
			);

		const rejectKey = (fetchMock: ReturnType<typeof installOAuthFetch>) =>
			fetchMock.mockImplementationOnce(
				async () => new Response(null, { status: 401 }),
			);

		const signIn = async (state?: { lastVerified: number }) => {
			const row = await resolveWritableConnection(makeContext());
			if (!row.data) throw new Error("Missing connection");
			await replaceConnectionRegistration(
				makeContext(),
				row.data.id,
				registration,
			);
			await persistConnectionGrantState(makeContext(), row.data.id, grant(), {
				status: "connected",
				display: remoteConnection,
				...state,
			});
		};

		const generating = (connection?: ResolvedLucidConfig["connection"]) => {
			const context = makeContext(connection);
			context.config.ai = {
				enabled: true,
				chatTitles: true,
				altGeneration: false,
				contentTranslation: false,
				customGeneration: true,
				mediaGeneration: {
					image: { enabled: false, models: {} },
					audio: { enabled: false, models: {} },
				},
				context: [],
				memory: {
					personal: { enabled: false, limit: 0 },
					shared: { enabled: false, limit: 0 },
				},
				agents: [],
			};
			return context;
		};

		test("connects on the first status check without storing the key", async () => {
			const fetchMock = installOAuthFetch();

			expect((await status(managed())).data).toMatchObject({
				status: "connected",
				managed: true,
				organization: remoteConnection.organization,
				errorKey: null,
			});
			const [call] = connectionCalls(fetchMock);
			expect(new Headers(call?.[1]?.headers).get("Authorization")).toBe(
				`Bearer ${key}`,
			);

			await status(managed());
			expect(connectionCalls(fetchMock)).toHaveLength(1);

			const stored = await resolveEffectiveConnection(managed());
			expect(stored.data).toMatchObject({
				status: "connected",
				registration_encrypted: null,
				grant_encrypted: null,
			});
			expect(JSON.stringify(stored.data)).not.toContain(key);
			expect((await getAccessToken(managed(), {})).data?.accessToken).toBe(key);
		});

		test("checks a cached sign-in missing eligibility and withholds access if verification fails", async () => {
			const fetchMock = installOAuthFetch();
			await signIn({ lastVerified: now() });
			const context = generating();
			const row = await resolveEffectiveConnection(context);
			if (!row.data) throw new Error("Missing connection");
			const connections = new LucidRemoteConnectionsRepository(context.db);
			await connections.updateSingle({
				where: [{ key: "id", operator: "=", value: row.data.id }],
				data: {
					display: {
						...remoteConnection,
						ai: { features: remoteConnection.ai.features },
					},
				},
			});
			fetchMock.mockImplementationOnce(
				async () => new Response(null, { status: 503 }),
			);
			expect((await status(context)).data).toMatchObject({
				status: "connected",
				warning: true,
				ai: null,
			});
			expect((await getAiAccess(context, {})).data).toEqual([]);
			expect(connectionCalls(fetchMock)).toHaveLength(1);
			expect((await verify(context, {})).data?.ai).toEqual(remoteConnection.ai);
		});

		test("reports toolkit AI features as available before anyone opens the admin", async () => {
			installOAuthFetch();

			expect((await getAvailability(generating({ key }))).data).toMatchObject({
				customGeneration: { available: true, reason: null },
				altGeneration: { available: false, reason: "config" },
			});
		});

		test("a hosting key stays connected without AI, even if the response lists features", async () => {
			const fetchMock = installOAuthFetch();
			fetchMock.mockImplementationOnce(async () =>
				jsonResponse({
					data: {
						...remoteConnection,
						ai: { ...remoteConnection.ai, eligible: false },
					},
				}),
			);
			const context = generating({ key });
			expect((await status(context)).data).toMatchObject({
				status: "connected",
				managed: true,
				ai: { eligible: false, features: [] },
			});
			expect((await getAiAccess(context, {})).data).toEqual([]);
			expect((await getAvailability(context)).data?.customGeneration).toEqual({
				available: false,
				reason: "organization",
			});
			expect(connectionCalls(fetchMock)).toHaveLength(1);
			await verify(context, {});
			expect(
				(await getAvailability(context)).data?.customGeneration.available,
			).toBe(true);
		});

		test("refreshing an expired token still checks stale AI access", async () => {
			const fetchMock = installOAuthFetch();
			const context = generating();
			await signIn({
				lastVerified: now() - constants.connection.statusRecheckIntervalSeconds,
			});
			const row = await resolveEffectiveConnection(context);
			if (!row.data) throw new Error("Missing connection");
			await persistConnectionGrantState(
				context,
				row.data.id,
				grant({ accessTokenExpiresAt: now() }),
			);
			const respond = fetchMock.getMockImplementation();
			if (!respond) throw new Error("Missing fetch");
			fetchMock.mockImplementation(async (input, init) =>
				new URL(String(input)).pathname === "/v1/cms/connection"
					? jsonResponse({
							data: {
								...remoteConnection,
								ai: { eligible: false, features: [] },
							},
						})
					: respond(input, init),
			);

			const result = await checkConnectedFeature(context, {
				feature: "customGeneration",
			});
			expect(result.error?.key).toBe("billing_ai_required");
			expect(connectionCalls(fetchMock)).toHaveLength(1);
		});

		test("a billing refusal withdraws cached access even during the refresh cooldown", async () => {
			const fetchMock = installOAuthFetch();
			const context = generating({ key });
			expect((await status(context)).data?.ai?.eligible).toBe(true);

			await handleRemoteError(
				context,
				{ status: 403, key: "billing_ai_required" },
				null,
			);

			expect((await status(context)).data).toMatchObject({
				status: "connected",
				managed: true,
				ai: { eligible: false, features: [] },
			});
			expect(connectionCalls(fetchMock)).toHaveLength(1);
			expect((await verify(context, {})).data?.ai?.eligible).toBe(true);
		});

		test("checks a changed key before saying what AI can do", async () => {
			const fetchMock = installOAuthFetch();
			await signIn();
			const customGeneration = async (
				connection?: ResolvedLucidConfig["connection"],
			) =>
				(await getAvailability(generating(connection))).data?.customGeneration;

			rejectKey(fetchMock);
			expect(await customGeneration({ key })).toEqual({
				available: false,
				reason: "connection",
			});
			for (const connection of [{ key: "another-key" }, undefined]) {
				expect(await customGeneration(connection)).toEqual({
					available: true,
					reason: null,
				});
			}
			expect(connectionCalls(fetchMock)).toHaveLength(3);
		});

		test("shows a rejected key as revoked and connects again once it works", async () => {
			const fetchMock = installOAuthFetch();
			rejectKey(fetchMock);
			expect((await status(managed())).data).toMatchObject({
				status: "revoked",
				errorKey: "connection_revoked",
			});

			expect((await verify(managed(), {})).data).toMatchObject({
				status: "connected",
				errorKey: null,
			});
		});

		test("takes over from a signed-in connection and hands back when it's removed", async () => {
			const fetchMock = installOAuthFetch();
			await signIn();

			const token = await getAccessToken(managed(), {});
			expect(token.data?.accessToken).toBe(key);

			rejectKey(fetchMock);
			await handleRemoteError(
				managed(),
				{ status: 401 },
				token.data?.grantEncrypted ?? null,
			);
			expect((await resolveEffectiveConnection(managed())).data?.status).toBe(
				"revoked",
			);
			expect((await getAccessToken(makeContext(), {})).data?.accessToken).toBe(
				"access-token",
			);
		});

		test("reads as disconnected once the key is removed", async () => {
			installOAuthFetch();
			await verify(managed(), {});

			expect((await status(makeContext())).data).toMatchObject({
				status: "disconnected",
				managed: false,
				organization: null,
				lastVerified: null,
			});
			expect((await getAccessToken(makeContext(), {})).error?.key).toBe(
				"connection_not_connected",
			);
		});

		test("asks Lucid at once when the key is replaced or gives way to a sign-in", async () => {
			const fetchMock = installOAuthFetch();
			await signIn({ lastVerified: now() });

			rejectKey(fetchMock);
			expect((await status(managed())).data).toMatchObject({
				status: "revoked",
				organization: null,
			});
			for (const context of [
				makeContext({ key: "another-key" }),
				makeContext(),
			]) {
				expect((await status(context)).data).toMatchObject({
					status: "connected",
					organization: remoteConnection.organization,
					errorKey: null,
				});
			}
			expect(
				connectionCalls(fetchMock).map(([, init]) =>
					new Headers(init?.headers).get("Authorization"),
				),
			).toEqual([`Bearer ${key}`, "Bearer another-key", "Bearer access-token"]);
		});

		test("refuses to connect, disconnect or reset from the admin", async () => {
			const fetchMock = installOAuthFetch();
			for (const result of [
				await connect(managed(), { browserBinding }),
				await disconnect(managed()),
				await reset(managed()),
			]) {
				expect(result.error).toMatchObject({
					status: 409,
					key: "connection_managed",
				});
			}

			const returned = await callback(managed(), {
				state: "state",
				issuer,
				code: "authorization-code",
				browserBinding,
				parametersValid: true,
			});
			expect(
				new URL(returned.data?.location ?? "").searchParams.get("error"),
			).toBe("connection_managed");
			expect(fetchMock).not.toHaveBeenCalled();
		});
	});

	test("disconnect clears the grant but keeps reusable registration", async () => {
		const context = makeContext();
		const row = await resolveWritableConnection(context);
		expect(row.data).toBeDefined();
		if (!row.data) return;

		await replaceConnectionRegistration(context, row.data.id, registration);
		await persistConnectionGrantState(context, row.data.id, grant(), {
			status: "connected",
		});
		vi.stubGlobal(
			"fetch",
			vi.fn<typeof fetch>(async () => new Response(null, { status: 200 })),
		);

		expect((await disconnect(context)).error).toBeUndefined();
		const disconnected = await resolveEffectiveConnection(context);
		expect(disconnected.data?.status).toBe("disconnected");
		if (!disconnected.data) return;
		expect(getConnectionGrant(context, disconnected.data)).toBeNull();
		expect(getConnectionRegistration(context, disconnected.data)).toEqual(
			registration,
		);
	});
});
