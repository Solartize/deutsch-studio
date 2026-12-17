/**
 * Deutsch Studio - Das Leben A1
 * Module: main.js
 * Khởi tạo ứng dụng (DOMContentLoaded), chuyển tab, điều khiển Modal,
 * phím tắt toàn cục và toast thông báo.
 */

(function () {
  'use strict';

  const App = (window.DeutschApp = window.DeutschApp || {});

  // ==================== TOAST & MODAL UTILITIES ====================
  App.toast = (message, type = 'info') => {
    const container = App.$('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(16px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  };

  App.openModal = (id) => {
    const el = App.$(id);
    if (el) el.classList.remove('hidden');
  };

  App.closeModal = (id) => {
    const el = App.$(id);
    if (el) el.classList.add('hidden');
  };

  App.showStatusMsg = (elId, msg, type) => {
    const el = App.$(elId);
    if (!el) return;
    el.textContent = msg;
    el.className = `status-msg ${type}`;
  };

  // ==================== NAVIGATION & MASTER RENDER ====================
  App.switchTab = (tabName, skipRender = false) => {
    App.ui.activeTab = tabName;
    if (App.stopSpeedTimer) App.stopSpeedTimer();
    if (App.stopPronunciationRecording) App.stopPronunciationRecording();

    document.querySelectorAll('.nav-tab').forEach((btn) => {
      const isActive = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });

    if (skipRender) return;
    if (tabName === 'vocab') App.renderVocabTab();
    else if (tabName === 'review-vocab') App.initActiveReviewMode();
    else if (tabName === 'tables') App.renderTableExercise();
    else if (tabName === 'grammar') App.renderGrammarTab();
    else if (tabName === 'review-grammar') App.renderGrammarReviewTab();
    else if (tabName === 'practice-ai' && App.renderPracticeAiTab) App.renderPracticeAiTab();
  };

  App.renderAll = () => {
    App.updateBadges();
    App.renderVocabTab();
    App.renderReviewVocabStats();
    App.populateVerbSetSelect();
    App.renderGrammarTab();
    if (App.renderAiErrorNotebook) App.renderAiErrorNotebook();
    if (App.ui.activeTab === 'tables') App.renderTableExercise();
    if (App.ui.activeTab === 'review-grammar') App.renderGrammarReviewTab();
    if (App.ui.activeTab === 'practice-ai' && App.renderPracticeAiTab) App.renderPracticeAiTab();
  };

  // ==================== GLOBAL EVENTS ====================
  function bindGlobalEvents() {
    const $ = App.$;

    // Main Navigation Tabs
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => App.switchTab(btn.dataset.tab));
    });

    // Dark / Light Theme Toggle
    $('btnThemeToggle').addEventListener('click', () => {
      App.settings.theme = App.settings.theme === 'dark' ? 'light' : 'dark';
      App.applyTheme();
      App.saveSettings();
    });

    // Modal close buttons & backdrop click
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => App.closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) bd.classList.add('hidden');
      });
    });

    // Global Keyboard Shortcuts (Escape to close modals; Tab 2 shortcuts)
    document.addEventListener('keydown', (e) => {
      const openModalEl = document.querySelector('.modal-backdrop:not(.hidden)');
      if (e.key === 'Escape' && openModalEl) {
        openModalEl.classList.add('hidden');
        return;
      }
      if (openModalEl) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

      if (App.ui.activeTab === 'review-vocab' && App.handleReviewKeydown) {
        App.handleReviewKeydown(e);
      }
    });

    // Background auto-pull & smart merge when returning to the tab (60s cooldown)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && typeof App.autoPullOnVisible === 'function') {
        App.autoPullOnVisible();
      }
    });
  }

  // ==================== BOOTSTRAP ====================
  function init() {
    App.loadState();
    App.applyTheme();
    App.updateHeaderDots();

    bindGlobalEvents();
    App.bindStorageEvents();
    App.bindAiEvents();
    App.bindVocabEvents();
    App.bindReviewEvents();
    App.bindTableEvents();
    App.bindGrammarEvents();
    if (App.bindPracticeAiEvents) App.bindPracticeAiEvents();

    App.renderAll();

    // Non-blocking background auto-pull & smart merge from Cloud Run on startup
    if (typeof App.autoPullOnStartup === 'function') {
      App.autoPullOnStartup();
    }

    // Register PWA Service Worker
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('Service Worker registration skipped:', err);
      });
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
