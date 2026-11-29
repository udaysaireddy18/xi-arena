export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ')
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

export function formatSalary(salary: string | null): string {
  return salary ?? 'Not published in dataset'
}

export function compactNumber(n?: number): string {
  if (n === undefined || n === null) return '—'
  return new Intl.NumberFormat('en-IN').format(n)
}

export function clamp(n: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, n))
}

export function hashString(value: string): number {
  let h = 2166136261
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}
