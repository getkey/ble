import i18next, { type i18n as I18nInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { isRtlLanguage, resolveLanguage, SUPPORTED_LANGUAGES, type SupportedLanguage } from './detect';
import ar from './locales/ar.json';
import de from './locales/de.json';
import en from './locales/en.json';
import es from './locales/es.json';
import fr from './locales/fr.json';
import pt from './locales/pt.json';
import ru from './locales/ru.json';
import zhCN from './locales/zh-CN.json';
import zhTW from './locales/zh-TW.json';

export const resources: Record<SupportedLanguage, { translation: Record<string, string> }> = {
	ar: { translation: ar },
	de: { translation: de },
	en: { translation: en },
	es: { translation: es },
	fr: { translation: fr },
	pt: { translation: pt },
	ru: { translation: ru },
	'zh-CN': { translation: zhCN },
	'zh-TW': { translation: zhTW },
};

// Isolated i18next instance so embedding <Editor /> inside another i18next app never collides.
export const editorI18n: I18nInstance = i18next.createInstance();

void editorI18n.use(initReactI18next).init({
	resources,
	lng: resolveLanguage(),
	fallbackLng: 'en',
	supportedLngs: [...SUPPORTED_LANGUAGES],
	interpolation: {
		escapeValue: false,
	},
	react: {
		useSuspense: false,
	},
});

export { isRtlLanguage, resolveLanguage, SUPPORTED_LANGUAGES, type SupportedLanguage };
export default editorI18n;
