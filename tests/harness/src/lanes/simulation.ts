import createVitestLane from "./vitest/create-vitest-lane.ts";

const simulationLane = createVitestLane({
	key: "simulation",
	description:
		"Random sequences of actions, checked against rules that must always hold.",
	modes: ["host"],
});

export default simulationLane;
