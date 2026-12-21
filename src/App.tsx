import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, Building2, Check, CheckSquare,
  ChevronDown, CircleHelp, Clock3, ContactRound, Handshake, LayoutDashboard,
  LoaderCircle, LogOut, Mail, Menu, Pencil, Plus, Search, Settings2, Shield,
  Sparkles, Trash2, UserPlus, Users, UsersRound, Radar, X,
} from 'lucide-react'
import { supabase } from './lib/supabase'

type Workspace = { id: string; name: string; slug: string; role: string }
type Company = { id: string; name: string; website: string | null; industry: string | null; location: string | null }
type Contact = { id: string; first_name: string; last_name: string; email: string | null; title: string | null; company_id: string | null; lifecycle_stage: string }
type Deal = { id: string; title: string; stage: string; amount: number; currency: string; company_id: string | null }
type Task = { id: string; title: string; status: string; priority: string; due_at: string | null }
type WorkspaceMember = { user_id: string; full_name: string; email: string; role: string; joined_at: string }
type AssignableRole = 'admin' | 'manager' | 'member'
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
    setBusy(true); setError(''); setMessage('')
    try {
      if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim() } },
        })
        if (signUpError) throw signUpError
        if (!data.session) {
          setMessage('Check your email to confirm your account, then sign in to continue.')
        } else {
          setMessage('Your account is ready. Next, create your workspace.')
        }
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
    <main className="auth-shell">
      <section className="auth-brand">
        <div className="brand-mark large">R</div>
        <div className="eyebrow">THE CONNECTED WORKSPACE</div>
        <h1>Make every<br /><em>relationship</em><br />count.</h1>
        <p>Bring your customers, team, and sales into one clear view.</p>
        <div className="auth-proof"><span className="proof-dot" /> A smarter way to move business forward</div>
      </section>
      <section className="auth-card-wrap">
        <div className="auth-card">
          <div className="brand-lockup"><div className="brand-mark">R</div><span>RINGO <b>CONNECT</b></span></div>
          <div className="eyebrow">{mode === 'signin' ? 'WELCOME BACK' : 'GET STARTED'}</div>
          <h2>{mode === 'signin' ? 'Sign in to your workspace' : 'Create your account'}</h2>
          <p className="muted">{mode === 'signin' ? 'Your next customer relationship starts here.' : 'Start with your account. You will create a workspace next.'}</p>
          {error && <div className="alert error">{error}</div>}
          {message && <div className="alert success">{message}</div>}
          <form onSubmit={submit} className="form-stack">
            {mode === 'signup' && <label>Full name<input value={name} onChange={e => setName(e.target.value)} required autoComplete="name" placeholder="Your name" /></label>}
            <label>Work email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" placeholder="you@company.com" /></label>
            <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} placeholder="At least 8 characters" /></label>
            <button className="button primary full" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : null}{mode === 'signin' ? 'Sign in' : 'Create account'} <span>→</span></button>
          </form>
          <div className="auth-switch">{mode === 'signin' ? 'New to RINGO Connect?' : 'Already have an account?'} <button onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); setMessage('') }}>{mode === 'signin' ? 'Create an account' : 'Sign in'}</button></div>
          <div className="auth-foot"><CircleHelp size={14} /> Secure workspace access</div>
        </div>
      </section>
    </main>
  )
}

function WorkspaceSetup({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    const { error: rpcError } = await supabase.rpc('create_workspace', { p_name: name.trim() })
    setBusy(false)
    if (rpcError) setError(rpcError.message)
    else onCreated()
  }
  return <main className="setup-shell">
    <div className="setup-card">
      <div className="brand-lockup"><div className="brand-mark">R</div><span>RINGO <b>CONNECT</b></span></div>
      <div className="eyebrow">YOUR BUSINESS STARTS HERE</div>
      <h1>Create your workspace</h1>
      <p className="muted">A workspace keeps your company's CRM data and team access together.</p>
      {error && <div className="alert error">{error}</div>}
      <form onSubmit={submit} className="form-stack">
        <label>Company or workspace name<input value={name} onChange={e => setName(e.target.value)} required minLength={2} maxLength={80} placeholder="Acme, Inc." /></label>
        <button className="button primary full" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : null} Create workspace <span>→</span></button>
      </form>
      <p className="setup-note">You will become the workspace owner. You can invite teammates later.</p>
    </div>
  </main>
}


function InvitePasswordSetup({ onComplete }: { onComplete: () => void }) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (password.length < 8) {
      setError('Use at least 8 characters for your password.')
      return
    }
    if (password !== confirmation) {
      setError('The passwords do not match.')
      return
    }
    setBusy(true)
    const { error: updateError } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (updateError) {
      setError(updateError.message)
      return
    }
    onComplete()
  }

  return <main className="setup-shell">
    <section className="setup-card">
      <div className="brand-lockup"><div className="brand-mark">R</div><span>RINGO <b>CONNECT</b></span></div>
      <div className="eyebrow">INVITATION ACCEPTED</div>
      <h1>Set your password</h1>
      <p className="muted">Finish setting up your account to access your workspace.</p>
      {error && <div className="alert error">{error}</div>}
      <form className="form-stack" onSubmit={submit}>
        <label>New password<input type="password" value={password} onChange={event => setPassword(event.target.value)} minLength={8} required autoComplete="new-password" autoFocus placeholder="At least 8 characters" /></label>
        <label>Confirm password<input type="password" value={confirmation} onChange={event => setConfirmation(event.target.value)} minLength={8} required autoComplete="new-password" placeholder="Re-enter your password" /></label>
        <button className="button primary full" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : null} Save password <span>→</span></button>
      </form>
    </section>
  </main>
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
  const [notice, setNotice] = useState('')
  const [teamBusy, setTeamBusy] = useState(false)
  const [inviteSetup, setInviteSetup] = useState(() => new URLSearchParams(window.location.search).get('invite') === '1')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthLoading(false) })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession))
    return () => subscription.unsubscribe()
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

  async function manageTeam(action: 'invite' | 'change_role' | 'remove', payload: Record<string, unknown>) {
    if (!workspace) throw new Error('Select a workspace before managing its team.')
    setTeamBusy(true)
    setNotice('')
    try {
      const { data, error } = await supabase.functions.invoke<{ message?: string; error?: string }>('workspace-team', {
        body: { workspace_id: workspace.id, action, ...payload },
      })
      if (error) throw new Error(error.message || 'The team management request failed.')
      if (data?.error) throw new Error(data.error)
      await loadData()
      setNotice(data?.message || 'Workspace team updated.')
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'The team management request failed.'
      setNotice(message)
      throw new Error(message)
    } finally {
      setTeamBusy(false)
    }
  }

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
  if (inviteSetup && session) return <InvitePasswordSetup onComplete={() => {
    window.history.replaceState({}, '', window.location.pathname)
    setInviteSetup(false)
  }} />
  if (!session) return <AuthScreen />
  if (!workspace && workspaces.length === 0) return <WorkspaceSetup onCreated={afterWorkspaceCreated} />
  if (!workspace) return <div className="screen-loader"><LoaderCircle className="spin" /></div>

  const currentTitle = navItems.find(item => item.id === section)?.label || 'Overview'
  const addKind: FormKind | null = section === 'contacts' ? 'contact' : section === 'companies' ? 'company' : section === 'deals' ? 'deal' : section === 'tasks' ? 'task' : null

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? 'open' : ''}`}>
      <div className="sidebar-brand"><div className="brand-mark">R</div><span>RINGO <b>CONNECT</b></span></div>
      <div className="workspace-switch">
        <div className="workspace-avatar">{workspace.name.slice(0, 1).toUpperCase()}</div>
        <div className="workspace-label"><small>WORKSPACE</small><strong>{workspace.name}</strong></div>
        <ChevronDown size={16} />
        {workspaces.length > 1 && <select aria-label="Switch workspace" value={workspace.id} onChange={e => setWorkspace(workspaces.find(w => w.id === e.target.value) || null)}>{workspaces.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select>}
      </div>
      <div className="nav-caption">WORKSPACE</div>
      <nav>{navItems.map(item => <button key={item.id} className={section === item.id ? 'nav-item active' : 'nav-item'} onClick={() => { setSection(item.id); setQuery(''); setMobileNav(false) }}><item.icon size={18} /><span>{item.label}</span>{item.id === 'tasks' && tasks.filter(t => t.status !== 'done').length > 0 && <i>{tasks.filter(t => t.status !== 'done').length}</i>}</button>)}</nav>
      <div className="sidebar-bottom">
        <div className="nav-caption">PREFERENCES</div>
        <button className="nav-item" onClick={() => setNotice('Help center is coming soon.')}><CircleHelp size={18} /><span>Help & support</span></button>
        <div className="user-card"><div className="user-avatar">{(session.user.user_metadata?.full_name || session.user.email || 'U').slice(0, 1).toUpperCase()}</div><div className="user-meta"><strong>{session.user.user_metadata?.full_name || 'Your account'}</strong><small>{session.user.email}</small></div><button aria-label="Sign out" onClick={() => supabase.auth.signOut()}><LogOut size={16} /></button></div>
      </div>
    </aside>
    {mobileNav && <button className="mobile-backdrop" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}
    <main className="main-area">
      <header className="topbar">
        <button className="mobile-menu icon-button" onClick={() => setMobileNav(true)}><Menu size={20} /></button>
        <div><div className="breadcrumb">WORKSPACE <span>/</span> {currentTitle.toUpperCase()}</div><h1>{currentTitle}</h1></div>
        <div className="topbar-actions"><div className="search-box"><Search size={16} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search this workspace..." /></div><button className="icon-button" onClick={() => setNotice('You are all caught up.')} aria-label="Notifications"><Bell size={18} /></button><div className="top-avatar">{(session.user.user_metadata?.full_name || session.user.email || 'U').slice(0, 1).toUpperCase()}</div></div>
      </header>
      {notice && <div className="notice"><span>{notice}</span><button onClick={() => setNotice('')}><X size={15} /></button></div>}
      <div className="content">
        {section === 'overview' && <Overview companies={companies} contacts={contacts} deals={deals} tasks={tasks} totalPipeline={totalPipeline} companyById={companyById} loading={loading} />}
        {section === 'prospecting' && <Prospecting workspace={workspace} onNotice={setNotice} />}
        {section === 'activities' && <ActivityFeed activities={visibleActivities} memberById={memberById} companyById={companyById} contactById={contactById} loading={loading} workspaceName={workspace.name} />}
        {section === 'team' && <TeamPanel
          members={visibleMembers}
          loading={loading}
          workspaceName={workspace.name}
          canManage={['owner', 'admin'].includes(workspace.role)}
          actorRole={workspace.role}
          currentUserId={session.user.id}
          busy={teamBusy}
          onInvite={input => manageTeam('invite', input)}
          onChangeRole={(userId, role) => manageTeam('change_role', { user_id: userId, role })}
          onRemove={userId => manageTeam('remove', { user_id: userId })}
        />}
        {section === 'settings' && <WorkspaceSettings workspace={workspace} userEmail={session.user.email || ''} memberCount={members.length} />}
        {(['contacts', 'companies', 'deals', 'tasks'] as Section[]).includes(section) && <section className="data-section">
          <div className="section-heading"><div><div className="eyebrow">YOUR WORKSPACE</div><h2>{currentTitle}</h2><p className="muted">Manage {currentTitle.toLowerCase()} for {workspace.name}.</p></div>{addKind && <button className="button primary" onClick={() => setShowForm(addKind)}><Plus size={17} /> Add {addKind}</button>}</div>
          {loading ? <div className="empty-state"><LoaderCircle className="spin" /> Loading records...</div> : <DataTable section={section} contacts={visibleContacts} companies={visibleCompanies} deals={visibleDeals} tasks={visibleTasks} companyById={companyById} />}
        </section>}
      </div>
    </main>
    {showForm && <RecordModal kind={showForm} companies={companies} onClose={() => setShowForm(null)} onSubmit={addRecord} />}
  </div>
}

function Overview({ companies, contacts, deals, tasks, totalPipeline, companyById, loading }: {
  companies: Company[]; contacts: Contact[]; deals: Deal[]; tasks: Task[]; totalPipeline: number; companyById: Map<string, string>; loading: boolean
}) {
  const openTasks = tasks.filter(t => t.status !== 'done')
  const cards = [
    { label: 'Companies', value: companies.length, detail: 'In your workspace', icon: Building2, trend: 'Your business network' },
    { label: 'Contacts', value: contacts.length, detail: 'People in your CRM', icon: Users, trend: 'Relationships to grow' },
    { label: 'Open deals', value: deals.filter(d => !['won', 'lost'].includes(d.stage)).length, detail: formatMoney(totalPipeline), icon: Handshake, trend: 'Pipeline value' },
    { label: 'Open tasks', value: openTasks.length, detail: 'Across your team', icon: CheckSquare, trend: 'Next steps to complete' },
  ]
  return <div className="overview">
    <section className="welcome-banner"><div><div className="eyebrow light">YOUR BUSINESS, CONNECTED</div><h2>Good things happen<br />when everything connects.</h2><p>Here’s what’s happening across your workspace.</p></div><div className="banner-art"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit-core"><Sparkles size={28} /></div><span className="orbit-node node-a" /><span className="orbit-node node-b" /><span className="orbit-node node-c" /></div></section>
    <div className="metric-grid">{cards.map(card => <article className="metric-card" key={card.label}><div className="metric-top"><span>{card.label}</span><div className="metric-icon"><card.icon size={18} /></div></div><div className="metric-value">{loading ? '—' : card.value}</div><div className="metric-detail">{card.detail}</div><div className="metric-foot"><span className="metric-dot" />{card.trend}</div></article>)}</div>
    <div className="overview-grid"><section className="panel pipeline-panel"><div className="panel-head"><div><div className="eyebrow">SALES MOMENTUM</div><h3>Deal pipeline</h3></div><span className="panel-chip">LIVE OVERVIEW</span></div><div className="pipeline-total">{formatMoney(totalPipeline)}<span>Potential value</span></div><div className="pipeline-stages">{['qualification', 'proposal', 'negotiation', 'won'].map((stage, i) => { const value = deals.filter(d => d.stage === stage).reduce((sum, d) => sum + Number(d.amount || 0), 0); return <div key={stage} className="stage-row"><span>{stage}</span><div className="stage-track"><i style={{ width: `${totalPipeline ? Math.max(4, value / totalPipeline * 100) : 0}%` }} /></div><strong>{formatMoney(value)}</strong></div> })}</div></section>
    <section className="panel tasks-panel"><div className="panel-head"><div><div className="eyebrow">STAY IN MOTION</div><h3>Upcoming tasks</h3></div><span className="panel-count">{openTasks.length}</span></div>{openTasks.length === 0 ? <div className="small-empty">Your task list is clear. Add a task to keep momentum going.</div> : openTasks.slice(0, 5).map(task => <div className="task-row" key={task.id}><div className={`task-check ${task.status === 'done' ? 'checked' : ''}`}>{task.status === 'done' && <Check size={12} />}</div><div className="task-info"><strong>{task.title}</strong><small>{task.due_at ? new Date(task.due_at).toLocaleDateString() : 'No due date'} · {task.priority} priority</small></div><Clock3 size={15} className="task-clock" /></div>)}</section></div>
    <section className="panel getting-started"><div><div className="eyebrow">A GOOD PLACE TO START</div><h3>Build your relationship map</h3><p>Add your companies, bring in contacts, then create deals and tasks to keep every opportunity moving.</p></div><div className="start-steps"><span><b>01</b> Add companies</span><span><b>02</b> Add contacts</span><span><b>03</b> Track deals</span></div></section>
  </div>
}

function DataTable({ section, contacts, companies, deals, tasks, companyById }: {
  section: Section; contacts: Contact[]; companies: Company[]; deals: Deal[]; tasks: Task[]; companyById: Map<string, string>
}) {
  if (section === 'contacts') return <div className="table-wrap"><table><thead><tr><th>NAME</th><th>ROLE</th><th>COMPANY</th><th>EMAIL</th><th>STAGE</th></tr></thead><tbody>{contacts.map(c => <tr key={c.id}><td><strong>{c.first_name} {c.last_name}</strong></td><td>{c.title || '—'}</td><td>{c.company_id ? companyById.get(c.company_id) || '—' : '—'}</td><td>{c.email || '—'}</td><td><span className="status-pill">{c.lifecycle_stage}</span></td></tr>)}</tbody></table>{contacts.length === 0 && <EmptyTable label="No contacts yet" detail="Add your first contact to start building relationships." />}</div>
  if (section === 'companies') return <div className="table-wrap"><table><thead><tr><th>COMPANY</th><th>INDUSTRY</th><th>WEBSITE</th><th>LOCATION</th></tr></thead><tbody>{companies.map(c => <tr key={c.id}><td><strong>{c.name}</strong></td><td>{c.industry || '—'}</td><td>{c.website || '—'}</td><td>{c.location || '—'}</td></tr>)}</tbody></table>{companies.length === 0 && <EmptyTable label="No companies yet" detail="Add a company to organize your customer relationships." />}</div>
  if (section === 'deals') return <div className="table-wrap"><table><thead><tr><th>DEAL</th><th>COMPANY</th><th>STAGE</th><th>VALUE</th></tr></thead><tbody>{deals.map(d => <tr key={d.id}><td><strong>{d.title}</strong></td><td>{d.company_id ? companyById.get(d.company_id) || '—' : '—'}</td><td><span className="status-pill">{d.stage}</span></td><td>{formatMoney(Number(d.amount), d.currency)}</td></tr>)}</tbody></table>{deals.length === 0 && <EmptyTable label="No deals yet" detail="Create a deal to start tracking your pipeline." />}</div>
  return <div className="table-wrap"><table><thead><tr><th>TASK</th><th>STATUS</th><th>PRIORITY</th><th>DUE DATE</th></tr></thead><tbody>{tasks.map(t => <tr key={t.id}><td><strong>{t.title}</strong></td><td><span className="status-pill">{t.status}</span></td><td>{t.priority}</td><td>{t.due_at ? new Date(t.due_at).toLocaleDateString() : '—'}</td></tr>)}</tbody></table>{tasks.length === 0 && <EmptyTable label="No tasks yet" detail="Create a task to plan your next step." />}</div>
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

function TeamPanel({ members, loading, workspaceName, canManage, actorRole, currentUserId, busy, onInvite, onChangeRole, onRemove }: {
  members: WorkspaceMember[]
  loading: boolean
  workspaceName: string
  canManage: boolean
  actorRole: string
  currentUserId: string
  busy: boolean
  onInvite: (input: { email: string; full_name: string; role: AssignableRole }) => Promise<void>
  onChangeRole: (userId: string, role: AssignableRole) => Promise<void>
  onRemove: (userId: string) => Promise<void>
}) {
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteName, setInviteName] = useState('')
  const [inviteRole, setInviteRole] = useState<AssignableRole>('member')
  const [editingUserId, setEditingUserId] = useState<string | null>(null)
  const [editRole, setEditRole] = useState<AssignableRole>('member')
  const [actionError, setActionError] = useState('')
  const roleOptions: AssignableRole[] = actorRole === 'owner' ? ['admin', 'manager', 'member'] : ['manager', 'member']

  async function submitInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setActionError('')
    try {
      await onInvite({ email: inviteEmail.trim().toLowerCase(), full_name: inviteName.trim(), role: inviteRole })
      setInviteOpen(false)
      setInviteEmail('')
      setInviteName('')
      setInviteRole('member')
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'The invitation could not be sent.')
    }
  }

  async function saveRole(member: WorkspaceMember) {
    setActionError('')
    try {
      await onChangeRole(member.user_id, editRole)
      setEditingUserId(null)
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'The role could not be updated.')
    }
  }

  async function removeMember(member: WorkspaceMember) {
    const label = member.email || member.full_name
    if (!window.confirm(`Remove ${label} from ${workspaceName}? They will immediately lose access to this workspace.`)) return
    setActionError('')
    try {
      await onRemove(member.user_id)
      if (editingUserId === member.user_id) setEditingUserId(null)
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'The member could not be removed.')
    }
  }

  return <section className="data-section team-section">
    <div className="section-heading">
      <div><div className="eyebrow">PEOPLE & PERMISSIONS</div><h2>Team</h2><p className="muted">Manage who can access {workspaceName} and what they can do.</p></div>
      <div className="team-head-actions"><span className="panel-count">{members.length} members</span>{canManage && <button className="button primary" onClick={() => { setActionError(''); setInviteOpen(true) }}><UserPlus size={16} /> Invite teammate</button>}</div>
    </div>
    {!canManage && <div className="team-permission-note"><Shield size={15} /> Only workspace owners and admins can invite people or change team access.</div>}
    {actionError && <div className="alert error team-alert">{actionError}</div>}
    {loading ? <div className="empty-state"><LoaderCircle className="spin" /> Loading team...</div> :
      <div className="table-wrap team-table"><table><thead><tr><th>MEMBER</th><th>EMAIL</th><th>ROLE</th><th>JOINED</th><th>ACTIONS</th></tr></thead><tbody>
        {members.map(member => {
          const canEditMember = canManage && member.role !== 'owner' && member.user_id !== currentUserId && (actorRole === 'owner' || member.role !== 'admin')
          const isEditing = editingUserId === member.user_id
          return <tr key={member.user_id}>
            <td><div className="team-member-name"><span className="team-avatar">{(member.full_name || member.email || 'U').slice(0, 1).toUpperCase()}</span><strong>{member.full_name}{member.user_id === currentUserId ? <small className="team-you">YOU</small> : null}</strong></div></td>
            <td>{member.email || '—'}</td>
            <td><span className={`team-role-pill ${member.role}`}>{member.role}</span></td>
            <td>{new Date(member.joined_at).toLocaleDateString()}</td>
            <td>
              {canEditMember ? isEditing ?
                <div className="team-row-edit">
                  <select aria-label={`New role for ${member.full_name}`} value={editRole} onChange={event => setEditRole(event.target.value as AssignableRole)} disabled={busy}>
                    {roleOptions.map(option => <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}
                  </select>
                  <button className="team-icon-button confirm" aria-label="Save role" title="Save role" disabled={busy} onClick={() => saveRole(member)}><Check size={15} /></button>
                  <button className="team-icon-button" aria-label="Cancel role change" title="Cancel" disabled={busy} onClick={() => setEditingUserId(null)}><X size={15} /></button>
                </div>
                : <div className="team-row-actions">
                  <button className="team-icon-button" aria-label={`Edit ${member.full_name} access`} title="Edit access" disabled={busy} onClick={() => { setEditRole(member.role as AssignableRole); setEditingUserId(member.user_id); setActionError('') }}><Pencil size={14} /></button>
                  <button className="team-icon-button danger" aria-label={`Remove ${member.full_name}`} title="Remove member" disabled={busy} onClick={() => removeMember(member)}><Trash2 size={14} /></button>
                </div>
                : <span className="team-protected">{member.role === 'owner' ? 'Workspace owner' : member.user_id === currentUserId ? 'You' : '—'}</span>}
            </td>
          </tr>
        })}
      </tbody></table>{members.length === 0 && <EmptyTable label="No workspace members" detail="Invite a teammate to start building your shared workspace." />}</div>
    }
    {inviteOpen && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busy) setInviteOpen(false) }}>
      <section className="modal-card team-invite-modal">
        <div className="modal-head"><div><div className="eyebrow">WORKSPACE ACCESS</div><h2>Invite a teammate</h2></div><button className="icon-button" onClick={() => setInviteOpen(false)} disabled={busy} aria-label="Close invitation"><X size={18} /></button></div>
        {actionError && <div className="alert error">{actionError}</div>}
        <form className="form-stack" onSubmit={submitInvite}>
          <label>Full name<input value={inviteName} onChange={event => setInviteName(event.target.value)} maxLength={120} placeholder="Alex Morgan" /></label>
          <label>Work email<input type="email" value={inviteEmail} onChange={event => setInviteEmail(event.target.value)} required autoFocus maxLength={320} placeholder="alex@company.com" /></label>
          <label>Workspace role<select value={inviteRole} onChange={event => setInviteRole(event.target.value as AssignableRole)}>{roleOptions.map(option => <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}</select></label>
          <p className="team-invite-help">{inviteRole === 'admin' ? 'Admins can manage team access and workspace records. Only owners can grant admin access.' : inviteRole === 'manager' ? 'Managers can work with CRM records and prospecting, but cannot manage team access.' : 'Members can access workspace records without team-management permissions.'}</p>
          <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setInviteOpen(false)} disabled={busy}>Cancel</button><button className="button primary" disabled={busy || !inviteEmail.trim()}>{busy ? <LoaderCircle className="spin" size={16} /> : <Mail size={16} />} Send invitation</button></div>
        </form>
      </section>
    </div>}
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
      <section className="panel settings-card"><div className="eyebrow">YOUR ACCOUNT</div><h3>Signed-in account</h3><div className="settings-row"><span>Email</span><strong>{userEmail || '—'}</strong></div><div className="settings-row"><span>Workspace data</span><strong>Isolated by workspace</strong></div><p className="muted settings-note">Workspace owners and admins can invite teammates and manage their access from the Team section.</p></section>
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
