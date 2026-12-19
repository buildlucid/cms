// oxlint-disable-next-line lucid/comments -- import order required by simplewebauthn
// WebAuthn's certificate helpers need the reflect-metadata polyfill loaded before their modules run.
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
