import type { NodemailerError, SentMessageInfo } from "nodemailer";

/** Rejected recipients and the server's reply. */
const getRejectedRecipients = (info: SentMessageInfo) => {
	const errors = (info.rejectedErrors as NodemailerError[] | undefined) ?? [];
	return info.rejected?.map((email) => {
		const error = errors.find((rejection) => rejection.recipient === email);
		return { email, message: error?.response ?? error?.message ?? null };
	});
};

export default getRejectedRecipients;
