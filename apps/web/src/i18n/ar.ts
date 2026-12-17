import type { BandId, InvalidReason, TierId, ZoneId } from '@anqa/shared';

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
    keepStreak: 'سلسلتك {n}، العب اليوم لتحافظ عليها',
    tiersTitle: 'مستويات الأجوبة',
    howMore: 'الشرح الكامل',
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
    title: 'تحدي اليوم',
    loading: 'لحظة…',
    promptOf: 'السؤال {n} من {total}',
    placeholder: 'اكتب جوابك…',
    submit: 'أرسل',
    next: 'حلّق',
    seeResults: 'النتيجة',
    secondsLeft: 'بقي {seconds} ثانية',
    timeout: 'انتهى الوقت',
    timeoutFlavor: 'فاتك هذا السؤال، لا بأس.',
    correction:
      'هل تقصد «{display}»؟ اضغط إرسال للتأكيد أو عدّل جوابك. إن انتهى الوقت دون تعديل اعتمدناه.',
    autoConfirmed: 'انتهى الوقت، فاعتمدنا الاقتراح.',
    zoneEntered: 'دخلت {zone}',
    gain: '+{points} · ارتفعت {meters}م',
    timeoutGain: 'لم ترتفع هذه المرة',
    error: 'حدث خطأ في الاتصال. حاول مرة أخرى.',
    noSet: 'لا يوجد تحدٍّ اليوم بعد. عد بعد قليل.',
    retry: 'إعادة المحاولة',
  },
  hud: {
    score: 'النقاط',
    altitude: 'الارتفاع',
    meters: '{n}م',
    sound: 'الصوت',
    soundOn: 'الصوت يعمل',
    soundOff: 'الصوت مكتوم',
  },
  /** Sky zones by altitude (§9.1). */
  zones: {
    clouds: 'السحب',
    heights: 'الأعالي',
    stars: 'النجوم',
    throne: 'عرش العنقاء',
  } satisfies Record<ZoneId, string>,
  invalid: {
    empty: 'اكتب جوابًا أولًا.',
    too_long: 'الجواب طويل جدًا.',
    too_many_words: 'الجواب طويل جدًا، اختصر.',
    too_short: 'الجواب قصير جدًا.',
    no_letters: 'اكتب جوابًا بالحروف.',
    letter_rule: 'الجواب يجب أن يبدأ بالحرف المطلوب.',
    invalid_answer: 'غير صالح، حاول مرة أخرى.',
    unknown_answer: 'غير معروف: لم نتعرّف على هذا الجواب، جرّب غيره.',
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
    band: 'طرت ك{name}',
    reachedZone: 'وصلت إلى {zone}',
    /** Share-text line (§9.1): highest zone and altitude. */
    shareZone: '{zone} · {meters}م',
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
  notice: {
    label: 'تنبيه الخصوصية',
    text: 'نحفظ تقدّمك على جهازك ونجمع إحصاءات زيارات مجهولة بلا ملفات تعريف ارتباط.',
    more: 'التفاصيل',
    ok: 'حسنًا',
  },
  party: {
    title: 'العب مع أصحابك',
    homeCta: 'العب مع أصحابك',
    intro:
      'غرفة خاصة لك ولأصحابك أو عائلتك: سبعة أسئلة معًا في نفس اللحظة، وكل جولة تكشف أجوبة الجميع.',
    nickname: 'اسمك في الغرفة',
    nicknameHint: 'من حرفين إلى 16',
    players: 'عدد اللاعبين',
    create: 'أنشئ غرفة',
    orJoin: 'أو ادخل غرفة صديقك',
    code: 'رمز الغرفة',
    join: 'ادخل',
    joinTitle: 'انضم إلى الغرفة {code}',
    creating: 'لحظة…',
    lobby: 'غرفة الانتظار',
    shareInvite: 'ادعُ أصحابك',
    whatsapp: 'واتساب',
    copyLink: 'انسخ الرابط',
    copied: 'نُسخ الرابط',
    inviteText: 'تعال العب عنقاء معي! غرفتنا {code}: {url}',
    count: '{n} من {max}',
    host: 'المضيف',
    you: 'أنت',
    away: 'غائب',
    start: 'ابدأ',
    needTwo: 'تحتاج لاعبَين على الأقل للبدء',
    waitingHost: 'بانتظار أن يبدأ المضيف…',
    leave: 'اخرج من الغرفة',
    roundOf: 'الجولة {n} من {total}',
    sent: 'وصل جوابك «{display}». بانتظار الباقين…',
    answeredTick: 'أجاب',
    reveal: 'أجوبة الجولة',
    winner: 'فائز الجولة',
    noAnswer: 'لم يجب',
    nextIn: 'الجولة التالية بعد {s} ث',
    lastRound: 'النتيجة بعد {s} ث',
    podium: 'المنصة',
    total: '{n} نقطة',
    reached: 'وصل إلى {zone}',
    rematch: 'جولة ثانية',
    waitingRematch: 'بانتظار المضيف لجولة ثانية…',
    shareResult: 'شارك النتيجة',
    shareWin: 'فزت في غرفة عنقاء · {zone} · {meters}م',
    sharePlace: 'حللت {place} في غرفة عنقاء · {zone} · {meters}م',
    places: ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس'],
    errors: {
      not_found: 'هذه الغرفة غير موجودة أو انتهت صلاحيتها.',
      full: 'الغرفة ممتلئة.',
      started: 'بدأت اللعبة في هذه الغرفة، لا يمكن الانضمام الآن.',
      not_host: 'هذا للمضيف فقط.',
      not_member: 'لست في هذه الغرفة.',
      too_few: 'تحتاج لاعبَين على الأقل.',
      bad_nickname: 'اختر اسمًا من حرفين إلى 16، بحروف أو أرقام.',
      nickname_taken: 'هذا الاسم مستخدم في الغرفة، اختر اسمًا آخر.',
      too_many_rooms: 'لديك غرف مفتوحة كثيرة، جرّب بعد قليل.',
      no_prompts: 'لا توجد أسئلة متاحة للغرف الآن.',
      generic: 'حدث خطأ في الاتصال. حاول مرة أخرى.',
    },
  },
  privacy: {
    title: 'سياسة الخصوصية',
    description: 'ما الذي تجمعه لعبة عنقاء من بيانات، ولماذا، وكيف تتحكم فيه.',
    updated: 'آخر تحديث: 9 ديسمبر 2026',
    intro:
      'عنقاء لعبة يومية مجانية لا تحتاج إلى حساب. نجمع أقل قدر ممكن من البيانات، فقط ما يلزم لتعمل اللعبة ولنعرف كيف نحسّنها.',
    sections: [
      {
        title: 'ما الذي نجمعه',
        body: [
          'معرّف عشوائي مجهول يُنشأ في متصفحك عند أول زيارة، حتى نعرف أنك لعبت تحدي اليوم مرة واحدة فقط. لا يرتبط باسمك أو بريدك أو رقم هاتفك.',
          'أجوبتك ونقاطك في تحدي اليوم. نحتاجها لحساب ندرة كل جواب ولعرض توزيع نتائج اللاعبين. لا يرى اللاعبون الآخرون إلا أعداد الأجوبة الأكثر شيوعًا، بعد أن ينهوا التحدي.',
          'تقييمك للتحدي واقتراحاتك للأسئلة، إن اخترت إرسالها.',
        ],
      },
      {
        title: 'ما لا نجمعه',
        body: [
          'لا نطلب اسمًا ولا بريدًا إلكترونيًا ولا رقم هاتف، ولا نستخدم ملفات تعريف ارتباط إعلانية، ولا نبيع أي بيانات.',
        ],
      },
      {
        title: 'ما يُحفظ على جهازك',
        body: [
          'نستخدم التخزين المحلي في متصفحك لحفظ المعرّف المجهول، وسجل نتائجك اليومية (لحساب السلسلة والمعدل وأفضل نتيجة)، وتقييمك لليوم، وإغلاقك لهذا التنبيه. يبقى السجل على جهازك ولا يُرسل إلينا. يمكنك حذفه في أي وقت بمسح بيانات الموقع من إعدادات المتصفح.',
        ],
      },
      {
        title: 'عنوان IP',
        body: [
          'نستخدم عنوان IP مؤقتًا في ذاكرة الخادم للحد من الطلبات المسيئة، ولا نخزّنه في قاعدة البيانات.',
        ],
      },
      {
        title: 'خدمات خارجية',
        body: [
          'Cloudflare Turnstile: للتحقق من أنك لست برنامجًا آليًا عند بدء التحدي وإرسال الاقتراحات.',
          'Umami: إحصاءات زيارات مجمّعة ومجهولة (مثل عدد من بدأ التحدي وأنهاه)، بلا ملفات تعريف ارتباط. لا نرسل إليها أجوبتك.',
          'Sentry: تقارير الأعطال التقنية لنصلحها. أوقفنا فيها جمع محتوى الطلبات، فلا تصلها أجوبتك.',
          'مزوّدو الاستضافة وقاعدة البيانات الذين يشغّلون اللعبة.',
        ],
      },
      {
        title: 'الإعلانات',
        body: [
          'لا توجد إعلانات حاليًا. إن أضفناها لاحقًا سنحدّث هذه الصفحة ونطلب موافقتك حيث يلزم القانون ذلك قبل استخدام أي ملفات تعريف ارتباط إعلانية.',
        ],
      },
      {
        title: 'الأطفال',
        body: ['اللعبة مناسبة للجميع، ولا نجمع عن قصد أي بيانات شخصية من أي لاعب.'],
      },
      {
        title: 'التواصل',
        body: ['لأي سؤال عن الخصوصية أو لطلب حذف بيانات، راسلنا عبر صفحة التواصل.'],
      },
    ],
    choiceTitle: 'خيارك في الإحصاءات',
    optedIn: 'الإحصاءات المجهولة مفعّلة على هذا الجهاز.',
    optedOut: 'أوقفت الإحصاءات على هذا الجهاز.',
    optOut: 'أوقف الإحصاءات',
    optIn: 'فعّل الإحصاءات',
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
