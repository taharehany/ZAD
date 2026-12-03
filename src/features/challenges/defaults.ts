import type { Activity, ActivityType } from '../../types/domain'

type DefaultItem = [title: string, type?: ActivityType, target?: number, unit?: string]
const defaults: [string, DefaultItem[]][] = [
  ['الصلوات المفروضة', [['صلاة الفجر'], ['صلاة الظهر'], ['صلاة العصر'], ['صلاة المغرب'], ['صلاة العشاء']]],
  ['السنن والنوافل', [['سنة الفجر'], ['السنن الرواتب'], ['صلاة الضحى'], ['قيام الليل'], ['صلاة الوتر']]],
  ['الأذكار', [['أذكار الصباح'], ['أذكار المساء'], ['أذكار النوم'], ['الاستغفار', 'counter', 100, 'مرة'], ['الصلاة على النبي ﷺ', 'counter', 50, 'مرة'], ['التسبيح والتحميد والتكبير', 'counter', 33, 'مرة']]],
  ['القرآن الكريم', [['ورد القراءة اليومي', 'pages', 10, 'صفحة'], ['حفظ القرآن', 'verses', 3, 'آيات'], ['مراجعة المحفوظ', 'verses', 5, 'آيات'], ['تدبر القرآن', 'minutes', 15, 'دقيقة']]],
  ['الأعمال الصالحة', [['الصدقة'], ['بر الوالدين'], ['صلة الرحم'], ['مساعدة الآخرين'], ['طلب العلم', 'minutes', 15, 'دقيقة'], ['عمل صالح إضافي']]],
]

export function defaultActivities(challengeId: string, effectiveDate: string): Activity[] {
  return defaults.flatMap(([category, items]) =>
    items.map(([title, type = 'boolean', target = 1, unit = '']) => ({ category, title, type, target, unit })),
  ).map((item, sortOrder) => ({
    ...item, id: challengeId + '-' + sortOrder, challengeId, effectiveDate, sortOrder, active: true, version: 1,
  }))
}
