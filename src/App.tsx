import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, Building2, Check, CheckSquare,
  ChevronDown, ChevronRight, CircleHelp, Clock3, ContactRound, Handshake, LayoutDashboard,
  LoaderCircle, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings2,
  Sparkles, Sun, Users, UsersRound, Radar, X,
} from 'lucide-react'
import { supabase } from './lib/supabase'
import { Command } from 'cmdk'
import {
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import type { ColumnDef, SortingState } from '@tanstack/react-table'

type Workspace = { id: string; name: string; slug: string; role: string }
type Company = { id: string; name: string; website: string | null; industry: string | null; location: string | null }
type Contact = { id: string; first_name: string; last_name: string; email: string | null; title: string | null; company_id: string | null; lifecycle_stage: string }
type Deal = { id: string; title: string; stage: string; amount: number; currency: string; company_id: string | null }
type Task = { id: string; title: string; status: string; priority: string; due_at: string | null }
type WorkspaceMember = { user_id: string; full_name: string; email: string; role: string; joined_at: string }
type ActivityItem = { id: string; activity_type: string; summary: string; created_at: string; actor_id: string | null; contact_id: string | null; company_id: string | null; deal_id: string | null }
type Section = 'overview' | 'prospecting' | 'contacts' | 'companies' | 'deals' | 'tasks' | 'activities' | 'team' | 'settings'
type FormKind = 'contact' | 'company' | 'deal' | 'task'

const navItems: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'prospecting', label: 'Prospecting', icon: Radar },
  { id: 'contacts', label: 'Contacts', icon: ContactRound },
  { id: 'companies', label: 'Companies', icon: Building2 },
  { id: 'deals', label: 'Deals', icon: Handshake },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'activities', label: 'Activities', icon: Activity },
  { id: 'team', label: 'Team', icon: UsersRound },
  { id: 'settings', label: 'Settings', icon: Settings2 },
]

function formatMoney(amount: number, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount || 0)
}

function AuthScreen() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim() } },
        })
        if (signUpError) throw signUpError
        if (!data.session) setMessage('Check your email to confirm your account, then sign in.')
        else setMessage('Your account is ready. Create your workspace next.')
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (signInError) throw signInError
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Authentication failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-shell ns-auth">
      <div className="auth-grid" aria-hidden="true" />
      <section className="auth-frame">
        <div className="auth-brandline">
          <img src="/ringo-emblem.png" alt="" width="44" height="44" />
          <span><strong>RINGO</strong><small>CONNECT</small></span>
        </div>
        <div className="auth-intro">
          <div className="ns-eyebrow">YOUR BUSINESS, IN SYNC</div>
          <h1>Every relationship.<br />One clear picture.</h1>
          <p>Manage customers, opportunities and the work that moves them forward.</p>
        </div>
        <section className="auth-card">
          <div className="auth-card-heading">
            <div><span className="auth-kicker">{mode === 'signin' ? 'ACCOUNT ACCESS' : 'GET STARTED'}</span><h2>{mode === 'signin' ? 'Sign in to RINGO' : 'Create your account'}</h2></div>
            <span className="auth-secure"><i /> SECURE</span>
          </div>
          {error && <div className="alert error" role="alert">{error}</div>}
          {message && <div className="alert success" role="status">{message}</div>}
          <form onSubmit={submit} className="form-stack auth-form">
            {mode === 'signup' && <label>Full name<input name="full_name" value={name} onChange={e => setName(e.target.value)} required autoComplete="name" placeholder="Your name…" /></label>}
            <label>Work email<input name="email" type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" spellCheck={false} placeholder="you@company.com" /></label>
            <label>Password<input name="password" type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} placeholder="At least 8 characters" /></label>
            <button className="button primary full auth-submit" disabled={busy}>
              {busy ? <LoaderCircle className="spin" size={17} /> : null}
              <span>{busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}</span>
              {!busy && <ChevronRight size={17} />}
            </button>
          </form>
          <div className="auth-switch">
            {mode === 'signin' ? 'New to RINGO Connect?' : 'Already have an account?'}
            <button type="button" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); setMessage('') }}>
              {mode === 'signin' ? 'Create an account' : 'Sign in'}
            </button>
          </div>
        </section>
        <div className="auth-foot"><span /> PRIVATE WORKSPACE ACCESS <i /> BUILT FOR TEAMS</div>
      </section>
    </main>
  )
}

function WorkspaceSetup({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { error: rpcError } = await supabase.rpc('create_workspace', { p_name: name.trim() })
      if (rpcError) throw rpcError
      onCreated()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The workspace could not be created.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="setup-shell ns-setup">
      <div className="setup-grid" aria-hidden="true" />
      <section className="setup-card">
        <div className="auth-brandline"><img src="/ringo-emblem.png" alt="" width="42" height="42" /><span><strong>RINGO</strong><small>CONNECT</small></span></div>
        <div className="ns-eyebrow">YOUR WORKSPACE</div>
        <h1>Start with your business.</h1>
        <p className="setup-intro">Create a private home for your company's customers, pipeline and team.</p>
        {error && <div className="alert error" role="alert">{error}</div>}
        <form onSubmit={submit} className="form-stack setup-form">
          <label>Company or workspace name<input name="workspace_name" value={name} onChange={e => setName(e.target.value)} required minLength={2} maxLength={80} autoComplete="organization" placeholder="e.g. Acme Group…" /></label>
          <button className="button primary full" disabled={busy || name.trim().length < 2}>
            {busy ? <LoaderCircle className="spin" size={17} /> : null}
            <span>{busy ? 'Creating workspace…' : 'Create workspace'}</span>
            {!busy && <ChevronRight size={17} />}
          </button>
        </form>
        <div className="setup-owner-note"><span><Check size={14} /></span><div><strong>You'll be the workspace owner</strong><small>Invite teammates and manage access from Settings.</small></div></div>
      </section>
    </main>
  )
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [section, setSection] = useState<Section>('overview')
  const [companies, setCompanies] = useState<Company[]>([])
  const [contacts, setContacts] = useState<Contact[]>([])
  const [deals, setDeals] = useState<Deal[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [activities, setActivities] = useState<ActivityItem[]>([])
  const [members, setMembers] = useState<WorkspaceMember[]>([])
  const [loading, setLoading] = useState(false)
  const [showForm, setShowForm] = useState<FormKind | null>(null)
  const [query, setQuery] = useState('')
  const [mobileNav, setMobileNav] = useState(false)
  const [pinned, setPinned] = useState(() => {
    try { return localStorage.getItem('ringo-connect-rail-pinned') === '1' } catch { return false }
  })
  const [look, setLook] = useState<'night' | 'day'>(() => {
    try { return localStorage.getItem('ringo-connect-look') === 'day' ? 'day' : 'night' } catch { return 'night' }
  })
  const [commandOpen, setCommandOpen] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthLoading(false) })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession))
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    document.documentElement.dataset.look = look
    document.documentElement.style.colorScheme = look === 'night' ? 'dark' : 'light'
    try { localStorage.setItem('ringo-connect-look', look) } catch { /* storage can be disabled */ }
  }, [look])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen(value => !value)
      }
      if (event.key === 'Escape') {
        setCommandOpen(false)
        setMobileNav(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const loadWorkspaces = useCallback(async () => {
    if (!session?.user) return
    const { data: memberships, error } = await supabase.from('workspace_members').select('workspace_id, role').eq('user_id', session.user.id)
    if (error) { setNotice(error.message); return }
    const ids = (memberships || []).map((m: any) => m.workspace_id)
    if (!ids.length) { setWorkspaces([]); setWorkspace(null); return }
    const { data: rows, error: workspaceError } = await supabase.from('workspaces').select('id, name, slug').in('id', ids).order('name')
    if (workspaceError) { setNotice(workspaceError.message); return }
    const mapped = (rows || []).map((w: any) => ({ ...w, role: memberships?.find((m: any) => m.workspace_id === w.id)?.role || 'member' }))
    setWorkspaces(mapped)
    setWorkspace(current => mapped.find((w: Workspace) => w.id === current?.id) || mapped[0] || null)
  }, [session])

  const loadData = useCallback(async () => {
    if (!workspace) return
    setLoading(true)
    const [companyResult, contactResult, dealResult, taskResult, activityResult, memberResult] = await Promise.all([
      supabase.from('companies').select('*').eq('workspace_id', workspace.id).order('created_at', { ascending: false }).limit(200),
      supabase.from('contacts').select('*').eq('workspace_id', workspace.id).order('created_at', { ascending: false }).limit(200),
      supabase.from('deals').select('*').eq('workspace_id', workspace.id).order('created_at', { ascending: false }).limit(200),
      supabase.from('tasks').select('*').eq('workspace_id', workspace.id).order('created_at', { ascending: false }).limit(200),
      supabase.from('activities').select('*').eq('workspace_id', workspace.id).order('created_at', { ascending: false }).limit(200),
      supabase.from('workspace_members').select('workspace_id,user_id,role,joined_at').eq('workspace_id', workspace.id).order('joined_at', { ascending: true }),
    ])
    const firstError = companyResult.error || contactResult.error || dealResult.error || taskResult.error || activityResult.error || memberResult.error
    if (firstError) setNotice(firstError.message)
    setCompanies((companyResult.data || []) as Company[])
    setContacts((contactResult.data || []) as Contact[])
    setDeals((dealResult.data || []) as Deal[])
    setTasks((taskResult.data || []) as Task[])
    setActivities((activityResult.data || []) as ActivityItem[])

    const membershipRows = memberResult.data || []
    const memberIds = membershipRows.map((member: any) => member.user_id)
    let profileById = new Map<string, { full_name: string; email: string }>()
    if (memberIds.length > 0) {
      const { data: profileRows, error: profileError } = await supabase
        .from('profiles')
        .select('id,full_name,email')
        .in('id', memberIds)
      if (profileError) setNotice(profileError.message)
      profileById = new Map((profileRows || []).map((profile: any) => [
        profile.id,
        { full_name: profile.full_name, email: profile.email },
      ]))
    }
    setMembers(membershipRows.map((member: any) => ({
      user_id: member.user_id,
      role: member.role,
      joined_at: member.joined_at,
      full_name: profileById.get(member.user_id)?.full_name || 'Workspace member',
      email: profileById.get(member.user_id)?.email || '',
    })))
    setLoading(false)
  }, [workspace])

  useEffect(() => { if (session) loadWorkspaces(); else { setWorkspace(null); setWorkspaces([]) } }, [session, loadWorkspaces])
  useEffect(() => { loadData() }, [loadData])

  const companyById = useMemo(() => new Map(companies.map(c => [c.id, c.name])), [companies])
  const contactById = useMemo(() => new Map(contacts.map(c => [c.id, (c.first_name + ' ' + c.last_name).trim()])), [contacts])
  const memberById = useMemo(() => new Map(members.map(member => [member.user_id, member.full_name])), [members])
  const totalPipeline = deals.filter(d => !['won', 'lost'].includes(d.stage)).reduce((sum, d) => sum + Number(d.amount || 0), 0)
  const visibleContacts = contacts.filter(c => (c.first_name + ' ' + c.last_name + ' ' + (c.email || '')).toLowerCase().includes(query.toLowerCase()))
  const visibleCompanies = companies.filter(c => (c.name + ' ' + (c.industry || '')).toLowerCase().includes(query.toLowerCase()))
  const visibleDeals = deals.filter(d => (d.title + ' ' + d.stage).toLowerCase().includes(query.toLowerCase()))
  const visibleTasks = tasks.filter(t => (t.title + ' ' + t.status).toLowerCase().includes(query.toLowerCase()))
  const visibleActivities = activities.filter(activity => (activity.summary + ' ' + activity.activity_type).toLowerCase().includes(query.toLowerCase()))
  const visibleMembers = members.filter(member => (member.full_name + ' ' + member.email + ' ' + member.role).toLowerCase().includes(query.toLowerCase()))

  async function afterWorkspaceCreated() { await loadWorkspaces() }

  async function addRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspace || !session?.user || !showForm) return
    const form = new FormData(event.currentTarget)
    const common = { workspace_id: workspace.id, created_by: session.user.id }
    let table = ''
    let payload: Record<string, unknown> = {}
    if (showForm === 'company') {
      table = 'companies'
      payload = { ...common, name: String(form.get('name') || '').trim(), website: String(form.get('website') || '').trim() || null, industry: String(form.get('industry') || '').trim() || null, location: String(form.get('location') || '').trim() || null }
    } else if (showForm === 'contact') {
      table = 'contacts'
      payload = { ...common, first_name: String(form.get('first_name') || '').trim(), last_name: String(form.get('last_name') || '').trim(), email: String(form.get('email') || '').trim() || null, phone: String(form.get('phone') || '').trim() || null, title: String(form.get('title') || '').trim() || null, company_id: String(form.get('company_id') || '') || null }
    } else if (showForm === 'deal') {
      table = 'deals'
      payload = { ...common, title: String(form.get('title') || '').trim(), stage: String(form.get('stage') || 'qualification'), amount: Number(form.get('amount') || 0), company_id: String(form.get('company_id') || '') || null }
    } else {
      table = 'tasks'
      payload = { ...common, title: String(form.get('title') || '').trim(), description: String(form.get('description') || '').trim() || null, priority: String(form.get('priority') || 'medium'), due_at: String(form.get('due_at') || '') || null }
    }
    const { error } = await supabase.from(table as any).insert(payload as any)
    if (error) setNotice(error.message)
    else { setShowForm(null); setNotice('Saved successfully.'); await loadData() }
  }

  if (authLoading) return <div className="screen-loader"><LoaderCircle className="spin" /></div>
  if (!session) return <AuthScreen />
  if (!workspace && workspaces.length === 0) return <WorkspaceSetup onCreated={afterWorkspaceCreated} />
  if (!workspace) return <div className="screen-loader"><LoaderCircle className="spin" /></div>

  const currentTitle = navItems.find(item => item.id === section)?.label || 'Overview'
  const groupName = section === 'overview' || section === 'tasks' || section === 'activities'
    ? 'TODAY'
    : section === 'companies' || section === 'contacts'
      ? 'CUSTOMERS'
      : section === 'deals' || section === 'prospecting'
        ? 'GROWTH'
        : 'WORKSPACE'
  const addKind: FormKind | null = section === 'contacts' ? 'contact' : section === 'companies' ? 'company' : section === 'deals' ? 'deal' : section === 'tasks' ? 'task' : null
  const groupedNav = [
    { label: 'TODAY', items: navItems.filter(item => ['overview', 'tasks', 'activities'].includes(item.id)) },
    { label: 'CUSTOMERS', items: navItems.filter(item => ['companies', 'contacts'].includes(item.id)) },
    { label: 'GROWTH', items: navItems.filter(item => ['deals', 'prospecting'].includes(item.id)) },
    { label: 'WORKSPACE', items: navItems.filter(item => ['team', 'settings'].includes(item.id)) },
  ]
  const initial = (session.user.user_metadata?.full_name || session.user.email || 'U').slice(0, 1).toUpperCase()

  function navigateTo(next: Section) {
    setSection(next)
    setQuery('')
    setMobileNav(false)
    setCommandOpen(false)
  }

  return <div className={'app-shell ns-shell ' + (pinned ? 'pinned' : '')}>
    <div className="ns-bg" aria-hidden="true" />
    <a href="#main-content" className="ns-skip">Skip to content</a>

    <aside className={'sidebar ns-rail ' + (mobileNav ? 'm-open' : '') + (pinned ? ' pinned' : '')} aria-label="Main navigation">
      <div className="sidebar-brand ns-brand">
        <img src="/ringo-emblem.png" alt="" width="42" height="42" className="ns-logo" />
        <span className="lb"><b>RINGO CONNECT</b><small>WORKSPACE</small></span>
      </div>

      <div className="workspace-switch ns-workspace">
        <div className="workspace-avatar">{workspace.name.slice(0, 1).toUpperCase()}</div>
        <div className="workspace-label lb"><small>WORKSPACE</small><strong>{workspace.name}</strong></div>
        <ChevronDown size={15} aria-hidden="true" />
        {workspaces.length > 1 && <select aria-label="Switch workspace" value={workspace.id} onChange={e => setWorkspace(workspaces.find(w => w.id === e.target.value) || null)}>{workspaces.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select>}
      </div>

      <nav className="ns-scroll" aria-label="Workspace pages">
        {groupedNav.map(group => <div className="nav-group" key={group.label}>
          <div className="nav-caption ns-grp"><span className="lb">{group.label}</span></div>
          {group.items.map(item => <button
            type="button"
            key={item.id}
            className={'nav-item ns-i ' + (section === item.id ? 'active' : '')}
            data-on={section === item.id}
            onClick={() => navigateTo(item.id)}
            aria-current={section === item.id ? 'page' : undefined}
            title={item.label}
          >
            <item.icon size={18} strokeWidth={1.8} />
            <span className="lb">{item.label}</span>
            {item.id === 'tasks' && tasks.filter(t => t.status !== 'done').length > 0 && <i className="lb">{tasks.filter(t => t.status !== 'done').length}</i>}
          </button>)}
        </div>)}
      </nav>

      <div className="sidebar-bottom ns-rail-bottom">
        <div className="user-card ns-user">
          <div className="user-avatar">{initial}</div>
          <div className="user-meta lb"><strong>{session.user.user_metadata?.full_name || 'Your account'}</strong><small>{session.user.email}</small></div>
          <button type="button" aria-label="Sign out" title="Sign out" onClick={() => supabase.auth.signOut()}><LogOut size={16} /></button>
        </div>
        <button type="button" className="nav-item ns-i ns-pin" onClick={() => setPinned(value => {
          const next = !value
          try { localStorage.setItem('ringo-connect-rail-pinned', next ? '1' : '0') } catch { /* storage can be disabled */ }
          return next
        })} aria-pressed={pinned} aria-label={pinned ? 'Collapse sidebar' : 'Keep sidebar open'} title={pinned ? 'Collapse sidebar' : 'Keep sidebar open'}>
          {pinned ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
          <span className="lb">{pinned ? 'Collapse navigation' : 'Keep navigation open'}</span>
        </button>
      </div>
    </aside>

    {mobileNav && <button className="mobile-backdrop ns-scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}

    <main className="main-area ns-main" id="main-content">
      <header className="topbar ns-head">
        <div className="ns-top">
          <button type="button" className="mobile-menu icon-button ns-icon-btn ns-burger" onClick={() => setMobileNav(value => !value)} aria-label={mobileNav ? 'Close navigation' : 'Open navigation'} aria-expanded={mobileNav}>
            {mobileNav ? <X size={19} /> : <Menu size={19} />}
          </button>
          <div className="ns-heading-path"><span>{groupName}</span><b>{currentTitle}</b></div>
          <button type="button" className="search-box ns-search" onClick={() => setCommandOpen(true)} aria-label="Open command search">
            <Search size={16} /><span>Jump to a page or search records</span><kbd>Ctrl K</kbd>
          </button>
          <div className="topbar-actions ns-top-actions">
            <label className="workspace-search">
              <Search size={15} aria-hidden="true" />
              <input aria-label="Filter current view" value={query} onChange={e => setQuery(e.target.value)} placeholder="Filter this view…" />
            </label>
            <button type="button" className="icon-button ns-icon-btn" onClick={() => setNotice('Notifications will appear here as workspace activity grows.')} aria-label="Notifications" title="Notifications"><Bell size={17} /></button>
            <button type="button" className="icon-button ns-icon-btn" onClick={() => setLook(value => value === 'night' ? 'day' : 'night')} aria-label={look === 'night' ? 'Switch to light theme' : 'Switch to night theme'} title={look === 'night' ? 'Light theme' : 'Night theme'}>
              {look === 'night' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <div className="top-avatar ns-top-avatar" title={session.user.email || 'Account'}>{initial}</div>
          </div>
        </div>
        <div className="ns-ticker">
          <span className="ns-live"><i /> PRIVATE WORKSPACE</span>
          <span className="ns-ticker-label">{workspace.name}</span>
          <span className="ns-ticker-role">{workspace.role.toUpperCase()} ACCESS</span>
        </div>
      </header>

      {notice && <div className="notice ns-notice" role="status" aria-live="polite"><span>{notice}</span><button type="button" onClick={() => setNotice('')} aria-label="Dismiss notification"><X size={15} /></button></div>}

      <div className="content ns-page">
        {section === 'overview' && <Overview
          companies={companies} contacts={contacts} deals={deals} tasks={tasks}
          activities={activities} totalPipeline={totalPipeline} loading={loading} workspaceName={workspace.name}
          onNavigate={navigateTo} onCreate={setShowForm}
        />}
        {section === 'prospecting' && <Prospecting workspace={workspace} onNotice={setNotice} />}
        {section === 'activities' && <ActivityFeed activities={visibleActivities} memberById={memberById} companyById={companyById} contactById={contactById} loading={loading} workspaceName={workspace.name} />}
        {section === 'team' && <TeamPanel members={visibleMembers} loading={loading} workspaceName={workspace.name} />}
        {section === 'settings' && <WorkspaceSettings workspace={workspace} userEmail={session.user.email || ''} memberCount={members.length} />}
        {(['contacts', 'companies', 'deals', 'tasks'] as Section[]).includes(section) && <section className="data-section">
          <div className="section-heading ns-page-heading">
            <div><div className="ns-eyebrow">{groupName}</div><h2>{currentTitle}</h2><p className="muted">Manage {currentTitle.toLowerCase()} for {workspace.name}.</p></div>
            {addKind && <button className="button primary" onClick={() => setShowForm(addKind)}><Plus size={16} /> Add {addKind}</button>}
          </div>
          {loading ? <div className="empty-state"><LoaderCircle className="spin" /> Loading records…</div> : <DataTable section={section} contacts={visibleContacts} companies={visibleCompanies} deals={visibleDeals} tasks={visibleTasks} companyById={companyById} />}
        </section>}
      </div>
    </main>

    {showForm && <RecordModal kind={showForm} companies={companies} onClose={() => setShowForm(null)} onSubmit={addRecord} />}
    {commandOpen && <div className="command-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setCommandOpen(false) }}>
      <Command className="command-box" loop>
        <div className="command-input-wrap"><Search size={18} /><Command.Input autoFocus placeholder="Search RINGO Connect…" /><kbd>ESC</kbd></div>
        <Command.List>
          <Command.Empty>No matching pages or actions.</Command.Empty>
          <Command.Group heading="Navigate">
            {navItems.map(item => <Command.Item key={item.id} value={item.label} onSelect={() => navigateTo(item.id)}>
              <item.icon size={16} /><span>{item.label}</span><kbd>↵</kbd>
            </Command.Item>)}
          </Command.Group>
          <Command.Group heading="Create">
            {(['company', 'contact', 'deal', 'task'] as FormKind[]).map(kind => <Command.Item key={kind} value={'Create ' + kind} onSelect={() => { setShowForm(kind); setCommandOpen(false) }}>
              <Plus size={16} /><span>New {kind}</span>
            </Command.Item>)}
          </Command.Group>
        </Command.List>
      </Command>
    </div>}
  </div>
}

function Overview({ companies, contacts, deals, tasks, activities, totalPipeline, loading, workspaceName, onNavigate, onCreate }: {
  companies: Company[]
  contacts: Contact[]
  deals: Deal[]
  tasks: Task[]
  activities: ActivityItem[]
  totalPipeline: number
  loading: boolean
  workspaceName: string
  onNavigate: (section: Section) => void
  onCreate: (kind: FormKind) => void
}) {
  const openDeals = deals.filter(deal => !['won', 'lost'].includes(deal.stage))
  const openTasks = tasks.filter(task => task.status !== 'done').sort((a, b) => {
    if (!a.due_at) return 1
    if (!b.due_at) return -1
    return new Date(a.due_at).getTime() - new Date(b.due_at).getTime()
  })
  const stages = ['qualification', 'proposal', 'negotiation', 'won']
  const stageTone: Record<string, string> = { qualification: 'gold', proposal: 'teal', negotiation: 'violet', won: 'green' }
  const metrics = [
    { label: 'Companies', value: companies.length, icon: Building2, note: 'Accounts in this workspace', tone: 'gold' },
    { label: 'Contacts', value: contacts.length, icon: ContactRound, note: 'People in your network', tone: 'teal' },
    { label: 'Open deals', value: openDeals.length, icon: Handshake, note: formatMoney(totalPipeline) + ' in pipeline', tone: 'violet' },
    { label: 'Open tasks', value: openTasks.length, icon: CheckSquare, note: 'Across your team', tone: 'green' },
  ]
  const dateText = (value: string) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value))
  const recent = activities.slice(0, 6)

  return <div className="ringo-dashboard">
    <div className="ns-page-heading dashboard-heading">
      <div>
        <div className="ns-eyebrow">WORKSPACE OVERVIEW</div>
        <h1>Business at a glance</h1>
        <p>{workspaceName} — customers, pipeline and priorities in one place.</p>
      </div>
      <div className="dashboard-actions">
        <button type="button" className="button secondary" onClick={() => onNavigate('activities')}><Activity size={15} /> Activity</button>
        <button type="button" className="button primary" onClick={() => onCreate('company')}><Plus size={16} /> Add company</button>
      </div>
    </div>

    <div className="metric-grid ns-metric-grid">
      {metrics.map(metric => <article className={'metric-card ns-metric ' + metric.tone} key={metric.label}>
        <div className="metric-top"><span>{metric.label}</span><span className="metric-icon"><metric.icon size={17} strokeWidth={1.8} /></span></div>
        <div className="metric-value ns-mono">{loading ? '—' : metric.value.toLocaleString()}</div>
        <div className="metric-detail">{metric.note}</div>
      </article>)}
    </div>

    <div className="cockpit-grid">
      <section className="panel ns-panel pipeline-panel">
        <div className="panel-head">
          <div><div className="ns-eyebrow">REVENUE</div><h3>Deal pipeline</h3></div>
          <button type="button" className="ns-text-action" onClick={() => onNavigate('deals')}>View deals <ChevronRight size={14} /></button>
        </div>
        <div className="pipeline-summary">
          <div><small>OPEN PIPELINE VALUE</small><strong className="ns-mono">{formatMoney(totalPipeline)}</strong></div>
          <span className="pipeline-summary-count">{openDeals.length} open {openDeals.length === 1 ? 'deal' : 'deals'}</span>
        </div>
        <div className="pipeline-stages">
          {stages.map(stage => {
            const stageDeals = deals.filter(deal => deal.stage === stage)
            const value = stageDeals.reduce((sum, deal) => sum + Number(deal.amount || 0), 0)
            const ratio = totalPipeline > 0 ? Math.min(100, value / totalPipeline * 100) : 0
            return <div className="pipeline-stage" key={stage}>
              <div className="pipeline-stage-label"><span className={'stage-dot ' + stageTone[stage]} /><span>{stage}</span><strong className="ns-mono">{formatMoney(value)}</strong></div>
              <div className="pipeline-track"><i className={stageTone[stage]} style={{ width: ratio + '%' }} /></div>
              <small>{stageDeals.length} {stageDeals.length === 1 ? 'deal' : 'deals'}</small>
            </div>
          })}
        </div>
        {deals.length === 0 && <div className="panel-empty-inline">Your pipeline is ready. Add a deal to start tracking potential revenue.</div>}
      </section>

      <section className="panel ns-panel focus-panel">
        <div className="panel-head">
          <div><div className="ns-eyebrow">WHAT’S NEXT</div><h3>Priority tasks</h3></div>
          <button type="button" className="ns-count-badge" onClick={() => onNavigate('tasks')}>{openTasks.length}</button>
        </div>
        {openTasks.length === 0 ? <div className="panel-empty"><CheckSquare size={22} /><strong>Nothing waiting on you</strong><span>Create a task to keep the next step visible.</span><button type="button" className="ns-text-action" onClick={() => onCreate('task')}>Create a task <ChevronRight size={14} /></button></div> :
          <div className="priority-list">{openTasks.slice(0, 5).map(task => <article className="priority-item" key={task.id}>
            <span className={'priority-mark ' + task.priority} />
            <div className="priority-copy"><strong>{task.title}</strong><small>{task.due_at ? 'Due ' + dateText(task.due_at) : 'No due date'} · {task.priority} priority</small></div>
            <Clock3 size={15} />
          </article>)}</div>}
        {openTasks.length > 0 && <button type="button" className="panel-footer-link" onClick={() => onNavigate('tasks')}>Open task list <ChevronRight size={14} /></button>}
      </section>
    </div>

    <div className="cockpit-grid lower">
      <section className="panel ns-panel activity-panel">
        <div className="panel-head">
          <div><div className="ns-eyebrow">WORKSPACE LOG</div><h3>Recent activity</h3></div>
          <button type="button" className="ns-text-action" onClick={() => onNavigate('activities')}>View all <ChevronRight size={14} /></button>
        </div>
        {recent.length === 0 ? <div className="panel-empty-inline">New companies, contacts, deals and tasks will appear here as your workspace becomes active.</div> :
          <div className="recent-list">{recent.map(item => <article className="recent-item" key={item.id}>
            <span className="recent-icon"><Activity size={15} /></span>
            <div><strong>{item.summary}</strong><small>{item.activity_type.replaceAll('_', ' ')} · {dateText(item.created_at)}</small></div>
          </article>)}</div>}
      </section>

      <section className="panel ns-panel quick-panel">
        <div className="panel-head"><div><div className="ns-eyebrow">QUICK CREATE</div><h3>Move work forward</h3></div></div>
        <div className="quick-actions">
          <button type="button" onClick={() => onCreate('company')}><span><Building2 size={16} /></span><b>Company</b><small>Add an account</small></button>
          <button type="button" onClick={() => onCreate('contact')}><span><ContactRound size={16} /></span><b>Contact</b><small>Add a person</small></button>
          <button type="button" onClick={() => onCreate('deal')}><span><Handshake size={16} /></span><b>Deal</b><small>Track revenue</small></button>
          <button type="button" onClick={() => onCreate('task')}><span><CheckSquare size={16} /></span><b>Task</b><small>Set a next step</small></button>
        </div>
      </section>
    </div>
  </div>
}

const crmTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text },
})

type CRMTableRow = {
  id: string
  primary: string
  secondary?: string
  company?: string
  email?: string
  stage?: string
  value?: string
  status?: string
  priority?: string
  due?: string
  industry?: string
  website?: string
  location?: string
}

function DataTable({ section, contacts, companies, deals, tasks, companyById }: {
  section: Section; contacts: Contact[]; companies: Company[]; deals: Deal[]; tasks: Task[]; companyById: Map<string, string>
}) {
  const [sorting, setSorting] = useState<SortingState>([])
  const rows = useMemo<CRMTableRow[]>(() => {
    if (section === 'contacts') return contacts.map(c => ({
      id: c.id,
      primary: (c.first_name + ' ' + c.last_name).trim(),
      secondary: c.title || 'Contact',
      company: c.company_id ? companyById.get(c.company_id) || '—' : '—',
      email: c.email || '—',
      stage: c.lifecycle_stage,
    }))
    if (section === 'companies') return companies.map(c => ({
      id: c.id,
      primary: c.name,
      secondary: c.industry || 'Company',
      industry: c.industry || '—',
      website: c.website || '—',
      location: c.location || '—',
    }))
    if (section === 'deals') return deals.map(d => ({
      id: d.id,
      primary: d.title,
      secondary: d.company_id ? companyById.get(d.company_id) || 'Opportunity' : 'Opportunity',
      company: d.company_id ? companyById.get(d.company_id) || '—' : '—',
      stage: d.stage,
      value: formatMoney(Number(d.amount), d.currency),
    }))
    return tasks.map(t => ({
      id: t.id,
      primary: t.title,
      secondary: t.due_at ? 'Due ' + new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(t.due_at)) : 'No due date',
      status: t.status,
      priority: t.priority,
      due: t.due_at ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(t.due_at)) : '—',
    }))
  }, [section, contacts, companies, deals, tasks, companyById])

  const columns = useMemo<ColumnDef<typeof crmTableFeatures, CRMTableRow>[]>(() => {
    const primary: ColumnDef<typeof crmTableFeatures, CRMTableRow> = {
      accessorKey: 'primary',
      header: section === 'companies' ? 'Company' : section === 'contacts' ? 'Contact' : section === 'deals' ? 'Deal' : 'Task',
      cell: info => <div className="entity-cell"><span className="entity-mark">{String(info.getValue() || '•').slice(0, 1).toUpperCase()}</span><span><strong>{String(info.getValue() || '—')}</strong><small>{info.row.original.secondary || ''}</small></span></div>,
    }
    if (section === 'contacts') return [primary,
      { accessorKey: 'company', header: 'Company' },
      { accessorKey: 'email', header: 'Work email' },
      { accessorKey: 'stage', header: 'Lifecycle', cell: info => <span className="status-pill">{String(info.getValue() || '—')}</span> },
    ]
    if (section === 'companies') return [primary,
      { accessorKey: 'industry', header: 'Industry' },
      { accessorKey: 'website', header: 'Website' },
      { accessorKey: 'location', header: 'Location' },
    ]
    if (section === 'deals') return [primary,
      { accessorKey: 'company', header: 'Company' },
      { accessorKey: 'stage', header: 'Stage', cell: info => <span className={'status-pill stage-' + String(info.getValue() || '').toLowerCase()}>{String(info.getValue() || '—')}</span> },
      { accessorKey: 'value', header: 'Value', cell: info => <strong className="ns-mono">{String(info.getValue() || '—')}</strong> },
    ]
    return [primary,
      { accessorKey: 'status', header: 'Status', cell: info => <span className="status-pill">{String(info.getValue() || '—')}</span> },
      { accessorKey: 'priority', header: 'Priority', cell: info => <span className={'priority-label ' + String(info.getValue() || '').toLowerCase()}>{String(info.getValue() || '—')}</span> },
      { accessorKey: 'due', header: 'Due date' },
    ]
  }, [section])

  const table = useTable({
    features: crmTableFeatures,
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
  })

  if (rows.length === 0) {
    const copy = {
      contacts: ['No contacts yet', 'Add a contact to start building useful relationships.'],
      companies: ['No companies yet', 'Add your first account to organise customer records.'],
      deals: ['No deals yet', 'Create a deal to track the value and stage of an opportunity.'],
      tasks: ['No tasks yet', 'Create a next step so important follow-ups stay visible.'],
    }[section as 'contacts' | 'companies' | 'deals' | 'tasks']
    return <div className="panel ns-empty-records"><span className="ns-empty-icon"><ContactRound size={21} /></span><strong>{copy[0]}</strong><p>{copy[1]}</p></div>
  }

  return <div className="table-wrap ns-table-wrap">
    <table className="ns-table">
      <thead><tr>{table.getHeaderGroups().map(group => group.headers.map(header => <th key={header.id}>
        {header.isPlaceholder ? null : <button type="button" className="table-sort" onClick={header.column.getToggleSortingHandler()}>
          <table.FlexRender header={header} />
          <span aria-hidden="true">{header.column.getIsSorted() === 'asc' ? '↑' : header.column.getIsSorted() === 'desc' ? '↓' : '↕'}</span>
        </button>}
      </th>))}</tr></thead>
      <tbody>{table.getRowModel().rows.map(row => <tr key={row.id} data-row-id={row.original.id}>
        {row.getVisibleCells().map(cell => <td key={cell.id}>{cell.column.columnDef.cell ? <table.FlexRender cell={cell} /> : String(cell.getValue() ?? '—')}</td>)}
      </tr>)}</tbody>
    </table>
    <div className="table-footer"><span>{rows.length} {rows.length === 1 ? 'record' : 'records'}</span><span>Click a column heading to sort</span></div>
  </div>
}

function ActivityFeed({ activities, memberById, companyById, contactById, loading, workspaceName }: {
  activities: ActivityItem[]
  memberById: Map<string, string>
  companyById: Map<string, string>
  contactById: Map<string, string>
  loading: boolean
  workspaceName: string
}) {
  return <section className="data-section">
    <div className="section-heading"><div><div className="eyebrow">WORKSPACE TIMELINE</div><h2>Activities</h2><p className="muted">A shared history of CRM activity across {workspaceName}.</p></div><span className="panel-count">{activities.length} entries</span></div>
    {loading ? <div className="empty-state"><LoaderCircle className="spin" /> Loading activity...</div> :
      activities.length === 0
        ? <div className="panel prospecting-empty"><div className="empty-icon"><Activity size={22} /></div><strong>No activities recorded yet</strong><p>Company and contact creation, deal creation and stage changes, and task creation and status changes will appear here automatically.</p></div>
        : <div className="panel activity-feed">{activities.map(item => {
            const related = item.contact_id ? contactById.get(item.contact_id) : item.company_id ? companyById.get(item.company_id) : null
            return <article className="task-row activity-row" key={item.id}>
              <div className="activity-type-icon"><Activity size={16} /></div>
              <div className="task-info"><strong>{item.summary}</strong><small>{item.activity_type.replaceAll('_', ' ')}{related ? ' · ' + related : ''} · {item.actor_id ? memberById.get(item.actor_id) || 'Team member' : 'System'}</small></div>
              <time className="task-clock" dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time>
            </article>
          })}</div>}
  </section>
}

function TeamPanel({ members, loading, workspaceName }: {
  members: WorkspaceMember[]
  loading: boolean
  workspaceName: string
}) {
  return <section className="data-section">
    <div className="section-heading"><div><div className="eyebrow">PEOPLE & PERMISSIONS</div><h2>Team</h2><p className="muted">Workspace members and their access in {workspaceName}.</p></div><span className="panel-count">{members.length} members</span></div>
    {loading ? <div className="empty-state"><LoaderCircle className="spin" /> Loading team...</div> :
      <div className="table-wrap"><table><thead><tr><th>MEMBER</th><th>EMAIL</th><th>ROLE</th><th>JOINED</th></tr></thead><tbody>
        {members.map(member => <tr key={member.user_id}>
          <td><strong>{member.full_name}</strong></td>
          <td>{member.email || '—'}</td>
          <td><span className="status-pill">{member.role}</span></td>
          <td>{new Date(member.joined_at).toLocaleDateString()}</td>
        </tr>)}
      </tbody></table>{members.length === 0 && <EmptyTable label="No workspace members" detail="Create or join a workspace to see its team." />}</div>
    }
  </section>
}

function WorkspaceSettings({ workspace, userEmail, memberCount }: {
  workspace: Workspace
  userEmail: string
  memberCount: number
}) {
  return <section className="data-section">
    <div className="section-heading"><div><div className="eyebrow">WORKSPACE PREFERENCES</div><h2>Settings</h2><p className="muted">Your workspace and account information.</p></div></div>
    <div className="settings-grid">
      <section className="panel settings-card"><div className="eyebrow">WORKSPACE PROFILE</div><h3>{workspace.name}</h3><div className="settings-row"><span>Workspace slug</span><strong>{workspace.slug}</strong></div><div className="settings-row"><span>Your role</span><span className="status-pill">{workspace.role}</span></div><div className="settings-row"><span>Team members</span><strong>{memberCount}</strong></div></section>
      <section className="panel settings-card"><div className="eyebrow">YOUR ACCOUNT</div><h3>Signed-in account</h3><div className="settings-row"><span>Email</span><strong>{userEmail || '—'}</strong></div><div className="settings-row"><span>Workspace data</span><strong>Isolated by workspace</strong></div><p className="muted settings-note">Changes to membership, billing, and workspace identity will be managed here in a later release.</p></section>
    </div>
  </section>
}

function EmptyTable({ label, detail }: { label: string; detail: string }) {
  return <div className="empty-state"><div className="empty-icon"><ContactRound size={22} /></div><strong>{label}</strong><p>{detail}</p></div>
}

function RecordModal({ kind, companies, onClose, onSubmit }: { kind: FormKind; companies: Company[]; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const title = { contact: 'Add contact', company: 'Add company', deal: 'Add deal', task: 'Add task' }[kind]
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="modal-card"><div className="modal-head"><div><div className="eyebrow">WORKSPACE RECORD</div><h2>{title}</h2></div><button className="icon-button" onClick={onClose}><X size={18} /></button></div>
    <form className="form-stack modal-form" onSubmit={onSubmit}>
      {kind === 'company' && <><label>Company name<input name="name" required autoFocus placeholder="Company name" /></label><label>Website<input name="website" placeholder="https://company.com" /></label><div className="two-fields"><label>Industry<input name="industry" placeholder="Technology" /></label><label>Location<input name="location" placeholder="City, country" /></label></div></>}
      {kind === 'contact' && <><div className="two-fields"><label>First name<input name="first_name" required autoFocus placeholder="First name" /></label><label>Last name<input name="last_name" required placeholder="Last name" /></label></div><label>Work email<input name="email" type="email" placeholder="name@company.com" /></label><div className="two-fields"><label>Job title<input name="title" placeholder="Head of Sales" /></label><label>Phone<input name="phone" placeholder="+1 555 0100" /></label></div><label>Company<select name="company_id"><option value="">No company linked</option>{companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label></>}
      {kind === 'deal' && <><label>Deal name<input name="title" required autoFocus placeholder="New business opportunity" /></label><div className="two-fields"><label>Value<input name="amount" type="number" min="0" step="0.01" defaultValue="0" /></label><label>Stage<select name="stage"><option value="qualification">Qualification</option><option value="proposal">Proposal</option><option value="negotiation">Negotiation</option><option value="won">Won</option><option value="lost">Lost</option></select></label></div><label>Company<select name="company_id"><option value="">No company linked</option>{companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label></>}
      {kind === 'task' && <><label>Task title<input name="title" required autoFocus placeholder="Follow up with prospect" /></label><label>Description<textarea name="description" rows={3} placeholder="Add helpful context..." /></label><div className="two-fields"><label>Priority<select name="priority"><option value="medium">Medium</option><option value="low">Low</option><option value="high">High</option></select></label><label>Due date<input name="due_at" type="datetime-local" /></label></div></>}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button className="button primary"><Plus size={16} /> Save {kind}</button></div>
    </form>
  </section></div>
}


async function invokeScraper<T>(workspaceId: string, body: Record<string, unknown>): Promise<T> {
  const { data, error: invocationError } = await supabase.functions.invoke<T>('scraper-integration', {
    body: { workspace_id: workspaceId, ...body },
  })
  if (invocationError) throw new Error(invocationError.message || 'The secure Scraper request failed.')
  if (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string') {
    throw new Error(data.error)
  }
  return data as T
}

type ProspectingCampaign = {
  id: string
  name: string
  industry: string
  location: string
  providers: string[]
  status: string
  created_at: string
}

type ProspectingRun = {
  id: string
  campaign_id: string
  status: string
  requested_limit: number
  providers: string[]
  discovered_count: number
  inserted_count: number
  updated_count: number
  provider_logs: Array<Record<string, unknown>>
  error_message: string | null
  created_at: string
}

type ProspectingResult = {
  id: string
  company_name: string
  website: string | null
  industry: string | null
  city: string | null
  region: string | null
  country: string | null
  phones: string[]
  emails: string[]
  source_names: string[]
  score: number
  qualification_status: string
  review_status: string
}

const discoveryProviders = [
  { name: 'Geoapify', detail: 'Local business discovery' },
  { name: 'Foursquare Places', detail: 'Places and business listings' },
  { name: 'OpenStreetMap / Overpass', detail: 'Open geographic business data' },
  { name: 'Overture Maps', detail: 'Open company and place data' },
]

function Prospecting({ workspace, onNotice }: {
  workspace: Workspace
  onNotice: (message: string) => void
}) {
  const [campaigns, setCampaigns] = useState<ProspectingCampaign[]>([])
  const [results, setResults] = useState<ProspectingResult[]>([])
  const [activeCampaignId, setActiveCampaignId] = useState<string | null>(null)
  const [latestRun, setLatestRun] = useState<ProspectingRun | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [runningCampaignId, setRunningCampaignId] = useState<string | null>(null)
  const [selectingRunCampaignId, setSelectingRunCampaignId] = useState<string | null>(null)
  const [runProviders, setRunProviders] = useState<string[]>([])
  const [showCreate, setShowCreate] = useState(false)
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [industry, setIndustry] = useState('')
  const [location, setLocation] = useState('')
  const [providers, setProviders] = useState<string[]>(['OpenStreetMap / Overpass'])
  const [connectionState, setConnectionState] = useState<'checking' | 'connected' | 'unavailable'>('checking')
  const [error, setError] = useState('')

  const checkConnection = useCallback(async () => {
    setConnectionState('checking')
    try {
      await invokeScraper<{ connected: boolean }>(workspace.id, { action: 'handshake' })
      setConnectionState('connected')
    } catch {
      setConnectionState('unavailable')
    }
  }, [workspace.id])

  const loadCampaigns = useCallback(async () => {
    setLoading(true)
    try {
      const data = await invokeScraper<ProspectingCampaign[]>(workspace.id, { action: 'list_campaigns' })
      setCampaigns(Array.isArray(data) ? data : [])
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load prospecting campaigns.')
      setCampaigns([])
    } finally {
      setLoading(false)
    }
  }, [workspace.id])

  useEffect(() => {
    void loadCampaigns()
    void checkConnection()
  }, [loadCampaigns, checkConnection])

  function toggleProvider(provider: string) {
    setProviders(current => current.includes(provider)
      ? current.filter(item => item !== provider)
      : current.length < 4 ? [...current, provider] : current)
  }

  async function createCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (providers.length === 0) { setError('Select at least one discovery provider.'); return }
    setSaving(true)
    setError('')
    try {
      await invokeScraper<ProspectingCampaign>(
        workspace.id,
        editingCampaignId
          ? {
              action: 'update_campaign',
              campaign_id: editingCampaignId,
              payload: {
                name: name.trim(),
                industry: industry.trim(),
                location: location.trim(),
                providers,
              },
            }
          : {
              action: 'create_campaign',
              payload: {
                name: name.trim(),
                industry: industry.trim(),
                location: location.trim(),
                providers,
                targeting: {},
                status: 'draft',
              },
            },
      )
      setName('')
      setIndustry('')
      setLocation('')
      setProviders(['OpenStreetMap / Overpass'])
      setEditingCampaignId(null)
      setShowCreate(false)
      await loadCampaigns()
      onNotice(editingCampaignId ? 'Prospecting campaign updated.' : 'Prospecting campaign saved in your isolated workspace.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Campaign could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  async function loadResults(campaignId: string) {
    setActiveCampaignId(campaignId)
    setError('')
    try {
      const data = await invokeScraper<ProspectingResult[]>(workspace.id, {
        action: 'list_results',
        campaign_id: campaignId,
        limit: 200,
      })
      setResults(Array.isArray(data) ? data : [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load prospecting results.')
      setResults([])
    }
  }

  async function runCampaign(campaign: ProspectingCampaign, selectedProviders: string[]) {
    if (connectionState !== 'connected' || runningCampaignId) return
    if (selectedProviders.length === 0) { setError('Select at least one provider for this run.'); return }
    setRunningCampaignId(campaign.id)
    setActiveCampaignId(campaign.id)
    setLatestRun(null)
    setResults([])
    setError('')
    try {
      const created = await invokeScraper<ProspectingRun>(workspace.id, {
        action: 'create_run',
        campaign_id: campaign.id,
        payload: {
          requested_limit: 50,
          providers: selectedProviders,
          idempotency_key: crypto.randomUUID(),
        },
      })
      setSelectingRunCampaignId(null)
      setRunProviders([])
      setLatestRun(created)
      let current = created
      for (let attempt = 0; attempt < 45 && ['queued', 'running'].includes(current.status); attempt += 1) {
        await new Promise(resolve => window.setTimeout(resolve, 2000))
        current = await invokeScraper<ProspectingRun>(workspace.id, { action: 'get_run', run_id: created.id })
        setLatestRun(current)
      }
      if (current.status === 'completed') {
        await loadResults(campaign.id)
        onNotice(`Discovery completed. ${current.discovered_count} companies found.`)
      } else if (current.status === 'failed') {
        setError(current.error_message || 'Discovery failed. Review the provider activity.')
      } else if (current.status === 'cancelled') {
        onNotice('Discovery run was cancelled.')
      } else {
        setError('Discovery is still processing. Refresh this campaign to check its status.')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Discovery could not be started.')
    } finally {
      setRunningCampaignId(null)
    }
  }

  async function reviewResult(resultId: string, reviewStatus: 'approved' | 'rejected') {
    try {
      await invokeScraper<ProspectingResult>(workspace.id, {
        action: 'review_result',
        result_id: resultId,
        payload: { review_status: reviewStatus },
      })
      if (activeCampaignId) await loadResults(activeCampaignId)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The prospect review could not be saved.')
    }
  }

  const activeCampaign = campaigns.find(campaign => campaign.id === activeCampaignId)

  async function importResult(resultId: string) {
    try {
      const imported = await invokeScraper<{ imported: boolean; already_imported?: boolean; company_id?: string; contacts_imported?: number }>(
        workspace.id,
        { action: 'import_result', result_id: resultId },
      )
      if (activeCampaignId) await loadResults(activeCampaignId)
      onNotice(imported.already_imported
        ? 'This prospect was already imported into your CRM.'
        : `Company imported into CRM. ${imported.contacts_imported || 0} contacts imported.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The prospect could not be imported into your CRM.')
    }
  }

  return <section className="prospecting-page">
    <div className="section-heading prospecting-heading">
      <div>
        <div className="eyebrow">DISCOVER YOUR NEXT CUSTOMER</div>
        <h2>Prospecting</h2>
        <p className="muted">Build targeted company lists and bring reviewed opportunities into your CRM.</p>
      </div>
      <button className="button primary" onClick={() => {
        if (showCreate && !editingCampaignId) {
          setShowCreate(false)
          return
        }
        setEditingCampaignId(null)
        setName('')
        setIndustry('')
        setLocation('')
        setProviders(['OpenStreetMap / Overpass'])
        setShowCreate(true)
      }}>
        <Plus size={17} /> New campaign
      </button>
    </div>

    <div className="prospecting-status">
      <div className="prospecting-status-icon"><Radar size={20} /></div>
      <div className="prospecting-status-copy">
        <strong>{connectionState === 'connected' ? 'RINGO Scraper is connected' : connectionState === 'checking' ? 'Checking secure Scraper connection' : 'RINGO Scraper is not connected yet'}</strong>
        <p>{connectionState === 'connected'
          ? 'Campaigns, discovery runs, and prospect results are managed through the workspace-secured Scraper API.'
          : 'The secure server connection must be configured before discovery can run. Your existing CRM data remains separate.'}</p>
      </div>
      <span className="integration-badge"><i /> {connectionState === 'connected' ? 'Connected' : connectionState === 'checking' ? 'Checking' : 'Setup required'}</span>
    </div>

    {error && <div className="alert error">{error}</div>}

    {showCreate && <section className="panel prospecting-form-panel">
      <div className="panel-head"><div><div className="eyebrow">CAMPAIGN SETUP</div><h3>{editingCampaignId ? 'Edit prospecting campaign' : 'Create a prospecting campaign'}</h3></div></div>
      <form className="form-stack prospecting-form" onSubmit={createCampaign}>
        <div className="two-fields">
          <label>Campaign name<input value={name} onChange={e => setName(e.target.value)} required minLength={2} maxLength={160} placeholder="Houston HVAC decision makers" /></label>
          <label>Industry<input value={industry} onChange={e => setIndustry(e.target.value)} required minLength={2} maxLength={100} placeholder="HVAC, roofing, SaaS..." /></label>
        </div>
        <label>Target location<input value={location} onChange={e => setLocation(e.target.value)} required minLength={2} maxLength={180} placeholder="Houston, Texas, United States" /></label>
        <div className="provider-picker">
          <div className="provider-picker-head"><div><strong>Discovery providers</strong><p>Select the sources this campaign can use. Only the selected providers will run.</p></div><span>{providers.length} selected</span></div>
          <div className="provider-grid">
            {discoveryProviders.map(provider => <label className={providers.includes(provider.name) ? 'provider-option selected' : 'provider-option'} key={provider.name}>
              <input type="checkbox" checked={providers.includes(provider.name)} onChange={() => toggleProvider(provider.name)} />
              <span className="provider-check">{providers.includes(provider.name) ? <Check size={13} /> : null}</span>
              <span className="provider-option-copy"><strong>{provider.name}</strong><small>{provider.detail}</small></span>
            </label>)}
          </div>
        </div>
        <div className="prospecting-form-actions">
          <button type="button" className="button secondary" onClick={() => { setShowCreate(false); setEditingCampaignId(null) }}>Cancel</button>
          <button className="button primary" disabled={saving || providers.length === 0}>{saving ? <LoaderCircle className="spin" size={16} /> : <Plus size={16} />} {editingCampaignId ? 'Save changes' : 'Save campaign'}</button>
        </div>
      </form>
    </section>}

    <div className="prospecting-list-head"><div><div className="eyebrow">YOUR WORKSPACE</div><h3>Campaigns</h3></div><span className="panel-count">{campaigns.length} total</span></div>
    {loading ? <div className="empty-state"><LoaderCircle className="spin" /> Loading campaigns...</div> :
      campaigns.length === 0 ? <div className="panel prospecting-empty"><div className="empty-icon"><Radar size={22} /></div><strong>No prospecting campaigns yet</strong><p>Create a campaign and choose which discovery providers it should use.</p><button className="button secondary" onClick={() => setShowCreate(true)}><Plus size={15} /> Create first campaign</button></div> :
      <div className="prospecting-campaign-grid">{campaigns.map(campaign => <article className="panel prospecting-campaign-card" key={campaign.id}>
        <div className="campaign-card-top"><span className="campaign-icon"><Radar size={17} /></span><span className="campaign-status">{campaign.status}</span></div>
        <h3>{campaign.name}</h3><p className="campaign-industry">{campaign.industry} <span>·</span> {campaign.location}</p>
        <div className="campaign-provider-list">{campaign.providers.map(provider => <span key={provider}>{provider}</span>)}</div>
        <div className="campaign-card-foot"><span>Created {new Date(campaign.created_at).toLocaleDateString()}</span><span>{runningCampaignId === campaign.id ? 'Discovery running' : 'Workspace campaign'}</span></div>
        <div className="prospecting-form-actions">
          <button className="button secondary" onClick={() => {
            setEditingCampaignId(campaign.id)
            setName(campaign.name)
            setIndustry(campaign.industry)
            setLocation(campaign.location)
            setProviders(campaign.providers)
            setShowCreate(true)
            setError('')
          }}>Edit</button>
          <button className="button secondary" onClick={() => void loadResults(campaign.id)}>View prospects</button>
          <button className="button primary" disabled={connectionState !== 'connected' || runningCampaignId !== null || campaign.status === 'archived'} onClick={() => {
            setSelectingRunCampaignId(current => current === campaign.id ? null : campaign.id)
            setRunProviders([])
            setError('')
          }}>
            <Radar size={15} /> Choose providers
          </button>
        </div>
        {selectingRunCampaignId === campaign.id && <div className="provider-picker run-provider-picker">
          <div className="provider-picker-head"><div><strong>Choose providers for this run</strong><p>Only sources saved on this campaign are available. Select one or more.</p></div><span>{runProviders.length} selected</span></div>
          <div className="provider-grid">
            {campaign.providers.map(provider => <label className={runProviders.includes(provider) ? 'provider-option selected' : 'provider-option'} key={provider}>
              <input type="checkbox" checked={runProviders.includes(provider)} onChange={() => setRunProviders(current => current.includes(provider) ? current.filter(item => item !== provider) : [...current, provider])} />
              <span className="provider-check">{runProviders.includes(provider) ? <Check size={13} /> : null}</span>
              <span className="provider-option-copy"><strong>{provider}</strong><small>Use in this discovery run</small></span>
            </label>)}
          </div>
          <div className="prospecting-form-actions">
            <button className="button secondary" onClick={() => { setSelectingRunCampaignId(null); setRunProviders([]) }}>Cancel</button>
            <button className="button primary" disabled={runProviders.length === 0 || runningCampaignId !== null} onClick={() => void runCampaign(campaign, runProviders)}>
              <Radar size={15} /> Start selected providers
            </button>
          </div>
        </div>}
      </article>)}</div>
    }

    {latestRun && <section className="panel prospecting-results-panel">
      <div className="panel-head">
        <div><div className="eyebrow">LATEST DISCOVERY RUN</div><h3>{activeCampaign?.name || 'Campaign run'}</h3></div>
        <span className="campaign-status">{latestRun.status}</span>
      </div>
      <div className="prospecting-run-stats">
        <span><strong>{latestRun.discovered_count}</strong> discovered</span>
        <span><strong>{latestRun.inserted_count}</strong> new</span>
        <span><strong>{latestRun.updated_count}</strong> updated</span>
      </div>
      {latestRun.error_message && <div className="alert error">{latestRun.error_message}</div>}
      {latestRun.provider_logs?.length > 0 && <div className="provider-log-list">{latestRun.provider_logs.slice(-8).map((log, index) => <div key={index}><strong>{String(log.provider || 'Provider')}</strong><span>{String(log.status || '—')}</span><small>{String(log.message || log.location || '')}</small></div>)}</div>}
    </section>}

    {activeCampaignId && <section className="panel prospecting-results-panel">
      <div className="panel-head">
        <div><div className="eyebrow">PROSPECT REVIEW</div><h3>{activeCampaign?.name || 'Campaign results'}</h3></div>
        <span className="panel-count">{results.length} prospects</span>
      </div>
      {results.length === 0 ? <div className="prospecting-empty"><strong>No prospects available yet</strong><p>Run discovery or refresh the campaign results after a completed run.</p></div> :
        <div className="table-wrap"><table><thead><tr><th>COMPANY</th><th>INDUSTRY</th><th>SCORE</th><th>SOURCE</th><th>REVIEW</th><th>ACTIONS</th></tr></thead><tbody>
          {results.map(result => <tr key={result.id}>
            <td><strong>{result.company_name}</strong><small>{result.website || [result.city, result.region, result.country].filter(Boolean).join(', ') || '—'}</small></td>
            <td>{result.industry || '—'}</td>
            <td>{result.score}</td>
            <td>{result.source_names.join(', ') || '—'}</td>
            <td><span className="status-pill">{result.review_status}</span></td>
            <td>{result.review_status === 'pending' ? <div className="prospecting-form-actions"><button className="button secondary" onClick={() => void reviewResult(result.id, 'rejected')}>Reject</button><button className="button primary" onClick={() => void reviewResult(result.id, 'approved')}>Approve</button></div> : result.review_status === 'approved' ? <button className="button primary" onClick={() => void importResult(result.id)}>Import to CRM</button> : result.review_status === 'imported' ? 'Imported' : 'Rejected'}</td>
          </tr>)}
        </tbody></table></div>
      }
    </section>}
  </section>
}
