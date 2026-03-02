import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import 'intl-pluralrules';

import en from './translations/en.json';
import ml from './translations/ml.json';

const resources = {
    en: { translation: en },
    ml: { translation: ml },
};

const LANGUAGE_KEY = 'user-language';

// Custom language detector
const languageDetector: any = {
    type: 'languageDetector',
    async: true,
    init: () => { },
    detect: async (callback: (lng: string) => void) => {
        try {
            const storedLanguage = await AsyncStorage.getItem(LANGUAGE_KEY);
            if (storedLanguage) {
                return callback(storedLanguage);
            }
            callback('en');
        } catch (error) {
            console.log('Error fetching language', error);
            callback('en');
        }
    },
    cacheUserLanguage: async (lng: string) => {
        try {
            await AsyncStorage.setItem(LANGUAGE_KEY, lng);
        } catch (error) {
            console.log('Error saving language', error);
        }
    },
};

i18n
    .use(languageDetector)
    .use(initReactI18next)
    .init({
        resources,
        fallbackLng: 'en',
        compatibilityJSON: 'v4',
        interpolation: {
            escapeValue: false,
        },
        react: {
            useSuspense: false,
        },
    });

export default i18n;
