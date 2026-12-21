import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, Building2, Check, CheckSquare,
  ChevronDown, ChevronRight, CircleHelp, Clock3, ContactRound, Handshake, LayoutDashboard,
  Download, FileSpreadsheet, LoaderCircle, LogOut, Mail, Menu, Moon, Pencil, PanelLeftClose,
  PanelLeftOpen, Plus, Search, Settings2, Shield, Sparkles, Sun, Trash2, Upload, UserPlus,
  Users, UsersRound, Radar, X,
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
import { buildCsvImportRows, parseCsvRows } from './lib/csvImport'
import type { CsvImportExisting, CsvImportRow } from './lib/csvImport'

type Workspace = { id: string; name: string; slug: string; role: string }
type Company = { id: string; name: string; website: string | null; industry: string | null; location: string | null; description?: string | null }
type Contact = { id: string; first_name: string; last_name: string; email: string | null; phone?: string | null; title: string | null; company_id: string | null; lifecycle_stage: string; notes?: string | null; owner_id?: string | null }
type Deal = { id: string; title: string; stage: string; amount: number; currency: string; company_id: string | null; contact_id?: string | null; expected_close_date?: string | null; notes?: string | null; owner_id?: string | null }
type Task = { id: string; title: string; status: string; priority: string; due_at: string | null; description?: string | null; assigned_to?: string | null; related_contact_id?: string | null; related_company_id?: string | null; related_deal_id?: string | null }
type EditableRecord = Company | Contact | Deal | Task
type WorkspaceMember = { user_id: string; full_name: string; email: string; role: string; joined_at: string }
type AssignableRole = 'admin' | 'manager' | 'member'
type ActivityItem = { id: string; activity_type: string; summary: string; created_at: string; actor_id: string | null; contact_id: string | null; company_id: string | null; deal_id: string | null }
type Section = 'overview' | 'prospecting' | 'contacts' | 'companies' | 'deals' | 'tasks' | 'activities' | 'team' | 'settings'
type FormKind = 'contact' | 'company' | 'deal' | 'task'
type CsvImportPreview = { kind: FormKind; fileName: string; rows: CsvImportRow[] }

const navItems: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'activities', label: 'Activities', icon: Activity },
  { id: 'companies', label: 'Companies', icon: Building2 },
  { id: 'contacts', label: 'Contacts', icon: ContactRound },
  { id: 'deals', label: 'Deals', icon: Handshake },
  { id: 'prospecting', label: 'Prospecting', icon: Radar },
  { id: 'team', label: 'Team', icon: UsersRound },
  { id: 'settings', label: 'Settings', icon: Settings2 },
]

function csvCell(value: unknown): string {
  let text = value === null || value === undefined
    ? ''
    : typeof value === 'object'
      ? (JSON.stringify(value) ?? String(value))
      : String(value)
  if (typeof value === 'string' && /^[\s]*[=+\-@]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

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
  const [editingRecord, setEditingRecord] = useState<{ kind: FormKind; id: string; record: Record<string, unknown> } | null>(null)
  const [recordSaving, setRecordSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [importKind, setImportKind] = useState<FormKind | null>(null)
  const [importPreview, setImportPreview] = useState<CsvImportPreview | null>(null)
  const [importBusy, setImportBusy] = useState(false)
  const [importError, setImportError] = useState('')
  const [recordError, setRecordError] = useState('')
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
  const [teamBusy, setTeamBusy] = useState(false)
  const [inviteSetup, setInviteSetup] = useState(() => new URLSearchParams(window.location.search).get('invite') === '1')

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
  const dealById = useMemo(() => new Map(deals.map(deal => [deal.id, deal.title])), [deals])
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

  async function saveRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspace || !session?.user || !showForm) return
    setRecordSaving(true)
    setRecordError('')
    const form = new FormData(event.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    const optional = (key: string) => value(key) || null
    const tableByKind: Record<FormKind, string> = {
      company: 'companies',
      contact: 'contacts',
      deal: 'deals',
      task: 'tasks',
    }
    const table = tableByKind[showForm]
    let payload: Record<string, unknown>

    if (showForm === 'company') {
      payload = {
        name: value('name'),
        website: optional('website'),
        industry: optional('industry'),
        location: optional('location'),
        description: optional('description'),
      }
    } else if (showForm === 'contact') {
      payload = {
        first_name: value('first_name'),
        last_name: value('last_name'),
        email: optional('email'),
        phone: optional('phone'),
        title: optional('title'),
        company_id: optional('company_id'),
        owner_id: optional('owner_id'),
        lifecycle_stage: value('lifecycle_stage') || 'lead',
        notes: optional('notes'),
      }
    } else if (showForm === 'deal') {
      const closeDate = optional('expected_close_date')
      payload = {
        title: value('title'),
        stage: value('stage') || 'qualification',
        amount: Number(value('amount') || 0),
        currency: (value('currency') || 'USD').toUpperCase(),
        company_id: optional('company_id'),
        contact_id: optional('contact_id'),
        expected_close_date: closeDate,
        owner_id: optional('owner_id'),
        notes: optional('notes'),
      }
    } else {
      const dueDate = optional('due_at')
      payload = {
        title: value('title'),
        description: optional('description'),
        status: value('status') || 'open',
        priority: value('priority') || 'medium',
        assigned_to: optional('assigned_to'),
        related_company_id: optional('related_company_id'),
        related_contact_id: optional('related_contact_id'),
        related_deal_id: optional('related_deal_id'),
        due_at: dueDate ? new Date(dueDate).toISOString() : null,
      }
    }

    const query = supabase.from(table as any)
    if (editingRecord) {
      const { data, error } = await query.update(payload as any)
        .eq('id', editingRecord.id)
        .eq('workspace_id', workspace.id)
        .select('id')
        .maybeSingle()
      setRecordSaving(false)
      if (error) {
        setRecordError(error.message)
        return
      }
      if (!data) {
        setRecordError('This record could not be found in the selected workspace. Refresh and try again.')
        return
      }
    } else {
      const { error } = await query.insert({ ...payload, workspace_id: workspace.id, created_by: session.user.id } as any)
      setRecordSaving(false)
      if (error) {
        setRecordError(error.message)
        return
      }
    }
    setShowForm(null)
    setEditingRecord(null)
    setRecordError('')
    setNotice(editingRecord ? 'Record updated successfully.' : 'Record created successfully.')
    await loadData()
  }

  async function fetchAllWorkspaceRows(table: string, columns: string, workspaceId: string) {
    const batchSize = 500
    const maximumRows = 20_000
    const records: Record<string, unknown>[] = []
    for (let offset = 0; offset < maximumRows; offset += batchSize) {
      const limit = Math.min(batchSize, maximumRows - offset)
      const { data, error } = await supabase
        .from(table as any)
        .select(columns)
        .eq('workspace_id', workspaceId)
        .order('created_at', { ascending: true })
        .range(offset, offset + limit - 1)
      if (error) throw error
      const page = (data || []) as unknown as Record<string, unknown>[]
      records.push(...page)
      if (page.length < limit) return records
    }
    const { data: extra, error } = await supabase
      .from(table as any)
      .select('id')
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: true })
      .range(maximumRows, maximumRows)
    if (error) throw error
    if ((extra || []).length > 0) throw new Error('This workspace has more than 20,000 records in a related table. Import has been stopped so duplicate checks remain reliable.')
    return records
  }

  async function prepareCsvImport(kind: FormKind, file: File) {
    if (!workspace || !session?.user) return
    setImportBusy(true)
    setImportError('')
    setImportPreview(null)
    try {
      if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
        throw new Error('Please choose a CSV file.')
      }
      if (file.size > 10 * 1024 * 1024) throw new Error('CSV files must be 10 MB or smaller.')
      const matrix = parseCsvRows(await file.text())
      if (matrix.length < 2) throw new Error('The CSV must contain column headings and at least one data row.')
      if (matrix.length > 20_001) throw new Error('A single import can contain up to 20,000 data rows.')
      if (matrix[0].length > 60 || matrix.some(row => row.length > 60)) throw new Error('The CSV contains too many columns. A maximum of 60 columns is supported.')

      const existing: CsvImportExisting = {
        companies: [],
        contacts: [],
        deals: [],
        tasks: [],
        companyIds: new Set<string>(),
        contactIds: new Set<string>(),
        dealIds: new Set<string>(),
        memberIds: new Set(members.map(member => member.user_id)),
      }

      if (kind === 'company') {
        const rows = await fetchAllWorkspaceRows('companies', 'id,name', workspace.id)
        existing.companies = rows.map(row => ({ id: String(row.id), name: String(row.name ?? '') }))
        existing.companyIds = new Set(rows.map(row => String(row.id)))
      } else if (kind === 'contact') {
        const [companyRows, contactRows] = await Promise.all([
          fetchAllWorkspaceRows('companies', 'id,name', workspace.id),
          fetchAllWorkspaceRows('contacts', 'id,first_name,last_name,email,company_id', workspace.id),
        ])
        existing.companyIds = new Set(companyRows.map(row => String(row.id)))
        existing.contacts = contactRows.map(row => ({ id: String(row.id), first_name: String(row.first_name ?? ''), last_name: String(row.last_name ?? ''), email: row.email == null ? null : String(row.email), company_id: row.company_id == null ? null : String(row.company_id) }))
      } else if (kind === 'deal') {
        const [companyRows, contactRows, dealRows] = await Promise.all([
          fetchAllWorkspaceRows('companies', 'id,name', workspace.id),
          fetchAllWorkspaceRows('contacts', 'id,first_name,last_name,email,company_id', workspace.id),
          fetchAllWorkspaceRows('deals', 'id,title,stage,amount,currency,company_id', workspace.id),
        ])
        existing.companyIds = new Set(companyRows.map(row => String(row.id)))
        existing.contactIds = new Set(contactRows.map(row => String(row.id)))
        existing.deals = dealRows.map(row => ({ id: String(row.id), title: String(row.title ?? ''), stage: String(row.stage ?? ''), amount: Number(row.amount ?? 0), currency: String(row.currency ?? 'USD'), company_id: row.company_id == null ? null : String(row.company_id) }))
      } else {
        const [companyRows, contactRows, dealRows, taskRows] = await Promise.all([
          fetchAllWorkspaceRows('companies', 'id,name', workspace.id),
          fetchAllWorkspaceRows('contacts', 'id,first_name,last_name,email,company_id', workspace.id),
          fetchAllWorkspaceRows('deals', 'id,title,stage,amount,currency,company_id', workspace.id),
          fetchAllWorkspaceRows('tasks', 'id,title,due_at,assigned_to', workspace.id),
        ])
        existing.companyIds = new Set(companyRows.map(row => String(row.id)))
        existing.contactIds = new Set(contactRows.map(row => String(row.id)))
        existing.dealIds = new Set(dealRows.map(row => String(row.id)))
        existing.tasks = taskRows.map(row => ({ id: String(row.id), title: String(row.title ?? ''), due_at: row.due_at == null ? null : String(row.due_at), assigned_to: row.assigned_to == null ? null : String(row.assigned_to) }))
      }

      const rows = buildCsvImportRows(kind, matrix, existing)
      setImportPreview({ kind, fileName: file.name, rows })
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Unable to read this CSV file.')
    } finally {
      setImportBusy(false)
    }
  }

  async function confirmCsvImport() {
    if (!workspace || !session?.user || !importPreview || !importKind) return
    const rowsToImport = importPreview.rows.filter(row => row.status === 'ready' && row.payload)
    if (rowsToImport.length === 0) {
      setImportError('There are no valid new records to import.')
      return
    }
    const tableByKind: Record<FormKind, string> = {
      company: 'companies',
      contact: 'contacts',
      deal: 'deals',
      task: 'tasks',
    }
    setImportBusy(true)
    setImportError('')
    let inserted = 0
    try {
      const batchSize = 200
      for (let offset = 0; offset < rowsToImport.length; offset += batchSize) {
        const batch = rowsToImport.slice(offset, offset + batchSize).map(row => ({
          ...row.payload,
          workspace_id: workspace.id,
          created_by: session.user.id,
        }))
        const { error } = await supabase.from(tableByKind[importKind] as any).insert(batch as any)
        if (error) throw error
        inserted += batch.length
      }
      const kindLabel = importKind === 'company' ? 'companies' : importKind === 'contact' ? 'contacts' : importKind === 'deal' ? 'deals' : 'tasks'
      const skipped = importPreview.rows.length - inserted
      setNotice(`Imported ${inserted.toLocaleString()} ${kindLabel}.${skipped ? ` Skipped ${skipped.toLocaleString()} duplicate or invalid row(s).` : ''}`)
      setImportKind(null)
      setImportPreview(null)
      setImportError('')
      await loadData()
    } catch (error) {
      setImportPreview(null)
      setImportError(inserted
        ? `Imported ${inserted.toLocaleString()} row(s) before the next batch failed: ${error instanceof Error ? error.message : 'database error'}. Select the same file again; existing records will be detected and skipped.`
        : error instanceof Error ? error.message : 'Import failed. Please review the file and try again.')
    } finally {
      setImportBusy(false)
    }
  }

  async function exportCurrentSectionCsv() {
    if (!workspace || !['companies', 'contacts', 'deals', 'tasks'].includes(section)) return

    const configs = {
      companies: {
        table: 'companies',
        columns: [
          { label: 'Record ID', key: 'id' },
          { label: 'Company name', key: 'name' },
          { label: 'Website', key: 'website' },
          { label: 'Industry', key: 'industry' },
          { label: 'Location', key: 'location' },
          { label: 'Description', key: 'description' },
          { label: 'Created at', key: 'created_at' },
        ],
        matches: (record: Record<string, unknown>, term: string) => `${record.name ?? ''} ${record.industry ?? ''}`.toLowerCase().includes(term),
      },
      contacts: {
        table: 'contacts',
        columns: [
          { label: 'Record ID', key: 'id' },
          { label: 'First name', key: 'first_name' },
          { label: 'Last name', key: 'last_name' },
          { label: 'Work email', key: 'email' },
          { label: 'Phone', key: 'phone' },
          { label: 'Job title', key: 'title' },
          { label: 'Company ID', key: 'company_id' },
          { label: 'Owner ID', key: 'owner_id' },
          { label: 'Lifecycle stage', key: 'lifecycle_stage' },
          { label: 'Notes', key: 'notes' },
          { label: 'Created at', key: 'created_at' },
        ],
        matches: (record: Record<string, unknown>, term: string) => `${record.first_name ?? ''} ${record.last_name ?? ''} ${record.email ?? ''}`.toLowerCase().includes(term),
      },
      deals: {
        table: 'deals',
        columns: [
          { label: 'Record ID', key: 'id' },
          { label: 'Deal name', key: 'title' },
          { label: 'Stage', key: 'stage' },
          { label: 'Amount', key: 'amount' },
          { label: 'Currency', key: 'currency' },
          { label: 'Company ID', key: 'company_id' },
          { label: 'Contact ID', key: 'contact_id' },
          { label: 'Owner ID', key: 'owner_id' },
          { label: 'Expected close date', key: 'expected_close_date' },
          { label: 'Notes', key: 'notes' },
          { label: 'Created at', key: 'created_at' },
        ],
        matches: (record: Record<string, unknown>, term: string) => `${record.title ?? ''} ${record.stage ?? ''}`.toLowerCase().includes(term),
      },
      tasks: {
        table: 'tasks',
        columns: [
          { label: 'Record ID', key: 'id' },
          { label: 'Task title', key: 'title' },
          { label: 'Description', key: 'description' },
          { label: 'Status', key: 'status' },
          { label: 'Priority', key: 'priority' },
          { label: 'Assigned to ID', key: 'assigned_to' },
          { label: 'Related company ID', key: 'related_company_id' },
          { label: 'Related contact ID', key: 'related_contact_id' },
          { label: 'Related deal ID', key: 'related_deal_id' },
          { label: 'Due at', key: 'due_at' },
          { label: 'Created at', key: 'created_at' },
        ],
        matches: (record: Record<string, unknown>, term: string) => `${record.title ?? ''} ${record.status ?? ''}`.toLowerCase().includes(term),
      },
    } as const

    const recordSection = section as keyof typeof configs
    const config = configs[recordSection]
    const searchTerm = query.trim().toLowerCase()
    const pageSize = 500
    const maximumRows = 20_000

    setExporting(true)
    try {
      const records: Record<string, unknown>[] = []
      let truncated = false

      for (let offset = 0; offset < maximumRows; offset += pageSize) {
        const limit = Math.min(pageSize, maximumRows - offset)
        const { data, error } = await supabase
          .from(config.table as any)
          .select('*')
          .eq('workspace_id', workspace.id)
          .order('created_at', { ascending: true })
          .range(offset, offset + limit - 1)

        if (error) throw error
        const page = (data || []) as Record<string, unknown>[]
        records.push(...page)
        if (page.length < limit) break

        if (records.length >= maximumRows) {
          const { data: extraRow, error: probeError } = await supabase
            .from(config.table as any)
            .select('id')
            .eq('workspace_id', workspace.id)
            .order('created_at', { ascending: true })
            .range(maximumRows, maximumRows)
          if (probeError) throw probeError
          truncated = (extraRow || []).length > 0
          break
        }
      }

      const matchingRecords = records.filter(record => config.matches(record, searchTerm))
      if (matchingRecords.length === 0) {
        setNotice('No records match your current search. No CSV file was created.')
        return
      }

      const header = config.columns.map(column => csvCell(column.label)).join(',')
      const rows = matchingRecords.map(record =>
        config.columns.map(column => csvCell(record[column.key])).join(','),
      )
      const csv = `\uFEFF${[header, ...rows].join('\r\n')}`
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      const safeWorkspaceName = workspace.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      link.href = objectUrl
      link.download = `ringo-${safeWorkspaceName || 'workspace'}-${recordSection}-${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)

      setNotice(`Exported ${matchingRecords.length.toLocaleString()} ${recordSection} record(s) to CSV.${truncated ? ' Export capped at 20,000 records.' : ''}`)
    } catch (error) {
      setNotice(error instanceof Error ? `CSV export failed: ${error.message}` : 'CSV export failed. Please try again.')
    } finally {
      setExporting(false)
    }
  }

  async function deleteRecord(kind: FormKind, record: EditableRecord) {
    if (!workspace) return
    const tableByKind: Record<FormKind, string> = {
      company: 'companies',
      contact: 'contacts',
      deal: 'deals',
      task: 'tasks',
    }
    const label = kind === 'contact'
      ? `${(record as Contact).first_name} ${(record as Contact).last_name}`.trim()
      : kind === 'company'
        ? (record as Company).name
        : 'title' in record ? String(record.title ?? 'record') : 'record'
    if (!window.confirm(`Delete "${label}" from this workspace? This action cannot be undone.`)) return
    const { data, error } = await supabase.from(tableByKind[kind] as any)
      .delete()
      .eq('id', record.id)
      .eq('workspace_id', workspace.id)
      .select('id')
      .maybeSingle()
    if (error) {
      setNotice(error.message)
      return
    }
    if (!data) {
      setNotice('This record could not be found in the selected workspace. Refresh and try again.')
      return
    }
    setNotice(`${kind[0].toUpperCase() + kind.slice(1)} deleted.`)
    await loadData()
  }

  function editRecord(kind: FormKind, record: EditableRecord) {
    setRecordError('')
    setEditingRecord({
      kind,
      id: record.id,
      record: record as unknown as Record<string, unknown>,
    })
    setShowForm(kind)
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
          <div className="section-heading ns-page-heading">
            <div><div className="ns-eyebrow">{groupName}</div><h2>{currentTitle}</h2><p className="muted">Manage {currentTitle.toLowerCase()} for {workspace.name}. Import and export CSV files with workspace-level duplicate checks.</p></div><div className="section-actions">{addKind && <><button className="button secondary" onClick={() => { setImportKind(addKind); setImportPreview(null); setImportError('') }} disabled={loading || importBusy}><Upload size={16} /> Import CSV</button><button className="button secondary" onClick={exportCurrentSectionCsv} disabled={loading || exporting} title="Export all matching records from this workspace"><Download size={16} /> {exporting ? 'Preparing CSV...' : 'Export CSV'}</button><button className="button primary" onClick={() => { setEditingRecord(null); setRecordError(''); setShowForm(addKind) }}><Plus size={17} /> Add {addKind}</button></>}</div>
          </div>
          {loading ? <div className="empty-state"><LoaderCircle className="spin" /> Loading records...</div> : <DataTable
            section={section}
            contacts={visibleContacts}
            companies={visibleCompanies}
            deals={visibleDeals}
            tasks={visibleTasks}
            companyById={companyById}
            contactById={contactById}
            dealById={dealById}
            memberById={memberById}
            canDelete={['owner', 'admin'].includes(workspace.role)}
            onEdit={editRecord}
            onDelete={deleteRecord}
          />}
        </section>}
      </div>
    </main>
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
    {showForm && <RecordModal
      key={editingRecord?.id || `new-${showForm}`}
      kind={showForm}
      companies={companies}
      contacts={contacts}
      deals={deals}
      members={members}
      record={editingRecord?.kind === showForm ? editingRecord.record : null}
      saving={recordSaving}
      error={recordError}
      onClose={() => { setShowForm(null); setEditingRecord(null); setRecordError('') }}
      onSubmit={saveRecord}
    />}
    {importKind && <CsvImportModal
      key={importKind}
      kind={importKind}
      preview={importPreview?.kind === importKind ? importPreview : null}
      busy={importBusy}
      error={importError}
      onClose={() => { if (!importBusy) { setImportKind(null); setImportPreview(null); setImportError('') } }}
      onAnalyze={file => prepareCsvImport(importKind, file)}
      onImport={confirmCsvImport}
    />}
  </div>
}

function CsvImportModal({ kind, preview, busy, error, onClose, onAnalyze, onImport }: {
  kind: FormKind
  preview: CsvImportPreview | null
  busy: boolean
  error: string
  onClose: () => void
  onAnalyze: (file: File) => void
  onImport: () => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const ready = preview?.rows.filter(row => row.status === 'ready').length || 0
  const duplicates = preview?.rows.filter(row => row.status === 'duplicate').length || 0
  const invalid = preview?.rows.filter(row => row.status === 'invalid').length || 0
  const label = { company: 'companies', contact: 'contacts', deal: 'deals', task: 'tasks' }[kind]
  const rowLabel = (row: CsvImportRow) => {
    const payload = row.payload || {}
    if (kind === 'company') return String(payload.name || 'Company row')
    if (kind === 'contact') return `${payload.first_name || ''} ${payload.last_name || ''}`.trim() || 'Contact row'
    return String(payload.title || 'Record row')
  }

  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose() }}>
    <section className="modal-card csv-import-modal" role="dialog" aria-modal="true" aria-labelledby="csv-import-title">
      <div className="modal-head"><div><div className="eyebrow">WORKSPACE DATA IMPORT</div><h2 id="csv-import-title">Import {label}</h2></div><button className="icon-button" onClick={onClose} disabled={busy} aria-label="Close import"><X size={18} /></button></div>
      <p className="muted csv-import-intro">Choose a CSV file, review every row, then confirm. Existing records and duplicate rows are skipped; this import never overwrites existing data.</p>
      <div className="csv-file-picker">
        <FileSpreadsheet size={23} />
        <div><strong>{file?.name || 'Choose a CSV file'}</strong><small>{file ? `${(file.size / 1024).toFixed(1)} KB · ready to analyze` : 'CSV format · maximum 10 MB and 20,000 rows'}</small></div>
        <label className="button secondary csv-browse">Browse<input type="file" accept=".csv,text/csv" disabled={busy} onChange={event => { setFile(event.currentTarget.files?.[0] || null) }} /></label>
      </div>
      <div className="csv-import-note"><strong>Supported columns</strong><span>Use the CSV exported by RINGO Connect for the cleanest result. Common headings such as Company name, Work email, Deal name, Task title, Website, and Phone are also recognized. Relationship and owner IDs must already belong to this workspace.</span></div>
      {error && <div className="alert error">{error}</div>}
      {preview && <>
        <div className="csv-preview-heading"><div><strong>Import preview</strong><small>{preview.fileName} · {preview.rows.length.toLocaleString()} data rows</small></div><span>Duplicates will be skipped</span></div>
        <div className="csv-count-grid">
          <div className="csv-count ready"><strong>{ready.toLocaleString()}</strong><span>Ready</span></div>
          <div className="csv-count duplicate"><strong>{duplicates.toLocaleString()}</strong><span>Duplicates</span></div>
          <div className="csv-count invalid"><strong>{invalid.toLocaleString()}</strong><span>Needs attention</span></div>
        </div>
        <div className="csv-preview-table-wrap"><table className="csv-preview-table"><thead><tr><th>CSV ROW</th><th>RECORD</th><th>RESULT</th><th>DETAIL</th></tr></thead><tbody>
          {preview.rows.slice(0, 12).map(row => <tr key={row.line}><td>{row.line}</td><td>{rowLabel(row)}</td><td><span className={`csv-status ${row.status}`}>{row.status === 'ready' ? 'Ready' : row.status === 'duplicate' ? 'Duplicate' : 'Invalid'}</span></td><td>{row.message}</td></tr>)}
        </tbody></table></div>
        {preview.rows.length > 12 && <p className="csv-preview-more">Showing first 12 rows. All {preview.rows.length.toLocaleString()} rows are included in the totals above.</p>}
      </>}
      <div className="modal-actions csv-import-actions">
        <button type="button" className="button secondary" onClick={onClose} disabled={busy}>Cancel</button>
        {!preview && <button type="button" className="button secondary" onClick={() => file && onAnalyze(file)} disabled={!file || busy}>{busy ? <LoaderCircle className="spin" size={16} /> : <FileSpreadsheet size={16} />}{busy ? 'Analyzing...' : 'Preview CSV'}</button>}
        {preview && <button type="button" className="button primary" onClick={onImport} disabled={busy || ready === 0}>{busy ? <LoaderCircle className="spin" size={16} /> : <Upload size={16} />}{busy ? 'Importing...' : `Import ${ready.toLocaleString()} ${label}`}</button>}
      </div>
    </section>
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
  owner?: string
}

function DataTable({ section, contacts, companies, deals, tasks, companyById, contactById, dealById, memberById, canDelete, onEdit, onDelete }: {
  section: Section
  contacts: Contact[]
  companies: Company[]
  deals: Deal[]
  tasks: Task[]
  companyById: Map<string, string>
  contactById: Map<string, string>
  dealById: Map<string, string>
  memberById: Map<string, string>
  canDelete: boolean
  onEdit: (kind: FormKind, record: EditableRecord) => void
  onDelete: (kind: FormKind, record: EditableRecord) => void
}) {
  const [sorting, setSorting] = useState<SortingState>([])
  const actions = (kind: FormKind, record: EditableRecord) => <div className="record-actions">
    <button className="record-action" aria-label={`Edit ${kind}`} title="Edit" onClick={() => onEdit(kind, record)}><Pencil size={14} /></button>
    {canDelete && <button className="record-action danger" aria-label={`Delete ${kind}`} title="Delete" onClick={() => onDelete(kind, record)}><Trash2 size={14} /></button>}
  </div>
  const rows = useMemo<CRMTableRow[]>(() => {
    if (section === 'contacts') return contacts.map(c => ({
      id: c.id,
      primary: (c.first_name + ' ' + c.last_name).trim(),
      secondary: c.title || 'Contact',
      company: c.company_id ? companyById.get(c.company_id) || '—' : '—',
      email: c.email || '—',
      stage: c.lifecycle_stage,
      owner: c.owner_id ? memberById.get(c.owner_id) || '—' : 'Unassigned',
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
      owner: d.owner_id ? memberById.get(d.owner_id) || '—' : 'Unassigned',
    }))
    return tasks.map(t => ({
      id: t.id,
      primary: t.title,
      secondary: t.due_at ? 'Due ' + new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(t.due_at)) : 'No due date',
      status: t.status,
      priority: t.priority,
      due: t.due_at ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(t.due_at)) : '—',
    }))
  }, [section, contacts, companies, deals, tasks, companyById, memberById])

  const columns = useMemo<ColumnDef<typeof crmTableFeatures, CRMTableRow>[]>(() => {
    const primary: ColumnDef<typeof crmTableFeatures, CRMTableRow> = {
      accessorKey: 'primary',
      header: section === 'companies' ? 'Company' : section === 'contacts' ? 'Contact' : section === 'deals' ? 'Deal' : 'Task',
      cell: info => <div className="entity-cell"><span className="entity-mark">{String(info.getValue() || '•').slice(0, 1).toUpperCase()}</span><span><strong>{String(info.getValue() || '—')}</strong><small>{info.row.original.secondary || ''}</small></span></div>,
    }
    const actionCol: ColumnDef<typeof crmTableFeatures, CRMTableRow> = {
      id: 'actions',
      header: 'Actions',
      cell: info => {
        const row = rows.find(r => r.id === info.row.id)
        if (!row) return null
        const record: EditableRecord = { id: row.id, kind: section as FormKind, data: { id: row.id } }
        return actions(section as FormKind, record)
      },
    }
    if (section === 'contacts') return [primary,
      { accessorKey: 'company', header: 'Company' },
      { accessorKey: 'email', header: 'Work email' },
      { accessorKey: 'stage', header: 'Lifecycle', cell: info => <span className="status-pill">{String(info.getValue() || '—')}</span> },
      { accessorKey: 'owner', header: 'Owner' },
      actionCol,
    ]
    if (section === 'companies') return [primary,
      { accessorKey: 'industry', header: 'Industry' },
      { accessorKey: 'website', header: 'Website' },
      { accessorKey: 'location', header: 'Location' },
      actionCol,
    ]
    if (section === 'deals') return [primary,
      { accessorKey: 'company', header: 'Company' },
      { accessorKey: 'stage', header: 'Stage', cell: info => <span className={'status-pill stage-' + String(info.getValue() || '').toLowerCase()}>{String(info.getValue() || '—')}</span> },
      { accessorKey: 'value', header: 'Value', cell: info => <strong className="ns-mono">{String(info.getValue() || '—')}</strong> },
      { accessorKey: 'owner', header: 'Owner' },
      actionCol,
    ]
    return [primary,
      { accessorKey: 'status', header: 'Status', cell: info => <span className="status-pill">{String(info.getValue() || '—')}</span> },
      { accessorKey: 'priority', header: 'Priority', cell: info => <span className={'priority-label ' + String(info.getValue() || '').toLowerCase()}>{String(info.getValue() || '—')}</span> },
      { accessorKey: 'due', header: 'Due date' },
      actionCol,
    ]
  }, [section, rows, canDelete, onEdit, onDelete])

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
        {row.getAllCells().map(cell => <td key={cell.id}>{cell.column.columnDef.cell ? <table.FlexRender cell={cell} /> : String(cell.getValue() ?? '—')}</td>)}}
      </tr>)}</tbody>
    </table>
    <div className="table-footer"><span>{rows.length} {rows.length === 1 ? 'record' : 'records'}</span><span>Click a column heading to sort</span></div>
  </div>
}

  if (section === 'contacts') return <div className="table-wrap"><table><thead><tr><th>NAME</th><th>ROLE</th><th>COMPANY</th><th>EMAIL</th><th>STAGE</th><th>OWNER</th><th>ACTIONS</th></tr></thead><tbody>{contacts.map(c => <tr key={c.id}><td><strong>{c.first_name} {c.last_name}</strong></td><td>{c.title || '—'}</td><td>{c.company_id ? companyById.get(c.company_id) || '—' : '—'}</td><td>{c.email || '—'}</td><td><span className="status-pill">{c.lifecycle_stage}</span></td><td>{c.owner_id ? memberById.get(c.owner_id) || '—' : 'Unassigned'}</td><td>{actions('contact', c)}</td></tr>)}</tbody></table>{contacts.length === 0 && <EmptyTable label="No contacts yet" detail="Add your first contact to start building relationships." />}</div>
  if (section === 'companies') return <div className="table-wrap"><table><thead><tr><th>COMPANY</th><th>INDUSTRY</th><th>WEBSITE</th><th>LOCATION</th><th>ACTIONS</th></tr></thead><tbody>{companies.map(c => <tr key={c.id}><td><strong>{c.name}</strong></td><td>{c.industry || '—'}</td><td>{c.website || '—'}</td><td>{c.location || '—'}</td><td>{actions('company', c)}</td></tr>)}</tbody></table>{companies.length === 0 && <EmptyTable label="No companies yet" detail="Add a company to organize your customer relationships." />}</div>
  if (section === 'deals') return <div className="table-wrap"><table><thead><tr><th>DEAL</th><th>COMPANY</th><th>STAGE</th><th>VALUE</th><th>OWNER</th><th>ACTIONS</th></tr></thead><tbody>{deals.map(d => <tr key={d.id}><td><strong>{d.title}</strong></td><td>{d.company_id ? companyById.get(d.company_id) || '—' : '—'}</td><td><span className="status-pill">{d.stage}</span></td><td>{formatMoney(Number(d.amount), d.currency)}</td><td>{d.owner_id ? memberById.get(d.owner_id) || '—' : 'Unassigned'}</td><td>{actions('deal', d)}</td></tr>)}</tbody></table>{deals.length === 0 && <EmptyTable label="No deals yet" detail="Create a deal to start tracking your pipeline." />}</div>
  return <div className="table-wrap"><table><thead><tr><th>TASK</th><th>STATUS</th><th>PRIORITY</th><th>ASSIGNED TO</th><th>RELATED RECORDS</th><th>DUE DATE</th><th>ACTIONS</th></tr></thead><tbody>{tasks.map(t => <tr key={t.id}><td><strong>{t.title}</strong></td><td><span className="status-pill">{t.status}</span></td><td>{t.priority}</td><td>{t.assigned_to ? memberById.get(t.assigned_to) || '—' : 'Unassigned'}</td><td>{[
        t.related_company_id ? `Company: ${companyById.get(t.related_company_id) || '—'}` : '',
        t.related_contact_id ? `Contact: ${contactById.get(t.related_contact_id) || '—'}` : '',
        t.related_deal_id ? `Deal: ${dealById.get(t.related_deal_id) || '—'}` : '',
      ].filter(Boolean).join(' · ') || '—'}</td><td>{t.due_at ? new Date(t.due_at).toLocaleDateString() : '—'}</td><td>{actions('task', t)}</td></tr>)}</tbody></table>{tasks.length === 0 && <EmptyTable label="No tasks yet" detail="Create a task to plan your next step." />}</div>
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

function toDateTimeLocal(value: unknown): string {
  if (typeof value !== 'string' || !value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function RecordModal({ kind, companies, contacts, deals, members, record, saving, error, onClose, onSubmit }: {
  kind: FormKind
  companies: Company[]
  contacts: Contact[]
  deals: Deal[]
  members: WorkspaceMember[]
  record: Record<string, unknown> | null
  saving: boolean
  error: string
  onClose: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  const label = { contact: 'contact', company: 'company', deal: 'deal', task: 'task' }[kind]
  const title = `${record ? 'Edit' : 'Add'} ${label}`
  const field = (key: string, fallback = '') => {
    const value = record?.[key]
    return value === null || value === undefined ? fallback : String(value)
  }
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !saving) onClose() }}><section className="modal-card"><div className="modal-head"><div><div className="eyebrow">WORKSPACE RECORD</div><h2>{title}</h2></div><button className="icon-button" onClick={onClose} disabled={saving} aria-label="Close form"><X size={18} /></button></div>
    <form className="form-stack modal-form" onSubmit={onSubmit}>
      {error && <div className="alert error">{error}</div>}
      {kind === 'company' && <>
        <label>Company name<input name="name" required autoFocus maxLength={180} defaultValue={field('name')} placeholder="Company name" /></label>
        <label>Website<input name="website" type="url" defaultValue={field('website')} placeholder="https://company.com" /></label>
        <div className="two-fields"><label>Industry<input name="industry" maxLength={100} defaultValue={field('industry')} placeholder="Technology" /></label><label>Location<input name="location" maxLength={240} defaultValue={field('location')} placeholder="City, country" /></label></div>
        <label>Description<textarea name="description" rows={3} defaultValue={field('description')} placeholder="What does this company do?" /></label>
      </>}
      {kind === 'contact' && <>
        <div className="two-fields"><label>First name<input name="first_name" required autoFocus maxLength={100} defaultValue={field('first_name')} placeholder="First name" /></label><label>Last name<input name="last_name" required maxLength={100} defaultValue={field('last_name')} placeholder="Last name" /></label></div>
        <label>Work email<input name="email" type="email" maxLength={320} defaultValue={field('email')} placeholder="name@company.com" /></label>
        <div className="two-fields"><label>Job title<input name="title" maxLength={180} defaultValue={field('title')} placeholder="Head of Sales" /></label><label>Phone<input name="phone" maxLength={80} defaultValue={field('phone')} placeholder="+1 555 0100" /></label></div>
        <label>Company<select name="company_id" defaultValue={field('company_id')}><option value="">No company linked</option>{companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Owner<select name="owner_id" defaultValue={field('owner_id')}><option value="">Unassigned</option>{members.map(member => <option key={member.user_id} value={member.user_id}>{member.full_name || member.email}</option>)}</select></label>
        <label>Lifecycle stage<select name="lifecycle_stage" defaultValue={field('lifecycle_stage', 'lead')}><option value="lead">Lead</option><option value="prospect">Prospect</option><option value="customer">Customer</option><option value="inactive">Inactive</option></select></label>
        <label>Notes<textarea name="notes" rows={3} defaultValue={field('notes')} placeholder="Add useful context..." /></label>
      </>}
      {kind === 'deal' && <>
        <label>Deal name<input name="title" required autoFocus maxLength={180} defaultValue={field('title')} placeholder="New business opportunity" /></label>
        <div className="two-fields"><label>Value<input name="amount" type="number" min="0" step="0.01" defaultValue={field('amount', '0')} /></label><label>Currency<select name="currency" defaultValue={field('currency', 'USD')}><option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option><option value="PKR">PKR</option><option value="AED">AED</option><option value="CAD">CAD</option></select></label></div>
        <label>Stage<select name="stage" defaultValue={field('stage', 'qualification')}><option value="qualification">Qualification</option><option value="proposal">Proposal</option><option value="negotiation">Negotiation</option><option value="won">Won</option><option value="lost">Lost</option></select></label>
        <label>Company<select name="company_id" defaultValue={field('company_id')}><option value="">No company linked</option>{companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Contact<select name="contact_id" defaultValue={field('contact_id')}><option value="">No contact linked</option>{contacts.map(c => <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>)}</select></label>
        <label>Owner<select name="owner_id" defaultValue={field('owner_id')}><option value="">Unassigned</option>{members.map(member => <option key={member.user_id} value={member.user_id}>{member.full_name || member.email}</option>)}</select></label>
        <label>Expected close date<input name="expected_close_date" type="date" defaultValue={field('expected_close_date').slice(0, 10)} /></label>
        <label>Notes<textarea name="notes" rows={3} defaultValue={field('notes')} placeholder="Deal context..." /></label>
      </>}
      {kind === 'task' && <>
        <label>Task title<input name="title" required autoFocus maxLength={180} defaultValue={field('title')} placeholder="Follow up with prospect" /></label>
        <label>Description<textarea name="description" rows={3} defaultValue={field('description')} placeholder="Add helpful context..." /></label>
        <div className="two-fields"><label>Status<select name="status" defaultValue={field('status', 'open')}><option value="open">Open</option><option value="in_progress">In progress</option><option value="done">Done</option><option value="cancelled">Cancelled</option></select></label><label>Priority<select name="priority" defaultValue={field('priority', 'medium')}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label></div>
        <label>Assigned to<select name="assigned_to" defaultValue={field('assigned_to')}><option value="">Unassigned</option>{members.map(member => <option key={member.user_id} value={member.user_id}>{member.full_name || member.email}</option>)}</select></label>
        <div className="two-fields"><label>Related company<select name="related_company_id" defaultValue={field('related_company_id')}><option value="">None</option>{companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Related contact<select name="related_contact_id" defaultValue={field('related_contact_id')}><option value="">None</option>{contacts.map(c => <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>)}</select></label></div>
        <label>Related deal<select name="related_deal_id" defaultValue={field('related_deal_id')}><option value="">None</option>{deals.map(deal => <option key={deal.id} value={deal.id}>{deal.title}</option>)}</select></label>
        <label>Due date<input name="due_at" type="datetime-local" defaultValue={toDateTimeLocal(field('due_at'))} /></label>
      </>}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose} disabled={saving}>Cancel</button><button className="button primary" disabled={saving}>{saving ? <LoaderCircle className="spin" size={16} /> : record ? <Pencil size={16} /> : <Plus size={16} />} {saving ? 'Saving...' : record ? 'Save changes' : `Save ${label}`}</button></div>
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
