import { expect, test } from '@playwright/test'

test('Arabic navigation, themes, calendar states and responsiveness', async ({ page }, info) => {
  const failures: string[] = []
  page.on('pageerror', error => failures.push(error.message))
  const size = info.project.name
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /السلام عليكم، عمر/ })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByRole('heading', { name: 'تقويم الرحلة' })).toBeVisible()
  await page.locator('.day-cell.locked').first().click()
  await expect(page.getByRole('status')).toContainText('يفتح هذا اليوم')
  await page.locator('.day-cell.complete').first().click()
  await expect(page.getByText('هذا السجل للعرض فقط.')).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(0)

  for (const theme of ['light', 'dark']) {
    await page.goto('/#/settings')
    await page.getByRole('button', { name: theme === 'light' ? 'فاتح' : 'داكن', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    for (const [route, title] of [
      ['', /السلام عليكم/], ['day', 'ورد اليوم'], ['journey', 'رحلة الالتزام'], ['statistics', 'إحصائياتي'],
      ['companions', 'رفقاء الرحلة'], ['settings', 'الإعدادات'], ['admin', 'إدارة الرحلة'],
    ] as const) {
      await page.goto('/#/' + route)
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
      if (process.env.ZAD_SCREENSHOTS) await page.screenshot({ path: info.outputPath(size + '-' + theme + '-' + (route || 'home') + '.png'), fullPage: true })
    }
  }
  expect(failures).toEqual([])
})

test('day controls save after acknowledgement and resume in-tab offline changes', async ({ page, context }) => {
  await page.goto('/#/day')
  await expect(page.getByRole('heading', { level: 1, name: 'ورد اليوم' })).toBeVisible()
  const prayer = page.getByRole('checkbox', { name: 'صلاة الفجر', exact: true })
  await expect(prayer).toHaveAttribute('aria-checked', 'true')
  await prayer.click()
  await expect(prayer).toHaveAttribute('aria-checked', 'false')
  await expect(page.getByRole('status')).toHaveText('تم الحفظ')
  await context.setOffline(true)
  await prayer.click()
  await expect(page.getByRole('status')).toHaveText('في انتظار الاتصال')
  await context.setOffline(false)
  await expect(page.getByRole('status')).toHaveText('تم الحفظ')
  const count = page.getByRole('spinbutton', { name: 'ورد القراءة اليومي' })
  await count.fill('12')
  await count.blur()
  await expect(page.getByRole('status')).toHaveText('تم الحفظ')
  await page.getByRole('textbox', { name: 'تأمّل اليوم' }).fill('خطوة جميلة اليوم')
  await expect(page.getByRole('status')).toHaveText('تم الحفظ')
  await page.reload()
  await expect(count).toHaveValue('12')
  await expect(page.getByRole('textbox', { name: 'تأمّل اليوم' })).toHaveValue('خطوة جميلة اليوم')
})

test('admin can create a challenge, configure an activity and generate a scoped invitation', async ({ page }) => {
  await page.goto('/#/admin')
  await page.getByLabel('اسم التحدي').fill('رحلة تجريبية جديدة')
  await page.getByLabel('إضافة الأنشطة الافتراضية').uncheck()
  await page.getByRole('button', { name: 'حفظ التحدي' }).click()
  await expect(page.getByText('رحلة تجريبية جديدة', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'الأنشطة', exact: true }).click()
  await page.getByRole('combobox', { name: 'التحدي', exact: true }).selectOption({ label: 'رحلة تجريبية جديدة' })
  await page.getByLabel('العنوان', { exact: true }).fill('قراءة إضافية')
  await page.getByLabel('الفئة', { exact: true }).fill('القرآن الكريم')
  await page.getByRole('combobox', { name: 'النوع', exact: true }).selectOption('pages')
  await page.getByLabel('الهدف', { exact: true }).fill('5')
  const unit = page.getByRole('textbox', { name: 'الوحدة', exact: true })
  await unit.fill('صفحات')
  await unit.blur()
  const saveActivity = page.getByRole('button', { name: 'حفظ النشاط' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  await saveActivity.click()
  await expect(page.getByText('قراءة إضافية', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'الدعوات', exact: true }).click()
  await page.getByRole('button', { name: 'أنشئ رمز دعوة' }).click()
  await expect(page.getByLabel('انسخ الرمز الآن')).not.toHaveValue('')
})
