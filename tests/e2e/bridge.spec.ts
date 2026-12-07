import { expect, test } from '@playwright/test'

test('Google callback parameters are removed before the router starts', async ({ page }) => {
  await page.goto('/?code=test-code&state=test-state&scope=openid&authuser=1&keep=1')
  await expect(page.getByRole('heading', { name: /السلام عليكم/ })).toBeVisible()
  expect(new URL(page.url()).search).toBe('?keep=1')
  await page.goto('/#/statistics')
  await expect(page.getByRole('heading', { name: 'إحصائياتي' })).toBeVisible()
  expect(page.url()).not.toContain('test-code')
})

test('the Apps Script bridge sends nested reactive form values as plain data', async ({ page }) => {
  const endpoint = 'https://script.google.com/macros/s/ZadTest/exec'
  await page.route(url => url.origin + url.pathname === endpoint, route => route.fulfill({
    contentType: 'text/html',
    body: `<script>
      const params = new URLSearchParams(location.search)
      const origin = params.get('origin')
      const nonce = params.get('bridge')
      addEventListener('message', event => {
        const request = event.data
        if (event.source !== top || event.origin !== origin || request.nonce !== nonce) return
        top.postMessage({
          id: request.id,
          nonce,
          envelope: { success: true, data: request.payload }
        }, origin)
      })
      top.postMessage({ zad: 'ready', nonce }, origin)
    </script>`,
  }))
  await page.goto('/')
  const saved = await page.evaluate(async url => {
    const modulePath = '/src/services/api/bridge.ts'
    const { Bridge } = await import(modulePath) as typeof import('../../src/services/api/bridge')
    const challenge = new Proxy({ name: 'رحلة الالتزام', duration: 30, timezone: 'Africa/Cairo' }, {})
    return new Bridge(url).call('admin.mutate', { kind: 'challenge', challenge, seedDefaults: true }, null)
  }, endpoint)
  expect(saved).toEqual({
    kind: 'challenge',
    challenge: { name: 'رحلة الالتزام', duration: 30, timezone: 'Africa/Cairo' },
    seedDefaults: true,
  })
})
