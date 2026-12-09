import type { BandId, InvalidReason, TierId } from '@anqa/shared';

/** Arabic UI strings. Every user-facing string lives here (§0 rule 8). */
export const ar = {
  brand: 'عنقاء',
  tagline: 'كلما ندر جوابك، علا طيرانك',
  meta: {
    description: 'لعبة يومية: سبعة أسئلة، وكلما كان جوابك أندر ارتفعت نقاطك.',
    ogAlt: 'عنقاء: لعبة يومية من سبعة أسئلة',
  },
  home: {
    start: 'ابدأ تحدي اليوم',
    seeResult: 'شاهد نتيجتك اليوم',
    keepStreak: '🔥 سلسلتك {n}، العب اليوم لتحافظ عليها',
    tiersTitle: 'مستويات الأجوبة',
    points: {
      zero: 'لا نقاط',
      one: 'نقطة واحدة',
      two: 'نقطتان',
      few: '{n} نقاط',
      many: '{n} نقطة',
      other: '{n} نقطة',
    } satisfies PluralForms,
    howTitle: 'طريقة اللعب',
    how: [
      'كل يوم سبعة أسئلة، هي نفسها لكل اللاعبين.',
      'لكل سؤال {seconds} ثانية وجواب واحد فقط.',
      'الجواب الذي يخطر على بال الجميع يأخذ نقاطًا قليلة، والجواب النادر الصحيح يرفعك عاليًا.',
      'تحدٍّ جديد كل يوم عند منتصف الليل بتوقيت مكة.',
    ],
  },
  play: {
    loading: 'لحظة…',
    promptOf: 'السؤال {n} من {total}',
    placeholder: 'اكتب جوابك…',
    submit: 'أرسل',
    next: 'التالي',
    seeResults: 'النتيجة',
    secondsLeft: 'بقي {seconds} ثانية',
    timeout: 'انتهى الوقت',
    timeoutFlavor: 'فاتك هذا السؤال، لا بأس.',
    correction: 'هل تقصد «{display}»؟ اضغط إرسال للتأكيد أو عدّل جوابك.',
    points: '+{points}',
    error: 'حدث خطأ في الاتصال. حاول مرة أخرى.',
    noSet: 'لا يوجد تحدٍّ اليوم بعد. عد بعد قليل.',
    retry: 'إعادة المحاولة',
  },
  invalid: {
    empty: 'اكتب جوابًا أولًا.',
    too_long: 'الجواب طويل جدًا.',
    too_many_words: 'الجواب طويل جدًا، اختصر.',
    too_short: 'الجواب قصير جدًا.',
    no_letters: 'اكتب جوابًا بالحروف.',
    letter_rule: 'الجواب يجب أن يبدأ بالحرف المطلوب.',
    invalid_answer: 'غير صالح، حاول مرة أخرى.',
    unknown_answer: '❔ غير معروف: لم نتعرّف على هذا الجواب، جرّب غيره.',
    too_fast: 'تمهّل قليلًا، ثم أرسل جوابك.',
  } satisfies Record<InvalidReason, string>,
  tiers: {
    common: { name: 'حمامة', flavor: 'الجواب الذي يخطر على بال الجميع.' },
    familiar: { name: 'عصفور', flavor: 'جواب جيد، لكن كثيرين سبقوك إليه.' },
    rare: { name: 'صقر', flavor: 'جواب غير مألوف، أحسنت.' },
    gem: { name: 'نسر', flavor: 'قلّة قليلة فكّرت فيه.' },
    legend: { name: 'عنقاء', flavor: 'لم يخطر على بال أحد تقريبًا!' },
  } satisfies Record<TierId, { name: string; flavor: string }>,
  results: {
    title: 'نتيجتك اليوم',
    day: 'التحدي رقم {n}',
    outOf: 'من {max}',
    band: 'طرت كـ{name}',
    bands: {
      common: 'حمامة',
      familiar: 'عصفور',
      rare: 'صقر',
      gem: 'نسر',
      legend: 'عنقاء',
    } satisfies Record<BandId, string>,
    yourAnswers: 'أجوبتك',
    noAnswer: '—',
    distribution: 'توزيع نتائج لاعبي اليوم، وموقعك بينهم',
    you: 'أنت',
    betterThan: 'أفضل من {p}٪ من لاعبي اليوم',
    firstToFinish: 'أنت أول من أنهى تحدي اليوم!',
    sample: {
      zero: '',
      one: 'من بين لاعب واحد',
      two: 'من بين لاعبَين',
      few: 'من بين {n} لاعبين',
      many: 'من بين {n} لاعبًا',
      other: 'من بين {n} لاعب',
    } satisfies PluralForms,
    othersChose: {
      zero: 'لم يختره أحد غيرك بعد',
      one: 'اختاره لاعب واحد آخر',
      two: 'اختاره لاعبان آخران',
      few: 'اختاره {n} لاعبين آخرين',
      many: 'اختاره {n} لاعبًا آخر',
      other: 'اختاره {n} لاعب آخر',
    } satisfies PluralForms,
    top5: 'الأكثر اختيارًا',
    top5Empty: 'لا أجوبة بعد.',
    home: 'الصفحة الرئيسية',
  },
  stats: {
    title: 'إحصاءاتك',
    streak: 'أيام متتالية',
    played: 'مرات اللعب',
    average: 'المعدل',
    best: 'الأفضل',
    maxStreak: 'أطول سلسلة لك: {n}',
  },
  countdown: {
    next: 'التحدي القادم بعد',
    ready: 'تحدٍّ جديد جاهز! العب الآن',
  },
  share: {
    title: 'شارك نتيجتك',
    whatsapp: 'واتساب',
    telegram: 'تيليغرام',
    x: 'إكس',
    more: 'مشاركة…',
    copy: 'نسخ',
    copied: 'تم النسخ ✓',
  },
  feedback: {
    question: 'كيف كان تحدي اليوم؟',
    stars: ['نجمة واحدة', 'نجمتان', 'ثلاث نجوم', 'أربع نجوم', 'خمس نجوم'],
    thanks: 'شكرًا على رأيك!',
    suggestTitle: 'اقترح سؤالًا لتحدٍّ قادم',
    suggestPlaceholder: 'مثلًا: اذكر نوعًا من التمور',
    suggestSend: 'أرسل الاقتراح',
    suggestThanks: 'وصل اقتراحك، شكرًا! نراجع الاقتراحات قبل إضافتها.',
  },
};

/** One string per Arabic plural category (CLDR), `{n}` filled in by `plural`. */
export type PluralForms = Record<Intl.LDMLPluralRule, string>;

const arPlural = new Intl.PluralRules('ar');

export function plural(forms: PluralForms, n: number): string {
  return fmt(forms[arPlural.select(n)], { n });
}

/** Replaces `{name}` placeholders. */
export function fmt(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}
