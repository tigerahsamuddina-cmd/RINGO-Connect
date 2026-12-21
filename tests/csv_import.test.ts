import { buildCsvImportRows, parseCsvRows } from '../src/lib/csvImport.ts'
import type { CsvImportExisting } from '../src/lib/csvImport.ts'

function equal(actual: unknown, expected: unknown, message: string) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${message}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`)
  }
}

function truthy(value: unknown, message: string) {
  if (!value) throw new Error(message)
}

const emptyExisting = (): CsvImportExisting => ({
  companies: [],
  contacts: [],
  deals: [],
  tasks: [],
  companyIds: new Set<string>(),
  contactIds: new Set<string>(),
  dealIds: new Set<string>(),
  memberIds: new Set<string>(),
})

Deno.test('parses commas, escaped quotes, and multiline CSV cells', () => {
  const rows = parseCsvRows('Name,Description\\r\\nAcme,"First line, second line"\\r\\n"Ringo ""Labs""","line one\\nline two"')
  equal(rows, [
    ['Name', 'Description'],
    ['Acme', 'First line, second line'],
    ['Ringo "Labs"', 'line one\\nline two'],
  ], 'CSV parsing should preserve cell contents')
})

Deno.test('marks existing and in-file duplicate companies without overwriting them', () => {
  const existing = emptyExisting()
  existing.companies.push({ id: 'c-1', name: 'Acme Inc' })
  const rows = buildCsvImportRows('company', parseCsvRows('Company name,Website\\nAcme Inc,https://acme.example\\nRingo Ltd,https://ringo.example\\nRingo Ltd,https://ringo.example'), existing)
  equal(rows.map(row => row.status), ['duplicate', 'ready', 'duplicate'], 'Duplicate company rows should be skipped')
  truthy(rows[1].payload?.name === 'Ringo Ltd', 'A new company should keep its import payload')
  truthy(rows[0].payload === null && rows[2].payload === null, 'Duplicate payloads should be discarded')
})

Deno.test('rejects invalid contact email and cross-workspace relationship ids', () => {
  const existing = emptyExisting()
  existing.companyIds.add('company-current-workspace')
  const rows = buildCsvImportRows('contact', parseCsvRows(
    'First name,Last name,Work email,Company ID\\nAva,Stone,not-an-email,company-current-workspace\\nNoah,Reed,noah@example.com,company-from-another-workspace',
  ), existing)
  equal(rows.map(row => row.status), ['invalid', 'invalid'], 'Invalid emails and foreign workspace IDs must be rejected')
  truthy(rows[0].message.includes('valid email'), 'Invalid email should have a clear explanation')
  truthy(rows[1].message.includes('this workspace'), 'Foreign workspace relationship should have a clear explanation')
})

Deno.test('deduplicates deals using their identifying fields and validates amounts', () => {
  const existing = emptyExisting()
  existing.deals.push({ id: 'd-1', title: 'Annual contract', stage: 'proposal', amount: 1200, currency: 'USD', company_id: null })
  const rows = buildCsvImportRows('deal', parseCsvRows(
    'Deal name,Stage,Amount,Currency\\nAnnual contract,proposal,1200,USD\\nNew contract,qualification,-5,USD\\nNew contract,qualification,500,USD',
  ), existing)
  equal(rows.map(row => row.status), ['duplicate', 'invalid', 'ready'], 'Deals should be deduplicated and invalid amounts rejected')
})

Deno.test('validates task status and workspace assignment', () => {
  const existing = emptyExisting()
  existing.memberIds.add('member-1')
  const rows = buildCsvImportRows('task', parseCsvRows(
    'Task title,Status,Priority,Assigned to ID,Due at\\nCall customer,open,high,member-1,2026-12-22T10:00:00Z\\nBroken task,waiting,urgent,member-1,',
  ), existing)
  equal(rows.map(row => row.status), ['ready', 'invalid'], 'Task enums should be checked')
  truthy(rows[0].payload?.assigned_to === 'member-1', 'A valid in-workspace assignee should be retained')
})
