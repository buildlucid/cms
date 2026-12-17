import type { DocumentHookRequest } from "@lucidcms/core/types";
import { expressionBuilder, sql } from "kysely";
import type { RouteScope } from "../types/types.js";

/** The scope hooks work in: a request's captured versions when a request owns the write, otherwise the version type. */
export const resolveRouteScope = (data: {
	versionType: Extract<RouteScope, { type: "version" }>["versionType"];
	request?: DocumentHookRequest;
	collectionKey: string;
}): RouteScope => {
	if (!data.request) {
		return { type: "version", versionType: data.versionType };
	}
	return requestScope({
		request: data.request,
		collectionKey: data.collectionKey,
		fallback: "latest",
	});
};

/**
 * A request's proposals for one collection, with other documents read from the
 * fallback type. Snapshots are frozen copies of an environment, so they are
 * neither read as parents nor rewritten.
 */
export const requestScope = (data: {
	request: DocumentHookRequest;
	collectionKey: string;
	fallback: Extract<RouteScope, { type: "version" }>["versionType"];
}): RouteScope => ({
	type: "request",
	fallback: data.fallback,
	versions: new Map(
		data.request.documents
			.filter(
				(document) =>
					document.collectionKey === data.collectionKey &&
					document.source === "latest",
			)
			.map((document) => [document.documentId, document.versionId]),
	),
});

/** The version type related documents, eg. route segments, are read from. */
export const scopeRelationVersionType = (scope: RouteScope) =>
	scope.type === "version" ? scope.versionType : scope.fallback;

/** Matches the one version a scope reads for each document. */
export const scopeVersionFilter = (versionTable: string, scope: RouteScope) => {
	const eb = expressionBuilder();
	const type = sql.ref<string>(`${versionTable}.type`);
	if (scope.type === "version") return eb(type, "=", scope.versionType);
	if (scope.versions.size === 0) return eb(type, "=", scope.fallback);

	return eb.or([
		eb(sql.ref<number>(`${versionTable}.id`), "in", [
			...scope.versions.values(),
		]),
		eb.and([
			eb(type, "=", scope.fallback),
			eb(sql.ref<number>(`${versionTable}.document_id`), "not in", [
				...scope.versions.keys(),
			]),
		]),
	]);
};

/** Matches only the versions a scope may rewrite: a request never touches documents outside it. */
export const scopeMemberFilter = (versionTable: string, scope: RouteScope) => {
	const eb = expressionBuilder();
	if (scope.type === "version") {
		return eb(sql.ref<string>(`${versionTable}.type`), "=", scope.versionType);
	}
	if (scope.versions.size === 0) return sql<boolean>`1 = 0`;
	return eb(sql.ref<number>(`${versionTable}.id`), "in", [
		...scope.versions.values(),
	]);
};
