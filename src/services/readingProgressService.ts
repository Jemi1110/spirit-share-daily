// Reading Progress Service - Save and restore reading position
import { getToken } from './api';

export interface ReadingProgress {
  id?: number;
  document_id: string;
  current_chapter: number;
  scroll_position: number;
  total_chapters: number;
  reading_time_minutes: number;
  progress_percentage?: number;
  last_read_at?: string;
  created_at?: string;
  updated_at?: string;
}

class ReadingProgressService {
  private baseUrl: string;

  constructor() {
    this.baseUrl = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';
  }

  // Ties the progress to the account. Without it, Django uses the browser session
  private getAuthHeader(): Record<string, string> {
    const token = getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  // Save reading progress to Django backend
  async saveProgress(progress: any): Promise<void> {
    try {
      
      const csrfToken = await this.getCSRFToken();
      const response = await fetch(`${this.baseUrl}/reading-progress/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRFToken': csrfToken,
          ...this.getAuthHeader(),
        },
        credentials: 'include', // Important for session cookies and CSRF
        body: JSON.stringify(progress),
      });

      if (response.ok) {
      } else {
        const errorText = await response.text();
        console.error(`❌ Failed to save progress to Django (${response.status}):`, errorText);
        
        // Provide specific error information
        if (response.status === 403) {
          console.error('🔐 Authentication/CSRF error - check Django setup');
        } else if (response.status === 404) {
          console.error('🔍 Endpoint not found - check Django URLs');
        }
        
        // Fallback to localStorage
        this.saveToLocalStorage(progress);
      }
    } catch (error) {
      console.error('❌ Error saving progress to Django:', error);
      // Fallback to localStorage
      this.saveToLocalStorage(progress);
    }
  }

  // Load reading progress from Django backend
  async loadProgress(documentId: string, userId: string): Promise<ReadingProgress | null> {
    try {
      
      const csrfToken = await this.getCSRFToken();
      const response = await fetch(`${this.baseUrl}/reading-progress/?document_id=${documentId}`, {
        headers: {
          'X-CSRFToken': csrfToken,
          ...this.getAuthHeader(),
        },
        credentials: 'include', // Important for session cookies
      });

      if (response.ok) {
        const progressData = await response.json();
        if (progressData.length > 0) {
          return progressData[0];
        }
      }
    } catch (error) {
      console.error('❌ Error loading progress from Django:', error);
    }

    // Fallback to localStorage
    return this.loadFromLocalStorage(documentId, userId);
  }

  // Fallback methods for offline support
  private saveToLocalStorage(progress: any): void {
    try {
      const storageKey = `reading_progress_${progress.document_id}_current-user`;
      localStorage.setItem(storageKey, JSON.stringify(progress));
    } catch (error) {
      console.error('Error saving progress to localStorage:', error);
    }
  }

  private loadFromLocalStorage(documentId: string, userId: string): ReadingProgress | null {
    try {
      const storageKey = `reading_progress_${documentId}_current-user`;
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const progress = JSON.parse(saved);
        return progress;
      }
    } catch (error) {
      console.error('Error loading progress from localStorage:', error);
    }
    return null;
  }

  getReadingTime(documentId: string): number {
    const startTimeKey = `reading_start_${documentId}`;
    const startTime = localStorage.getItem(startTimeKey);
    
    if (!startTime) {
      localStorage.setItem(startTimeKey, Date.now().toString());
      return 0;
    }
    
    const elapsed = Date.now() - parseInt(startTime);
    return Math.floor(elapsed / (1000 * 60)); // Convert to minutes
  }

  private async getCSRFToken(): Promise<string> {
    // First try to get CSRF token from cookie
    let token = this.getCSRFTokenFromCookie();
    
    if (!token) {
      // Fallback: fetch CSRF token from Django endpoint
      try {
        const response = await fetch(`${this.baseUrl}/csrf/`, {
          credentials: 'include'
        });
        
        if (response.ok) {
          const data = await response.json();
          token = data.csrfToken;
        }
      } catch (error) {
        console.warn('⚠️ Could not fetch CSRF token from Django:', error);
      }
    }
    
    return token || '';
  }

  private getCSRFTokenFromCookie(): string {
    const name = 'csrftoken';
    let cookieValue = '';
    if (document.cookie && document.cookie !== '') {
      const cookies = document.cookie.split(';');
      for (let i = 0; i < cookies.length; i++) {
        const cookie = cookies[i].trim();
        if (cookie.substring(0, name.length + 1) === (name + '=')) {
          cookieValue = decodeURIComponent(cookie.substring(name.length + 1));
          break;
        }
      }
    }
    return cookieValue;
  }
}

export const readingProgressService = new ReadingProgressService();