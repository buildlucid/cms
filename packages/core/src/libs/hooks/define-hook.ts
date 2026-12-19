import type { AllHooks } from "./types.js";

/**
 * Defines a lifecycle hook with handler arguments inferred from its service and event. Add it to
 * `config.hooks`. Lower `order` runs first; the default is zero. Transform hooks may mutate the data
 * draft or return replacement data. Throw a LucidError to fail the operation.
 * A hook on an event no plugin registers fails startup, unless it sets `optional: true`. Optional
 * hooks let one plugin subscribe to another plugin's events when that plugin may not be installed:
 * import its types with `import type` so the events are typed without loading it at runtime.
 *
 * @example
 * ```ts
 * const logMedia = defineHook({
 *   service: "media",
 *   event: "afterCreate",
 *   handler: async ({ context, data }) => {
 *     logger.info({
 *       message: "Media created",
 *       data: { media: data },
 *     });
 *   },
 * });
 * ```
 */
const defineHook = <const Hook extends AllHooks>(hook: Hook): Hook => hook;

export default defineHook;
