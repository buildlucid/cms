import summarizeDeliveryStatus from "../../libs/email/summarize-delivery-status.js";
import type { EmailDeliveryStatus } from "../../libs/email/types.js";
import {
	EmailRecipientsRepository,
	EmailsRepository,
	EmailTransactionsRepository,
} from "../../libs/repositories/index.js";
import { startTransaction } from "../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../utils/services/types.js";
import isNewestSend from "./helpers/is-newest-send.js";

/** Applies newer events to named recipients when the message ID matches the latest send. */
const recordDeliveryEvent: ServiceFn<
	[
		{
			externalMessageId: string;
			recipients: string[];
			status: EmailDeliveryStatus;
			occurredAt: Date;
			/** Provider reason shown with the recipient, such as a bounce response. */
			message?: string | null;
		},
	],
	"updated" | "stale" | "not-found"
> = async (context, data) => {
	if (data.recipients.length === 0) return { error: undefined, data: "stale" };

	const Attempts = new EmailTransactionsRepository(context.db);

	const transactionRes = await Attempts.selectSingle({
		select: ["id", "email_id"],
		where: [
			{
				key: "external_message_id",
				operator: "=",
				value: data.externalMessageId,
			},
		],
	});
	if (transactionRes.error) return transactionRes;

	const transaction = transactionRes.data;
	if (!transaction) return { error: undefined, data: "not-found" };

	await using tx = await startTransaction(context);
	const Emails = new EmailsRepository(tx.context.db);
	const EmailRecipients = new EmailRecipientsRepository(tx.context.db);
	const EmailTransactions = new EmailTransactionsRepository(tx.context.db);

	const newestRes = await isNewestSend(tx.context, {
		emailId: transaction.email_id,
		transactionId: transaction.id,
	});
	if (newestRes.error) return newestRes;

	// oxlint-disable-next-line lucid/comments -- a retry can replace the message id, so recheck under lock
	// Recheck the message ID under the email lock because a retry can replace it.
	const currentRes = await EmailTransactions.selectSingle({
		select: ["id"],
		where: [
			{ key: "id", operator: "=", value: transaction.id },
			{
				key: "external_message_id",
				operator: "=",
				value: data.externalMessageId,
			},
		],
	});
	if (currentRes.error) return currentRes;
	if (!newestRes.data || !currentRes.data) {
		return { error: undefined, data: "stale" };
	}

	const recordRes = await EmailRecipients.recordEvent({
		emailId: transaction.email_id,
		addresses: data.recipients,
		status: data.status,
		message: data.message,
		occurredAt: data.occurredAt.toISOString(),
	});
	if (recordRes.error) return recordRes;
	if (!recordRes.data) return { error: undefined, data: "stale" };

	const toRes = await EmailRecipients.selectMultiple({
		select: ["delivery_status"],
		where: [
			{ key: "email_id", operator: "=", value: transaction.email_id },
			{ key: "kind", operator: "=", value: "to" },
		],
	});
	if (toRes.error) return toRes;

	const status = summarizeDeliveryStatus(
		toRes.data?.map((recipient) => recipient.delivery_status) ?? [],
	);
	if (status) {
		const emailUpdateRes = await Emails.updateSingle({
			where: [{ key: "id", operator: "=", value: transaction.email_id }],
			data: {
				current_status: status,
				updated_at: new Date().toISOString(),
			},
		});
		if (emailUpdateRes.error) return emailUpdateRes;
	}

	await tx.commit();
	return { error: undefined, data: "updated" };
};

export default recordDeliveryEvent;
