declare module "cloudflare:workers" {
	export const env: Record<string, unknown>;

	/** The loopback service binding for the default Worker entrypoint. */
	export const exports: {
		default: { lucidPurgeCache(tags: string[]): Promise<void> };
	};

	/** The Worker's Workers Cache, limited to what Lucid uses. Missing from workerd builds without it. */
	export const cache:
		| {
				purge(options: { tags: string[] }): Promise<{
					success: boolean;
					errors: Array<{ code: number; message: string }>;
				}>;
		  }
		| undefined;

	/** Extends the current Worker event until the promise settles. Missing from workerd builds without it. */
	export const waitUntil: ((promise: Promise<unknown>) => void) | undefined;

	/** The state Cloudflare passes a Durable Object, limited to what Lucid uses. */
	export type DurableObjectState = {
		storage: {
			get<T>(key: string): Promise<T | undefined>;
			put(key: string, value: unknown): Promise<void>;
			deleteAll(): Promise<void>;
			/** Inside `alarm()`, `null` until the handler sets a new alarm. */
			getAlarm(): Promise<number | null>;
			setAlarm(scheduledTime: number): Promise<void>;
		};
		waitUntil(promise: Promise<unknown>): void;
	};

	export abstract class DurableObject<Env = unknown> {
		protected ctx: DurableObjectState;
		protected env: Env;
		constructor(ctx: DurableObjectState, env: Env);
	}

	/** A named Worker entrypoint, with the parts of its context Lucid uses. */
	export abstract class WorkerEntrypoint<Env = unknown> {
		protected ctx: { waitUntil(promise: Promise<unknown>): void };
		protected env: Env;
		constructor(ctx: { waitUntil(promise: Promise<unknown>): void }, env: Env);
	}
}
