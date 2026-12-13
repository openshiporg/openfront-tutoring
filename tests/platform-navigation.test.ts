import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { platformNavigation } from '../features/platform/lib/navigation'

test('platform navigation: signed out has no links; owner has all 20 slices', () => {
  assert.deepEqual(platformNavigation(null), [])
  const links = platformNavigation({ canAccessDashboard: true, canManageSettings: true }).flatMap(g => g.items)
  assert.equal(links.length, 20)
  assert.equal(new Set(links.map(l => l.href)).size, 20)
})
test('platform navigation: tutor sees own work, not billing or settings', () => {
  const links = platformNavigation({ canAccessDashboard: true, isTutor: true, canMarkAttendance: true }).flatMap(g => g.items).map(l => l.href)
  assert.ok(links.includes('/dashboard/platform/today'))
  assert.ok(!links.includes('/dashboard/platform/billing'))
  assert.ok(!links.includes('/dashboard/platform/settings'))
})
test('platform navigation: every link has a page (no 404 in the sidebar)', () => {
  const links = platformNavigation({ canAccessDashboard: true, canManageSettings: true }).flatMap(g => g.items).map(l => l.href)
  for (const href of links) {
    const m = href.match(/^\/dashboard\/platform\/([a-z-]+)$/)
    if (m) assert.ok(fs.existsSync(`app/dashboard/(admin)/platform/${m[1]}/page.tsx`), href)
    else assert.match(href, /^\/dashboard\/[a-z-]+$/)
  }
})
