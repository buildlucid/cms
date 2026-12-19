import z, { type ZodError } from "zod";

/**
 * Formatting on top of Zod prettyError
 */
const tidyZodError = (error: ZodError): string => {
	return z.prettifyError(error).replace(/✖/g, "");
};

export default tidyZodError;
