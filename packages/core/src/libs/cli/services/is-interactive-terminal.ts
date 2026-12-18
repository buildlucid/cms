/** Whether output goes to a person's terminal, rather than to CI, a pipe or a file. */
const isInteractiveTerminal = () =>
	process.stdout.isTTY === true && !process.env.CI;

export default isInteractiveTerminal;
