/**
 * @fileoverview Logger utility for production-grade debugging and monitoring
 */

import { LOG_LEVEL } from '../config/constants'

type LogLevel = keyof typeof LOG_LEVEL

interface LogEntry {
  timestamp: number
  level: LogLevel
  category: string
  message: string
  data?: any
  stackTrace?: string
}

class Logger {
  private logs: LogEntry[] = []
  private maxLogs: number = 1000
  private minLevel: number = LOG_LEVEL.INFO
  private isDev: boolean = typeof window !== 'undefined' && window.location.hostname === 'localhost'

  setLevel(level: LogLevel) {
    this.minLevel = LOG_LEVEL[level]
  }

  private shouldLog(level: LogLevel): boolean {
    return LOG_LEVEL[level] >= this.minLevel
  }

  private addLog(level: LogLevel, category: string, message: string, data?: any) {
    if (!this.shouldLog(level)) return

    const entry: LogEntry = {
      timestamp: Date.now(),
      level,
      category,
      message,
      data,
      stackTrace: this.isDev ? new Error().stack : undefined,
    }

    this.logs.push(entry)
    if (this.logs.length > this.maxLogs) {
      this.logs.shift()
    }

    this.outputLog(entry)
  }

  private outputLog(entry: LogEntry) {
    const prefix = `[${entry.category}] ${entry.message}`
    const timestamp = new Date(entry.timestamp).toISOString()

    switch (entry.level) {
      case 'DEBUG':
        console.debug(`%c${timestamp} ${prefix}`, 'color: #888; font-size: 10px', entry.data)
        break
      case 'INFO':
        console.info(`%c${timestamp} ${prefix}`, 'color: #2196F3; font-weight: bold', entry.data)
        break
      case 'WARN':
        console.warn(`%c${timestamp} ${prefix}`, 'color: #FF9800; font-weight: bold', entry.data)
        break
      case 'ERROR':
        console.error(`%c${timestamp} ${prefix}`, 'color: #F44336; font-weight: bold', entry.data)
        if (entry.stackTrace && this.isDev) {
          console.error(entry.stackTrace)
        }
        break
    }
  }

  debug(category: string, message: string, data?: any) {
    this.addLog('DEBUG', category, message, data)
  }

  info(category: string, message: string, data?: any) {
    this.addLog('INFO', category, message, data)
  }

  warn(category: string, message: string, data?: any) {
    this.addLog('WARN', category, message, data)
  }

  error(category: string, message: string, error?: Error | any) {
    const data = error instanceof Error ? { message: error.message, stack: error.stack } : error
    this.addLog('ERROR', category, message, data)
  }

  getLogs(level?: LogLevel, category?: string): LogEntry[] {
    return this.logs.filter((log) => {
      const levelMatch = !level || LOG_LEVEL[log.level] >= LOG_LEVEL[level]
      const categoryMatch = !category || log.category === category
      return levelMatch && categoryMatch
    })
  }

  clearLogs() {
    this.logs = []
  }

  exportLogs(): string {
    return JSON.stringify(this.logs, null, 2)
  }

  downloadLogs() {
    const content = this.exportLogs()
    const blob = new Blob([content], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `logs_${Date.now()}.json`
    link.click()
    URL.revokeObjectURL(url)
  }
}

export const logger = new Logger()

// Named categories for consistent logging
export const LOG_CATEGORIES = {
  EDITOR: 'SchematicEditor',
  CANVAS: 'Canvas',
  STATE: 'State',
  HISTORY: 'History',
  DRC: 'DRC',
  EXPORT: 'Export',
  SYNTHESIS: 'Synthesis',
  API: 'API',
  GDS: 'GDS',
  KEYBOARD: 'Keyboard',
  PERFORMANCE: 'Performance',
  PERSISTENCE: 'Persistence',
} as const

export type LogCategory = typeof LOG_CATEGORIES[keyof typeof LOG_CATEGORIES]
