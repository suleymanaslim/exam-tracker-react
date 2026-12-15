import assert from 'node:assert/strict'
import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { chromium } from 'playwright'

const root = resolve('dist')
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff' }
const server = http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  let file = join(root, path)
  try { if (!(await stat(file)).isFile()) file = join(root, 'index.html') } catch { file = join(root, 'index.html') }
  res.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream')
  res.end(await readFile(file))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${server.address().port}`
const launch = () => chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--disable-gpu', '--disable-software-rasterizer', '--no-zygote', '--single-process'] } : {}) })
const uid = '11111111-1111-4111-8111-111111111111', sid = '22222222-2222-4222-8222-222222222222', rid = '33333333-3333-4333-8333-333333333333'
const user = { id: uid, aud: 'authenticated', role: 'authenticated', email: 'fixture@example.com', created_at: '2026-01-01T00:00:00Z', app_metadata: { provider: 'email' }, user_metadata: { display_name: 'Test' } }
const plan = { id: 'p1', user_id: uid, subject_id: sid, resource_id: rid, video_plan_item_id: null, date: '2026-10-22', target_questions: 60, period: 'day', kind: 'extra', created_at: '2026-10-22T09:00:00Z', archived_at: null, subjects: { name: 'İngilizce', exam_id: 'e' }, resources: { name: 'Dil dersleri' } }
const logs = Array.from({ length: 6 }, (_, i) => ({ id: `q${i}`, question_plan_id: 'p1', session_id: i === 5 ? 's1' : null, user_id: uid, created_at: `2026-10-22T09:0${i}:00Z`, solved_questions: i === 5 ? 12 : 10, correct_questions: 8, wrong_questions: 2, note: `Konu ${i + 1}` }))
const sessions = [{ id: 's1', subject_id: sid, resource_id: rid, session_type: 'manual', duration_minutes: 25, started_at: '2026-10-22T08:30:00Z', ended_at: '2026-10-22T08:55:00Z', note: null, is_edited: false }]
let videos = [
  { id: 'single', user_id: uid, resource_id: rid, date: '2026-10-22', video_count: 1, watched_count: 0, is_completed: false, sort_order: 1, watch_parts_total: 1, watch_parts_done: 0, completion_week: null },
  { id: 'multi', user_id: uid, resource_id: rid, date: '2026-10-22', video_count: 3, watched_count: 0, is_completed: false, sort_order: 2, watch_parts_total: 1, watch_parts_done: 0, completion_week: null },
]
let failMove = true, moveRequests = 0
let failSave = true, deleteRequests = 0, upsertRequests = 0, visualMode = false
const visualResources = [
  ['education', 'Eğitim Bilimleri ve Türk Milli Eğitim Sistemi', 'Eğitim Bilimleri ve Türk Milli Eğitim Sistemi Video Ders Notları', 40],
  ['history', 'Tarih', 'Tarih Video Ders Notları', 180],
  ['geography', 'Türkiye Coğrafyası', 'Türkiye Coğrafyası Video Ders Notları', 45],
  ['verbal', 'Sözel Yetenek', 'Sözel Yetenek Video Ders Notları', 20],
  ['math', 'Sayısal Yetenek', 'Yediiklim Temel Matematik', 15],
].map(([id, subject, name, duration]) => ({ id, subject_id: id, user_id: uid, subject_name: subject, name, resource_type: 'video_ders', total_videos: 60, avg_video_duration: duration }))
function visualPlans() {
  const days = [
    [['math', 3, 2], ['verbal', 2, 2], ['education', 1, 1]],
    [['verbal', 2, 2]],
    [['verbal', 2, 2], ['geography', 2, 1], ['education', 1, 0]],
    [['verbal', 2, 2], ['education', 3, 1], ['math', 2, 0]],
    [['verbal', 2, 0], ['history', 1, 0]],
    [['verbal', 2, 0], ['geography', 2, 0], ['education', 2, 0]],
  ]
  return days.flatMap((rows, day) => rows.map(([resource, count, watched], index) => ({ id: `visual-${day}-${index}`, user_id: uid, resource_id: resource, date: `2026-10-${19 + day}`, video_count: count, watched_count: watched, is_completed: count === watched, sort_order: index, watch_parts_total: resource === 'history' ? 3 : 1, watch_parts_done: resource === 'history' ? 1 : 0, completion_week: null })))
}
const deadline = setTimeout(() => { console.error('Plan browser test timed out'); process.exit(1) }, 90000); deadline.unref()
let browser
try {
  browser = await launch()
  const context = await browser.newContext({ viewport: { width: 1365, height: 1000 }, timezoneId: 'Europe/Istanbul', hasTouch: true })
  const page = await context.newPage(), errors = []
  page.setDefaultTimeout(12000)
  console.log('Browser ready')
  await page.clock.setFixedTime(new Date('2026-10-22T10:00:00Z'))
  page.on('pageerror', error => errors.push(error.message))
  await context.addInitScript(user => { localStorage.setItem('sb-exam-test-auth-token', JSON.stringify({ access_token: 'fixture', refresh_token: 'refresh', expires_at: Math.floor(Date.now() / 1000) + 86400, token_type: 'bearer', user })) }, user)
  await context.route('https://exam-test.supabase.co/**', async route => {
    const request = route.request(), url = new URL(request.url()), table = url.pathname.split('/').at(-1), method = request.method()
    const payload = request.postDataJSON(), accept = request.headers()['accept'] || ''
    let data = []
    if (table === 'profiles') data = { id: uid, display_name: 'Test', email: user.email, role: 'user' }
    else if (table === 'user') data = user
    else if (table === 'subjects') data = visualMode ? visualResources.map(resource => ({ id: resource.id, name: resource.subject_name, user_id: uid, exam_id: 'e' })) : [{ id: sid, name: 'İngilizce', exam_id: 'e', user_id: uid, exams: { name: 'YDT' } }]
    else if (table === 'exams') data = [{ id: 'e', name: 'YDT', user_id: uid, color: '#4269a8' }]
    else if (table === 'resources') data = visualMode ? visualResources : [{ id: rid, subject_id: sid, user_id: uid, resource_type: 'video_ders', name: 'Dil dersleri', total_videos: 20, avg_video_duration: 90 }]
    else if (table === 'question_plans') data = [plan]
    else if (table === 'question_session_results') data = url.searchParams.get('select')?.startsWith('note,') ? [...logs].reverse().map(log => ({ note: log.note, question_plans: { subject_id: sid } })) : logs
    else if (table === 'study_sessions') data = sessions
    else if (table === 'video_plan_items') {
      if (method === 'DELETE') { deleteRequests++; const id = url.searchParams.get('id').slice(3); videos = videos.filter(item => item.id !== id); data = null }
      else if (method === 'POST') {
        upsertRequests++
        const rows = Array.isArray(payload) ? payload : [payload]
        for (const row of rows) { const index = videos.findIndex(item => item.id === row.id); const next = index >= 0 ? { ...videos[index], ...row } : { completion_week: null, ...row }
          // Mirrors the database trigger: a fully watched split video is recorded on this Monday.
          if (next.watch_parts_total > 1 && next.watch_parts_done === next.watch_parts_total && !next.completion_week) Object.assign(next, { completion_week: '2026-10-19', planned_date: next.date, date: '2026-10-19', watched_count: 1, is_completed: true })
          if (index >= 0) videos[index] = next; else videos.push(next) }
        data = rows.map(row => videos.find(item => item.id === row.id))
      }
      else if (method === 'PATCH' && 'watched_count' in payload) {
        const item = videos.find(item => item.id === url.searchParams.get('id').slice(3))
        assert.equal(url.searchParams.get('user_id'), `eq.${uid}`)
        Object.assign(item, payload); data = item
      }
      else if (method === 'PATCH') {
        moveRequests++
        if (failMove) { failMove = false; await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: '503', message: 'fixture failure' }) }); return }
        const item = videos.find(item => item.id === url.searchParams.get('id').slice(3))
        assert.equal(url.searchParams.get('user_id'), `eq.${uid}`)
        assert.equal(url.searchParams.get('date'), `eq.${item.date}`)
        assert.equal(url.searchParams.get('completion_week'), 'is.null')
        assert.deepEqual(Object.keys(payload).sort(), ['date', 'sort_order'])
        Object.assign(item, payload); data = item
      } else data = videos
    } else if (table === 'set_video_watch_parts') {
      if (failSave) { failSave = false; await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: '503', message: 'fixture outage' }) }); return }
      const item = videos.find(item => item.id === payload.p_item_id), done = payload.p_done === payload.p_total
      Object.assign(item, { watch_parts_total: payload.p_total, watch_parts_done: payload.p_done, watched_count: done ? 1 : 0, is_completed: done, completion_week: done ? '2026-10-19' : null })
      if (done) { item.planned_date = item.date; item.date = '2026-10-19' }
      data = accept.includes('vnd.pgrst.object') ? item : [item]
    } else if (table === 'undo_video_completion') {
      const item = videos.find(item => item.id === payload.p_item_id)
      Object.assign(item, { date: item.planned_date || item.date, completion_week: null, watch_parts_done: item.watch_parts_total - 1, watched_count: 0, is_completed: false })
      data = accept.includes('vnd.pgrst.object') ? item : [item]
    } else if (table === 'add_solved_questions') {
      logs.push({ id: payload.p_entry_id, question_plan_id: payload.p_question_plan_id, session_id: null, user_id: uid, created_at: '2026-10-22T10:01:00Z', solved_questions: payload.p_questions, correct_questions: payload.p_correct, wrong_questions: payload.p_wrong, note: payload.p_note })
      data = null
    } else if (table === 'remove_question_result') { const index = logs.findIndex(log => log.id === payload.p_entry_id); if (index >= 0) logs.splice(index, 1); data = null }
    else if (table === 'update_question_result') { Object.assign(logs.find(log => log.id === payload.p_entry_id), { solved_questions: payload.p_questions, note: payload.p_note }); data = null }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
  })
  console.log('Fixtures ready')
  // Manual and timed solutions share one history, without duplicate time.
  await page.goto(origin + '/history')
  await page.getByText('Konu 6', { exact: true }).waitFor()
  assert.equal(await page.getByText('Konu 6', { exact: true }).count(), 1)
  assert.equal(await page.getByText('25 dk', { exact: true }).count(), 1)
  assert.equal(await page.getByText('10 soru', { exact: true }).count(), 5)
  console.log('History ready')
  // Last 3 notes appear immediately; older notes expand and collapse.
  await page.locator('.app-sidebar a[href="/questions"]').click()
  await page.getByRole('button', { name: 'Çözülen ekle' }).first().click()
  await page.locator('.question-note-history button').first().waitFor()
  assert.equal(await page.locator('.question-note-history button:not(.question-notes-toggle):visible').count(), 3)
  await page.getByRole('button', { name: 'Önceki notlar (3)', exact: true }).click()
  assert.equal(await page.locator('.question-note-history button:not(.question-notes-toggle):visible').count(), 6)
  await page.getByRole('button', { name: 'Daha az göster' }).click()
  assert.equal(await page.locator('.question-note-history button:not(.question-notes-toggle):visible').count(), 3)
  await page.locator('.swal2-input').fill('17')
  await page.locator('#question-note').fill('Yeni çözüm')
  await page.getByRole('button', { name: 'Ekle', exact: true }).click()
  await page.locator('.swal2-popup').waitFor({ state: 'hidden' })
  await page.locator('.app-sidebar a[href="/history"]').click()
  await page.getByText('Yeni çözüm', { exact: true }).waitFor()
  assert.equal(await page.getByText('17 soru', { exact: true }).count(), 1)
  console.log('Questions ready')
  // Save failure stays in the dialog; partial never counts as watched.
  // The weekly board ("Haftalık") is where cards are dragged between days.
  await page.evaluate(() => localStorage.setItem('video-plan-view', 'week'))
  await page.locator('.app-sidebar a[href="/videos"]').click()
  await page.setViewportSize({ width: 1920, height: 1080 })
  const card = id => page.locator(`[data-video-id="${id}"]`)
  async function mouseMoveCard(id, date, from = '.vd-wcard-handle') {
    await card(id).hover()
    const start = await card(id).locator(from).boundingBox()
    const target = await page.locator(`[data-date="${date}"] .vd-wcol-head`).boundingBox()
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
    await page.mouse.down()
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 12 })
    await page.mouse.up()
  }
  await card('multi').waitFor()
  assert.equal(await page.getByRole('button', { name: 'Haftalık' }).getAttribute('aria-pressed'), 'true')
  // Dragging the card body (not the grip) never moves it, so stray drags are harmless.
  await mouseMoveCard('multi', '2026-10-23', '.vd-wcard-open')
  await page.waitForTimeout(200)
  assert.equal(moveRequests, 0, 'Card body drag must not move the video')
  assert.equal(videos[1].date, '2026-10-22')
  if (await page.locator('.swal2-popup:visible').count()) { await page.getByRole('button', { name: 'Vazgeç', exact: true }).click(); await page.locator('.swal2-popup').waitFor({ state: 'hidden' }) }
  await mouseMoveCard('multi', '2026-10-23')
  await page.getByRole('heading', { name: 'Taşınamadı', exact: true }).waitFor()
  assert.equal(videos[1].date, '2026-10-22')
  await page.getByRole('button', { name: 'OK', exact: true }).click()
  await page.locator('.swal2-popup').waitFor({ state: 'hidden' })
  await mouseMoveCard('multi', '2026-10-23')
  await page.locator('[data-date="2026-10-23"] [data-video-id="multi"]').waitFor()
  assert.equal(videos[0].date, '2026-10-22')
  assert.equal(await page.locator('.swal2-popup:visible').count(), 0)
  // Every move offers an undo that restores the original day.
  await page.getByRole('button', { name: 'Geri al', exact: true }).click()
  await page.locator('[data-date="2026-10-22"] [data-video-id="multi"]').waitFor()
  assert.equal(videos[1].date, '2026-10-22')
  assert.equal(upsertRequests, 1)
  await mouseMoveCard('multi', '2026-10-23')
  await page.locator('[data-date="2026-10-23"] [data-video-id="multi"]').waitFor()
  await card('multi').locator('.vd-wcard-handle').focus()
  await page.keyboard.press('ArrowLeft')
  await page.locator('[data-date="2026-10-22"] [data-video-id="multi"]').waitFor()
  await page.waitForFunction(() => document.activeElement?.closest('[data-video-id]')?.getAttribute('data-video-id') === 'multi')
  // Touch uses the grip so vertical scrolling on the card remains available; days stack on a phone.
  await page.setViewportSize({ width: 540, height: 1100 })
  const handle = card('multi').locator('.vd-wcard-handle')
  await page.locator('[data-date="2026-10-22"]').evaluate(node => node.scrollIntoView({ block: 'start' }))
  const touchStart = await handle.boundingBox()
  const touchEnd = await page.locator('[data-date="2026-10-23"] .vd-wcol-head').boundingBox()
  assert.ok(touchEnd.y + 15 < 1100, 'The next day is on screen for the touch drop')
  const cdp = await context.newCDPSession(page)
  const movesBeforeSwipe = moveRequests
  // A quick swipe over the grip (no press-and-hold) is treated as scrolling, not a move.
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: touchStart.x + 14, y: touchStart.y + 14 }] })
  for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: touchStart.x + 14 + i * 20, y: touchStart.y + 14 - i * 20 }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(200)
  assert.equal(moveRequests, movesBeforeSwipe, 'A quick swipe must not move a card')
  await page.locator('[data-date="2026-10-22"]').evaluate(node => node.scrollIntoView({ block: 'start' }))
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: touchStart.x + 14, y: touchStart.y + 14 }] })
  await page.waitForTimeout(350)
  for (let i = 1; i <= 12; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: touchStart.x + 14 + (touchEnd.x + 40 - touchStart.x - 14) * i / 12, y: touchStart.y + 14 + (touchEnd.y + 15 - touchStart.y - 14) * i / 12 }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.locator('[data-date="2026-10-23"] [data-video-id="multi"]').waitFor({ state: 'visible' })
  await card('multi').locator('.vd-wcard-handle').focus(); await page.keyboard.press('ArrowLeft')
  await page.locator('[data-date="2026-10-22"] [data-video-id="multi"]').waitFor({ state: 'visible' })
  await cdp.detach()
  console.log('Card move: failed save preserved, mouse drag, keyboard and touch day drop passed')
  await page.setViewportSize({ width: 768, height: 1024 })
  // One tap on a card dot saves at once and can be undone.
  await card('multi').getByRole('button', { name: /2\/3 video izlendi$/ }).click()
  await page.getByText('2/3 video izlendi', { exact: true }).waitFor()
  await page.waitForFunction(() => document.querySelector('[data-video-id="multi"] .vd-wcard-status')?.textContent === '2 video izlendi')
  assert.equal(videos[1].watched_count, 2)
  await page.getByRole('button', { name: 'Geri al', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('[data-video-id="multi"] .vd-wcard-status')?.textContent === 'Planlandı')
  assert.equal(videos[1].watched_count, 0)
  console.log('Quick watch dot and undo passed')
  await page.getByRole('button', { name: 'Dil dersleri izleme ilerlemesi', exact: true }).first().click()
  await page.getByRole('button', { name: 'Parça parça', exact: true }).click()
  await page.getByRole('button', { name: '2 parçadan 1 tamamlandı', exact: true }).click()
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
  await page.getByText('İlerleme kaydedilemedi. Lütfen tekrar deneyin.', { exact: true }).waitFor()
  assert.equal(videos[0].watch_parts_done, 0)
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
  await page.locator('.vd-resume').waitFor()
  assert.equal(videos[0].watched_count, 0)
  assert.match(await page.locator('.vd-resume').innerText(), /1\/2/)
  await page.screenshot({ path: '/tmp/exam-plan-partial-tablet.png', fullPage: true })
  console.log('Partial saved')
  await page.locator('.swal2-popup').waitFor({ state: 'hidden' })
  const progressBeforeMove = { ...videos[0] }
  await card('single').locator('.vd-wcard-handle').focus(); await page.keyboard.press('ArrowRight')
  await page.locator('[data-date="2026-10-23"] [data-video-id="single"]').waitFor()
  assert.equal(videos[0].watch_parts_done, progressBeforeMove.watch_parts_done)
  assert.equal(videos[0].watch_parts_total, progressBeforeMove.watch_parts_total)
  await card('single').locator('.vd-wcard-handle').focus(); await page.keyboard.press('ArrowLeft')
  await page.locator('[data-date="2026-10-22"] [data-video-id="single"]').waitFor()

  // Reopen on another calendar week and finish from "Kaldığın yerden".
  await page.reload()
  await page.locator('.vd-resume').waitFor()
  await page.getByRole('button', { name: 'Önceki hafta', exact: true }).click()
  await page.locator('.vd-resume').click()
  assert.equal(await page.getByRole('button', { name: '2 parçadan 1 tamamlandı', exact: true }).getAttribute('aria-pressed'), 'true')
  await page.getByRole('button', { name: '2 parçadan 2 tamamlandı', exact: true }).click()
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
  await page.getByText('1 video bu haftanın pazartesisine kaydedildi', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Bildirimi kapat', exact: true }).click()
  await page.getByRole('button', { name: 'Bugün', exact: true }).click()
  const completed = page.getByRole('button', { name: 'Pazartesiye kaydedilen 1 video', exact: true })
  await completed.waitFor()
  assert.equal(await completed.isDisabled(), true)
  assert.equal(await card('single').locator('.vd-wcard-handle').count(), 0)
  assert.ok(moveRequests >= 6)
  assert.equal(videos[0].date, '2026-10-19')
  assert.equal(videos[0].watched_count, 1)
  assert.equal(await page.locator('.vd-resume').count(), 0)
  console.log('Monday complete')
  // Multiple videos never offer split controls.
  await page.getByRole('button', { name: 'Dil dersleri izleme ilerlemesi', exact: true }).click()
  assert.equal(await page.locator('#video-parts-total').count(), 0)
  await page.getByRole('button', { name: 'Vazgeç', exact: true }).click()
  await page.locator('.swal2-popup').waitFor({ state: 'hidden' })
  // On a touch viewport the delete action is visible and asks before removing a log.
  await page.setViewportSize({ width: 768, height: 1024 })
  const openCompletedMenu = async () => {
    await page.locator('[data-video-id="single"]').getByRole('button', { name: 'Dil dersleri seçenekleri', exact: true }).click()
    assert.deepEqual(await page.getByRole('menuitem').allInnerTexts(), ['Tamamlanmayı geri al', 'İzleme kaydını sil'], 'Completed records can be undone or deleted only')
  }
  // Undoing completion returns the video to its planned day with the last part unwatched.
  await openCompletedMenu()
  await page.getByRole('menuitem', { name: 'Tamamlanmayı geri al', exact: true }).click()
  await page.locator('[data-date="2026-10-22"] [data-video-id="single"]').waitFor()
  assert.equal(videos[0].completion_week, null)
  assert.equal(videos[0].watch_parts_done, 1)
  // ...and that undo can itself be undone, which completes the video again.
  await page.getByRole('button', { name: 'Geri al', exact: true }).click()
  await completed.waitFor()
  assert.equal(videos[0].watch_parts_done, 2)
  await page.getByRole('button', { name: 'Bildirimi kapat', exact: true }).click().catch(() => {})
  const requestRemoval = async () => {
    await openCompletedMenu()
    await page.getByRole('menuitem', { name: 'İzleme kaydını sil', exact: true }).click()
  }
  await requestRemoval()
  await page.getByText('İzlediğiniz video kaydedildi. Silerseniz bu kayıt ve izlenen 1 video toplamdan çıkarılacak.', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Vazgeç', exact: true }).click()
  assert.equal(deleteRequests, 0)
  await page.locator('.swal2-popup').waitFor({ state: 'hidden' })
  await requestRemoval()
  await page.getByRole('button', { name: 'Kaydı sil', exact: true }).click()
  await completed.waitFor({ state: 'hidden' })
  assert.equal(deleteRequests, 1)
  await page.locator('.swal2-popup').waitFor({ state: 'hidden' })
  // A deletion can be undone; the record comes back with the same id.
  await page.getByRole('button', { name: 'Geri al', exact: true }).click()
  await completed.waitFor()
  assert.equal(videos.filter(item => item.id === 'single').length, 1)
  await page.getByRole('button', { name: 'Bildirimi kapat', exact: true }).click().catch(() => {})
  assert.deepEqual(errors, [])
  await page.screenshot({ path: '/tmp/exam-plan-tablet.png', fullPage: true })
  await page.setViewportSize({ width: 375, height: 812 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  // A populated week shows full course names and leaves the source data untouched.
  visualMode = true; videos = visualPlans()
  const beforeVisual = structuredClone(videos)
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto(origin + '/videos')
  await page.locator('[data-video-id="visual-5-2"]').waitFor()
  assert.equal(await page.locator('[data-video-id="visual-0-1"] > strong').innerText(), 'Sözel')
  assert.equal(await page.locator('[data-video-id="visual-0-1"] .vd-wcard-source').count(), 0)
  assert.equal(await page.locator('[data-video-id="visual-3-2"] .vd-wcard-source').innerText(), 'Yediiklim Temel Matematik', 'Long resource names are shown in full')
  assert.equal(await page.locator('[data-video-id="visual-2-1"] .vd-wcard-status').innerText(), '1 video izlendi')
  assert.equal(await page.locator('[data-video-id="visual-4-1"] .vd-wcard-status').innerText(), '1/3 parça tamamlandı')
  assert.equal(await page.locator('.vd-courses').getByText('Türkiye Coğrafyası Video Ders Notları', { exact: true }).count(), 1, 'Original course names remain unchanged')
  assert.match(await page.locator('.vd-focus-summary').innerText(), /13\/29 video izlendi/)
  assert.equal(await page.locator('.vd-wcard').evaluateAll(cards => cards.filter(card => [...card.querySelectorAll('strong,.vd-wcard-source')].some(text => text.scrollWidth > text.clientWidth + 1)).length), 0, 'No card text is cut off')
  await page.screenshot({ path: '/tmp/exam-video-ui-desktop.png', fullPage: true })
  // A tablet scrolls inside the week board; action menus remain on screen.
  await page.setViewportSize({ width: 1024, height: 1100 })
  assert.equal(await page.locator('.vd-week-scroll').evaluate(node => node.scrollWidth > node.clientWidth), true)
  const menuTrigger = page.locator('[data-video-id="visual-5-1"]').getByRole('button', { name: 'Türkiye Coğrafyası Video Ders Notları seçenekleri', exact: true })
  await page.locator('[data-video-id="visual-5-1"]').hover()
  await menuTrigger.click()
  const menu = page.getByRole('menu', { name: 'Türkiye Coğrafyası Video Ders Notları seçenekleri', exact: true })
  await menu.waitFor()
  const menuBounds = await menu.boundingBox()
  assert.ok(menuBounds.x >= 0 && menuBounds.x + menuBounds.width <= 1024)
  await page.keyboard.press('Escape')
  assert.equal(await menuTrigger.evaluate(node => node === document.activeElement), true)
  await page.screenshot({ path: '/tmp/exam-video-ui-tablet.png', fullPage: true })
  // A phone switches to Günlük and picks one day. Today resets the selection as well as the week.
  await page.setViewportSize({ width: 375, height: 812 })
  await page.getByRole('button', { name: 'Günlük' }).click()
  await page.getByRole('button', { name: 'Cuma 23', exact: true }).click()
  assert.equal(await page.locator('.vd-row:visible').count(), 2)
  await page.getByRole('button', { name: 'Bugün', exact: true }).click()
  assert.equal(await page.getByRole('button', { name: 'Perşembe 22', exact: true }).getAttribute('aria-pressed'), 'true')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  await page.screenshot({ path: '/tmp/exam-video-ui-mobile.png', fullPage: true })
  // Printing from the daily view on a phone still prints the whole week on one page.
  await page.getByRole('button', { name: 'Dışa aktar', exact: true }).click()
  const popupPromise = page.waitForEvent('popup')
  await page.getByRole('menuitem', { name: 'Yazdır / PDF', exact: true }).click()
  const print = await popupPromise
  await print.bringToFront()
  print.setDefaultTimeout(10000)
  await print.getByRole('button', { name: 'Yazdır / PDF olarak kaydet', exact: true }).waitFor()
  assert.equal(await print.locator('.vd-week-board').evaluate(node => getComputedStyle(node).display), 'grid')
  await print.screenshot({ path: '/tmp/exam-video-ui-print.png', fullPage: true })
  assert.equal(await print.locator('.vd-wcol:visible').count(), 7)
  assert.equal(await print.locator('.vd-wcard:visible').count(), beforeVisual.length)
  assert.equal(await print.locator('.vd-dots .is-on').count() > 0, true, 'Watched dots are printed')
  await print.close()
  assert.equal(await page.getByRole('button', { name: 'Günlük' }).getAttribute('aria-pressed'), 'true', 'Printing returns to the view the user was on')
  assert.deepEqual(videos, beforeVisual, 'Display aliases and menus must not mutate progress')
  await browser.close()
  // Initial module failure shows a recovery screen, rather than leaving a blank page.
  browser = await launch()
  const boot = await browser.newPage()
  await boot.route('**/assets/index-*.js', route => route.abort('failed'))
  await boot.goto(origin + '/login')
  await boot.getByText('Sayfa yüklenemedi. Bağlantını kontrol edip yeniden dene.', { exact: true }).waitFor()
  assert.equal(await boot.getByRole('button', { name: 'Yeniden dene', exact: true }).isVisible(), true)
  console.log('PASS: body drag ignored, quick swipe ignored, move/delete/completion undo, history, three-note disclosure, save retry, partial reload, cross-week completion, immutable Monday, multi-video exclusion, confirmed deletion, full course names, weekly/daily views, menu focus, whole-week printing from the daily view, boot recovery')
} finally { await browser?.close(); server.closeAllConnections(); await new Promise(r => server.close(r)); clearTimeout(deadline) }
