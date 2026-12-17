import { expect, test } from '@playwright/test'

// Only the network is stubbed. Exercise the production adapter, return handling,
// workspace gating and tab-scoped drafts without ever contacting Google.
test('invited login, expired session, private draft recovery and logout', async ({ context, page }) => {
  const origin = 'http://localhost:4174'
  const endpoint = 'https://script.google.com/macros/s/ZadTest/exec'
  const date = '2026-12-14'
  const user = { id: 'tester', displayName: 'ياسر', role: 'participant', active: true, shareProgress: false }
  const challenge = { id: 'one', name: 'رحلتي', startDate: date, duration: 1, status: 'active', timezone: 'Africa/Cairo' }
  const clock = { serverTime: date + 'T12:00:00Z', closesAt: date + 'T22:00:00Z', date }
  const invites: string[] = []
  const requests: string[] = []
  let logins = 0
  await context.route('https://accounts.google.com/**', route => route.fulfill({
    status: 302, headers: { location: origin + '/?state=sample&code=temporary' },
  }))
  await context.route(endpoint, async route => {
    const { operation, payload } = route.request().postDataJSON()
    let data: unknown
    let errorCode: string | undefined
    switch (operation) {
      case 'registration.status': data = false; break
      case 'login.begin':
        invites.push(payload.invite)
        data = { url: 'https://accounts.google.com/o/oauth2/v2/auth' }
        break
      case 'login.exchange': data = { ticket: 'test' }; break
      case 'login.finish': data = { token: 'sample' + ++logins }; break
      case 'workspace':
        data = { user, challenge, challenges: [challenge], templates: [], participants: [], clock, days: [{ date, progress: [] }] }
        break
      case 'reflection.upsert':
        requests.push(payload.requestId)
        if (logins === 1) errorCode = 'AUTH'
        else data = { text: payload.text, version: 1 }
        break
      case 'logout': data = {}; break
      default: errorCode = 'NOT_FOUND'
    }
    await route.fulfill({ json: { success: !errorCode, errorCode, data }, headers: { 'Access-Control-Allow-Origin': origin } })
  })
  await page.goto(origin)
  await page.getByLabel(/رمز الدعوة/).fill('sample-invite')
  await page.getByRole('button', { name: /متابعة باستخدام Google/ }).click()
  await expect(page.locator('h1')).toContainText('ياسر')
  expect(invites).toEqual(['sample-invite'])
  expect(page.url()).not.toContain('temporary')
  await page.goto(origin + '/#/admin')
  await expect(page.getByRole('alert')).toContainText('للمشرفين فقط')
  await expect(page.getByRole('button', { name: 'حفظ التحدي' })).toHaveCount(0)
  await page.goto(origin + '/#/day')
  const field = page.getByRole('textbox', { name: 'تأمّل اليوم' })
  await field.fill('ملاحظة خاصة')
  await expect(page.getByRole('alert')).toContainText('انتهت جلسة')
  await expect(field).toHaveCount(0)
  expect(await page.evaluate(() => JSON.stringify([sessionStorage, localStorage]))).not.toContain('ملاحظة خاصة')
  await page.getByRole('button', { name: /متابعة باستخدام Google/ }).click()
  await expect(page.getByRole('status')).toHaveText('تم الحفظ', { timeout: 9000 })
  await expect(field).toHaveValue('ملاحظة خاصة')
  expect(requests).toHaveLength(2)
  expect(requests[1]).toBe(requests[0])
  await page.goto(origin + '/#/settings')
  await page.getByRole('button', { name: 'تسجيل الخروج' }).click()
  await expect(page.getByLabel(/رمز الدعوة/)).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.getItem('zad-session'))).toBeNull()
})
