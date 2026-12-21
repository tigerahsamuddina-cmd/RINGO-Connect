export type CsvRecordKind = 'company' | 'contact' | 'deal' | 'task'

export function parseCsvRows(input: string): string[][] {
  const source = input.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  let index = 0

  while (index < source.length) {
    const character = source[index]

    if (quoted) {
      if (character === '"') {
        if (source[index + 1] === '"') {
          cell += '"'
          index += 2
          continue
        }
        quoted = false
        index += 1
        continue
      }
      cell += character
      index += 1
      continue
    }

    if (character === '"' && cell.length === 0) {
      quoted = true
      index += 1
      continue
    }

    if (character === ',') {
      row.push(cell)
      cell = ''
      index += 1
      continue
    }

    if (character === '\n' || character === '\r') {
      row.push(cell)
      cell = ''
      if (row.some(value => value.trim() !== '')) rows.push(row)
      row = []
      if (character === '\r' && source[index + 1] === '\n') index += 2
      else index += 1
      continue
    }

    cell += character
    index += 1
  }

  if (quoted) throw new Error('The CSV file contains an unfinished quoted field.')
  row.push(cell)
  if (row.some(value => value.trim() !== '')) rows.push(row)
  return rows
}

export function normalizeCsvHeader(header: string): string {
  return header.trim().toLowerCase().replace(/^\uFEFF/, '').replace(/[^a-z0-9]/g, '')
}

export function normalizeDuplicateValue(value: unknown): string {
  return String(value ?? '').trim().toLocaleLowerCase().replace(/\s+/g, ' ')
}

export function parseCsvDate(value: string, dateOnly = false): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const date = dateOnly && /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? new Date(`${trimmed}T00:00:00.000Z`)
    : new Date(trimmed)
  if (Number.isNaN(date.getTime())) throw new Error('Use a valid date or date/time value.')
  return dateOnly ? date.toISOString().slice(0, 10) : date.toISOString()
}


export type CsvImportStatus = 'ready' | 'duplicate' | 'invalid'

export type CsvImportRow = {
  line: number
  status: CsvImportStatus
  message: string
  payload: Record<string, unknown> | null
}

export type CsvImportExisting = {
  companies: Array<{ id: string; name: string }>
  contacts: Array<{ id: string; first_name: string; last_name: string; email: string | null; company_id: string | null }>
  deals: Array<{ id: string; title: string; stage: string; amount: number; currency: string; company_id: string | null }>
  tasks: Array<{ id: string; title: string; due_at: string | null; assigned_to: string | null }>
  companyIds: Set<string>
  contactIds: Set<string>
  dealIds: Set<string>
  memberIds: Set<string>
}

const aliases: Record<CsvRecordKind, Record<string, string[]>> = {
  company: {
    name: ['name', 'companyname', 'company'],
    website: ['website', 'url', 'companywebsite', 'domain'],
    industry: ['industry', 'sector'],
    location: ['location', 'city', 'companylocation'],
    description: ['description', 'about', 'companydescription'],
  },
  contact: {
    first_name: ['firstname', 'first', 'givenname'],
    last_name: ['lastname', 'last', 'surname', 'familyname'],
    email: ['email', 'workemail', 'emailaddress'],
    phone: ['phone', 'phonenumber', 'mobile'],
    title: ['title', 'jobtitle', 'role', 'position'],
    company_id: ['companyid'],
    owner_id: ['ownerid', 'contactownerid'],
    lifecycle_stage: ['lifecyclestage', 'stage', 'status'],
    notes: ['notes', 'description'],
  },
  deal: {
    title: ['title', 'dealname', 'name', 'opportunity'],
    stage: ['stage', 'dealstage', 'status'],
    amount: ['amount', 'value', 'dealvalue'],
    currency: ['currency', 'currencycode'],
    company_id: ['companyid'],
    contact_id: ['contactid'],
    owner_id: ['ownerid', 'dealownerid'],
    expected_close_date: ['expectedclosedate', 'closedate', 'expectedclose'],
    notes: ['notes', 'description'],
  },
  task: {
    title: ['title', 'tasktitle', 'name', 'subject'],
    description: ['description', 'details'],
    status: ['status', 'taskstatus'],
    priority: ['priority'],
    assigned_to: ['assignedto', 'assignedtoid', 'assigneeid', 'assigneduserid'],
    related_company_id: ['relatedcompanyid', 'companyid'],
    related_contact_id: ['relatedcontactid', 'contactid'],
    related_deal_id: ['relateddealid', 'dealid'],
    due_at: ['dueat', 'duedate', 'date'],
  },
}

function getMappedCell(
  values: string[],
  headerIndexes: Map<string, number>,
  options: string[],
): string {
  for (const option of options) {
    const index = headerIndexes.get(option)
    if (index !== undefined) return (values[index] ?? '').trim()
  }
  return ''
}

function requireLength(value: string, field: string, maximum: number): void {
  if (value.length > maximum) throw new Error(`${field} must be ${maximum} characters or fewer.`)
}

function optionalWorkspaceId(
  value: string,
  label: string,
  allowed: Set<string>,
): string | null {
  if (!value) return null
  if (!allowed.has(value)) throw new Error(`${label} does not match a record or teammate in this workspace.`)
  return value
}

function normalizedSignature(kind: CsvRecordKind, payload: Record<string, unknown>): string {
  const norm = normalizeDuplicateValue
  if (kind === 'company') return `company:${norm(payload.name)}`
  if (kind === 'contact') {
    const email = norm(payload.email)
    if (email) return `contact:email:${email}`
    return `contact:name:${norm(`${payload.first_name} ${payload.last_name}`)}:${String(payload.company_id ?? '')}`
  }
  if (kind === 'deal') {
    return [
      'deal', norm(payload.title), String(payload.company_id ?? ''),
      String(payload.stage ?? ''), String(payload.amount ?? 0), String(payload.currency ?? 'USD'),
    ].join(':')
  }
  return [
    'task', norm(payload.title), String(payload.due_at ?? ''),
    String(payload.assigned_to ?? ''),
  ].join(':')
}

export function buildCsvImportRows(
  kind: CsvRecordKind,
  matrix: string[][],
  existing: CsvImportExisting,
): CsvImportRow[] {
  if (matrix.length < 2) throw new Error('The CSV must contain a header row and at least one data row.')
  const headers = matrix[0].map(normalizeCsvHeader)
  if (!headers.some(Boolean)) throw new Error('The CSV header row is empty.')
  const headerIndexes = new Map<string, number>()
  headers.forEach((header, index) => {
    if (header && !headerIndexes.has(header)) headerIndexes.set(header, index)
  })

  const fieldAliases = aliases[kind]
  const requiredFields: Record<CsvRecordKind, string[]> = {
    company: ['name'],
    contact: ['first_name', 'last_name'],
    deal: ['title'],
    task: ['title'],
  }
  const missing = requiredFields[kind].filter(field => {
    const variants = fieldAliases[field] || [field]
    return !variants.some(variant => headerIndexes.has(variant))
  })
  if (missing.length > 0) {
    const label = kind === 'company' ? 'Company name' : kind === 'contact' ? 'First and last name' : kind === 'deal' ? 'Deal name' : 'Task title'
    throw new Error(`This file is missing a required column: ${label}.`)
  }

  const seen = new Set<string>()
  const existingSignatures = new Set<string>()
  if (kind === 'company') {
    existing.companies.forEach(record => existingSignatures.add(`company:${normalizeDuplicateValue(record.name)}`))
  } else if (kind === 'contact') {
    existing.contacts.forEach(record => {
      const email = normalizeDuplicateValue(record.email)
      existingSignatures.add(email
        ? `contact:email:${email}`
        : `contact:name:${normalizeDuplicateValue(`${record.first_name} ${record.last_name}`)}:${String(record.company_id ?? '')}`)
    })
  } else if (kind === 'deal') {
    existing.deals.forEach(record => existingSignatures.add([
      'deal', normalizeDuplicateValue(record.title), String(record.company_id ?? ''),
      String(record.stage ?? ''), String(Number(record.amount ?? 0)), String(record.currency ?? 'USD'),
    ].join(':')))
  } else {
    existing.tasks.forEach(record => existingSignatures.add([
      'task', normalizeDuplicateValue(record.title), String(record.due_at ?? ''),
      String(record.assigned_to ?? ''),
    ].join(':')))
  }

  return matrix.slice(1).map((values, index) => {
    const line = index + 2
    try {
      const field = (name: string) => getMappedCell(values, headerIndexes, fieldAliases[name] || [name])
      let payload: Record<string, unknown>

      if (kind === 'company') {
        const name = field('name')
        if (!name) throw new Error('Company name is required.')
        requireLength(name, 'Company name', 180)
        const website = field('website')
        if (website) {
          requireLength(website, 'Website', 2048)
          let parsed: URL
          try { parsed = new URL(website) } catch { throw new Error('Website must be a valid URL including https://.') }
          if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Website must use http:// or https://.')
        }
        const industry = field('industry')
        const location = field('location')
        const description = field('description')
        requireLength(industry, 'Industry', 100)
        requireLength(location, 'Location', 240)
        payload = { name, website: website || null, industry: industry || null, location: location || null, description: description || null }
      } else if (kind === 'contact') {
        const firstName = field('first_name')
        const lastName = field('last_name')
        if (!firstName || !lastName) throw new Error('First name and last name are required.')
        requireLength(firstName, 'First name', 100)
        requireLength(lastName, 'Last name', 100)
        const email = field('email').toLowerCase()
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.')
        requireLength(email, 'Email', 320)
        const phone = field('phone')
        const title = field('title')
        const lifecycle = field('lifecycle_stage') || 'lead'
        if (!['lead', 'prospect', 'customer', 'inactive'].includes(lifecycle)) throw new Error('Lifecycle stage must be lead, prospect, customer, or inactive.')
        const companyId = optionalWorkspaceId(field('company_id'), 'Company ID', existing.companyIds)
        const ownerId = optionalWorkspaceId(field('owner_id'), 'Owner ID', existing.memberIds)
        requireLength(phone, 'Phone', 80)
        requireLength(title, 'Job title', 180)
        payload = { first_name: firstName, last_name: lastName, email: email || null, phone: phone || null, title: title || null, company_id: companyId, owner_id: ownerId, lifecycle_stage: lifecycle, notes: field('notes') || null }
      } else if (kind === 'deal') {
        const title = field('title')
        if (!title) throw new Error('Deal name is required.')
        requireLength(title, 'Deal name', 180)
        const stage = field('stage') || 'qualification'
        if (!['qualification', 'proposal', 'negotiation', 'won', 'lost'].includes(stage)) throw new Error('Deal stage is not supported.')
        const amountRaw = field('amount') || '0'
        const amount = Number(amountRaw)
        if (!Number.isFinite(amount) || amount < 0) throw new Error('Deal value must be a non-negative number.')
        const currency = (field('currency') || 'USD').toUpperCase()
        if (!/^[A-Z]{3}$/.test(currency)) throw new Error('Currency must be a three-letter code, such as USD.')
        const companyId = optionalWorkspaceId(field('company_id'), 'Company ID', existing.companyIds)
        const contactId = optionalWorkspaceId(field('contact_id'), 'Contact ID', existing.contactIds)
        const ownerId = optionalWorkspaceId(field('owner_id'), 'Owner ID', existing.memberIds)
        let expectedCloseDate: string | null = null
        try { expectedCloseDate = parseCsvDate(field('expected_close_date'), true) } catch { throw new Error('Expected close date is invalid.') }
        payload = { title, stage, amount, currency, company_id: companyId, contact_id: contactId, owner_id: ownerId, expected_close_date: expectedCloseDate, notes: field('notes') || null }
      } else {
        const title = field('title')
        if (!title) throw new Error('Task title is required.')
        requireLength(title, 'Task title', 180)
        const status = field('status') || 'open'
        const priority = field('priority') || 'medium'
        if (!['open', 'in_progress', 'done', 'cancelled'].includes(status)) throw new Error('Task status is not supported.')
        if (!['low', 'medium', 'high'].includes(priority)) throw new Error('Priority must be low, medium, or high.')
        const assignedTo = optionalWorkspaceId(field('assigned_to'), 'Assignee ID', existing.memberIds)
        const companyId = optionalWorkspaceId(field('related_company_id'), 'Related company ID', existing.companyIds)
        const contactId = optionalWorkspaceId(field('related_contact_id'), 'Related contact ID', existing.contactIds)
        const dealId = optionalWorkspaceId(field('related_deal_id'), 'Related deal ID', existing.dealIds)
        let dueAt: string | null = null
        try { dueAt = parseCsvDate(field('due_at')) } catch { throw new Error('Task due date is invalid.') }
        payload = { title, description: field('description') || null, status, priority, assigned_to: assignedTo, related_company_id: companyId, related_contact_id: contactId, related_deal_id: dealId, due_at: dueAt }
      }

      const signature = normalizedSignature(kind, payload)
      if (seen.has(signature) || existingSignatures.has(signature)) {
        return { line, status: 'duplicate', message: 'Duplicate of an existing workspace record or another row in this file; it will be skipped.', payload: null }
      }
      seen.add(signature)
      return { line, status: 'ready', message: 'Ready to import.', payload }
    } catch (error) {
      return {
        line,
        status: 'invalid',
        message: error instanceof Error ? error.message : 'This row is invalid.',
        payload: null,
      }
    }
  })
}
