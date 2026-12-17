import { defineCollection, field } from "@lucidcms/core";

/** Pages owns this collection so its route fields stay separate from plain pages. */
const LandingPageCollection = defineCollection({
	key: "landing-page",
	mode: "multiple",
	details: {
		labels: { singular: "Landing page", plural: "Landing pages" },
	},
	fields: [field.text("heading")],
	publishing: {
		environments: [{ key: "production", label: "Production" }],
		review: { publish: ["production"], selfApproval: true },
	},
});

export default LandingPageCollection;
