/** A remote database may have committed even though its reply never reached the caller. */
export default class UnknownCommitError extends Error {
	constructor(cause: unknown) {
		super(
			"The database commit could not be confirmed. Check the stored data before retrying.",
			{ cause },
		);
		this.name = "UnknownCommitError";
	}
}
