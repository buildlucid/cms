import run from "../utils/run.ts";

/** Builds every package, showing turbo's output only when it fails. */
const buildPackages = () => {
	try {
		run("npx", [
			"turbo",
			"run",
			"build",
			"--filter=./packages/*",
			"--output-logs=errors-only",
		]);
	} catch (error) {
		if (error instanceof Error && "stdout" in error) {
			console.log(String(error.stdout));
		}
		throw new Error("The build failed. Nothing was published.");
	}
};

export default buildPackages;
