/**
 * @fileoverview Keyboard shortcuts handler
 */

import { useEffect } from 'react'
import { KEYBOARD_SHORTCUTS } from '../config/constants'
import { logger, LOG_CATEGORIES } from '../utils/logger'

interface KeyboardHandlers {
  onSave?: () => void
  onUndo?: () => void
  onRedo?: () => void
  onDelete?: () => void
  onSelectAll?: () => void
  onDuplicate?: () => void
  onExportVerilog?: () => void
  onExportGDS?: () => void
  onEscape?: () => void
}

export function useKeyboardShortcuts(handlers: KeyboardHandlers) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const { ctrlKey, metaKey, shiftKey, key, code } = event
      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0
      const isCtrl = isMac ? metaKey : ctrlKey

      // Save: Ctrl+S
      if (isCtrl && key.toLowerCase() === 's') {
        event.preventDefault()
        handlers.onSave?.()
        logger.debug(LOG_CATEGORIES.KEYBOARD, 'Save shortcut triggered')
        return
      }

      // Undo: Ctrl+Z
      if (isCtrl && key.toLowerCase() === 'z' && !shiftKey) {
        event.preventDefault()
        handlers.onUndo?.()
        logger.debug(LOG_CATEGORIES.KEYBOARD, 'Undo shortcut triggered')
        return
      }

      // Redo: Ctrl+Y or Ctrl+Shift+Z
      if ((isCtrl && key.toLowerCase() === 'y') || (isCtrl && shiftKey && key.toLowerCase() === 'z')) {
        event.preventDefault()
        handlers.onRedo?.()
        logger.debug(LOG_CATEGORIES.KEYBOARD, 'Redo shortcut triggered')
        return
      }

      // Delete
      if (code === 'Delete' || code === 'Backspace') {
        event.preventDefault()
        handlers.onDelete?.()
        logger.debug(LOG_CATEGORIES.KEYBOARD, 'Delete shortcut triggered')
        return
      }

      // Duplicate: Ctrl+D
      if (isCtrl && key.toLowerCase() === 'd') {
        event.preventDefault()
        handlers.onDuplicate?.()
        logger.debug(LOG_CATEGORIES.KEYBOARD, 'Duplicate shortcut triggered')
        return
      }

      // Export Verilog: Ctrl+E
      if (isCtrl && key.toLowerCase() === 'e') {
        event.preventDefault()
        handlers.onExportVerilog?.()
        logger.debug(LOG_CATEGORIES.KEYBOARD, 'Export Verilog shortcut triggered')
        return
      }

      // Export GDS: Ctrl+G
      if (isCtrl && key.toLowerCase() === 'g') {
        event.preventDefault()
        handlers.onExportGDS?.()
        logger.debug(LOG_CATEGORIES.KEYBOARD, 'Export GDS shortcut triggered')
        return
      }

      // Escape
      if (key === 'Escape') {
        handlers.onEscape?.()
        logger.debug(LOG_CATEGORIES.KEYBOARD, 'Escape shortcut triggered')
        return
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [handlers])
}

/**
 * Get keyboard shortcut display text (for menus, tooltips)
 */
export function getShortcutDisplay(action: keyof typeof KEYBOARD_SHORTCUTS): string {
  const keys = KEYBOARD_SHORTCUTS[action]
  if (!keys) return ''

  const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0
  return keys
    .map((key) => {
      if (key === 'Control') return isMac ? '⌘' : 'Ctrl'
      if (key === 'Shift') return isMac ? '⇧' : 'Shift'
      if (key === 'Alt') return isMac ? '⌥' : 'Alt'
      return key.toUpperCase()
    })
    .join('+')
}
