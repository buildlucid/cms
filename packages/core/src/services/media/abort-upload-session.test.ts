import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	claimUploadSession: vi.fn(),
	deleteUploadSession: vi.fn(),
}));

vi.mock("../../libs/repositories/index.js", () => ({
	MediaUploadSessionsRepository: class {
		claim = mocks.claimUploadSession;
		deleteSingle = mocks.deleteUploadSession;
	},
}));

import abortUploadSession from "./abort-upload-session.js";

describe("abort upload session", () => {
	afterEach(() => {
		vi.clearAllMocks();
	});

	it("refuses sessions whose storage adapter is no longer configured", async () => {
		mocks.claimUploadSession.mockResolvedValueOnce({
			error: undefined,
			data: {
				session_id: "session-id",
				key: "example.png",
				adapter_key: "previous-storage",
				adapter_upload_id: null,
				protocol: "http",
				status: "active",
			},
		});
		const deleteFile = vi.fn();

		const response = await abortUploadSession(
			{
				db: { isTransaction: true },
				mediaStorage: [
					{
						key: "current-storage",
						delete: deleteFile,
					},
				],
			} as never,
			{ sessionId: "session-id", userId: 1 },
		);

		expect(response.error?.status).toBe(500);
		expect(deleteFile).not.toHaveBeenCalled();
	});

	it("leaves a completed session's file alone", async () => {
		mocks.claimUploadSession.mockResolvedValueOnce({
			error: undefined,
			data: undefined,
		});
		const deleteFile = vi.fn();

		const response = await abortUploadSession(
			{
				db: { isTransaction: true },
				mediaStorage: [{ key: "filesystem", delete: deleteFile }],
			} as never,
			{ sessionId: "session-id", userId: 1 },
		);

		expect(response.error?.status).toBe(404);
		expect(deleteFile).not.toHaveBeenCalled();
		expect(mocks.deleteUploadSession).not.toHaveBeenCalled();
	});

	it("passes the upload protocol to adapter cleanup", async () => {
		mocks.claimUploadSession.mockResolvedValueOnce({
			error: undefined,
			data: {
				session_id: "session-id",
				key: "video-id",
				adapter_key: "video-provider",
				adapter_upload_id: "provider-video-id",
				protocol: "tus",
				status: "active",
			},
		});
		mocks.deleteUploadSession.mockResolvedValueOnce({
			error: undefined,
			data: undefined,
		});
		const abortAdapterSession = vi.fn().mockResolvedValueOnce({
			error: undefined,
			data: undefined,
		});
		const deleteFile = vi.fn().mockResolvedValueOnce({
			error: undefined,
			data: undefined,
		});

		const response = await abortUploadSession(
			{
				db: { isTransaction: true },
				mediaStorage: [
					{
						key: "video-provider",
						abortUploadSession: abortAdapterSession,
						delete: deleteFile,
					},
				],
			} as never,
			{ sessionId: "session-id", userId: 1 },
		);

		expect(response.error).toBeUndefined();
		expect(abortAdapterSession).toHaveBeenCalledWith(expect.anything(), {
			protocol: "tus",
			key: "video-id",
			uploadId: "provider-video-id",
		});
		expect(deleteFile).toHaveBeenCalled();
	});
});
