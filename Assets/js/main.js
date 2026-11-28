import { CONFIG, DOM, state } from './config.js';
import { setupOtpInputs, requestOtp, verifyOtp, checkExistingSession, logout } from './auth.js';
import { loadProfileData, renderProfileForm, renderQRCodeSection, renderSettingsSection, renderAnalyticsSection } from './profile.js';
import { showAlert } from './utils.js';
import { renderBentoCard} from './board-bento.js';

function showDashboard() {
  DOM.loginScreen.classList.add('hidden');
  DOM.dashboard.classList.remove('hidden');
}

async function initApp() {
  try {
    setupOtpInputs();
    setupEventListeners();
    setupSidebarNavigation();
    renderBentoCard('bento-container');
    
    if (checkExistingSession()) {
      const sessionIsValid = await validateStoredSession();
      if (sessionIsValid) {
        showDashboard();
        await loadProfileData(); // Loads profile view by default
        openUnsubscribeSettingsIfRequested();
      } else {
        logout();
      }
    }
  } catch (error) {
    console.error('Initialization error:', error);
    await showAlert('error', 'Initialization Error', 'Failed to initialize application');
  }
}

async function validateStoredSession() {
  const token = state.currentUser.sessionToken || '';
  if (!token) return false;
  const response = await fetch(CONFIG.googleEditUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'verify_session', token })
  });
  if (!response.ok) throw new Error(`Session check failed (${response.status})`);
  const result = await response.json();
  if (!result.valid || result.email?.toLowerCase() !== state.currentUser.email?.toLowerCase()) return false;
  if (result.expiry) state.currentUser.expiry = Number(result.expiry);
  localStorage.setItem('profileEditorSession', JSON.stringify(state.currentUser));
  return true;
}

function setupEventListeners() {
  // OTP Request
  DOM.requestOtpBtn.addEventListener('click', async () => {
    await requestOtp();
  });

  DOM.verifyOtpBtn.addEventListener('click', async () => {
    if (await verifyOtp()) {
      showDashboard();
      await loadProfileData();
      openUnsubscribeSettingsIfRequested();
    }
  });
  
  // Back to email
  DOM.backToEmailBtn.addEventListener('click', () => {
    // Reset countdown / Send-OTP button first
    clearInterval(window.countdownInterval);
    DOM.requestOtpBtn.disabled = false;
    DOM.requestOtpBtn.classList.remove('opacity-75', 'cursor-not-allowed');
    DOM.requestOtpBtn.innerHTML = `<i class="fas fa-paper-plane"></i> Send OTP`;

    // Reset OTP inputs
    document.querySelectorAll('.otp-inputs input').forEach(i => {
      i.value = '';
      i.disabled = false;
      i.classList.remove('verified', 'verifying', 'shake', 'border-red-500', 'border-green-500', 'cursor-not-allowed');
    });
    DOM.otpEmailDisplay.textContent = '';

    // Instant swap (no 300ms overlap, no h-0 padding gap).
    // Fade the email form back in via double-rAF.
    DOM.otpForm.classList.add('hidden');
    DOM.otpForm.classList.remove('opacity-0');
    DOM.emailForm.classList.remove('hidden', 'h-0', 'overflow-hidden');
    DOM.emailForm.classList.add('opacity-0');

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        DOM.emailForm.classList.remove('opacity-0');
        DOM.loginEmail?.focus();
      });
    });
  });

  // Enter key submits email form
  DOM.loginEmail.addEventListener('keydown', async (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      await requestOtp();
    }
  });
}

function openUnsubscribeSettingsIfRequested() {
  const params = new URLSearchParams(window.location.search);
  if (!params.has('unsubscribe')) return;
  const settingsLink = document.getElementById('sidebarSettingsLink');
  settingsLink?.click();
  window.history.replaceState({}, document.title, window.location.pathname);
}

// Handles switching between Profile, QR Code, Analytics and Settings tabs.
// Also drives the mobile bottom tab bar via data-mobile-nav-target.
function setupSidebarNavigation() {
  const profileLink = document.getElementById('sidebarProfileLink');
  const qrLink = document.getElementById('sidebarQRCodeLink');
  const settingsLink = document.getElementById('sidebarSettingsLink');
  const analyticsLink = document.getElementById('sidebarAnalyticsLink');

  const setActiveLink = (activeLink) => {
    document.querySelectorAll('.sidebar-link').forEach((link) => {
      const isActive = link === activeLink;
      link.classList.toggle('active', isActive);
      link.classList.toggle('text-gray-200', isActive);
      link.classList.toggle('text-gray-400', !isActive);
      if (isActive) {
        link.setAttribute('aria-current', 'page');
        link.blur(); // Fix: Drop focus state on mobile
      } else {
        link.removeAttribute('aria-current');
      }
    });
    document.querySelectorAll('.mobile-bottom-tab').forEach((tab) => {
      const isActive = tab.dataset.mobileNavTarget === activeLink?.id;
      tab.classList.toggle('active', isActive);
      if (isActive) {
        tab.setAttribute('aria-current', 'page');
        tab.blur(); // Fix: Drop focus state on mobile
      } else {
        tab.removeAttribute('aria-current');
      }
    });
  };

  profileLink.addEventListener('click', (e) => {
    e.preventDefault();
    setActiveLink(profileLink);
    renderProfileForm();
  });

  qrLink.addEventListener('click', (e) => {
    e.preventDefault();
    setActiveLink(qrLink);
    renderQRCodeSection();
  });

  settingsLink?.addEventListener('click', (e) => {
    e.preventDefault();
    setActiveLink(settingsLink);
    renderSettingsSection();
  });

  analyticsLink?.addEventListener('click', (e) => {
    e.preventDefault();
    setActiveLink(analyticsLink);
    renderAnalyticsSection();
  });

  document.querySelectorAll('.mobile-bottom-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.getElementById(tab.dataset.mobileNavTarget)?.click();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
  setActiveLink(profileLink);
  setupMobileKeyboardBehavior();
}

function setupMobileKeyboardBehavior() {
  const dashboard = DOM.dashboard;
  if (!dashboard) return;

  const mobileQuery = window.matchMedia('(max-width: 767px)');
  const viewport = window.visualViewport;
  let baselineHeight = viewport?.height || window.innerHeight;
  const isTextInput = (element) => element instanceof HTMLElement &&
    element.matches('input:not([type]), input[type="text"], input[type="url"], input[type="email"], input[type="tel"], input[type="search"], input[type="password"], textarea, [contenteditable="true"]') &&
    !element.disabled && !element.readOnly;

  const updateKeyboardState = () => {
    const height = viewport?.height || window.innerHeight;
    const typing = isTextInput(document.activeElement);
    const wasKeyboardOpen = dashboard.classList.contains('mobile-keyboard-open');
    if (height > baselineHeight || (!typing && !wasKeyboardOpen)) baselineHeight = height;
    const keyboardOpen = mobileQuery.matches && baselineHeight - height > 120 && (typing || wasKeyboardOpen);
    dashboard.classList.toggle('mobile-keyboard-open', keyboardOpen);
  };

  document.addEventListener('focusin', updateKeyboardState);
  document.addEventListener('focusout', () => setTimeout(updateKeyboardState, 80));
  viewport?.addEventListener('resize', updateKeyboardState);
  window.addEventListener('resize', updateKeyboardState);
  mobileQuery.addEventListener?.('change', updateKeyboardState);
  updateKeyboardState();
}

// Global error handling
window.addEventListener('error', (event) => {
  console.error('Global error:', event.error);
  showAlert('error', 'Unexpected Error', 'An unexpected error occurred');
});

// Start app when DOM is ready
if (document.readyState !== 'loading') {
  initApp();
} else {
  document.addEventListener('DOMContentLoaded', initApp);
}