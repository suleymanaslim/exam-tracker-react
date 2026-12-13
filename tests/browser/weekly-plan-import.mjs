import assert from 'node:assert/strict'
import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { chromium } from 'playwright'

// Production build with fixture credentials only; never touches a real account.
const root = resolve('dist'), mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.png': 'image/png' }
const server = http.createServer(async (req, res) => {
  let file = join(root, new URL(req.url, 'http://localhost').pathname)
  try { if (!(await stat(file)).isFile()) file = join(root, 'index.html') } catch { file = join(root, 'index.html') }
  res.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream'); res.end(await readFile(file))
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${server.address().port}`
const uid = '11111111-1111-4111-8111-111111111111', adminId = '99999999-9999-4999-8999-999999999999'
const account = (id, name) => ({ id, aud: 'authenticated', role: 'authenticated', email: `${name}@example.com`, created_at: '2026-01-01T00:00:00Z', app_metadata: { provider: 'email' }, user_metadata: { display_name: name } })
const shots = process.env.WEEKLY_SCREENSHOTS
const context = {
  user_id: uid, week_start: '2026-12-07',
  study: { window_days: 28, days_studied: 12, total_minutes: 2880, avg_minutes_per_studied_day: 240, per_day: [] },
  subjects: [
    { id: 's1', name: 'Tarih', exam: 'MEB-AGS', exam_date: '2027-07-12', minutes_28d: 900, last_studied: '2026-12-05' },
    { id: 's2', name: 'Mevzuat Bilgisi', exam: 'MEB-AGS', exam_date: '2027-07-12', minutes_28d: 400, last_studied: '2026-11-10' },
  ],
  video_resources: [
    { id: 'r1', subject_id: 's1', name: 'MEB AGS Tarih Video Ders Notları', total_videos: 60, watched: 20, remaining: 40, scheduled_ahead: 0, backlog: 2, avg_minutes: 30 },
    { id: 'r2', subject_id: 's2', name: 'Mevzuat Video', total_videos: 30, watched: 25, remaining: 5, scheduled_ahead: 0, backlog: 0, avg_minutes: 25 },
  ],
  question_sources: [
    { id: 'q1', subject_id: 's1', name: 'Tarih Soru Bankası', type: 'soru_bankasi', total_questions: 1000, already_solved: 0, solved: 940, remaining: 60, status: 'active', order: 1 },
    { id: 'q2', subject_id: 's1', name: 'Tarih Test Kitabı 2', type: 'soru_bankasi', total_questions: 800, already_solved: 0, solved: 0, remaining: 800, status: 'active', order: 2 },
  ],
  last_week: { videos: [{ subject_id: 's1', planned: 12, watched: 7 }], questions: [{ subject_id: 's1', target: 200, solved: 150 }] },
  this_week: { videos: [], questions: [] },
  question_pace: { minutes: 300, questions: 200 },
  last_import: null,
}
const rpcCalls = [], errors = []
const deadline = setTimeout(() => { console.error('Weekly import browser test timed out'); process.exit(1) }, 90000); deadline.unref()
let browser
try {
  browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox'] } : {}) })
  const open = async (who, viewport = { width: 1360, height: 900 }) => {
    const ctx = await browser.newContext({ viewport, timezoneId: 'Europe/Istanbul', deviceScaleFactor: shots ? 2 : 1 })
    await ctx.clock.install({ time: new Date('2026-12-03T20:00:00+03:00') })
    const session = { access_token: 'fixture', refresh_token: 'refresh', expires_at: Math.floor(new Date('2026-12-05').getTime() / 1000), token_type: 'bearer', user: who }
    await ctx.addInitScript(session => { if (!localStorage.getItem('sb-exam-test-auth-token')) localStorage.setItem('sb-exam-test-auth-token', JSON.stringify(session)) }, session)
    await ctx.route('https://exam-test.supabase.co/**', async route => {
      const request = route.request(), url = new URL(request.url()), name = url.pathname.split('/').at(-1)
      const isAdmin = who.id === adminId
      let data = []
      if (name === 'profiles') data = url.searchParams.get('id') ? { id: who.id, role: isAdmin ? 'admin' : 'user', display_name: who.user_metadata.display_name, email: who.email } : [{ id: adminId, role: 'admin', display_name: 'Admin', email: 'admin@example.com' }, { id: uid, role: 'user', display_name: 'Ayşe', email: 'ayse@example.com' }]
      else if (url.pathname.includes('/rpc/')) {
        const body = request.postDataJSON()
        rpcCalls.push({ name, body })
        if (name === 'weekly_planner_context') data = { ...context, week_start: body.p_week_start }
        else if (name === 'import_weekly_plan') {
          const p = body.p_payload
          data = {
            week_start: p.week_start, mode: body.p_mode, origin: body.p_origin, dry_run: body.p_dry_run, ok: true, errors: [], warnings: [],
            resources: [], videos: (p.videos || []).map((v, index) => ({ ...v, index, resource_id: 'r' })),
            questions: (p.questions || []).map((q, index) => ({ period: 'day', ...q, index, resource_id: null })),
            totals: { videos: (p.videos || []).reduce((s, v) => s + v.count, 0), questions: (p.questions || []).reduce((s, q) => s + q.target, 0) },
            ...(body.p_dry_run ? {} : { applied: { removed_videos: 0, archived_questions: 0, created_resources: 0, updated_resources: 0 }, import_id: 'i1' }),
          }
        } else data = {}
      } else if (name === 'weekly_planner_settings') data = request.method() === 'GET' ? null : []
      else if (name === 'weekly_plan_imports') data = []
      else if (name === 'user') data = who
      const single = (request.headers().accept || '').includes('vnd.pgrst.object')
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(single && Array.isArray(data) ? (data[0] ?? null) : data) })
    })
    const page = await ctx.newPage()
    page.on('pageerror', error => errors.push(error.message))
    return page
  }

  // Admin olmayan hesap sayfayı göremez ve menüde bağlantı yoktur.
  const user = await open(account(uid, 'Ayşe'))
  await user.goto(`${origin}/weekly-import`)
  await user.waitForURL(url => url.pathname === '/', { timeout: 15000 })
  assert.equal(await user.getByRole('link', { name: 'Haftalık Plan Yükle' }).count(), 0)
  console.log('PASS non-admin is redirected and sees no menu entry')

  const page = await open(account(adminId, 'Admin'))
  await page.goto(`${origin}/weekly-import?user=${uid}`)
  await page.getByRole('heading', { name: 'Haftalık Plan Yükle' }).waitFor()
  await page.getByText('Hangi dersten ne kaldı').waitFor()
  assert.equal(rpcCalls.find(c => c.name === 'weekly_planner_context').body.p_week_start, '2026-12-07', 'Perşembe akşamı sonraki hafta seçilir')
  assert.ok(await page.getByText(/geçen hafta 7\/12 video/).isVisible())
  await page.getByRole('button', { name: /i\+2/ }).click()
  await page.getByRole('button', { name: 'Öneriyi oluştur' }).click()
  const json = JSON.parse(await page.locator('#wpi-json').inputValue())
  assert.equal(json.level, 'i+2')
  assert.equal(json.daily_minutes, 285)
  assert.ok(json.questions.some(q => q.source === 'Tarih Test Kitabı 2'), 'biten kitaptan sıradakine geçer')
  await page.getByText(/sonra "Tarih Test Kitabı 2" kaynağına geçiliyor/).waitFor()
  if (shots) await page.screenshot({ path: `${shots}/weekly-import-suggest.png`, fullPage: true })

  await page.getByRole('button', { name: 'Kontrol et' }).click()
  await page.getByRole('heading', { name: 'JSON’dan alınanlar' }).waitFor()
  assert.equal(rpcCalls.filter(c => c.name === 'import_weekly_plan').at(-1).body.p_dry_run, true)
  // +/− in the preview changes amounts without closing it; the save uses the adjusted values.
  const firstVideo = json.videos[0], firstQuestion = json.questions.find(q => (q.period || 'day') === 'day')
  const videoGroup = page.getByRole('group', { name: new RegExp(`${firstVideo.subject} video$`) }).first()
  await videoGroup.getByRole('button', { name: /artır$/ }).click()
  await videoGroup.getByText(`${firstVideo.count + 1} video`, { exact: true }).waitFor()
  const questionGroup = page.getByRole('group', { name: new RegExp(`${firstQuestion.subject} soru$`) }).first()
  const before = Number((await questionGroup.locator('output').innerText()).split(' ')[0])
  await questionGroup.getByRole('button', { name: /azalt$/ }).click()
  await questionGroup.getByText(`${Math.max(1, Math.ceil(before / 5) * 5 - 5)} soru`, { exact: true }).waitFor()
  await page.getByText('Planı değiştirdin; kaydet bu hâliyle yapılır ve JSON da güncellendi.').waitFor()
  assert.ok(await page.getByRole('heading', { name: 'JSON’dan alınanlar' }).isVisible(), 'preview stays open after +/−')
  const adjustedJson = JSON.parse(await page.locator('#wpi-json').inputValue())
  assert.equal(adjustedJson.videos[0].count, firstVideo.count + 1)
  await page.waitForTimeout(700) // quiet dry run refreshes warnings for the new amounts
  assert.equal(rpcCalls.filter(c => c.name === 'import_weekly_plan').at(-1).body.p_dry_run, true)
  // A row can be removed (a target no longer has to stay at 1) and a new weekly target added before saving.
  const questionCount = adjustedJson.questions.length
  await page.getByRole('button', { name: /soru hedefini kaldır$/ }).first().click()
  await page.waitForFunction(count => JSON.parse(document.querySelector('#wpi-json').value).questions.length === count, questionCount - 1)
  await page.getByRole('button', { name: 'Haftalık hedef ekle' }).click()
  await page.locator('#wpi-add-amount').fill('30')
  await page.locator('#wpi-add-topic').fill('Paragraf')
  await page.locator('.swal2-confirm').click()
  await page.waitForFunction(count => JSON.parse(document.querySelector('#wpi-json').value).questions.length === count, questionCount)
  const editedJson = JSON.parse(await page.locator('#wpi-json').inputValue())
  assert.deepEqual({ ...editedJson.questions.at(-1), subject: undefined, exam: undefined }, { date: '2026-12-07', period: 'week', target: 30, topic: 'Paragraf', subject: undefined, exam: undefined })
  await page.locator('.wpi-day.is-week li').filter({ hasText: 'Paragraf' }).waitFor()
  assert.equal(await page.locator('.wpi-day').count(), 8, 'all seven days plus the weekly targets can take new rows')
  console.log('PASS preview rows can be removed and a weekly target added')
  await page.getByRole('button', { name: 'Mevcut planın yanına ekle' }).click()
  await page.getByText(/Kaydedildi:/).waitFor()
  const applied = rpcCalls.filter(c => c.name === 'import_weekly_plan').at(-1).body
  assert.deepEqual([applied.p_dry_run, applied.p_mode, applied.p_origin, applied.p_user_id], [false, 'add', 'suggested', uid])
  assert.equal(applied.p_payload.videos[0].count, firstVideo.count + 1, 'saved with the adjusted video count')
  assert.deepEqual(applied.p_payload.questions, editedJson.questions, 'saved with the edited question rows')
  await page.getByRole('button', { name: 'Soru planında gör →' }).waitFor()
  console.log('PASS preview +/− adjusts counts and the save uses them')
  console.log('PASS admin suggests, previews and applies an i+2 week')

  await page.getByRole('tab', { name: 'Prompt' }).click()
  await page.getByText(/Doldurulmuş prompt/).click()
  const filled = await page.locator('.wpi-details pre').innerText()
  assert.match(filled, /"remaining": 60/)
  assert.doesNotMatch(filled, /\{\{[A-Z_]+\}\}/)
  await page.getByRole('tab', { name: 'JSON yapıştır' }).click()
  await page.getByRole('button', { name: 'Örnek JSON' }).click()
  await page.getByText(/JSON 2026-12-07 haftası için|Kontrol et/).first().waitFor()
  if (shots) {
    await page.getByRole('button', { name: 'Kontrol et' }).click()
    await page.getByRole('heading', { name: 'JSON’dan alınanlar' }).waitFor()
    await page.screenshot({ path: `${shots}/weekly-import-preview.png`, fullPage: true })
    await page.locator('.wpi-days').screenshot({ path: `${shots}/weekly-import-days.png` })
  }
  console.log('PASS stored prompt is filled with context and example JSON loads')

  const mobile = await open(account(adminId, 'Admin'), { width: 390, height: 844 })
  await mobile.goto(`${origin}/weekly-import?user=${uid}`)
  await mobile.getByText('Hangi dersten ne kaldı').waitFor()
  const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  assert.ok(overflow <= 1, `mobile horizontal overflow ${overflow}px`)
  if (shots) await mobile.screenshot({ path: `${shots}/weekly-import-mobile.png`, fullPage: true })
  console.log('PASS mobile layout has no horizontal overflow')
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  server.close()
}
