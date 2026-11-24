# Japanese / English UI

Account > Language / 言語 switches fixed interface labels between Japanese (default) and English on Web and native iOS. The preference is stored per device, separately from authentication and learning data. Switching language keeps the current form and practice state; the web document language follows the setting.

The shared static catalog is shared/uiEnglish.ts. Runtime translation uses local lookup only, with no translation API calls. UI-owned labels, notices, privacy text and fixed AI assessment feedback are localized. Learner-entered phrases, Japanese questions, English answers, partner utterances and AI-generated learning explanations stay in their original languages. This is UI localization, not a change to the lesson generation language.

Web stores the setting in localStorage and native stores it in AsyncStorage. Storage failure leaves the current session usable. The native initial read cannot override a language chosen while it was loading. Unknown strings fall back to their original text.

Validation: Web/DB 311 tests, native 25 tests, Web build/lint, native typecheck and iOS JS export. Browser checks confirmed English account labels, persistence after reload, Japanese/English form values retained during language switching and Not yet/Recalled review controls. Native visual verification remains a physical-device check; TestFlight is still pending Apple enrollment.
