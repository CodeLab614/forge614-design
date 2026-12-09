/**
 * `@forge614-design/i18n/react` — provider y hooks de React.
 * Se importa aparte del núcleo para no cargar React en consumidores sin UI.
 */

export {
	type I18nContextValue,
	I18nProvider,
	type I18nProviderProps,
	useI18n,
	useLocale,
	useTranslator,
} from "./context";
