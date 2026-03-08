/**
 * @fileoverview History management for undo/redo functionality
 */

import { DesignState } from '../types'
import { HISTORY_CONFIG } from '../config/constants'
import { logger, LOG_CATEGORIES } from '../utils/logger'

export interface HistoryEntry {
  timestamp: number
  state: DesignState
  action: string
}

export class HistoryManager {
  private history: HistoryEntry[] = []
  private currentIndex: number = -1

  /**
   * Push new state to history
   */
  push(state: DesignState, action: string) {
    // Remove all states after current index (when new action after undo)
    this.history = this.history.slice(0, this.currentIndex + 1)

    // Limit history size
    if (this.history.length >= HISTORY_CONFIG.MAX_HISTORY) {
      this.history.shift()
    } else {
      this.currentIndex++
    }

    this.history.push({
      timestamp: Date.now(),
      state: JSON.parse(JSON.stringify(state)), // Deep copy
      action,
    })

    logger.debug(LOG_CATEGORIES.HISTORY, `Push: ${action}`, {
      historySize: this.history.length,
      currentIndex: this.currentIndex,
    })
  }

  /**
   * Undo to previous state
   */
  undo(): DesignState | null {
    if (!this.canUndo()) {
      logger.warn(LOG_CATEGORIES.HISTORY, 'Cannot undo - at beginning of history')
      return null
    }

    this.currentIndex--
    const entry = this.history[this.currentIndex]

    logger.info(LOG_CATEGORIES.HISTORY, `Undo: ${entry.action}`, {
      currentIndex: this.currentIndex,
      historySize: this.history.length,
    })

    return entry.state
  }

  /**
   * Redo to next state
   */
  redo(): DesignState | null {
    if (!this.canRedo()) {
      logger.warn(LOG_CATEGORIES.HISTORY, 'Cannot redo - at end of history')
      return null
    }

    this.currentIndex++
    const entry = this.history[this.currentIndex]

    logger.info(LOG_CATEGORIES.HISTORY, `Redo: ${entry.action}`, {
      currentIndex: this.currentIndex,
      historySize: this.history.length,
    })

    return entry.state
  }

  /**
   * Check if undo is available
   */
  canUndo(): boolean {
    return this.currentIndex > 0
  }

  /**
   * Check if redo is available
   */
  canRedo(): boolean {
    return this.currentIndex < this.history.length - 1
  }

  /**
   * Get current state
   */
  getCurrent(): DesignState | null {
    if (this.currentIndex < 0 || this.currentIndex >= this.history.length) {
      return null
    }
    return this.history[this.currentIndex].state
  }

  /**
   * Get action description for current state
   */
  getCurrentAction(): string | null {
    if (this.currentIndex < 0 || this.currentIndex >= this.history.length) {
      return null
    }
    return this.history[this.currentIndex].action
  }

  /**
   * Clear all history
   */
  clear() {
    this.history = []
    this.currentIndex = -1
    logger.debug(LOG_CATEGORIES.HISTORY, 'History cleared')
  }

  /**
   * Get statistics
   */
  getStats() {
    return {
      totalEntries: this.history.length,
      currentIndex: this.currentIndex,
      canUndo: this.canUndo(),
      canRedo: this.canRedo(),
      memoryUsage: JSON.stringify(this.history).length,
    }
  }

  /**
   * Export history for debugging
   */
  export(): string {
    return JSON.stringify(
      this.history.map((entry) => ({
        timestamp: new Date(entry.timestamp).toISOString(),
        action: entry.action,
        // Don't export full state for file size
      })),
      null,
      2
    )
  }
}
