import {
	executeHostedAgentRun,
	startAgentRunStream,
	watchAgentRun,
} from "@lucidcms/core/runtime";
import type {
	AgentRunStart,
	AgentRunWatch,
	EnvironmentVariables,
	LucidInvocation,
} from "@lucidcms/core/types";
import { DurableObject } from "cloudflare:workers";
import type {
	AgentRunObjectStub,
	AgentRunWatchLine,
	CloudflareExecutionContext,
} from "../types.js";

type PendingRun = AgentRunStart & { id: string };

const PENDING_KEY = "pending";

/** Creates the class Cloudflare constructs for each run's Durable Object, exposing its RPC methods and using the Worker's Lucid host to execute retryable alarm slices and stream live events beyond the initiating request or job. */
const createAgentRunObject = (
	createInvocation: (
		env: EnvironmentVariables,
		ctx: CloudflareExecutionContext,
	) => Promise<LucidInvocation>,
): new (...args: never[]) => AgentRunObjectStub =>
	class LucidAgentRun
		extends DurableObject<EnvironmentVariables>
		implements AgentRunObjectStub
	{
		async start(input: AgentRunStart) {
			const invocation = await createInvocation(this.env, this.ctx);
			try {
				const context = await invocation.getServiceContext();
				const stream = startAgentRunStream(context.config, input.runId);

				await this.ctx.storage.put(PENDING_KEY, {
					...input,
					id: crypto.randomUUID(),
				} satisfies PendingRun);
				await this.ctx.storage.setAlarm(Date.now());

				return stream.initialCursor;
			} finally {
				await invocation.destroy();
			}
		}

		async alarm() {
			const pending = await this.ctx.storage.get<PendingRun>(PENDING_KEY);
			if (!pending) return;

			// oxlint-disable-next-line lucid/comments -- rejecting keeps the pending slice for Cloudflare to retry
			// A slice that should run again rejects, so the pending slice and its answer stay for Cloudflare to retry
			const invocation = await createInvocation(this.env, this.ctx);
			try {
				await executeHostedAgentRun(await invocation.getServiceContext(), {
					runId: pending.runId,
					answer: pending.answer,
				});
			} finally {
				await invocation.destroy();
			}

			const current = await this.ctx.storage.get<PendingRun>(PENDING_KEY);
			if (current?.id === pending.id) {
				// oxlint-disable-next-line lucid/comments -- Cloudflare bills a finished object for stored data
				// Leave nothing stored once no slice is waiting, as Cloudflare bills a finished object
				// for any storage it keeps
				await this.ctx.storage.deleteAll();
			}
		}

		async watch(input: Pick<AgentRunWatch, "runId" | "cursor">) {
			const invocation = await createInvocation(this.env, this.ctx);
			const viewer = new AbortController();
			const encoder = new TextEncoder();
			const { readable, writable } = new TransformStream<
				Uint8Array,
				Uint8Array
			>();
			const writer = writable.getWriter();
			writer.closed.catch(() => viewer.abort());

			const send = (line: AgentRunWatchLine) =>
				writer
					.write(encoder.encode(`${JSON.stringify(line)}\n`))
					.catch(() => viewer.abort());

			const watching = (async () => {
				try {
					const watched = await watchAgentRun(
						await invocation.getServiceContext(),
						{
							...input,
							signal: viewer.signal,
							emit: (event, id) => send({ event, id }),
						},
					);
					if (watched.error) await send({ error: watched.error });
					await writer.close();
				} catch (error) {
					await writer.abort(error).catch(() => {});
				} finally {
					await invocation.destroy();
				}
			})();
			this.ctx.waitUntil(watching);

			return readable;
		}
	};

export default createAgentRunObject;
