// Self-identification only. Countries and communities are independent choices.
// Keep keys stable so existing answers survive changes to the display names.
export const countries = {
  azerbaijan: 'Azerbaijan',
  kazakhstan: 'Kazakhstan',
  kyrgyzstan: 'Kyrgyzstan',
  turkiye: 'Türkiye (Turkey)',
  turkmenistan: 'Turkmenistan',
  uzbekistan: 'Uzbekistan',
};

export const communities = {
  afghan_turkmen: 'Afghan Turkmen',
  afghan_uzbek: 'Afghan Uzbek',
  afshar: 'Afshar',
  ahiska: 'Ahıska (Meskhetian Turk)',
  altai: 'Altai (Altayan)',
  azerbaijani: 'Azerbaijani (Azeri)',
  balkan_turk: 'Balkan Turk (Rumelian Turk)',
  balkar: 'Balkar',
  baraba_tatar: 'Baraba Tatar',
  bashkir: 'Bashkir (Bashqort)',
  bulgarian_turk: 'Bulgarian Turk',
  chelkan: 'Chelkan',
  chulym: 'Chulym',
  chuvash: 'Chuvash',
  crimean_tatar: 'Crimean Tatar (Qırımtatar)',
  dobrujan_tatar: 'Dobrujan Tatar',
  dobrujan_turk: 'Dobrujan Turk',
  dolgan: 'Dolgan',
  dukha: 'Dukha (Tsaatan)',
  fuyu_kyrgyz: 'Fuyu Kyrgyz',
  gagauz: 'Gagauz',
  ili_turk: 'Ili Turk',
  iranian_azerbaijani: 'Iranian Azerbaijani (South Azerbaijani)',
  iranian_turkmen: 'Iranian Turkmen',
  iraqi_turkmen: 'Iraqi Turkmen',
  karaim: 'Karaim (Crimean Karaite)',
  karachay: 'Karachay',
  karakalpak: 'Karakalpak (Qaraqalpaq)',
  karapapak: 'Karapapak (Terekeme)',
  kazakh: 'Kazakh (Qazaq)',
  khakas: 'Khakas',
  khalaj: 'Khalaj',
  khorasani: 'Khorasani Turk',
  kosovo_turk: 'Kosovo Turk',
  krymchak: 'Krymchak',
  kumandin: 'Kumandin',
  kumyk: 'Kumyk',
  kyrgyz: 'Kyrgyz (Kirghiz)',
  lipka_tatar: 'Lipka Tatar',
  macedonian_turk: 'Macedonian Turk',
  mishar_tatar: 'Mishar Tatar',
  nogai: 'Nogai (Nogay)',
  qashqai: 'Qashqai (Kaşkay)',
  sakha: 'Sakha (Yakut)',
  salar: 'Salar',
  shor: 'Shor',
  siberian_tatar: 'Siberian Tatar',
  soyot: 'Soyot',
  syrian_turkmen: 'Syrian Turkmen',
  tatar: 'Tatar',
  telengit: 'Telengit',
  teleut: 'Teleut',
  tofa: 'Tofa (Tofalar)',
  tubalar: 'Tubalar',
  turkish: 'Turkish (Anatolian Turk)',
  turkish_cypriot: 'Turkish Cypriot (Cyprus)',
  turkmen: 'Turkmen',
  tuvan: 'Tuvan (Tyvan)',
  uyghur: 'Uyghur (Uighur)',
  uzbek: 'Uzbek (Oʻzbek)',
  volga_tatar: 'Volga Tatar (Kazan Tatar)',
  western_thrace: 'Western Thrace Turk',
  western_yugur: 'Western Yugur (Saryg Yugur)',
  yoruk: 'Yörük',
};

export const backgrounds = { ...countries, ...communities, other: 'Other' };
export type Background = keyof typeof backgrounds;

export const connections = {
  roots: 'I have Turkic roots',
  ally: 'Community ally',
  private: 'Rather not say',
};

export const careerStages = {
  student: 'I’m a student',
  aspiring: 'I’m working toward a career in tech',
  professional: 'I work in tech',
  other: 'Something else',
};

export function searchKey(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .replace(/[ʻ’']/g, '');
}
