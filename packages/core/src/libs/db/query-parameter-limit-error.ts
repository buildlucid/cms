/** Raised before sending a statement that cannot fit the adapter's parameter limit. */
export default class QueryParameterLimitError extends RangeError {
	constructor(message: string) {
		super(message);
		this.name = "QueryParameterLimitError";
	}
}
