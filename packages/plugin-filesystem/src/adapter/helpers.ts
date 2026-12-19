import path from "node:path";

export { DOWNLOAD_PATH, UPLOAD_PATH } from "../constants.js";

export const keyPaths = (key: string, uploadDir: string) => {
	const keyPath = key.split("/").slice(0, -1).join("/");
	const filename = key.split("/").pop();

	if (!filename) throw new Error("Invalid media key");

	const targetDir = path.join(uploadDir, keyPath);
	const targetPath = path.join(targetDir, filename);

	return {
		keyPath,
		filename,
		targetDir,
		targetPath,
	};
};
