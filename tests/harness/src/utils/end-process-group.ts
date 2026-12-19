const GRACE_MS = 3000;
const POLL_MS = 50;

/**
 * Sends `SIGTERM` to the group. Sends `SIGKILL` if it still exists after the grace period.
 */
const endProcessGroup = async (group: number): Promise<void> => {
	const signal = (name: NodeJS.Signals | 0): boolean => {
		try {
			process.kill(-group, name);
			return true;
		} catch {
			return false;
		}
	};

	if (!signal("SIGTERM")) return;
	const deadline = Date.now() + GRACE_MS;
	while (Date.now() < deadline) {
		await new Promise((resolve) => setTimeout(resolve, POLL_MS));
		if (!signal(0)) return;
	}
	signal("SIGKILL");
};

export default endProcessGroup;
