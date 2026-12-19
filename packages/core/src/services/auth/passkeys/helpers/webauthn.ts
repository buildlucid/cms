// oxlint-disable-next-line lucid/comments -- WebAuthn certificate helpers need reflect-metadata loaded first
// WebAuthn's certificate helpers need the metadata polyfill before any of their modules run.
import "reflect-metadata";

export {
	generateAuthenticationOptions,
	generateRegistrationOptions,
	verifyAuthenticationResponse,
	verifyRegistrationResponse,
} from "@simplewebauthn/server";
export {
	decodeClientDataJSON,
	isoBase64URL,
} from "@simplewebauthn/server/helpers";
