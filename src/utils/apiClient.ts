/**
 * @fileoverview API client for backend communication
 * Handles all HTTP requests with proper error handling and logging
 */

import { logger, LOG_CATEGORIES } from './logger'

// API base URL - configurable per environment
const getApiBaseUrl = (): string => {
  // In development with Vite, use relative URLs (proxied through Vite)
  if (typeof window !== 'undefined') {
    const isDev = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    if (isDev) {
      return ''
    }
  }
  // In production, use full URL
  if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
    return 'http://localhost:3000'
  }
  return ''
}

export const API_BASE_URL = getApiBaseUrl()

export interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: string
  hint?: string
  details?: string
}

export class ApiClient {
  private baseUrl: string

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl
    logger.info(LOG_CATEGORIES.API, `API client initialized`, { baseUrl })
  }

  /**
   * GET request
   */
  async get<T>(endpoint: string): Promise<ApiResponse<T>> {
    const url = `${this.baseUrl}${endpoint}`
    logger.debug(LOG_CATEGORIES.API, `GET ${endpoint}`)

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      })

      return this.handleResponse<T>(response, 'GET', endpoint)
    } catch (error) {
      return this.handleError<T>(error, 'GET', endpoint)
    }
  }

  /**
   * POST request
   */
  async post<T>(endpoint: string, body: any): Promise<ApiResponse<T>> {
    const url = `${this.baseUrl}${endpoint}`
    logger.debug(LOG_CATEGORIES.API, `POST ${endpoint}`, { bodySize: JSON.stringify(body).length })

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      })

      return this.handleResponse<T>(response, 'POST', endpoint)
    } catch (error) {
      return this.handleError<T>(error, 'POST', endpoint)
    }
  }

  /**
   * Download file
   */
  async download(endpoint: string, filename: string): Promise<boolean> {
    const url = `${this.baseUrl}${endpoint}`
    logger.debug(LOG_CATEGORIES.API, `DOWNLOAD ${endpoint}`)

    try {
      const response = await fetch(url)

      if (!response.ok) {
        logger.error(LOG_CATEGORIES.API, `Download failed: ${response.status}`)
        return false
      }

      const blob = await response.blob()
      const link = document.createElement('a')
      const objectUrl = URL.createObjectURL(blob)
      link.href = objectUrl
      link.download = filename
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(objectUrl)

      logger.info(LOG_CATEGORIES.API, `File downloaded: ${filename}`)
      return true
    } catch (error) {
      logger.error(LOG_CATEGORIES.API, `Download error: ${endpoint}`, error)
      return false
    }
  }

  /**
   * Handle API response
   */
  private async handleResponse<T>(
    response: Response,
    method: string,
    endpoint: string
  ): Promise<ApiResponse<T>> {
    const contentType = response.headers.get('content-type')

    // Check if response is JSON
    if (!contentType?.includes('application/json')) {
      const text = await response.text()
      logger.warn(LOG_CATEGORIES.API, `Non-JSON response from ${method} ${endpoint}`, {
        status: response.status,
        contentType,
        preview: text.substring(0, 100),
      })

      return {
        success: false,
        error: `Server error: ${response.status} ${response.statusText}`,
        details: `Expected JSON but got ${contentType || 'unknown content type'}. Backend might not be responding correctly.`,
      }
    }

    try {
      const data = await response.json()

      if (response.ok) {
        logger.debug(LOG_CATEGORIES.API, `✓ ${method} ${endpoint}`, { status: response.status })
        return {
          success: true,
          data: data as T,
        }
      } else {
        logger.warn(LOG_CATEGORIES.API, `✗ ${method} ${endpoint}`, {
          status: response.status,
          error: data.error,
        })
        return {
          success: false,
          error: data.error || `HTTP ${response.status}`,
          hint: data.hint,
          details: data.details,
        }
      }
    } catch (error) {
      logger.error(LOG_CATEGORIES.API, `JSON parse error from ${method} ${endpoint}`, error)
      return {
        success: false,
        error: 'Failed to parse server response',
        details: String(error),
      }
    }
  }

  /**
   * Handle request error
   */
  private handleError<T>(error: any, method: string, endpoint: string): ApiResponse<T> {
    const message = error instanceof Error ? error.message : String(error)

    logger.error(LOG_CATEGORIES.API, `${method} ${endpoint} failed`, {
      error: message,
    })

    // Network error
    if (message.includes('Failed to fetch') || message.includes('NetworkError')) {
      return {
        success: false,
        error: 'Network error - cannot reach backend server',
        hint: `Make sure backend is running: cd server-api && npm run dev`,
        details: `Failed to connect to ${this.baseUrl}${endpoint}`,
      }
    }

    return {
      success: false,
      error: 'Request failed',
      details: message,
    }
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await this.get('/health')
      return response.success
    } catch {
      return false
    }
  }

  /**
   * Get API base URL (for debugging)
   */
  getBaseUrl(): string {
    return this.baseUrl
  }
}

// Singleton instance
export const apiClient = new ApiClient()
