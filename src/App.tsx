import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, Building2, Check, CheckSquare,
  ChevronDown, CircleHelp, Clock3, ContactRound, Handshake, LayoutDashboard,
  Download, FileSpreadsheet, LoaderCircle, LogOut, Menu, Pencil, Plus, Search, Settings2, Sparkles, Trash2, Upload, Users, UsersRound, Radar,
  X,
} from 'lucide-react'
import { supabase } from './lib/supabase'
import { buildCsvImportRows, parseCsvRows } from './lib/csvImport'
import type { CsvImportExisting, CsvImportRow } from './lib/csvImport'

type Workspace = { id: string; name: string; slug: string; role: string }
type Company = { id: string; name: string; website: string | null; industry: string | null; location: string | null; description?: string | null }
type Contact = { id: string; first_name: string; last_name: string; email: string | null; phone?: string | null; title: string | null; company_id: string | null; lifecycle_stage: string; notes?: string | null; owner_id?: string | null }
type Deal = { id: string; title: string; stage: string; amount: number; currency: string; company_id: string | null; contact_id?: string | null; expected_close_date?: string | null; notes?: string | null; owner_id?: string | null }
type Task = { id: string; title: string; status: string; priority: string; due_at: string | null; description?: string | null; assigned_to?: string | null; related_contact_id?: string | null; related_company_id?: string | null; related_deal_id?: string | null }
type EditableRecord = Company | Contact | Deal | Task
type WorkspaceMember = { user_id: string; full_name: string; email: string; role: string; joined_at: string }
type ActivityItem = { id: string; activity_type: string; summary: string; created_at: string; actor_id: string | null; contact_id: string | null; company_id: string | null; deal_id: string | null }
type Section = 'overview' | 'prospecting' | 'contacts' | 'companies' | 'deals' | 'tasks' | 'activities' | 'team' | 'settings'
type FormKind = 'contact' | 'company' | 'deal' | 'task'
type CsvImportPreview = { kind: FormKind; fileName: string; rows: CsvImportRow[] }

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
  const [notice, setNotice] = useState('')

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
        {section === 'team' && <TeamPanel members={visibleMembers} loading={loading} workspaceName={workspace.name} />}
        {section === 'settings' && <WorkspaceSettings workspace={workspace} userEmail={session.user.email || ''} memberCount={members.length} />}
        {(['contacts', 'companies', 'deals', 'tasks'] as Section[]).includes(section) && <section className="data-section">
          <div className="section-heading"><div><div className="eyebrow">YOUR WORKSPACE</div><h2>{currentTitle}</h2><p className="muted">Manage {currentTitle.toLowerCase()} for {workspace.name}. Import and export CSV files with workspace-level duplicate checks.</p></div><div className="section-actions">{addKind && <><button className="button secondary" onClick={() => { setImportKind(addKind); setImportPreview(null); setImportError('') }} disabled={loading || importBusy}><Upload size={16} /> Import CSV</button><button className="button secondary" onClick={exportCurrentSectionCsv} disabled={loading || exporting} title="Export all matching records from this workspace"><Download size={16} /> {exporting ? 'Preparing CSV...' : 'Export CSV'}</button><button className="button primary" onClick={() => { setEditingRecord(null); setRecordError(''); setShowForm(addKind) }}><Plus size={17} /> Add {addKind}</button></>}</div></div>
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
  const actions = (kind: FormKind, record: EditableRecord) => <div className="record-actions">
    <button className="record-action" aria-label={`Edit ${kind}`} title="Edit" onClick={() => onEdit(kind, record)}><Pencil size={14} /></button>
    {canDelete && <button className="record-action danger" aria-label={`Delete ${kind}`} title="Delete" onClick={() => onDelete(kind, record)}><Trash2 size={14} /></button>}
  </div>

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
