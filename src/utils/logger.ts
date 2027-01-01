import type { DiagnosticLevel, DiagnosticLogEntry } from '../types/webos'
import { createId } from './network'

const SECRET_KEYS = ['client-key', 'clientKey', 'token', 'password', 'secret']

export function redactSensitiveData(input: unknown): string {
  const raw = typeof input === 'string' ? input : safeStringify(input)
  let sanitized = raw

  for (const key of SECRET_KEYS) {
    // Match JSON key-value pairs like "client-key":"abc123"
    const jsonPattern = new RegExp(`("${key}"\\s*:\\s*")([^"]+)(")`, 'gi')
    sanitized = sanitized.replace(jsonPattern, '$1[REDACTED]$3')
    // Match query/header style key=value
    const kvPattern = new RegExp(`(${key}\\s*[:=]\\s*)([A-Za-z0-9._-]{6,})`, 'gi')
    sanitized = sanitized.replace(kvPattern, '$1[REDACTED]')
  }

  return sanitized
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

type LogListener = (entries: DiagnosticLogEntry[]) => void

class DiagnosticLogger {
  private entries: DiagnosticLogEntry[] = []
  private listeners = new Set<LogListener>()
  private readonly maxEntries = 200

  log(
    level: DiagnosticLevel,
    category: string,
    message: string,
    detail?: unknown,
  ): DiagnosticLogEntry {
    const entry: DiagnosticLogEntry = {
      id: createId('log'),
      timestamp: Date.now(),
      level,
      category,
      message: redactSensitiveData(message),
      detail: detail !== undefined ? redactSensitiveData(detail) : undefined,
    }

    this.entries = [entry, ...this.entries].slice(0, this.maxEntries)
    this.emit()
    return entry
  }

  getEntries(): DiagnosticLogEntry[] {
    return this.entries
  }

  clear(): void {
    this.entries = []
    this.emit()
  }

  subscribe(listener: LogListener): () => void {
    this.listeners.add(listener)
    listener(this.entries)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.entries)
    }
  }
}

export const diagnosticLogger = new DiagnosticLogger()
