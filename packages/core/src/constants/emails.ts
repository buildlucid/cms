const emailConstants = Object.freeze({
	assets: {
		/** The light logo's built-in white padding keeps it readable when clients invert colors. */
		logo: "/admin/_assets/email-logo-light.png",
		/** Keeps the original logo URL working for previously sent emails. */
		logoDark: "/admin/_assets/email-logo.png",
	},
	locations: {
		resetPassword: "/admin/reset-password",
		acceptInvitation: "/admin/accept-invitation",
		emailChangeConfirm: "/admin/email-change/confirm",
		emailChangeRevert: "/admin/email-change/revert",
		magicLink: "/admin/magic-link/verify",
		account: "/admin/account",
	},
	storage: {
		defaultPreviewFallback: "[REDACTED]",
		encryptedValueMarker: "__lucid_email_encrypted",
		encryptedValueVersion: 1,
		millisecondsInDay: 24 * 60 * 60 * 1000,
	},
	templates: {
		resetPassword: {
			key: "reset-password",
			storage: {
				resetLink: {
					neverStore: true,
				},
			},
		},
		userInvite: {
			key: "user-invite",
			storage: {
				inviteLink: {
					neverStore: true,
				},
			},
		},
		magicLink: {
			key: "magic-link",
			storage: {
				loginLink: {
					neverStore: true,
				},
				code: {
					neverStore: true,
				},
			},
		},
		passwordResetSuccess: {
			key: "password-reset-success",
			storage: null,
		},
		emailChanged: {
			key: "email-changed",
			storage: null,
		},
		passkeyAdded: {
			key: "passkey-added",
			storage: null,
		},
		twoFactorEnabled: {
			key: "two-factor-enabled",
			storage: null,
		},
		emailChangeConfirm: {
			key: "email-change-confirm",
			storage: {
				confirmLink: {
					neverStore: true,
				},
			},
		},
		emailChangeRevert: {
			key: "email-change-revert",
			storage: {
				revertLink: {
					neverStore: true,
				},
			},
		},
		notification: {
			key: "notification",
			storage: null,
		},
		test: {
			key: "test",
			storage: null,
		},
	},
} as const);

export default emailConstants;
