import { z } from 'zod';

export const provinces = [
  'Adana',
  'Adıyaman',
  'Afyonkarahisar',
  'Ağrı',
  'Aksaray',
  'Amasya',
  'Ankara',
  'Antalya',
  'Ardahan',
  'Artvin',
  'Aydın',
  'Balıkesir',
  'Bartın',
  'Batman',
  'Bayburt',
  'Bilecik',
  'Bingöl',
  'Bitlis',
  'Bolu',
  'Burdur',
  'Bursa',
  'Çanakkale',
  'Çankırı',
  'Çorum',
  'Denizli',
  'Diyarbakır',
  'Düzce',
  'Edirne',
  'Elazığ',
  'Erzincan',
  'Erzurum',
  'Eskişehir',
  'Gaziantep',
  'Giresun',
  'Gümüşhane',
  'Hakkâri',
  'Hatay',
  'Iğdır',
  'Isparta',
  'İstanbul',
  'İzmir',
  'Kahramanmaraş',
  'Karabük',
  'Karaman',
  'Kars',
  'Kastamonu',
  'Kayseri',
  'Kırıkkale',
  'Kırklareli',
  'Kırşehir',
  'Kilis',
  'Kocaeli',
  'Konya',
  'Kütahya',
  'Malatya',
  'Manisa',
  'Mardin',
  'Mersin',
  'Muğla',
  'Muş',
  'Nevşehir',
  'Niğde',
  'Ordu',
  'Osmaniye',
  'Rize',
  'Sakarya',
  'Samsun',
  'Siirt',
  'Sinop',
  'Sivas',
  'Şanlıurfa',
  'Şırnak',
  'Tekirdağ',
  'Tokat',
  'Trabzon',
  'Tunceli',
  'Uşak',
  'Van',
  'Yalova',
  'Yozgat',
  'Zonguldak',
] as const;

export function searchKey(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('ı', 'i');
}

export const languages = [
  'Turkish',
  'English',
  'Kurdish',
  'Arabic',
  'German',
  'French',
  'Spanish',
  'Azerbaijani',
];
export const connections = {
  raised: 'Born and raised in Türkiye',
  heritage: 'Turkish heritage, raised abroad',
  moved: 'Moved to Türkiye',
  experience: 'Studied or worked in Türkiye',
  diaspora: 'Part of the Turkish diaspora',
  cultural: 'Cultural or personal connection',
  other: 'Other',
};

export const communityFields = {
  memleket: z
    .string()
    .trim()
    .transform((name, ctx) => {
      if (!name) return null;
      const match = provinces.find((p) => searchKey(p) === searchKey(name));

      if (match) return match;
      ctx.addIssue({
        code: 'custom',
        message: 'Choose a province in Türkiye or leave this blank.',
      });

      return z.NEVER;
    }),
  languagesSpoken: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(60)
        .regex(/^[\p{L}\p{M}][\p{L}\p{M} .’'()-]*$/u)
    )
    .min(1, 'Select or enter at least one language.')
    .max(30)
    .transform((values) =>
      Array.from(
        new Set(
          values.map((value) => {
            const lower = value.toLowerCase();

            return (
              languages.find((l) => l.toLowerCase() === lower) ??
              lower.charAt(0).toUpperCase() + lower.slice(1)
            );
          })
        )
      )
    ),
  turkiyeConnections: z
    .array(z.string().refine((value) => Object.hasOwn(connections, value)))
    .transform((values) => [...new Set(values)]),
};

export async function communityForm(request: Request) {
  const form = await request.formData();
  const extra = String(form.get('otherLanguages') || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

  return {
    ...Object.fromEntries(form),
    memleket: form.get('memleket') ?? '',
    languagesSpoken: [...form.getAll('languagesSpoken'), ...extra],
    turkiyeConnections: form.getAll('turkiyeConnections'),
  };
}
