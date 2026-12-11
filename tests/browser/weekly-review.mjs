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

const tables = {
  exams: [{ id: 'e1', name: 'AGS' }],
  subjects: [{ id: 'eb', name: 'Eğitim Bilimleri ve Türk Milli Eğitim Sistemi', exam_id: 'e1' }, { id: 'tr', name: 'Tarih', exam_id: 'e1' }, { id: 'sy', name: 'Sayısal Yetenek', exam_id: 'e1' }],
  resources: [
    { id: 'ebv', subject_id: 'eb', name: 'Eğitim Bilimleri Video Ders Notları', avg_video_duration: 40 },
    { id: 'ebq', subject_id: 'eb', name: 'Mevlüt Gündüz Soru', avg_video_duration: 40 },
    { id: 'trv', subject_id: 'tr', name: 'MEB AGS Tarih Video Ders Notları', avg_video_duration: 60 },
    { id: 'syv', subject_id: 'sy', name: 'Yediiklim Temel Matematik', avg_video_duration: 15 },
  ],
  study_sessions: [
    { id: 's1', subject_id: 'eb', resource_id: 'ebv', started_at: '2026-12-07T09:00:00+03:00', duration_minutes: 95 },
    { id: 's2', subject_id: 'sy', resource_id: 'syv', started_at: '2026-12-07T14:00:00+03:00', duration_minutes: 50 },
    { id: 's3', subject_id: 'tr', resource_id: 'trv', started_at: '2026-12-08T20:30:00+03:00', duration_minutes: 70 },
    { id: 's4', subject_id: 'eb', resource_id: 'ebq', started_at: '2026-12-08T10:00:00+03:00', duration_minutes: 60 },
    { id: 's5', subject_id: 'sy', resource_id: 'syv', started_at: '2026-12-10T10:00:00+03:00', duration_minutes: 45 },
  ],
  video_plan_items: [
    { id: 'v1', resource_id: 'ebv', date: '2026-12-07', video_count: 3, watched_count: 3, is_completed: true },
    { id: 'v2', resource_id: 'syv', date: '2026-12-07', video_count: 3, watched_count: 3, is_completed: true },
    { id: 'v3', resource_id: 'trv', date: '2026-12-08', video_count: 1, watched_count: 1, is_completed: true },
    { id: 'v4', resource_id: 'ebq', date: '2026-12-08', video_count: 2, watched_count: 1 },
    { id: 'v5', resource_id: 'ebv', date: '2026-12-09', video_count: 3, watched_count: 0 },
    { id: 'v6', resource_id: 'syv', date: '2026-12-10', video_count: 3, watched_count: 2 },
    { id: 'v7', resource_id: 'ebv', date: '2026-12-11', video_count: 3, watched_count: 0 },
  ],
  question_plans: [
    { id: 'q1', subject_id: 'eb', resource_id: 'ebq', date: '2026-12-08', period: 'day', target_questions: 40, note: 'Gelişim' },
    { id: 'q2', subject_id: 'tr', resource_id: null, date: '2026-12-09', period: 'day', target_questions: 30, note: null },
    { id: 'qw', subject_id: 'sy', resource_id: null, date: '2026-12-07', period: 'week', target_questions: 100, note: 'Problemler' },
  ],
  question_session_results: [
    { id: 'r1', question_plan_id: 'q1', solved_questions: 40, correct_questions: 31, wrong_questions: 9, created_at: '2026-12-08T21:00:00+03:00' },
    { id: 'r2', question_plan_id: 'q2', solved_questions: 10, created_at: '2026-12-10T11:00:00+03:00' },
    { id: 'r3', question_plan_id: 'qw', solved_questions: 35, created_at: '2026-12-10T12:00:00+03:00' },
  ],
  weekly_plans: [], plan_items: [],
  weekly_review_notes: [{ day: '2026-12-09', note: 'Hastaydı, dinlendi.', updated_at: '2026-12-09T20:00:00Z' }],
}
const context = {
  user_id: uid, week_start: '2026-12-14',
  study: { window_days: 28, days_studied: 12, total_minutes: 1900, avg_minutes_per_studied_day: 160, per_day: [] },
  subjects: [{ id: 'eb', name: 'Eğitim Bilimleri ve Türk Milli Eğitim Sistemi', exam: 'MEB-AGS', exam_date: null, minutes_28d: 900, last_studied: '2026-12-08' }],
  video_resources: [{ id: 'ebv', subject_id: 'eb', name: 'Eğitim Bilimleri Video Ders Notları', total_videos: 128, watched: 39, remaining: 89, scheduled_ahead: 0, backlog: 3, avg_minutes: 40 }],
  question_sources: [], last_week: { videos: [], questions: [] }, this_week: { videos: [], questions: [] }, question_pace: null, last_import: null,
}
const writes = [], errors = []
const deadline = setTimeout(() => { console.error('Weekly review browser test timed out'); process.exit(1) }, 90000); deadline.unref()
let browser
try {
  browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox'] } : {}) })
  const open = async (who, viewport = { width: 1360, height: 900 }) => {
    const ctx = await browser.newContext({ viewport, timezoneId: 'Europe/Istanbul', deviceScaleFactor: shots ? 2 : 1 })
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'])
    await ctx.clock.install({ time: new Date('2026-12-10T15:00:00+03:00') })
    const session = { access_token: 'fixture', refresh_token: 'refresh', expires_at: Math.floor(new Date('2026-12-12').getTime() / 1000), token_type: 'bearer', user: who }
    await ctx.addInitScript(session => { if (!localStorage.getItem('sb-exam-test-auth-token')) localStorage.setItem('sb-exam-test-auth-token', JSON.stringify(session)) }, session)
    await ctx.route('https://exam-test.supabase.co/**', async route => {
      const request = route.request(), url = new URL(request.url()), name = url.pathname.split('/').at(-1)
      const isAdmin = who.id === adminId
      let data = []
      if (name === 'profiles') data = url.searchParams.get('id') ? { id: who.id, role: isAdmin ? 'admin' : 'user', display_name: who.user_metadata.display_name, email: who.email } : [{ id: adminId, role: 'admin', display_name: 'Admin', email: 'admin@example.com' }, { id: uid, role: 'user', display_name: 'Ayşe', email: 'ayse@example.com' }]
      else if (url.pathname.includes('/rpc/')) data = name === 'weekly_planner_context' ? context : {}
      else if (name === 'weekly_review_notes' && request.method() !== 'GET') { writes.push({ method: request.method(), body: request.postDataJSON?.() ?? null, query: url.search }); data = [] }
      else if (tables[name]) {
        const ids = url.searchParams.get('id')
        data = ids?.startsWith('in.') ? tables[name].filter(row => ids.slice(4, -1).split(',').includes(row.id)) : tables[name]
      } else if (name === 'user') data = who
      else if (name === 'pomodoro_settings' || name === 'weekly_planner_settings') data = null
      const single = (request.headers().accept || '').includes('vnd.pgrst.object')
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(single && Array.isArray(data) ? (data[0] ?? null) : data) })
    })
    const page = await ctx.newPage()
    page.on('pageerror', error => errors.push(error.message))
    return page
  }

  const user = await open(account(uid, 'Ayşe'))
  await user.goto(`${origin}/weekly-review`)
  await user.waitForURL(url => url.pathname === '/', { timeout: 15000 })
  assert.equal(await user.getByRole('link', { name: 'Haftalık Değerlendirme' }).count(), 0)
  assert.equal(await user.getByText('DEHB').count(), 0)
  console.log('PASS non-admin is redirected and sees no review or DEHB entry')

  const page = await open(account(adminId, 'Admin'))
  await page.goto(`${origin}/weekly-review?user=${uid}&week=2026-12-07`)
  await page.getByRole('heading', { name: 'Haftalık Değerlendirme' }).waitFor()
  await page.getByRole('heading', { name: 'Sistem önerileri' }).waitFor()
  const wed = page.getByRole('region', { name: 'Çarşamba 2026-12-09' })
  assert.match(await wed.textContent(), /Çalışılmadı/)
  assert.equal(await wed.locator('textarea').inputValue(), 'Hastaydı, dinlendi.')
  assert.match(await page.getByRole('region', { name: 'Salı 2026-12-08' }).textContent(), /Mevlüt Gündüz Soru/)
  assert.match(await page.getByRole('region', { name: 'Perşembe 2026-12-10' }).textContent(), /Bugün/)
  assert.match(await page.getByText(/^Devreden:/).innerText(), /4 video \+ 20 soru/)
  console.log('PASS days, notes, statuses and carryover render')

  const tue = page.getByRole('region', { name: 'Salı 2026-12-08' }).locator('textarea')
  await tue.fill('Akşam geç saatte çalıştı.')
  await page.getByText('Kaydedildi').waitFor({ timeout: 5000 })
  const saved = writes.find(w => w.method === 'POST')
  assert.equal(saved.body.day ?? saved.body[0]?.day, '2026-12-08')
  console.log('PASS day note autosaves')

  await page.getByRole('button', { name: 'Prompt + JSON’u kopyala' }).click()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  assert.match(copied, /"koc_yorumu": "Akşam geç saatte çalıştı\."/)
  assert.match(copied, /"week_start": "2026-12-14"/)
  assert.doesNotMatch(copied, /\{\{[A-Z_]+\}\}/)
  if (shots) await page.screenshot({ path: `${shots}/weekly-review.png`, fullPage: true })

  const answer = 'Değerlendirme tamam.\n```json\n{"format":"examtracker.weekly-plan","version":1,"week_start":"2026-12-14","videos":[{"date":"2026-12-14","subject":"Tarih","resource":"MEB AGS Tarih Video Ders Notları","count":1}]}\n```'
  await page.getByLabel('Claude’un yanıtı').fill(answer)
  await page.getByText(/Plan bulundu: 2026-12-14 haftası/).waitFor()
  await page.getByRole('button', { name: 'Haftalık Plan Yükle’de kontrol et' }).click()
  await page.getByRole('heading', { name: 'Haftalık Plan Yükle' }).waitFor()
  assert.equal(JSON.parse(await page.locator('#wpi-json').inputValue()).week_start, '2026-12-14')
  assert.match(await page.locator('.plan-week-picker strong').innerText(), /14 Aralık/)
  console.log('PASS Claude plan is handed to the import page')

  const mobile = await open(account(adminId, 'Admin'), { width: 390, height: 844 })
  await mobile.goto(`${origin}/weekly-review?user=${uid}&week=2026-12-07`)
  await mobile.getByRole('heading', { name: 'Sistem önerileri' }).waitFor()
  const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  assert.ok(overflow <= 1, `mobile horizontal overflow ${overflow}px`)
  if (shots) await mobile.screenshot({ path: `${shots}/weekly-review-mobile.png`, fullPage: true })
  console.log('PASS mobile layout has no horizontal overflow')
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  server.close()
}
