/** Approved fictional seed content from docs/CONTENT.md. */
export const packages = [
  { id: 'p30', name_en: 'Monthly', name_ar: 'شهر (30 يومًا)', days: 30, price: 35, sort: 1 },
  { id: 'p60', name_en: '60 days', name_ar: '60 يومًا', days: 60, price: 60, sort: 2 },
  { id: 'p90', name_en: '90 days', name_ar: '90 يومًا', days: 90, price: 85, sort: 3 },
];

// number, name, phone, contact email, start, end, received
export const members = [
  ['CG-1001', 'Rana Khalil', '078 000 1001', 'rana@cyber.demo', '2026-12-17', '2027-01-15', 35],
  ['CG-1002', 'Omar Haddad', '078 000 1002', 'omar@cyber.demo', '2026-12-01', '2026-12-30', 20],
  ['CG-1003', 'Lina Nasser', '078 000 1003', 'lina@cyber.demo', '2026-12-13', '2027-01-11', 35],
  ['CG-1004', 'Yazan Saleh', '078 000 1004', 'yazan@cyber.demo', '2027-01-05', '2027-02-03', 35],
  ['CG-1005', 'Maya Ahmad', '078 000 1005', 'maya@cyber.demo', '2027-01-09', '2027-02-07', 35],
  ['CG-1006', 'Noor Ali', '078 000 1006', 'noor@cyber.demo', '2026-11-01', '2026-11-30', 35],
  ['CG-1007', 'Karim Musa', '078 000 1007', 'karim@cyber.demo', '2027-01-01', '2027-01-30', 25],
  ['CG-1008', 'Sara Yousef', '078 000 1008', 'sara@cyber.demo', '2027-01-03', '2027-02-01', 35],
] as const;

/** Monday-only flat plans, as in the V5 source seed. */
export const mondayPlans: Record<string, string[]> = {
  'CG-1001': ['M01', 'M02', 'M03'],
  'CG-1002': ['M06'],
  'CG-1003': ['M04', 'M05'],
  'CG-1004': ['M03', 'M06'],
};

const zones = {
  upper: ['Upper-body zone', 'منطقة الجزء العلوي'],
  back: ['Back and cable zone', 'منطقة الظهر والكابل'],
  lower: ['Lower-body zone', 'منطقة الجزء السفلي'],
  cardio: ['Cardio zone', 'منطقة اللياقة القلبية'],
} as const;

type Zone = keyof typeof zones;

function machine(
  number: string,
  slug: string,
  name_en: string,
  name_ar: string,
  category: string,
  zone: Zone,
  videoId: string,
  video_source: string,
  before_en: string[],
  how_en: string[],
  before_ar: string[],
  how_ar: string[],
) {
  return {
    number,
    slug,
    name_en,
    name_ar,
    category,
    zone_en: zones[zone][0],
    zone_ar: zones[zone][1],
    video_url: `https://www.youtube.com/watch?v=${videoId}`,
    video_source,
    before_en,
    before_ar,
    how_en,
    how_ar,
  };
}

export const machines = [
  machine(
    'M01', 'chest-press', 'Chest press', 'ضغط الصدر', 'Chest', 'upper', 'pxx4yRfqv1k',
    'YMCA Calgary — Life Fitness Chest Press',
    ['Ask the trainer to confirm the seat and resistance settings.', 'Check that the handles and back support fit you.'],
    ['Ask the coach to demonstrate the movement.', 'Push with control in the demonstrated range.', 'Return carefully and stop if unsure.'],
    ['اطلب من المدرب التأكد من ضبط المقعد والمقاومة وملاءمة المقابض ومسند الظهر.'],
    ['اطلب من المدرب شرح الحركة.', 'ادفع بتحكم ضمن المدى الذي شرحه.', 'أعد الحركة بحذر وتوقف إذا لم تكن متأكدًا.'],
  ),
  machine(
    'M02', 'lat-pulldown', 'Lat pulldown', 'السحب العلوي', 'Back', 'back', '6MLs17iyK9I',
    'Athlean-XX for Women — How To Do Lat Pulldowns (YouTube)',
    ['Ask the trainer to set the thigh pad and show a comfortable grip.'],
    ['Confirm the setup with the trainer.', 'Bring the bar down as demonstrated.', 'Return slowly and ask the trainer to check your movement.'],
    ['اطلب من المدرب ضبط وسادة الفخذ وتوضيح قبضة مريحة.'],
    ['تأكد من الضبط مع المدرب.', 'اسحب القضيب وفق شرحه.', 'أعده ببطء واطلب مراجعة الحركة.'],
  ),
  machine(
    'M03', 'leg-press', '45° leg press', 'ضغط الأرجل', 'Legs', 'lower', 'q4W4_VJbKW0',
    'PureGym — How To Do A 45 Degree Leg Press (YouTube)',
    ['Have staff demonstrate the safety catches and adjust the seat before loading.'],
    ['Have staff demonstrate the safety catches; do not proceed if unfamiliar.', 'Use the demonstrated range with secure foot placement.', 'Return under control and have staff show the safe finish.'],
    ['اطلب من الموظف شرح وسائل الأمان وضبط المقعد قبل إضافة الأوزان.'],
    ['اطلب شرح وسائل الأمان ولا تبدأ إن لم تعرفها.', 'اتبع المدى الذي شرحه المدرب مع تثبيت القدمين.', 'أعد الحركة بتحكم واطلب شرح طريقة الانتهاء الآمنة.'],
  ),
  machine(
    'M04', 'shoulder-press', 'Shoulder press', 'ضغط الكتف', 'Shoulders', 'upper', 'IX9ahF8ILks',
    'Kenosha YMCA — LifeFitness Shoulder Press',
    ['Ask staff to demonstrate seat and handle height and choose suitable resistance.'],
    ['Confirm the setup with the trainer.', 'Press smoothly in the demonstrated range.', 'Return with control.'],
    ['اطلب من الموظف توضيح ارتفاع المقعد والمقابض واختيار مقاومة مناسبة.'],
    ['تأكد من الضبط مع المدرب.', 'ادفع بسلاسة ضمن المدى الذي شرحه.', 'أعد الحركة بتحكم.'],
  ),
  machine(
    'M05', 'seated-cable-row', 'Seated cable row', 'سحب الكابل', 'Back', 'back', 'xQNrFHEMhI4',
    'Bodybuilding.com — Seated Cable Row | Exercise Guide (YouTube)',
    ['Check the attachment is secured; ask the trainer to set the resistance and foot placement.'],
    ['Have the trainer check setup and attachment.', 'Draw the handle toward your body as demonstrated.', 'Return under control without jerking the cable.'],
    ['تحقق من تثبيت المقبض، واطلب من المدرب ضبط المقاومة ووضع القدمين.'],
    ['اطلب مراجعة الضبط وتثبيت المقبض.', 'اسحب المقبض وفق شرح المدرب.', 'أعده بتحكم دون شد الكابل بعنف.'],
  ),
  machine(
    'M06', 'treadmill', 'Treadmill', 'جهاز المشي', 'Cardio', 'cardio', 'HxsFneJFM2c',
    'PureGym — How To Use The Treadmill (YouTube)',
    ['Have staff demonstrate the controls and emergency stop before starting.'],
    ['Have the trainer demonstrate the controls and emergency stop.', 'Start only as instructed and select a comfortable speed under guidance.', 'Stop as demonstrated before stepping off.'],
    ['اطلب من الموظف شرح أدوات التحكم والإيقاف الطارئ قبل البدء.'],
    ['اطلب شرح أدوات التحكم والإيقاف الطارئ.', 'ابدأ وفق الإرشادات واختر سرعة مريحة بإشراف المدرب.', 'أوقف الجهاز حسب الشرح قبل النزول.'],
  ),
];
