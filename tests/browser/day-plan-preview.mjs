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
const shots = process.env.DAY_PREVIEW_SCREENSHOTS
const errors = [], seen = []
const deadline = setTimeout(() => { console.error('Day preview browser test timed out'); process.exit(1) }, 90000); deadline.unref()
let browser
try {
  browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox'] } : {}) })
  const who = account(uid, 'Ayşe')
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, timezoneId: 'Europe/Istanbul', deviceScaleFactor: shots ? 2 : 1 })
  await ctx.clock.install({ time: new Date('2026-12-06T22:00:00+03:00') })
  const session = { access_token: 'fixture', refresh_token: 'refresh', expires_at: Math.floor(new Date('2026-12-08').getTime() / 1000), token_type: 'bearer', user: who }
  await ctx.addInitScript(session => { if (!localStorage.getItem('sb-exam-test-auth-token')) localStorage.setItem('sb-exam-test-auth-token', JSON.stringify(session)) }, session)
  await ctx.route('https://exam-test.supabase.co/**', async route => {
    const request = route.request(), url = new URL(request.url()), name = url.pathname.split('/').at(-1)
    let data = []
    if (name === 'profiles') data = { id: uid, role: 'user', display_name: 'Ayşe', email: 'ayse@example.com' }
    else if (name === 'user') data = who
    else if (name === 'subjects') data = [{ id: 's1', exam_id: 'e1', name: 'Tarih', user_id: uid }, { id: 's2', exam_id: 'e1', name: 'Sayısal Yetenek', user_id: uid }]
    else if (name === 'exams') data = [{ id: 'e1', name: 'AGS', color: '#4269a8', user_id: uid }]
    else if (name === 'video_plan_items') {
      seen.push(url.searchParams.get('date'))
      const date = (url.searchParams.get('date') || '').replace('eq.', '')
      data = date === '2026-12-06' ? [{ id: 'today', user_id: uid, resource_id: 'r1', date, video_count: 1, watched_count: 0, is_completed: false, resources: { name: 'Bugünkü Video', subject_id: 's1', avg_video_duration: 30, subjects: { name: 'Tarih' } } }]
        : date === '2026-12-07' ? [{ id: 'mon', video_count: 4, sort_order: 1, resources: { name: 'Temel Matematik · Yedi Adımda', avg_video_duration: 10, subjects: { name: 'Sayısal Yetenek' } } }]
        : []
    } else if (name === 'question_plans' && url.searchParams.get('or')) {
      data = url.searchParams.get('or').includes('period.eq.day,date.eq.2026-12-07') ? [{ id: 'q1', period: 'day', note: 'Video soruları · Temel 5/6', target_questions: 40, date: '2026-12-07', subjects: { name: 'Sayısal Yetenek' }, resources: null }] : []
    } else if (['adhd_mode_settings', 'pomodoro_settings'].includes(name)) data = null
    const single = (request.headers().accept || '').includes('vnd.pgrst.object')
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(single && Array.isArray(data) ? (data[0] ?? null) : data) })
  })
  const page = await ctx.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`${origin}/study`)
  const sidebar = page.locator('aside.study-task-sidebar')
  await sidebar.getByRole('heading', { name: 'Bugünün planı' }).waitFor({ timeout: 20000 })
  assert.equal(await sidebar.getByRole('button', { name: 'Önceki gün' }).isDisabled(), true)
  await sidebar.getByRole('button', { name: 'Sonraki gün' }).click()
  await sidebar.getByRole('heading', { name: 'Yarının planı' }).waitFor()
  await sidebar.getByText('Temel Matematik · Yedi Adımda · 4 video · 40 dk').waitFor()
  await sidebar.getByText('Video soruları · Temel 5/6 · 40 soru').waitFor()
  assert.equal(await sidebar.getByText('Bugünkü Video').count(), 0)
  assert.equal(await sidebar.getByText(/Planlanan/).count(), 0, 'üstte toplam süre yazmaz')
  await sidebar.getByRole('button', { name: /Temel Matematik/ }).click()
  await page.getByRole('heading', { name: 'Yalnızca bugünün dersleri çalışılabilir' }).waitFor()
  await page.getByRole('button', { name: 'Tamam' }).click()
  await sidebar.getByRole('heading', { name: 'Yarının planı' }).waitFor()
  if (shots) await page.screenshot({ path: `${shots}/day-preview-tomorrow.png` })
  await sidebar.getByRole('button', { name: 'Sonraki gün' }).click()
  await sidebar.getByRole('heading', { name: /8 Aralık Salı planı/ }).waitFor()

  await sidebar.getByText('Bu gün için planlanmış görev yok.').waitFor()
  await sidebar.getByRole('button', { name: 'Bugüne dön' }).click()
  await sidebar.getByRole('heading', { name: 'Bugünün planı' }).waitFor()
  console.log('PASS study sidebar previews tomorrow and later days, then returns to today')
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  server.close()
}
