export type CsvRecordKind = 'company' | 'contact' | 'deal' | 'task'

export function parseCsvRows(input: string): string[][] {
  const source = input.replace(/^\\uFEFF/, '')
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

    if (character === '\\n' || character === '\\r') {
      row.push(cell)
      cell = ''
      if (row.some(value => value.trim() !== '')) rows.push(row)
      row = []
      if (character === '\\r' && source[index + 1] === '\\n') index += 2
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
  return header.trim().toLowerCase().replace(/^\\uFEFF/, '').replace(/[^a-z0-9]/g, '')
}

export function normalizeDuplicateValue(value: unknown): string {
  return String(value ?? '').trim().toLocaleLowerCase().replace(/\\s+/g, ' ')
}

export function parseCsvDate(value: string, dateOnly = false): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const date = dateOnly && /^\\d{4}-\\d{2}-\\d{2}$/.test(trimmed)
    ? new Date(`${trimmed}T00:00:00.000Z`)
    : new Date(trimmed)
  if (Number.isNaN(date.getTime())) throw new Error('Use a valid date or date/time value.')
  return dateOnly ? date.toISOString().slice(0, 10) : date.toISOString()
}
