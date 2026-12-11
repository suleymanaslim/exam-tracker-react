import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAdminStore } from '../lib/adminStore'
import { createClient, FunctionsHttpError } from '@supabase/supabase-js'
import Swal from 'sweetalert2'
import { Users, UserPlus, LogIn, XCircle, ShieldCheck, KeyRound, Eye, EyeOff, X, CalendarDays, ListChecks, FileJson, Search, ChevronRight } from 'lucide-react'
import './Admin.css'
import { profileNameLabel } from '../lib/profileName'
import { useNavigate } from 'react-router-dom'
import { communityPreferences, communitySettingsError } from '../lib/communityVisibility'
import type { CommunityPreferences } from '../lib/communityVisibility'
import MonthlyPlanSharing from '../components/MonthlyPlanSharing'

// Yeni kullanıcı oluşturmak için session bozmayan secondary client
// Bu client sadece create işlemi için kullanılır.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

const supabaseSecondary = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { storageKey: 'temp_admin_create', persistSession: false, autoRefreshToken: false }
})

interface Profile { id: string; display_name: string | null; email: string | null; role: string }

export default function Admin() {
  const { isAdmin, impersonatedUserId, setImpersonatedUserId } = useAdminStore()
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()
  const passwordDialog = useRef<HTMLDialogElement>(null)
  const passwordBusy = useRef(false)
  const passwordTrigger = useRef<HTMLButtonElement | null>(null)
  const [passwordUser, setPasswordUser] = useState<Profile | null>(null)
  const [changedPassword, setChangedPassword] = useState('')
  const [confirmedPassword, setConfirmedPassword] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)
  const [visibilityPreferences, setVisibilityPreferences] = useState<Record<string, CommunityPreferences>>({})
  const [visibilityReady, setVisibilityReady] = useState(false)
  const [visibilityLoadError, setVisibilityLoadError] = useState('')
  const visibilityDialog = useRef<HTMLDialogElement>(null)
  const visibilityTrigger = useRef<HTMLButtonElement | null>(null)
  const visibilityBusy = useRef(false)
  const [visibilityUser, setVisibilityUser] = useState<Profile | null>(null)
  const [showCommunity, setShowCommunity] = useState(true)
  const [shareStatistics, setShareStatistics] = useState(true)
  const [visibilityError, setVisibilityError] = useState('')
  const [savingVisibility, setSavingVisibility] = useState(false)

  // New user form
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | 'user' | 'admin'>('all')

  useEffect(() => {
    if (!isAdmin) {
      navigate('/')
      return
    }
    loadProfiles()
  }, [isAdmin, navigate])

  async function loadProfiles() {
    setLoading(true)
    setVisibilityReady(false); setVisibilityLoadError('')
    try {
      const [profileResult, preferences] = await Promise.all([
        supabase.from('profiles').select('id,display_name,email,role').order('role', { ascending: false }).order('display_name'),
        supabase.from('dashboard_community_preferences').select('user_id,show_widget,share_statistics'),
      ])
      if (profileResult.error) throw profileResult.error
      if (profileResult.data) setProfiles(profileResult.data)
      if (preferences.error) throw preferences.error
      const rows = (preferences.data || []).map(communityPreferences)
      setVisibilityPreferences(Object.fromEntries(rows.map(row => [row.user_id, row])))
      setVisibilityReady(true)
    } catch (error) { setVisibilityLoadError(communitySettingsError(error)) }
    finally { setLoading(false) }
  }

  const openVisibilityDialog = (profile: Profile, trigger: HTMLButtonElement) => {
    if (!visibilityReady) return
    const settings = visibilityPreferences[profile.id]
    visibilityTrigger.current = trigger
    setVisibilityUser(profile); setShowCommunity(settings?.show_widget ?? true)
    setShareStatistics(settings?.share_statistics ?? true); setVisibilityError('')
    visibilityDialog.current?.showModal()
  }
  const closeVisibilityDialog = () => {
    if (visibilityBusy.current) return
    visibilityDialog.current?.close()
    setVisibilityUser(null); setVisibilityError('')
    visibilityTrigger.current?.focus()
  }
  const saveVisibility = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!visibilityUser || visibilityBusy.current) return
    const userId = visibilityUser.id
    visibilityBusy.current = true; setSavingVisibility(true); setVisibilityError('')
    let success = false
    try {
      const { data, error } = await supabase.rpc('set_dashboard_community_preferences', {
        p_user_id: userId, p_show_widget: showCommunity, p_share_statistics: shareStatistics,
      })
      if (error) throw error
      const settings = communityPreferences(data)
      if (settings.user_id !== userId || settings.show_widget !== showCommunity || settings.share_statistics !== shareStatistics) throw new Error('Save not confirmed')
      setVisibilityPreferences(previous => ({ ...previous, [userId]: settings }))
      window.dispatchEvent(new Event('community-visibility-updated'))
      try { localStorage.setItem('examtracker-community-updated', String(Date.now())) } catch { /* Other tabs refresh on focus. */ }
      success = true
    } catch (error) { setVisibilityError(communitySettingsError(error)) }
    finally { visibilityBusy.current = false; setSavingVisibility(false) }
    if (success) {
      closeVisibilityDialog()
      void Swal.fire({ icon: 'success', title: 'Görünürlük güncellendi', toast: true, position: 'top-end', showConfirmButton: false, timer: 2000 })
    }
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newEmail || !newPassword) return

    setCreating(true)
    // Supabase auth sign up on secondary client doesn't log the admin out!
    const { data, error } = await supabaseSecondary.auth.signUp({
      email: newEmail,
      password: newPassword,
      options: {
        data: { display_name: newName || 'Kullanıcı' }
      }
    })

    if (error) {
      Swal.fire({ icon: 'error', title: 'Hata', text: error.message })
      setCreating(false)
      return
    }

    if (data.user) {
      // Profil tablosuna manuel ekle ki hemen listede görünsün
      await supabase.from('profiles').upsert({
        id: data.user.id,
        email: data.user.email,
        display_name: newName || 'Kullanıcı',
        role: 'user'
      })
      Swal.fire({ icon: 'success', title: 'Başarılı', text: 'Kullanıcı oluşturuldu!' })
      setNewEmail('')
      setNewPassword('')
      setNewName('')
      setShowCreate(false)
      loadProfiles()
    }
    setCreating(false)
  }

  const openPasswordDialog = (profile: Profile, trigger: HTMLButtonElement) => {
    passwordTrigger.current = trigger
    setPasswordUser(profile); setChangedPassword(''); setConfirmedPassword(''); setPasswordError('')
    passwordDialog.current?.showModal()
  }
  const closePasswordDialog = () => {
    if (passwordBusy.current) return
    passwordDialog.current?.close()
    setPasswordUser(null); setChangedPassword(''); setConfirmedPassword(''); setPasswordError('')
    passwordTrigger.current?.focus()
  }
  const changeUserPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!passwordUser || passwordBusy.current) return
    if (changedPassword.length < 8 || changedPassword.length > 128 || !changedPassword.trim()) { setPasswordError('Şifre 8–128 karakter olmalı.'); return }
    if (changedPassword !== confirmedPassword) { setPasswordError('Şifreler eşleşmiyor.'); return }
    passwordBusy.current = true; setChangingPassword(true); setPasswordError('')
    let success = false
    try {
      const { data, error } = await supabase.functions.invoke('admin-change-password', { body: { userId: passwordUser.id, password: changedPassword } })
      if (error) {
        let message = 'Şifre değiştirilemedi. Supabase admin-change-password fonksiyonunun dağıtıldığını kontrol edin.'
        if (error instanceof FunctionsHttpError) {
          if (error.context.status === 401) message = 'Oturum geçersiz. Yeniden giriş yapın.'
          else if (error.context.status !== 404) {
            const response = await error.context.json().catch(() => null)
            if (typeof response?.error === 'string') message = response.error
          }
        }
        throw new Error(message)
      }
      if (data?.success !== true) throw new Error('Şifre değişikliği doğrulanamadı.')
      success = true
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : 'Şifre değiştirilemedi.')
    } finally { passwordBusy.current = false; setChangingPassword(false) }
    if (success) {
      closePasswordDialog()
      void Swal.fire({ icon: 'success', title: 'Şifre değiştirildi', toast: true, position: 'top-end', showConfirmButton: false, timer: 2200 })
    }
  }

  const handleImpersonate = (userId: string) => {
    window.open(`/?impersonate=${userId}`, '_blank')
    Swal.fire({
      icon: 'success',
      title: 'Yeni Sekmede Açıldı',
      text: 'Kullanıcının hesabı yeni bir sekmede açıldı.',
      timer: 2000,
      showConfirmButton: false
    })
  }

  const stopImpersonating = () => {
    setImpersonatedUserId(null)
    Swal.fire({
      icon: 'info',
      title: 'Geri Dönüldü',
      text: 'Kendi admin hesabınıza geri döndünüz.',
      timer: 2000,
      showConfirmButton: false
    }).then(() => {
      navigate('/')
    })
  }

  const filteredProfiles = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('tr-TR')
    return profiles.filter(p => (roleFilter === 'all' || (roleFilter === 'admin' ? p.role === 'admin' : p.role !== 'admin'))
      && (!query || `${p.display_name || ''} ${p.email || ''}`.toLocaleLowerCase('tr-TR').includes(query)))
  }, [profiles, search, roleFilter])
  const adminCount = profiles.filter(p => p.role === 'admin').length
  const hiddenCount = visibilityReady ? profiles.filter(p => visibilityPreferences[p.id]?.share_statistics === false).length : null
  const initials = (p: Profile) => profileNameLabel(p.display_name, p.email).split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toLocaleUpperCase('tr-TR')).join('') || '?'

  if (!isAdmin) return null

  const tools = [
    { label: 'Haftalık Değerlendirme', hint: 'Kişinin haftasını gün gün incele, yorum yaz', icon: ListChecks, to: '/weekly-review', primary: true },
    { label: 'Haftalık Plan Yükle', hint: 'JSON veya otomatik öneriyle hafta kur', icon: FileJson, to: '/weekly-import' },
    { label: 'Aylık Plan', hint: 'Aylık konu hedeflerini yönet', icon: CalendarDays, to: '/monthly-plan' },
  ]

  return (
    <div className="admin-page flex flex-col h-full gap-5 overflow-y-auto max-w-6xl mx-auto w-full pb-10">
      <header className="admin-header">
        <div>
          <p className="admin-eyebrow">YÖNETİM</p>
          <h1><ShieldCheck className="h-6 w-6" aria-hidden="true" /> Kullanıcı Yönetimi</h1>
          <p className="admin-subtitle">Kullanıcıları yönet, planlarını incele ve gerektiğinde hesaplarına geçiş yap.</p>
        </div>
        {impersonatedUserId && (
          <button type="button" onClick={stopImpersonating} className="admin-stop-impersonate">
            <XCircle className="h-4 w-4" /> Kendi Hesabıma Dön
          </button>
        )}
      </header>

      {visibilityLoadError && <div className="admin-visibility-notice" role="alert"><span>{visibilityLoadError}</span><button type="button" onClick={() => void loadProfiles()} disabled={loading}>Yeniden dene</button></div>}

      <section className="admin-stats" aria-label="Özet">
        <div><Users size={18} aria-hidden="true" /><span><strong>{loading ? '—' : profiles.length}</strong><small>Toplam kullanıcı</small></span></div>
        <div><ShieldCheck size={18} aria-hidden="true" /><span><strong>{loading ? '—' : adminCount}</strong><small>Admin</small></span></div>
        <div><EyeOff size={18} aria-hidden="true" /><span><strong>{hiddenCount ?? '—'}</strong><small>Sıralamada gizli</small></span></div>
      </section>

      <section className="admin-tools" aria-label="Hızlı araçlar">
        {tools.map(tool => { const Icon = tool.icon; return <button key={tool.to} type="button" onClick={() => navigate(tool.to)} className={`admin-tool ${tool.primary ? 'is-primary' : ''}`}>
          <span className="admin-tool-icon"><Icon size={19} aria-hidden="true" /></span>
          <span className="min-w-0 flex-1"><strong>{tool.label}</strong><small>{tool.hint}</small></span>
          <ChevronRight size={16} aria-hidden="true" />
        </button> })}
      </section>

      <div className="admin-layout">
        <section className="admin-card admin-users" aria-labelledby="admin-users-title">
          <div className="admin-card-head">
            <h2 id="admin-users-title"><Users className="h-4 w-4" aria-hidden="true" /> Kullanıcılar <span className="admin-count">{filteredProfiles.length}{filteredProfiles.length !== profiles.length ? ` / ${profiles.length}` : ''}</span></h2>
            <button type="button" className="admin-add-button" aria-expanded={showCreate} onClick={() => setShowCreate(value => !value)}><UserPlus size={15} /> Yeni kullanıcı</button>
          </div>
          {showCreate && <form onSubmit={handleCreateUser} className="admin-create-form" aria-label="Yeni kullanıcı ekle">
            <label>Ad <span>isteğe bağlı</span><input type="text" value={newName} onChange={e => setNewName(e.target.value)} placeholder="Ahmet Yılmaz" /></label>
            <label>E-posta<input type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} required placeholder="kullanici@ornek.com" /></label>
            <label>Şifre<input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} required minLength={6} placeholder="En az 6 karakter" autoComplete="new-password" /></label>
            <div className="admin-create-actions"><button type="button" onClick={() => setShowCreate(false)} disabled={creating}>İptal</button><button type="submit" disabled={creating}>{creating ? 'Oluşturuluyor…' : 'Kullanıcıyı oluştur'}</button></div>
          </form>}
          <div className="admin-filters">
            <label className="admin-search"><Search size={15} aria-hidden="true" /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Ad veya e-posta ara" aria-label="Kullanıcı ara" /></label>
            <div className="admin-role-filter" role="group" aria-label="Role göre filtrele">
              {([['all', 'Tümü'], ['user', 'Kullanıcı'], ['admin', 'Admin']] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={roleFilter === key} className={roleFilter === key ? 'is-selected' : ''} onClick={() => setRoleFilter(key)}>{label}</button>)}
            </div>
          </div>
          <ul className="admin-user-list">
            {loading ? <li className="admin-empty">Yükleniyor…</li> : filteredProfiles.length === 0 ? <li className="admin-empty">Eşleşen kullanıcı yok.</li> : filteredProfiles.map(p => {
              const isImpersonating = impersonatedUserId === p.id
              const name = profileNameLabel(p.display_name, p.email)
              const prefs = visibilityPreferences[p.id]
              return (
                <li key={p.id} className={`admin-user-row ${isImpersonating ? 'is-current' : ''}`}>
                  <span className={`admin-avatar ${p.role === 'admin' ? 'is-admin' : ''}`} aria-hidden="true">{initials(p)}</span>
                  <div className="admin-user-info">
                    <p className="admin-user-name">{name}
                      {p.role === 'admin' && <span className="admin-badge">Admin</span>}
                      {isImpersonating && <span className="admin-badge is-current">Şu anki</span>}
                    </p>
                    <p className="admin-user-email">{p.email}</p>
                    {visibilityReady && <p className="admin-visibility-summary">
                      <span className={prefs?.show_widget === false ? 'is-off' : ''}>{prefs?.show_widget === false ? 'Bölüm gizli' : 'Bölüm açık'}</span>
                      <span className={prefs?.share_statistics === false ? 'is-off' : ''}>{prefs?.share_statistics === false ? 'Sıralamada gizli' : 'Sıralamada görünüyor'}</span>
                    </p>}
                  </div>
                  <div className="admin-user-actions">
                    {p.role !== 'admin' && !isImpersonating && <button type="button" onClick={() => handleImpersonate(p.id)} className="admin-action is-primary"><LogIn size={14} /> Hesaba Gir</button>}
                    {p.role !== 'admin' && <button type="button" onClick={() => navigate(`/weekly-review?user=${encodeURIComponent(p.id)}`)} className="admin-action" aria-label={`${name} için haftalık değerlendirme`}><ListChecks size={14} /> Değerlendirme</button>}
                    <button type="button" disabled={!visibilityReady} onClick={event => openVisibilityDialog(p, event.currentTarget)} className="admin-icon-action" aria-label={`${name} için görünürlük ayarları`} title="Görünürlük ayarları"><Eye size={15} /></button>
                    {p.role === 'user' && <button type="button" onClick={event => openPasswordDialog(p, event.currentTarget)} className="admin-icon-action" aria-label={`${p.display_name || p.email || 'Kullanıcı'} için şifre değiştir`} title="Şifre değiştir"><KeyRound size={15} /></button>}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>

        <aside className="admin-side">
          <MonthlyPlanSharing profiles={profiles} />
        </aside>
      </div>
      <dialog ref={visibilityDialog} className="admin-password-dialog admin-visibility-dialog" aria-labelledby="admin-visibility-title" onCancel={event => { event.preventDefault(); closeVisibilityDialog() }} onClick={event => { if (event.target === event.currentTarget) closeVisibilityDialog() }}>
        <div className="admin-password-heading"><div><h2 id="admin-visibility-title">Birlikte ilerliyoruz</h2><p>{profileNameLabel(visibilityUser?.display_name, visibilityUser?.email)}</p></div><button type="button" onClick={closeVisibilityDialog} disabled={savingVisibility} aria-label="Kapat"><X size={19} /></button></div>
        <form onSubmit={saveVisibility} aria-busy={savingVisibility}>
          <label className="admin-visibility-option"><input autoFocus type="checkbox" checked={showCommunity} onChange={event => setShowCommunity(event.target.checked)} disabled={savingVisibility} /><span><strong>Bu kullanıcıya bölümü göster</strong><small>Kapalıysa kendi dashboard’unda bu bölümü görmez.</small></span></label>
          <label className="admin-visibility-option"><input type="checkbox" checked={shareStatistics} onChange={event => setShareStatistics(event.target.checked)} disabled={savingVisibility} /><span><strong>Bu kullanıcıyı sıralamada göster</strong><small>Kapalıysa adı, mesajı ve çalışma istatistikleri herkesin listesinden gizlenir.</small></span></label>
          {visibilityError && <p className="admin-password-error" role="alert">{visibilityError}</p>}
          <div className="admin-password-actions"><button type="button" onClick={closeVisibilityDialog} disabled={savingVisibility}>İptal</button><button type="submit" disabled={savingVisibility}>{savingVisibility ? 'Kaydediliyor…' : 'Kaydet'}</button></div>
        </form>
      </dialog>
      <dialog ref={passwordDialog} className="admin-password-dialog" aria-labelledby="admin-password-title" onCancel={event => { event.preventDefault(); closePasswordDialog() }} onClick={event => { if (event.target === event.currentTarget) closePasswordDialog() }}>
        <div className="admin-password-heading"><div><h2 id="admin-password-title">Şifre değiştir</h2><p>{profileNameLabel(passwordUser?.display_name, passwordUser?.email)} · {passwordUser?.email}</p></div><button type="button" onClick={closePasswordDialog} disabled={changingPassword} aria-label="Kapat"><X size={19} /></button></div>
        <form onSubmit={changeUserPassword} aria-busy={changingPassword}>
          <label>Yeni şifre<input autoFocus type="password" autoComplete="new-password" required minLength={8} maxLength={128} disabled={changingPassword} value={changedPassword} onChange={event => setChangedPassword(event.target.value)} placeholder="En az 8 karakter" /></label>
          <label>Yeni şifreyi tekrar yaz<input type="password" autoComplete="new-password" required minLength={8} maxLength={128} disabled={changingPassword} value={confirmedPassword} onChange={event => setConfirmedPassword(event.target.value)} /></label>
          {passwordError && <p className="admin-password-error" role="alert">{passwordError}</p>}
          <div className="admin-password-actions"><button type="button" onClick={closePasswordDialog} disabled={changingPassword}>İptal</button><button type="submit" disabled={changingPassword}>{changingPassword ? 'Değiştiriliyor…' : 'Şifreyi değiştir'}</button></div>
        </form>
      </dialog>
    </div>
  )
}
