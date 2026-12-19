type Family = [british: string, american: string, suffixes: string[]];

const ourStems = [
	"armo",
	"behavio",
	"colo",
	"endeavo",
	"favo",
	"flavo",
	"harbo",
	"hono",
	"humo",
	"labo",
	"neighbo",
	"rumo",
	"savo",
	"vapo",
];
const iseStems = [
	"anonym",
	"apolog",
	"author",
	"capital",
	"categor",
	"central",
	"character",
	"container",
	"critic",
	"custom",
	"deserial",
	"digit",
	"emphas",
	"familiar",
	"final",
	"general",
	"harmon",
	"initial",
	"international",
	"item",
	"legal",
	"local",
	"material",
	"maxim",
	"memor",
	"minim",
	"mobil",
	"modern",
	"monet",
	"neutral",
	"normal",
	"optim",
	"organ",
	"parameter",
	"personal",
	"plural",
	"priorit",
	"public",
	"random",
	"rational",
	"real",
	"recogn",
	"sanit",
	"serial",
	"special",
	"stabil",
	"standard",
	"summar",
	"symbol",
	"synchron",
	"token",
	"trivial",
	"util",
	"virtual",
	"visual",
];
const yseStems = ["analy", "cataly", "paraly"];
const doubledLStems = [
	"cancel",
	"channel",
	"counsel",
	"dial",
	"fuel",
	"label",
	"level",
	"model",
	"signal",
	"total",
	"travel",
	"tunnel",
];
const reStems = ["calib", "cent", "fib", "lit", "met", "sab", "theat"];

const families: Family[] = [
	...ourStems.map((stem): Family => [
		`${stem}ur`,
		`${stem}r`,
		["", "s", "ed", "ing", "ful", "less", "able", "al", "ally", "ite", "ites"],
	]),
	...iseStems.map((stem): Family => [
		`${stem}is`,
		`${stem}iz`,
		["e", "es", "ed", "er", "ers", "ing", "able", "ation", "ations"],
	]),
	...yseStems.map((stem): Family => [
		`${stem}s`,
		`${stem}z`,
		["e", "ed", "er", "ers", "ing"],
	]),
	...doubledLStems.map((stem): Family => [
		`${stem}l`,
		stem,
		["ed", "er", "ers", "ing"],
	]),
	...reStems.map((stem): Family => [`${stem}re`, `${stem}er`, ["", "s", "d"]]),
	["licence", "license", ["", "s"]],
	["defence", "defense", ["", "s"]],
	["offence", "offense", ["", "s"]],
	["pretence", "pretense", ["", "s"]],
	["catalogue", "catalog", ["", "s"]],
	["analogue", "analog", ["", "s"]],
	["grey", "gray", ["", "s", "ed", "ing", "ish", "scale"]],
	["judgement", "judgment", ["", "s"]],
	["acknowledgement", "acknowledgment", ["", "s"]],
	["artefact", "artifact", ["", "s"]],
	["programme", "program", ["", "s"]],
	["fulfil", "fulfill", ["", "s", "ment"]],
	["enrol", "enroll", ["", "s", "ment"]],
	["practis", "practic", ["e", "ed", "es", "ing"]],
	["ageing", "aging", [""]],
	["aluminium", "aluminum", [""]],
	["cheque", "check", ["", "s"]],
	["cosy", "cozy", [""]],
	["jewellery", "jewelry", [""]],
	["learnt", "learned", [""]],
	["manoeuvre", "maneuver", ["", "s", "d"]],
	["mould", "mold", ["", "s", "ed", "ing"]],
	["spelt", "spelled", [""]],
	["tyre", "tire", ["", "s"]],
	["whilst", "while", [""]],
];

const spellings = new Map(
	families.flatMap(([british, american, suffixes]) =>
		suffixes.map((suffix) => [british + suffix, american + suffix] as const),
	),
);

/** Finds British spellings in text, splitting camelCase, snake_case and kebab-case words. */
export const findBritishSpellings = (text: string) =>
	(text.match(/[A-Za-z]+/g) ?? [])
		.flatMap((word) => word.split(/(?<=[a-z])(?=[A-Z])/))
		.map((word) => word.toLowerCase())
		.flatMap((word) => {
			const american = spellings.get(word);
			return american ? [{ word, american }] : [];
		});
