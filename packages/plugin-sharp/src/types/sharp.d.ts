export {};

declare module "sharp" {
	interface Sharp {
		/** Processes a JPEG's gain map alongside it, so the output keeps its HDR. Only JPEG in and out. */
		keepGainMap(): Sharp;
		/** Applies a gain map to make the image HDR, and makes a new gain map for JPEG output. */
		withGainMap(): Sharp;
	}
}
