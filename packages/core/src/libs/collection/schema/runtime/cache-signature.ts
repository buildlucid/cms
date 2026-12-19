import { hasher } from "node-object-hash";
import type CollectionDefinition from "../../../collection/definitions/collection/index.js";

const hashInstance = hasher({ sort: true, coerce: true });

const signatures = new WeakMap<CollectionDefinition, string>();

const createCollectionSnapshot = (collection: CollectionDefinition) => {
	return {
		key: collection.key,
		data: collection.getData,
		fieldTree: collection.fieldTree,
		fixedBricks: collection.fixedBricks,
		builderBricks: collection.builderBricks,
		embeddedBricks: collection.embeddedBricks,
	};
};

/** Hashes a collection's config for runtime schema cache keys, once per definition. */
export const getCollectionSignature = (collection: CollectionDefinition) => {
	let signature = signatures.get(collection);
	if (signature === undefined) {
		signature = hashInstance.hash(createCollectionSnapshot(collection));
		signatures.set(collection, signature);
	}
	return signature;
};
