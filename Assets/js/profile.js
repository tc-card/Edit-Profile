import { CONFIG, DOM, state } from './config.js';
import { showAlert, debounce, styles, initDraggableLinks } from './utils.js';
import { logout } from './auth.js';
import { buildPublicPreviewHtml } from './preview.js';
import { parseStyleParams, serializeStyleParams, TEMPLATE_META } from './renderer.js';
import { renderAnalyticsSection } from './analytics.js';

export { renderAnalyticsSection };

let unsavedChanges = false;
let autoSaveEnabled = false;
let debouncedAutoSave;
let isSaving = false;
let lastSavedAt = null;
let statusRefreshInterval = null;
let qrCodeInstance = null;
let qrBackgroundImageUrl = '';
let uploadedimageUrl = null;
let statusDismissed = false;
let previewHistory = [];
let previewHistoryIndex = -1;
let previewHistoryTimer = null;
let restoringPreviewState = false;
let savedPreviewState = null;

const AUTO_SAVE_STORAGE_KEY = 'profileEditorAutoSaveEnabled';
const APP_THEME_STORAGE_KEY = 'profileEditorAppTheme';
const devGithubPreviewCache = new Map();

// ═══════════════════════════════════════════════════════════════
// STYLE STORAGE MODEL
// ─────────────────────────────────────────────────────────────
// The style column stores either a gradient or url('...')/theme.
// ═══════════════════════════════════════════════════════════════

export async function loadProfileData() {
  if (!state.profileData) return;

  applyAppTheme(localStorage.getItem(APP_THEME_STORAGE_KEY) || 'dark');
  DOM.loginScreen.classList.add('hidden');
  DOM.dashboard.classList.remove('hidden');

  updateSidebar();
  updatePublicProfileLink();

  renderProfileForm();
}

function updateSidebar() {
  const { profileData } = state;

  const sidebarProfilePic = document.getElementById('sidebarProfilePic');
  const sidebarUserName = document.getElementById('sidebarUserName');

  if (profileData.profilePic) {
    sidebarProfilePic.src = profileData.profilePic;
    sidebarProfilePic.onerror = () => {
      sidebarProfilePic.src = 'https://tccards.tn/Assets/150.png';
    };
  }

  sidebarUserName.textContent = profileData.name || 'User';
  const analyticsLink = document.getElementById('sidebarAnalyticsLink');
  const mobileAnalyticsLink = document.querySelector('[data-mobile-nav-target="sidebarAnalyticsLink"]');
  if (analyticsLink) {
    const isStandard = String(profileData.plan || '').trim().toLowerCase() === 'standard';
    const badge = analyticsLink.querySelector('[data-analytics-badge]');
    const tooltip = analyticsLink.querySelector('[data-analytics-tooltip]');
    const icon = analyticsLink.querySelector('.analytics-nav-icon');
    analyticsLink.classList.toggle('analytics-available', isStandard);
    analyticsLink.classList.toggle('analytics-unavailable', !isStandard);
    analyticsLink.setAttribute('aria-label', isStandard ? 'Analytics' : 'Analytics, Standard plan feature');
    if (badge) {
      badge.hidden = isStandard;
      badge.classList.toggle('hidden', isStandard);
      badge.setAttribute('aria-hidden', String(isStandard));
    }
    if (tooltip) {
      tooltip.hidden = isStandard;
      tooltip.classList.toggle('hidden', isStandard);
      tooltip.setAttribute('aria-hidden', String(isStandard));
    }
    if (tooltip) tooltip.textContent = 'Upgrade to Standard to access analytics';
    icon?.classList.remove('text-blue-400');
    icon?.classList.toggle('text-gray-500', !isStandard);
    mobileAnalyticsLink?.classList.toggle('analytics-available', isStandard);
    mobileAnalyticsLink?.classList.toggle('analytics-unavailable', !isStandard);
    mobileAnalyticsLink?.setAttribute('aria-label', isStandard ? 'Analytics' : 'Analytics, Standard plan feature');
  }
  const logoutBtnSidebar = document.getElementById('logoutBtnSidebar');
  if (logoutBtnSidebar) {
    logoutBtnSidebar.onclick = logout;
  }
}

export function updatePublicProfileLink() {
  if (!DOM.publicProfileLink) return;

  const publicProfileUrl = getPublicProfileUrl();
  if (publicProfileUrl) {
    DOM.publicProfileLink.href = publicProfileUrl;
    DOM.publicProfileLink.classList.remove('opacity-50', 'pointer-events-none');
    DOM.publicProfileLink.setAttribute('aria-disabled', 'false');
    return;
  }

  DOM.publicProfileLink.href = '#';
  DOM.publicProfileLink.classList.add('opacity-50', 'pointer-events-none');
  DOM.publicProfileLink.setAttribute('aria-disabled', 'true');
}

function getPublicProfileUrl() {
  const profileLink = state.profileData?.link?.trim();
  if (!profileLink) return '';
  const normalizedLink = profileLink.startsWith('@') ? profileLink.slice(1) : profileLink;
  return `https://${getPublicProfileHost()}/@${normalizedLink}`;
}

function getPublicProfileHost() {
  return state.profileData?.plan === 'standard' ? 'my.tccards.tn' : 'card.tccards.tn';
}

export function renderProfileForm() {
  const { profileData } = state;
  const lastEdit = profileData.timestamp ? new Date(profileData.timestamp) : null;
  const lastEditMessage = lastEdit ?
    `Last edited: ${lastEdit.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` :
    'No edits yet';
  const editorGreeting = renderEditorGreeting(profileData, lastEditMessage);

  // Read auto-save preference up front so the greeting button renders in the
  // correct state (no gray→blue flash on load).
  const autoSaveOn = localStorage.getItem(AUTO_SAVE_STORAGE_KEY) === 'true';
  const autoSaveButtonClasses = autoSaveOn
    ? 'bg-blue-600 hover:bg-blue-700'
    : 'bg-gray-700 hover:bg-gray-600';
  const autoSaveButtonLabel = autoSaveOn ? 'Auto-save: On' : 'Auto-save: Off';

  DOM.profileEditor.innerHTML = `
    <style>
      #profileEditor { background: transparent !important; padding: 0 !important; border: none !important; box-shadow: none !important; }
      .handle { touch-action: none; }
    </style>

    <form id="profileForm" class="dashboard-view-shell flex flex-col space-y-4 md:space-y-6" novalidate>
      <div class="editor-greeting flex flex-wrap items-center justify-between gap-4">
        <div class="min-w-0 flex-1">
          <p class="text-xs uppercase tracking-wider text-blue-100/80 mb-1">Welcome back</p>
          <h1 class="text-2xl md:text-3xl font-bold text-white leading-tight">${editorGreeting.name}</h1>
          <p class="profile-editor-message text-sm md:text-base text-blue-50/90 mt-2 max-w-2xl"><span class="hidden sm:inline">${editorGreeting.message}</span><span class="sm:hidden">Update your card and style.</span></p>
          <p class="profile-last-edit text-[11px] text-blue-100/70 mt-3">${lastEditMessage}</p>
        </div>
        <button type="button" id="autoSaveToggle" class="editor-greeting-action text-xs md:text-sm px-3 py-1.5 md:px-4 md:py-2 rounded-lg transition-all flex items-center gap-2 ${autoSaveButtonClasses}">
          <i class="fas fa-clock"></i>
          <span>${autoSaveButtonLabel}</span>
        </button>
      </div>

      <div class="profile-action-bar z-30 flex items-center justify-between gap-3 p-2 -mx-1">
        <div id="saveStatus" aria-live="polite" class="save-status-toast flex-1 min-w-0 inline-flex items-center text-sm text-gray-300"></div>
        <div class="flex items-center gap-2">
          <button type="button" id="cancelChangesBtn" class="hidden inline-flex items-center justify-center w-10 h-10 text-gray-300 hover:text-white hover:bg-gray-700 rounded-lg transition-colors" aria-label="Cancel unsaved changes" title="Cancel unsaved changes">
            <i class="fas fa-rotate-left" aria-hidden="true"></i>
          </button>
          <button id="saveProfileBtn" type="submit" class="inline-flex items-center justify-center w-10 h-10 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md" aria-label="Save changes" title="Save changes">
            <i id="saveBtnIcon" class="fas fa-check" aria-hidden="true"></i>\
            <span id="saveSpinner" class="hidden"><i class="fas fa-spinner fa-spin"></i></span>
          </button>
        </div>
      </div>

      <div class="profile-editor-grid grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        <div class="editor-section-card bg-gray-800/50 backdrop-blur-sm rounded-xl p-4 md:p-6 shadow-lg border border-gray-700/50">
          ${renderPersonalInfoSection(profileData)}
        </div>

        <div class="editor-section-card bg-gray-800/50 backdrop-blur-sm rounded-xl p-4 md:p-6 shadow-lg border border-gray-700/50">
          ${renderSocialLinksSection(profileData)}
        </div>

        <div class="editor-section-card bg-gray-800/50 backdrop-blur-sm rounded-xl p-4 md:p-6 shadow-lg border border-gray-700/50">
          ${renderStyleControlsSection(profileData)}
        </div>

        <div class="editor-section-card preview-editor-card bg-gray-800/50 backdrop-blur-sm rounded-xl p-4 md:p-6 shadow-lg border border-gray-700/50">
          <div class="flex items-center justify-between gap-3 mb-3 md:mb-4">
            <h2 class="text-lg md:text-xl font-semibold text-gray-100">Live Preview</h2>
            <div class="flex items-center gap-1" role="group" aria-label="Preview history">
              <button type="button" id="undoPreviewBtn" class="preview-history-btn" aria-label="Undo preview change" title="Undo" disabled>
                <i class="fas fa-rotate-left" aria-hidden="true"></i>
              </button>
              <button type="button" id="redoPreviewBtn" class="preview-history-btn" aria-label="Redo preview change" title="Redo" disabled>
                <i class="fas fa-rotate-right" aria-hidden="true"></i>
              </button>
            </div>
          </div>
          <div id="livePreviewContainer" class="w-full h-[min(730px,80vh)] min-h-0 max-h-none rounded-xl overflow-y-auto overflow-x-hidden overscroll-contain shadow-lg bg-gray-800 pointer-events-auto border border-gray-600/50"></div>
          <p class="profile-preview-caption text-xs text-center text-gray-500 mt-2 italic">Preview of your public card</p><hr>
        </div>
      </div>
    </form>
  `;

  try {
    initializeForm();
  } catch (error) {
    console.error("Form initialization error (preview will still work):", error);
  }

  updateLivePreview();
}

function renderEditorGreeting(profileData, lastEditMessage) {
  const rawName = (profileData.name || '').trim();
  const firstName = rawName ? rawName.split(/\s+/)[0] : 'there';
  const socialLinks = profileData.socialLinks || [];
  const remainingLinks = Math.max(0, CONFIG.maxSocialLinks - socialLinks.length);
  const prompts = [
    'Got something new to add? Your card is ready for its next little upgrade.',
    remainingLinks > 0
      ? `You still have room for ${remainingLinks} more ${remainingLinks === 1 ? 'link' : 'links'} to share.`
      : 'Your links are packed in. Give them a quick check and keep the good stuff visible.',
    !profileData.phone
      ? 'People cannot reach you by phone yet. Add a number if you want your card to do more talking.'
      : 'Your contact details are in place. Now make the card feel unmistakably yours.',
    !profileData.profilePic
      ? 'A profile photo would make this card feel much more like you.'
      : 'Your profile photo is doing the introductions. Try a fresh color mood if you feel like it.',
    !profileData.tagline
      ? 'Give visitors one sharp line about you. A good tagline does a lot of work.'
      : 'Want to spice up the colors? Your style controls are waiting right below.',
    !profileData.link
      ? 'Your public handle is still open. Set it in Settings when you are ready to share your card.'
      : 'Your public profile is ready to share whenever you are.',
    'Small edits add up: one better link, one clearer line, one color that feels right.'
  ];

  return {
    name: escapeHtml(firstName),
    message: escapeHtml(prompts[Math.floor(Math.random() * prompts.length)]),
    lastEditMessage: escapeHtml(lastEditMessage)
  };
}

function renderPersonalInfoSection(profileData) {
  const taglineLength = profileData.tagline?.length || 0;
  const addressLength = profileData.address?.length || 0;

  return `
    <h2 class="text-lg md:text-xl font-semibold text-gray-100 mb-3 md:mb-4">Personal Information</h2>
    <div class="space-y-3 md:space-y-4">
      <div>
        <label for="nameInput" class="block text-xs md:text-sm text-gray-300 mb-1">Name *</label>
        <input id="nameInput" type="text" name="name" value="${escapeHtml(profileData.name) || ''}" maxlength="120" required class="w-full px-3 py-2 bg-gray-700 rounded border border-gray-600 focus:border-blue-500 focus:outline-none transition-colors">
      </div>
      <div>
        <label for="taglineInput" class="block text-xs md:text-sm text-gray-300 mb-1">Tagline</label>
        <textarea id="taglineInput" type="text" name="tagline" maxlength="120" class="w-full px-3 py-2 bg-gray-700 rounded border border-gray-600 focus:border-blue-500 focus:outline-none transition-colors">${escapeHtml(profileData.tagline) || ''}</textarea>
        <p class="text-xs text-gray-400 mt-1 text-right"><span id="taglineCounter">${120 - taglineLength}</span>/120 characters left</p>
      </div>
      <div>
        <label for="phoneInput" class="block text-xs md:text-sm text-gray-300 mb-1">Phone</label>
        <input id="phoneInput" type="tel" name="phone" value="${escapeHtml(profileData.phone) || ''}" maxlength="80" class="w-full px-3 py-2 bg-gray-700 rounded border border-gray-600 focus:border-blue-500 focus:outline-none transition-colors">
        <p class="text-xs text-gray-400 mt-1">Format: +123 456 7890</p>
      </div>
      <div>
        <label for="addressInput" class="block text-xs md:text-sm text-gray-300 mb-1">Address</label>
        <textarea id="addressInput" name="address" rows="2" maxlength="50" class="w-full px-3 py-2 bg-gray-700 rounded border border-gray-600 focus:border-blue-500 focus:outline-none transition-colors resize-none">${escapeHtml(profileData.address) || ''}</textarea>
        <p class="text-xs text-gray-400 mt-1 text-right"><span id="addressCounter">${50 - addressLength}</span>/50 characters left</p>
      </div>
    </div>
  `;
}

function renderStyleControlsSection(profileData) {
  const styleConfig = parseStyleValue(profileData.style);
  const gradientEnabled = styleConfig.type !== 'image';
  const color1 = styleConfig.color1 || '#7c3aed';
  const color2 = styleConfig.color2 || '#1d4ed8';
  const color3 = styleConfig.color3 || '#0f172a';
  const direction = styleConfig.direction || '135deg';
  const selectedTemplate = styleConfig.template || 'classic';

  // Theme comes from the url('...')/theme style string.
  let currentTheme = 'dark';
  if (styleConfig.type === 'image' && styleConfig.theme) {
    currentTheme = styleConfig.theme;
  } else if (typeof profileData.style === 'string' && /\/light\s*$/i.test(profileData.style)) {
    currentTheme = 'light';
  }

  const bgImageUrl = styleConfig.imageUrl || '';

  return `
    <h2 class="style-section-title text-lg md:text-xl font-semibold text-gray-100 mb-3 md:mb-4">Profile Style</h2>

    <section class="style-settings-surface style-layout-surface" aria-label="Layout and theme">
      <h3 class="style-surface-heading">Layout &amp; theme</h3>
      <div class="mb-5">
        <label class="block text-xs md:text-sm text-gray-300 mb-2">Card Layout</label>
        <input type="hidden" id="templateSelect" value="${escapeHtml(selectedTemplate)}">
        <div class="grid grid-cols-4 gap-2" id="templateGrid">
          ${TEMPLATE_META.map(t => `
            <button type="button" data-template="${t.id}"
              class="template-tile flex flex-col items-center justify-center gap-1 p-2 rounded-lg border transition-all ${selectedTemplate === t.id ? 'border-blue-500 bg-blue-500/10' : 'border-gray-600 bg-gray-700 hover:border-blue-400'}">
              <span class="template-tile-glyph text-lg text-gray-200"><i class="${escapeHtml(t.glyph)}" aria-hidden="true"></i></span>
              <span class="template-tile-label text-[10px] text-gray-300">${t.label}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="card-theme-control flex items-center justify-between gap-3 mb-4">
        <label for="cardTheme" class="text-xs md:text-sm text-gray-300">Card theme</label>
        <select id="cardTheme" class="px-3 py-1.5 bg-gray-700 rounded border border-gray-600 focus:border-blue-500 focus:outline-none transition-colors text-sm">
          <option value="dark" ${currentTheme === 'dark' ? 'selected' : ''}>Dark Glass</option>
          <option value="light" ${currentTheme === 'light' ? 'selected' : ''}>Light Glass</option>
        </select>
      </div>

      <div class="style-control-group accent-color-control mb-0">
        <label for="accentColor" class="block text-xs md:text-sm text-gray-300 mb-1">Accent Color</label>
        <div class="flex items-center gap-2">
          <input id="accentColor" type="color"
                 value="${escapeHtml(styleConfig.accent || '#3b82f6')}" ${styleConfig.accent ? '' : 'data-unset="1"'}
                 class="h-10 w-16 rounded bg-gray-700 border border-gray-600">
          <button type="button" id="resetAccentBtn" aria-label="Use theme default" title="Use theme default"
                  class="style-default-button text-xs text-gray-400 hover:text-white underline"><span class="hidden sm:inline">Use theme default</span><span class="sm:hidden">Default</span></button>
        </div>
      </div>
    </section>

    <section class="style-settings-surface style-glass-surface" aria-label="Glass and blur">
      <h3 class="style-surface-heading">Glass &amp; blur</h3>
      <div class="style-control-group blur-control mb-0">
        <div class="space-y-3">
          ${renderStyleSlider('cardBlur', 'Card blur', 0, 40, styleConfig.cardBlur, 'px', 20)}
          ${renderStyleSlider('cardOpacity', 'Card opacity', 10, 100, styleConfig.cardOpacity, '%', 85)}
          <div id="bgBlurRow" class="${gradientEnabled ? 'hidden' : ''}">
            ${renderStyleSlider('bgBlur', 'Background blur', 0, 20, styleConfig.bgBlur, 'px', 0)}
          </div>
        </div>
        <p class="style-control-hint text-xs text-gray-400 mt-2"><span class="hidden sm:inline">Auto uses the layout's default look. Card blur 0 makes the card fully sharp.</span><span class="sm:hidden">Auto uses layout defaults. Blur 0 is sharp.</span></p>
      </div>
    </section>

    <section class="style-settings-surface style-media-surface" aria-label="Media and background">
      <h3 class="style-surface-heading">Media &amp; background</h3>
    <div class="style-control-grid grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
      <div>
        <label for="backgroundType" class="block text-xs md:text-sm text-gray-300 mb-1">Background Type</label>
        <select id="backgroundType" class="w-full px-3 py-2 bg-gray-700 rounded border border-gray-600 focus:border-blue-500 focus:outline-none transition-colors">
          <option value="gradient" ${gradientEnabled ? 'selected' : ''}>Gradient</option>
          <option value="image" ${!gradientEnabled ? 'selected' : ''}>Image URL</option>
        </select>
      </div>
      <div id="gradientDirectionGroup" class="${gradientEnabled ? '' : 'hidden'}">
        <label for="gradientDirection" class="block text-xs md:text-sm text-gray-300 mb-1">Gradient Direction</label>
        <select id="gradientDirection" class="w-full px-3 py-2 bg-gray-700 rounded border border-gray-600 focus:border-blue-500 focus:outline-none transition-colors">
          ${renderGradientDirectionOptions(direction)}
        </select>
      </div>
    </div>

    <div id="gradientInputsGroup" class="gradient-inputs-group grid grid-cols-1 md:grid-cols-3 gap-3 mb-4 ${gradientEnabled ? '' : 'hidden'}">
      <div>
        <label for="gradientColor1" class="block text-xs md:text-sm text-gray-300 mb-1">Color 1</label>
        <input id="gradientColor1" type="color" value="${escapeHtml(color1)}" class="h-11 w-full bg-gray-700 rounded border border-gray-600 focus:border-purple-500 focus:outline-none transition-colors">
      </div>
      <div>
        <label for="gradientColor2" class="block text-xs md:text-sm text-gray-300 mb-1">Color 2</label>
        <input id="gradientColor2" type="color" value="${escapeHtml(color2)}" class="h-11 w-full bg-gray-700 rounded border border-gray-600 focus:border-purple-500 focus:outline-none transition-colors">
      </div>
      <div>
        <label for="gradientColor3" class="block text-xs md:text-sm text-gray-300 mb-1">Color 3</label>
        <input id="gradientColor3" type="color" value="${escapeHtml(color3)}" class="h-11 w-full bg-gray-700 rounded border border-gray-600 focus:border-purple-500 focus:outline-none transition-colors">
      </div>
    </div>

    <div id="presetGradientsContainer" class="mb-4 ${gradientEnabled ? '' : 'hidden'}">
      <p class="style-control-heading text-xs uppercase tracking-wide text-gray-400 mb-2"><span class="hidden sm:inline">One-Click Presets</span><span class="sm:hidden">Presets</span></p>
      <div class="flex flex-wrap gap-3">
        <button type="button" data-gradient="ocean" class="w-8 h-8 rounded-full border-2 border-transparent hover:border-purple-400 transition-all" style="background: linear-gradient(135deg, #2b6777, #c8d8e4);" title="Ocean"></button>
        <button type="button" data-gradient="sunset" class="w-8 h-8 rounded-full border-2 border-transparent hover:border-purple-400 transition-all" style="background: linear-gradient(135deg, #ff512f, #f09819);" title="Sunset"></button>
        <button type="button" data-gradient="midnight" class="w-8 h-8 rounded-full border-2 border-transparent hover:border-purple-400 transition-all" style="background: linear-gradient(135deg, #000428, #004e92);" title="Midnight"></button>
        <button type="button" data-gradient="neon" class="w-8 h-8 rounded-full border-2 border-transparent hover:border-purple-400 transition-all" style="background: linear-gradient(135deg, #00c6ff, #0072ff);" title="Neon"></button>
        <button type="button" data-gradient="purple" class="w-8 h-8 rounded-full border-2 border-transparent hover:border-purple-400 transition-all" style="background: linear-gradient(135deg, #7c3aed, #1d4ed8);" title="Purple"></button>
      </div>
    </div>

    <div id="imageInputsGroup" class="image-inputs-group mb-4 ${gradientEnabled ? 'hidden' : ''}">
      <div class="background-image-preview-row">
        <div class="background-image-thumbnail" aria-hidden="true">
          <img id="backgroundImagePreview" alt="" class="hidden">
          <i id="backgroundImagePlaceholder" class="fas fa-image"></i>
        </div>
        <div class="background-image-preview-actions">
          <span id="bgImageStatus" class="text-xs text-gray-400">${bgImageUrl ? 'Background image set' : 'No background image'}</span>
          <div class="flex items-center gap-2">
            <button type="button" id="editBackgroundUrlBtn" class="background-url-edit-button">
              <i class="fas fa-link" aria-hidden="true"></i><span>Edit URL</span>
            </button>
            <input type="file" id="bgImageInput" accept="image/*" class="hidden">
            <button type="button" id="uploadBgBtn" aria-label="Upload or replace background image" title="Upload or replace image" class="background-upload-button px-3 py-2 bg-gray-700 rounded border border-gray-600 hover:border-blue-500 text-sm transition-colors">
              <i class="fas fa-upload" aria-hidden="true"></i><span id="uploadBgLabel" class="upload-button-label">${bgImageUrl ? ' Replace' : ' Upload'}</span>
            </button>
          </div>
        </div>
      </div>
      <p class="background-image-hint text-xs text-gray-400 mt-2">Use a hosted image URL or upload an image.</p>
      <dialog id="backgroundUrlDialog" class="background-url-dialog" aria-labelledby="backgroundUrlDialogTitle">
        <div class="background-url-dialog-content">
          <div class="flex items-start justify-between gap-4">
            <div>
              <h3 id="backgroundUrlDialogTitle" class="text-base font-semibold">Background image</h3>
              <p class="mt-1 text-xs text-gray-400">Paste a hosted image URL.</p>
            </div>
            <button type="button" id="backgroundUrlDoneBtn" class="background-url-done" aria-label="Done editing background URL">Done</button>
          </div>
          <label for="backgroundImageUrl" class="mt-4 block text-sm">Image URL</label>
          <input id="backgroundImageUrl" type="url" value="${escapeHtml(bgImageUrl)}" placeholder="https://example.com/background.jpg" class="mt-1 w-full px-3 py-2 bg-gray-700 rounded border border-gray-600 focus:border-blue-500 focus:outline-none transition-colors">
        </div>
      </dialog>
    </div>

    <div class="profile-image-group mt-5 pt-4 border-t border-gray-700/70">
      <h3 class="profile-image-heading text-lg md:text-xl font-semibold text-gray-100 mb-3 md:mb-4">Profile Image</h3>
      <div class="flex flex-wrap items-center gap-2">
        <input type="file" id="profilePicInput" accept="image/*" class="hidden">
        <button type="button" id="uploadImageBtn" class="px-3 py-1.5 md:px-4 md:py-2 bg-gray-700 rounded border border-gray-600 hover:border-blue-500 text-sm transition-colors">
          <i class="fas fa-upload mr-2" aria-hidden="true"></i> Upload
        </button>
        <input type="hidden" id="profilePicUrl" value="${escapeHtml(profileData.profilePic)}">
        <span id="profilePicStatus" class="profile-image-status text-xs text-gray-400 truncate max-w-[150px]">${profileData.profilePic ? 'Image set' : 'No image selected'}</span>
      </div>
      <p class="profile-image-hint text-[10px] text-gray-400 mt-1">Max 2MB · JPG, PNG, GIF, WEBP</p>
    </div>
    </section>
  `;
}

function renderStyleSlider(id, label, min, max, value, unit, fallback) {
  const unset = value === null || value === undefined;
  return `<div class="style-slider-row flex items-center gap-3">
    <label for="${id}" class="style-slider-label w-32 shrink-0 text-xs text-gray-300">${label}</label>
    <input id="${id}" type="range" min="${min}" max="${max}" step="1" value="${unset ? fallback : value}" data-unit="${unit}" data-fallback="${fallback}" ${unset ? 'data-unset="1"' : ''} class="style-slider-input flex-1 min-w-0">
    <output id="${id}Out" class="style-slider-output w-12 text-right text-xs text-gray-400">${unset ? 'Auto' : value + unit}</output>
    <button type="button" data-auto="${id}" class="style-slider-auto text-xs text-gray-400 hover:text-white underline">Auto</button>
  </div>`;
}

function readStyleSlider(id) {
  const el = document.getElementById(id);
  if (!el || el.dataset.unset === '1') return null;
  const n = parseInt(el.value, 10);
  return Number.isFinite(n) ? n : null;
}

function renderSocialLinksSection(profileData) {
  const socialLinks = profileData.socialLinks || [];
  const remainingLinks = CONFIG.maxSocialLinks - socialLinks.length;

  return `
    <div class="space-y-3 md:space-y-4">
      <div class="flex justify-between items-center">
        <h2 class="text-lg md:text-xl font-semibold text-gray-100">Social Links</h2>
        <button type="button" id="addSocialLink" class="text-xs md:text-sm text-blue-600 hover:text-blue-700 transition-colors flex items-center gap-1"><i class="fas fa-plus"></i> Add</button>
      </div>
      <div id="socialLinksContainer" class="space-y-2 md:space-y-3 w-full">
        ${socialLinks.map((link, index) => `
          <div class="social-link-item flex flex-row w-full items-center justify-between gap-1.5 md:gap-2 p-1.5 md:p-2 bg-gray-700/50 md:bg-gray-700 rounded-lg md:rounded-xl border border-gray-600/30 md:border-transparent" data-index="${index}">
            <button type="button" class="handle text-gray-400 hover:text-gray-300 cursor-grab active:cursor-grabbing p-1 transition-colors w-6 md:w-8 text-center" title="Drag to reorder">
              <i class="fas fa-grip-vertical"></i>
            </button>
            <input type="url" name="socialLinks" value="${escapeHtml(link)}" class="flex-1 min-w-0 bg-transparent border-0 border-b-2 border-transparent focus:border-purple-500 px-1 py-1 text-sm md:text-base text-white placeholder-gray-500 transition-colors outline-none truncate" placeholder="https://example.com">
            <button type="button" class="remove-social-link text-red-400 hover:text-red-300 p-1 transition-colors w-6 md:w-8 text-center">
              <i class="fas fa-times"></i>
            </button>
          </div>
        `).join('')}
      </div>
      <p class="text-xs ${remainingLinks < 3 ? 'text-yellow-400' : 'text-gray-400'} mt-1">${remainingLinks} links remaining</p>
    </div>
  `;
}

let _previewRafId = null;

function updateLivePreview() {
  // rAF-batched so fast typing doesn't rebuild the preview 60×/s.
  if (_previewRafId) return;
  _previewRafId = requestAnimationFrame(() => {
    _previewRafId = null;
    const container = document.getElementById('livePreviewContainer');
    if (!container) return;

    const name = document.getElementById('nameInput')?.value || '';
    const tagline = document.getElementById('taglineInput')?.value || '';
    const profilePic = document.getElementById('profilePicUrl')?.value || '';

    const socialLinks = Array.from(document.querySelectorAll('input[name="socialLinks"]'))
      .map(input => input.value.trim())
      .filter(Boolean);

    let styleData;
    try {
      styleData = readStyleFromForm();
    } catch (_) {
      // If the URL is invalid mid-typing, don't blow up the preview.
      styleData = { css: '', theme: 'dark', template: 'classic', accent: '', cardBlur: null, bgBlur: null, cardOpacity: null };
    }

    const { css, theme, template, accent, cardBlur, bgBlur, cardOpacity } = styleData;
    const devSettingsKey = `profileEditorDevMode:${state.profileData?.id || state.currentUser?.email || 'local'}`;
    let devMode = {};
    try { devMode = JSON.parse(localStorage.getItem(devSettingsKey) || state.profileData?.devMode || state.profileData?.DevMode || '{}') || {}; } catch {}
    const githubPreview = devGithubPreviewCache.get(String(devMode.githubUsername || '').toLowerCase());

    container.innerHTML = buildPublicPreviewHtml({
      name, tagline, profilePic, socialLinks,
      devMode,
      githubContributions: githubPreview?.days || [],
      background: css,
      cardTheme: theme,
      template,
      accent,
      cardBlur,
      bgBlur,
      cardOpacity,
    });
  });
}

// ═══════════════════════════════════════════════════════════════
// FORM → STYLE READERS
// ═══════════════════════════════════════════════════════════════

/**
 * Reads the form and returns { style, theme, template, accent }.
*/
function readStyleFromForm() {
  const typeInput = document.getElementById('backgroundType');
  const cardThemeSelect = document.getElementById('cardTheme');
  const templateSelect = document.getElementById('templateSelect');
  const accentInput = document.getElementById('accentColor');

  const template = templateSelect?.value || 'classic';
  // Only store an accent the user actually picked, so light/dark keep their own default.
  const accent = accentInput && accentInput.dataset.unset !== '1' ? accentInput.value : '';
  const cardBlur = readStyleSlider('cardBlur');
  const cardOpacity = readStyleSlider('cardOpacity');

  if (!typeInput) {
    return { style: '', css: '', theme: 'dark', template, accent, cardBlur, bgBlur: null, cardOpacity };
  }

  const theme = cardThemeSelect?.value === 'light' ? 'light' : 'dark';
  let base, css;

  if (typeInput.value === 'image') {
    const manualUrlInput = document.getElementById('backgroundImageUrl');
    const url = (manualUrlInput?.value || '').trim();

    if (!url) {
      base = 'linear-gradient(135deg, rgb(45, 55, 72), rgb(17, 24, 39))';
      css = base;
    } else {
      let parsedUrl;
      try { parsedUrl = new URL(url); } catch (_) { throw new Error('Enter a valid background image URL'); }
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error('Background image URL must use HTTP or HTTPS');
      if (/\s/.test(url) || parsedUrl.username || parsedUrl.password) throw new Error('Background image URL must not contain spaces or login credentials');
      const escaped = url.replace(/'/g, "\\'").replace(/\|/g, '%7C'); // '|' is the style-param separator
      base = `url('${escaped}')/${theme}`;
      css = `url('${escaped}')`;
    }
  } else {
    const directionInput = document.getElementById('gradientDirection');
    const color1Input = document.getElementById('gradientColor1');
    const color2Input = document.getElementById('gradientColor2');
    const color3Input = document.getElementById('gradientColor3');
    const direction = directionInput?.value || '135deg';
    const color1 = color1Input?.value || '#7c3aed';
    const color2 = color2Input?.value || '#1d4ed8';
    const color3 = color3Input?.value || '#0f172a';
    css = `linear-gradient(${direction}, ${color1}, ${color2}, ${color3})`;
    base = theme === 'light' ? `${css}/light` : css;
  }

  // Background blur only means something over an image.
  const bgBlur = typeInput.value === 'image' ? readStyleSlider('bgBlur') : null;
  const style = serializeStyleParams({ base, template, accent, cardBlur, bgBlur, cardOpacity });

  return { style, css, theme, template, accent, cardBlur, bgBlur, cardOpacity };
}

function parseStyleValue(styleValue) {
  const { base, template, accent, cardBlur, bgBlur, cardOpacity } = parseStyleParams(styleValue);
  let parsed = { type: 'gradient' };

  if (base) {
    if (/^url\(/i.test(base)) {
      const match = base.match(/url\(["']?(.*?)["']?\)/i);
      const themeMatch = base.match(/\/(dark|light)\s*$/i);
      parsed = {
        type: 'image',
        imageUrl: match?.[1] || '',
        theme: themeMatch && /^light$/i.test(themeMatch[1]) ? 'light' : 'dark',
      };
    } else {
      const gradientMatch = base.match(/linear-gradient\(([\s\S]*)\)/i);
      if (gradientMatch) {
        const parts = splitCssArguments_(gradientMatch[1]);
        if (parts.length >= 3) {
          const colors = parts.slice(1).map(color => normalizeColorInput_(color));
          parsed = {
            type: 'gradient',
            direction: parts[0].trim(),
            color1: colors[0],
            color2: colors[1] || colors[0],
            color3: colors[2] || colors[colors.length - 1],
          };
        }
      } else if (styles[base]?.background) {
        const fallback = parseStyleValue(styles[base].background.replace(/^background:/i, '').trim());
        parsed = { ...fallback };
      }
    }
  }

  return { ...parsed, template, accent, cardBlur, bgBlur, cardOpacity };
}

function renderGradientDirectionOptions(selectedDirection) {
  const directions = ['45deg', '90deg', '135deg', '145deg', '180deg', '225deg'];
  if (selectedDirection && !directions.includes(selectedDirection) && /^(?:\d{1,3}deg|to (?:left|right|top|bottom)(?: (?:left|right|top|bottom))?)$/i.test(selectedDirection)) {
    directions.push(selectedDirection);
  }
  return directions.map((direction) => `<option value="${direction}" ${direction === selectedDirection ? 'selected' : ''}>${direction}</option>`).join('');
}

function splitCssArguments_(value) {
  const result = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === '(') depth++;
    else if (value[i] === ')') depth = Math.max(0, depth - 1);
    else if (value[i] === ',' && depth === 0) {
      result.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  result.push(value.slice(start).trim());
  return result;
}

function normalizeColorInput_(value) {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return '#000000';
  context.fillStyle = '#000000';
  context.fillStyle = value.trim();
  const color = context.fillStyle;
  if (/^#[\da-f]{6}$/i.test(color)) return color;
  if (/^#[\da-f]{3}$/i.test(color)) return '#' + color.slice(1).split('').map(char => char + char).join('');
  const rgb = color.match(/^rgba?\((\d+)\D+(\d+)\D+(\d+)/i);
  if (rgb) return '#' + rgb.slice(1, 4).map(channel => Number(channel).toString(16).padStart(2, '0')).join('');
  return '#000000';
}

// ═══════════════════════════════════════════════════════════════
// QR CODE SECTION
// ═══════════════════════════════════════════════════════════════

export function renderSettingsSection() {
  const publicProfileUrl = getPublicProfileUrl();
  const sessionExpiry = state.currentUser?.expiry
    ? new Date(Number(state.currentUser.expiry)).toLocaleString()
    : 'Unknown';
  const autoSaveEnabled = localStorage.getItem(AUTO_SAVE_STORAGE_KEY) === 'true';
  const appTheme = localStorage.getItem(APP_THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark';
  const devSettingsKey = `profileEditorDevMode:${state.profileData?.id || state.currentUser?.email || 'local'}`;
  let devSettings = {};
  try { devSettings = JSON.parse(state.profileData?.devMode || state.profileData?.DevMode || localStorage.getItem(devSettingsKey) || '{}') || {}; } catch {}
  const compactCalendarSettings = Number(devSettings.calendarTemplate) === 2;
  const githubFromLinks = (state.profileData?.socialLinks || []).map(value => {
    try {
      const url = new URL(value.startsWith('http') ? value : `https://${value}`);
      return url.hostname.replace(/^www\./, '').toLowerCase() === 'github.com'
        ? url.pathname.split('/').filter(Boolean)[0] || '' : '';
    } catch { return ''; }
  }).find(Boolean) || '';
  const githubUsername = devSettings.githubUsername || githubFromLinks;
  const emailUnsubscribed = state.profileData?.emailUnsubscribed === true;
  const bugNoticeKey = 'profileEditorBugReportNoticeSeen';
  const showBugNotice = localStorage.getItem(bugNoticeKey) !== 'true';
  localStorage.setItem(bugNoticeKey, 'true');
  const bugReportBody = [
    'Hi tccards team,',
    '',
    'I found a bug in the profile editor.',
    '',
    'What I did:',
    '',
    'What I expected:',
    '',
    'What happened:',
    '',
    'Device/browser:',
    '',
    'I have attached any helpful screenshots, recordings, or files.'
  ].join('\n');
  const bugReportHref = `mailto:bug-report@tccards.tn?subject=${encodeURIComponent('Bug report - tccards profile editor')}&body=${encodeURIComponent(bugReportBody)}`;

  DOM.profileEditor.innerHTML = `
    <div class="dashboard-view-shell space-y-6">
      <div>
        <p class="text-xs uppercase tracking-wide text-gray-500">Preferences</p>
        <h2 class="text-2xl font-bold text-gray-100 mt-1">Settings</h2>
        <p class="text-sm text-gray-400 mt-1">Manage your editor preferences and account access.</p>
      </div>
      ${showBugNotice ? `
        <aside class="settings-bug-notice rounded-xl border border-blue-400/30 bg-blue-500/10 p-4" role="status">
          <div class="flex items-start gap-3">
            <i class="fas fa-circle-info text-blue-400 mt-0.5" aria-hidden="true"></i>
            <div class="min-w-0 flex-1">
              <h3 class="text-sm font-semibold text-gray-100">Help us improve tccards</h3>
              <p class="text-sm text-gray-400 mt-1">Found something that does not work? Send us a report and include anything that might help explain or reproduce it.</p>
              <a href="${bugReportHref}" class="inline-flex items-center gap-2 mt-3 text-sm font-medium text-blue-300 hover:text-blue-200 transition-colors">
                <i class="fas fa-bug" aria-hidden="true"></i> Report a bug
              </a>
            </div>
          </div>
        </aside>
      ` : ''}
      <section class="dev-mode-settings rounded-xl border border-purple-500/30 bg-gray-800/70 p-5 space-y-5">
        <div>
          <p class="text-xs uppercase tracking-wide text-purple-300">Optional profile features</p>
          <h3 class="text-lg font-semibold text-gray-100 mt-1"><i class="fa-solid fa-code text-purple-300 mr-2" aria-hidden="true"></i>Developer mode</h3>
          <p class="text-sm text-gray-400 mt-1">Choose what development information appears on your public card.</p>
        </div>
        <label class="dev-toggle-row">
          <span><span class="block text-sm text-gray-200">Enable developer mode</span><span class="block text-xs text-gray-500 mt-1">Turn on developer profile options.</span></span>
          <span class="dev-switch"><input id="devModeEnabled" type="checkbox" ${devSettings.enabled ? 'checked' : ''}><i></i></span>
        </label>
        <div id="devModeOptions" class="${devSettings.enabled ? '' : 'opacity-50'}">
          <div class="dev-settings-section-head"><strong>Shared widget style</strong><span>These appearance settings apply to both widgets.</span></div>
          <div class="dev-display-options">
            <label class="block text-xs text-gray-400" for="devSurfaceTemplate">Widget surface</label>
            <select id="devSurfaceTemplate" class="w-full mt-1 px-3 py-2 bg-gray-900 rounded border border-gray-700">
              <option value="1" ${String(devSettings.surfaceTemplate || 1) === '1' ? 'selected' : ''}>1 · Solid panel</option>
              <option value="2" ${String(devSettings.surfaceTemplate) === '2' ? 'selected' : ''}>2 · Soft glass</option>
              <option value="3" ${String(devSettings.surfaceTemplate) === '3' ? 'selected' : ''}>3 · Match profile style</option>
            </select>
            <label class="block text-xs text-gray-400" for="devColorTemplate">Accent and calendar colors</label>
            <select id="devColorTemplate" class="w-full mt-1 px-3 py-2 bg-gray-900 rounded border border-gray-700">
              <option value="1" ${String(devSettings.colorTemplate || 1) === '1' ? 'selected' : ''}>1 · GitHub green</option>
              <option value="2" ${String(devSettings.colorTemplate) === '2' ? 'selected' : ''}>2 · Profile accent</option>
              <option value="3" ${String(devSettings.colorTemplate) === '3' ? 'selected' : ''}>3 · Violet</option>
              <option value="4" ${String(devSettings.colorTemplate) === '4' ? 'selected' : ''}>4 · Cyan</option>
            </select>
          </div>
          <div class="dev-feature-grid">
            <section class="dev-feature-card">
              <label class="dev-toggle-row">
                <span><span class="block text-sm font-medium text-gray-100"><i class="fa-brands fa-github mr-1.5" aria-hidden="true"></i>GitHub calendar</span><span class="block text-xs text-gray-500 mt-1">Show six months or a full year of live contributions.</span></span>
                <span class="dev-switch"><input id="devGithubEnabled" type="checkbox" ${devSettings.githubEnabled ? 'checked' : ''}><i></i></span>
              </label>
              <div class="dev-widget-specific-controls">
                <div class="dev-order-options">
                  <label class="block text-xs text-gray-400" for="devGithubOrder">Widget order</label>
                  <select id="devGithubOrder" class="w-full mt-1 px-3 py-2 bg-gray-900 rounded border border-gray-700">
                    <option value="1" ${String(devSettings.githubOrder || (Number(devSettings.widgetOrder) === 2 ? 2 : 1)) === '1' ? 'selected' : ''}>First</option>
                    <option value="2" ${String(devSettings.githubOrder || (Number(devSettings.widgetOrder) === 2 ? 2 : 1)) === '2' ? 'selected' : ''}>Second</option>
                  </select>
                  <label class="block text-xs text-gray-400" for="devGithubPlacement">Placement</label>
                  <select id="devGithubPlacement" class="w-full mt-1 px-3 py-2 bg-gray-900 rounded border border-gray-700">
                    <option value="1" ${String(devSettings.githubPlacement || devSettings.widgetPlacement) === '1' ? 'selected' : ''}>Before profile links</option>
                    <option value="2" ${String(devSettings.githubPlacement || devSettings.widgetPlacement) !== '1' ? 'selected' : ''}>After profile links</option>
                  </select>
                </div>
                <fieldset class="dev-visibility-group">
                  <legend>Show in widget</legend>
                  <label><input id="devShowGithubUsername" type="checkbox" ${devSettings.showGithubUsername !== false ? 'checked' : ''}> Username</label>
                  <label><input id="devShowContributionTotal" type="checkbox" ${devSettings.showContributionTotal !== false ? 'checked' : ''}> Contribution total</label>
                  <label><input id="devShowCalendarMonths" type="checkbox" ${devSettings.showCalendarMonths !== false ? 'checked' : ''}> Month labels</label>
                  <label class="${compactCalendarSettings ? 'is-compact-disabled' : ''}"><input id="devShowWeekdayLabels" type="checkbox" ${devSettings.showWeekdayLabels !== false ? 'checked' : ''} ${compactCalendarSettings ? 'disabled' : ''}> Weekday labels</label>
                  <label class="${compactCalendarSettings ? 'is-compact-disabled' : ''}"><input id="devShowCalendarLegend" type="checkbox" ${devSettings.showCalendarLegend !== false ? 'checked' : ''} ${compactCalendarSettings ? 'disabled' : ''}> Color legend</label>
                </fieldset>
                <p id="devCompactCalendarNote" class="text-xs text-gray-500 mt-2 ${compactCalendarSettings ? '' : 'hidden'}">The six-month layout hides weekday labels and the color legend to keep the calendar clear. Your 12-month preferences are kept.</p>
              </div>
              <label class="block text-xs text-gray-400 mt-4" for="devGithubUsername">GitHub username</label>
              <input id="devGithubUsername" value="${escapeHtml(githubUsername)}" placeholder="your-github-name" autocomplete="off" class="w-full mt-1 px-3 py-2 bg-gray-900 rounded border border-gray-700 focus:border-purple-500 focus:outline-none">
              <label class="block text-xs text-gray-400 mt-3" for="devCalendarTemplate">Calendar template</label>
              <select id="devCalendarTemplate" class="w-full mt-1 px-3 py-2 bg-gray-900 rounded border border-gray-700">
                <option value="1" ${String(devSettings.calendarTemplate || 1) === '1' ? 'selected' : ''}>1 · Full calendar · 12 months</option>
                <option value="2" ${String(devSettings.calendarTemplate) === '2' ? 'selected' : ''}>2 · Compact calendar · 6 months</option>
              </select>
              <div id="devCalendarPreview" class="dev-widget-preview hidden">
                <div class="dev-preview-head"><strong><i class="fa-brands fa-github mr-1" aria-hidden="true"></i><span id="devCalendarTitle">GitHub activity</span></strong><span id="devCalendarTotal" class="text-xs text-gray-400"></span></div>
                <p id="devCalendarStatus" class="text-xs text-gray-500 mt-1">Enter a GitHub username to preview contributions.</p>
                <div class="dev-calendar-body">
                  <div class="dev-calendar-weekdays" aria-hidden="true"><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span></span></div>
                  <div class="dev-calendar-scroll"><div class="dev-calendar-months" aria-hidden="true"></div><div class="dev-calendar-grid" aria-label="GitHub contribution calendar preview"></div></div>
                </div>
                <div class="dev-calendar-legend"><span id="devCalendarRangeLabel">Last 12 months</span><span>Less <i class="level-0"></i><i class="level-1"></i><i class="level-2"></i><i class="level-3"></i><i class="level-4"></i> More</span></div>
              </div>
            </section>
            <section class="dev-feature-card">
              <label class="dev-toggle-row">
                <span><span class="block text-sm font-medium text-gray-100"><i class="fa-solid fa-chart-simple mr-1.5" aria-hidden="true"></i>Profile analytics</span><span class="block text-xs text-gray-500 mt-1">Show a small profile activity summary.</span></span>
                <span class="dev-switch"><input id="devAnalyticsEnabled" type="checkbox" ${devSettings.analyticsEnabled ? 'checked' : ''}><i></i></span>
              </label>
              <div class="dev-widget-specific-controls">
                <div class="dev-order-options">
                  <label class="block text-xs text-gray-400" for="devAnalyticsOrder">Widget order</label>
                  <select id="devAnalyticsOrder" class="w-full mt-1 px-3 py-2 bg-gray-900 rounded border border-gray-700">
                    <option value="1" ${String(devSettings.analyticsOrder || (Number(devSettings.widgetOrder) === 2 ? 1 : 2)) === '1' ? 'selected' : ''}>First</option>
                    <option value="2" ${String(devSettings.analyticsOrder || (Number(devSettings.widgetOrder) === 2 ? 1 : 2)) === '2' ? 'selected' : ''}>Second</option>
                  </select>
                  <label class="block text-xs text-gray-400" for="devAnalyticsPlacement">Placement</label>
                  <select id="devAnalyticsPlacement" class="w-full mt-1 px-3 py-2 bg-gray-900 rounded border border-gray-700">
                    <option value="1" ${String(devSettings.analyticsPlacement || devSettings.widgetPlacement) === '1' ? 'selected' : ''}>Before profile links</option>
                    <option value="2" ${String(devSettings.analyticsPlacement || devSettings.widgetPlacement) !== '1' ? 'selected' : ''}>After profile links</option>
                  </select>
                </div>
                <fieldset class="dev-visibility-group">
                  <legend>Show in widget</legend>
                  <label><input id="devShowAnalyticsPeriod" type="checkbox" ${devSettings.showAnalyticsPeriod !== false ? 'checked' : ''}> Period label</label>
                  <label><input id="devShowViews" type="checkbox" ${devSettings.showViews !== false ? 'checked' : ''}> Profile views</label>
                  <label><input id="devShowLinkTaps" type="checkbox" ${devSettings.showLinkTaps !== false ? 'checked' : ''}> Link taps</label>
                  <label><input id="devShowTapRate" type="checkbox" ${devSettings.showTapRate !== false ? 'checked' : ''}> Tap rate</label>
                </fieldset>
              </div>
              <label class="block text-xs text-gray-400 mt-4" for="devAnalyticsTemplate">Analytics layout</label>
              <select id="devAnalyticsTemplate" class="w-full mt-1 px-3 py-2 bg-gray-900 rounded border border-gray-700">
                <option value="1" ${String(devSettings.analyticsTemplate || 1) === '1' ? 'selected' : ''}>1 · Summary cards</option>
                <option value="2" ${String(devSettings.analyticsTemplate) === '2' ? 'selected' : ''}>2 · Minimal stats</option>
                <option value="3" ${String(devSettings.analyticsTemplate) === '3' ? 'selected' : ''}>3 · Views spotlight</option>
              </select>
              <label class="block text-xs text-gray-400 mt-3" for="devAnalyticsPeriod">Analytics period</label>
              <select id="devAnalyticsPeriod" class="w-full mt-1 px-3 py-2 bg-gray-900 rounded border border-gray-700">
                <option value="7" ${String(devSettings.analyticsPeriod || 30) === '7' ? 'selected' : ''}>Last 7 days</option>
                <option value="30" ${String(devSettings.analyticsPeriod || 30) === '30' ? 'selected' : ''}>Last 30 days</option>
                <option value="90" ${String(devSettings.analyticsPeriod || 30) === '90' ? 'selected' : ''}>Last 90 days</option>
              </select>
              <div id="devAnalyticsPreview" class="dev-widget-preview hidden">
                <div class="dev-preview-head"><strong><i class="fa-solid fa-chart-simple mr-1" aria-hidden="true"></i>Profile analytics</strong><span id="devAnalyticsPeriodLabel">Last 30 days</span></div>
                <div class="dev-analytics-stats">
                  <div><strong data-dev-stat="views">1,284</strong><small>Views</small></div>
                  <div><strong data-dev-stat="taps">96</strong><small>Link taps</small></div>
                  <div><strong data-dev-stat="rate">7.5%</strong><small>Tap rate</small></div>
                </div>
                <div class="dev-analytics-bar"><i></i></div>
              </div>
            </section>
          </div>
          <p id="devSettingsStatus" class="text-xs text-gray-500 mt-3">Calendar data comes from GitHub. Analytics counts on your public profile come from recorded profile events; editor previews use sample counts.</p>
        </div>
      </section>
      <section class="rounded-xl border border-gray-700 bg-gray-800/60 p-5 space-y-4">
        <div><h3 class="text-lg font-semibold text-gray-100">Editor appearance</h3><p class="text-sm text-gray-400">Choose the look of this editor. This does not change your public card style.</p></div>
        <label for="settingsAppTheme" class="block text-sm text-gray-300">Theme</label>
        <select id="settingsAppTheme" class="w-full px-3 py-2 bg-gray-700 rounded border border-gray-600 focus:border-purple-500 focus:outline-none transition-colors">
          <option value="dark" ${appTheme === 'dark' ? 'selected' : ''}>Dark</option>
          <option value="light" ${appTheme === 'light' ? 'selected' : ''}>Light</option>
        </select>
      </section>
      <section class="rounded-xl border border-gray-700 bg-gray-800/60 p-5 space-y-4">
        <div><h3 class="text-lg font-semibold text-gray-100">Editor preferences</h3><p class="text-sm text-gray-400">These preferences are saved on this device.</p></div>
        <label class="flex items-center justify-between gap-4 cursor-pointer">
          <span><span class="block text-sm text-gray-200">Auto-save changes</span><span class="block text-xs text-gray-500 mt-1">Save profile edits automatically after a short pause.</span></span>
          <input id="settingsAutoSave" type="checkbox" ${autoSaveEnabled ? 'checked' : ''} class="w-5 h-5 accent-purple-600">
        </label>
      </section>
      <section class="rounded-xl border border-gray-700 bg-gray-800/60 p-5 space-y-4">
        <div><h3 class="text-lg font-semibold text-gray-100">Email updates</h3><p class="text-sm text-gray-400">Keep professional tccards updates and occasional offers in the loop. We will keep them relevant and respectful.</p></div>
        <label class="flex items-center justify-between gap-4 cursor-pointer">
          <span><span class="block text-sm text-gray-200">Receive updates and offers</span><span class="block text-xs text-gray-500 mt-1">${emailUnsubscribed ? 'Currently turned off.' : 'Currently enabled.'}</span></span>
          <input id="emailUpdatesToggle" type="checkbox" ${emailUnsubscribed ? '' : 'checked'} class="w-5 h-5 accent-blue-600">
        </label>
      </section>
      <section class="rounded-xl border border-gray-700 bg-gray-800/60 p-5 space-y-4">
        <div><h3 class="text-lg font-semibold text-gray-100">Public profile</h3><p class="text-sm text-gray-400">The address people use to view your digital card.</p></div>
        <div class="flex flex-col sm:flex-row gap-3 sm:items-center">
          <input type="text" readonly value="${escapeHtml(publicProfileUrl || 'No profile link available')}" class="flex-1 min-w-0 px-3 py-2 bg-gray-900 rounded border border-gray-700 text-sm text-gray-300">
          ${publicProfileUrl ? `<a href="${escapeHtml(publicProfileUrl)}" target="_blank" class="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm text-blue-300 hover:text-blue-200 transition-colors"><i class="fas fa-external-link-alt"></i> Open profile</a>` : ''}
        </div>
      </section>
      <section class="rounded-xl border border-gray-700 bg-gray-800/60 p-5 space-y-4">
        <div><h3 class="text-lg font-semibold text-gray-100">Session</h3><p class="text-sm text-gray-400">Your current editor session information.</p></div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div><p class="text-xs text-gray-500">Signed in as</p><p class="text-gray-200 break-all mt-1">${escapeHtml(state.currentUser?.email || 'Unknown')}</p></div>
          <div><p class="text-xs text-gray-500">Session expires</p><p class="text-gray-200 mt-1">${escapeHtml(sessionExpiry)}</p></div>
        </div>
        <button id="settingsLogoutBtn" type="button" class="inline-flex items-center gap-2 text-sm text-red-400 hover:text-red-300 transition-colors"><i class="fas fa-sign-out-alt"></i> Sign out</button>
      </section>
      <section class="border-t border-gray-800 pt-5"><a href="https://termination.tccards.tn/" target="_blank" class="inline-flex items-center gap-2 text-sm text-red-400 hover:text-red-300 transition-colors"><i class="fas fa-trash-alt"></i> Delete account</a></section>
    </div>
  `;

  document.getElementById('settingsAutoSave')?.addEventListener('change', (event) => {
    localStorage.setItem(AUTO_SAVE_STORAGE_KEY, JSON.stringify(event.target.checked));
    // Keep the profile form's toggle in sync if it's still in the DOM.
    const toggle = document.getElementById('autoSaveToggle');
    if (toggle) toggleAutoSave(event.target.checked);
  });
  document.getElementById('emailUpdatesToggle')?.addEventListener('change', updateEmailPreference);
  document.getElementById('settingsAppTheme')?.addEventListener('change', (event) => {
    const theme = event.target.value === 'light' ? 'light' : 'dark';
    localStorage.setItem(APP_THEME_STORAGE_KEY, theme);
    applyAppTheme(theme);
  });
  const devModeToggle = document.getElementById('devModeEnabled');
  let devSettingsSaveTimer;
  let githubPreviewTimer;
  let githubPreviewRequest;
  const calendarGrid = document.querySelector('#devCalendarPreview .dev-calendar-grid');
  const calendarBody = document.querySelector('#devCalendarPreview .dev-calendar-body');
  const calendarScroll = document.querySelector('#devCalendarPreview .dev-calendar-scroll');
  const renderGitHubPreview = async (rawUsername) => {
    const username = rawUsername.trim().replace(/^@/, '');
    const status = document.getElementById('devCalendarStatus');
    const title = document.getElementById('devCalendarTitle');
    const total = document.getElementById('devCalendarTotal');
    const showUsername = document.getElementById('devShowGithubUsername')?.checked !== false;
    if (title) title.textContent = username && showUsername ? `@${username} · GitHub activity` : 'GitHub activity';
    if (!username) {
      if (status) status.textContent = 'Enter a GitHub username to preview contributions.';
      if (calendarGrid) calendarGrid.replaceChildren();
      if (total) total.textContent = '';
      return;
    }
    if (!/^[a-zA-Z0-9-]{1,39}$/.test(username)) {
      if (status) status.textContent = 'Enter a valid GitHub username.';
      if (total) total.textContent = '';
      return;
    }
    if (status) status.textContent = 'Loading recent contributions…';
    if (total) total.textContent = '';
    if (calendarGrid) calendarGrid.replaceChildren();
    if (githubPreviewRequest) githubPreviewRequest.abort();
    githubPreviewRequest = new AbortController();
    try {
      let contributions = devGithubPreviewCache.get(username.toLowerCase());
      const storageKey = `profileEditorGithubPreview:${username.toLowerCase()}`;
      if (!contributions) {
        try {
          const stored = JSON.parse(localStorage.getItem(storageKey) || 'null');
          if (stored?.savedAt && Date.now() - stored.savedAt <= 24 * 60 * 60 * 1000 && Array.isArray(stored.days) && stored.days.length) {
            contributions = stored;
            devGithubPreviewCache.set(username.toLowerCase(), stored);
          }
        } catch {}
      }
      if (!contributions?.days?.length || Date.now() - contributions.savedAt > 24 * 60 * 60 * 1000) {
        const response = await fetch(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(username)}?format=nested&y=last`, { signal: githubPreviewRequest.signal });
        if (!response.ok) throw new Error(response.status === 404 ? 'GitHub user was not found.' : 'GitHub contributions are temporarily unavailable.');
        const data = await response.json();
        const nested = data.contributions || {};
        const days = Array.isArray(nested) ? nested : Object.values(nested).flatMap(months => Object.values(months || {}).flatMap(month => Object.values(month || {})));
        contributions = days.filter(day => day && typeof day.date === 'string');
        if (!contributions.length) throw new Error('GitHub contribution data is empty or unavailable.');
        contributions = { savedAt: Date.now(), days: contributions };
        devGithubPreviewCache.set(username.toLowerCase(), contributions);
        try { localStorage.setItem(storageKey, JSON.stringify(contributions)); } catch {}
      }
      const calendarTemplate = document.getElementById('devCalendarTemplate')?.value;
      const monthsShown = calendarTemplate === '2' ? 6 : 12;
      const compactCalendar = calendarTemplate === '2';
      const byDate = new Map(contributions.days.map(day => [day.date, day]));
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const cutoff = new Date(today.getFullYear(), today.getMonth() - monthsShown + 1, 1);
      const end = new Date(today);
      end.setDate(end.getDate() + (6 - ((end.getDay() + 6) % 7)));
      const start = new Date(cutoff);
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
      const count = Math.round((end - start) / 86400000) + 1;
      const weekCount = Math.ceil(count / 7);
      const cellSize = compactCalendar ? 7 : 9;
      const cellGap = compactCalendar ? 2 : 3;
      const monthRow = document.querySelector('#devCalendarPreview .dev-calendar-months');
      if (monthRow) {
        const months = [];
        const monthStart = new Date(today.getFullYear(), today.getMonth() - monthsShown + 1, 1);
        monthRow.style.setProperty('--dev-months', monthsShown);
        monthRow.style.setProperty('--dev-weeks', weekCount);
        monthRow.style.setProperty('--dev-calendar-width', `${weekCount * (cellSize + cellGap) - cellGap}px`);
        monthRow.style.setProperty('--dev-cell-size', `${cellSize}px`);
        monthRow.style.setProperty('--dev-cell-gap', `${cellGap}px`);
        for (let i = 0; i < monthsShown; i++) {
          const month = new Date(monthStart.getFullYear(), monthStart.getMonth() + i, 1);
          const weekStart = Math.floor((month - start) / (7 * 86400000));
          const weekOffset = compactCalendar
            ? `${(weekStart / weekCount) * 100}%`
            : `${weekStart * (cellSize + cellGap)}px`;
          months.push(`<span style="--dev-week-offset:${weekOffset}">${month.toLocaleString(undefined, { month: 'short' })}</span>`);
        }
        monthRow.innerHTML = months.join('');
      }
      calendarGrid?.classList.toggle('compact', compactCalendar);
      calendarBody?.classList.toggle('compact', compactCalendar);
      calendarBody?.classList.toggle('no-weekdays', compactCalendar || document.getElementById('devShowWeekdayLabels')?.checked === false);
      calendarBody?.classList.toggle('no-months', document.getElementById('devShowCalendarMonths')?.checked === false);
      calendarScroll?.style.setProperty('--dev-weeks', weekCount);
      calendarScroll?.style.setProperty('--dev-months', monthsShown);
      calendarScroll?.style.setProperty('--dev-calendar-width', `${weekCount * (cellSize + cellGap) - cellGap}px`);
      calendarScroll?.style.setProperty('--dev-cell-size', `${cellSize}px`);
      calendarScroll?.style.setProperty('--dev-cell-gap', `${cellGap}px`);
      if (calendarGrid) {
        calendarGrid.style.removeProperty('width');
        calendarGrid.style.removeProperty('grid-template-columns');
      }
      let sum = 0;
      const cells = [];
      for (let i = 0; i < count; i++) {
        const date = new Date(start);
        date.setDate(start.getDate() + i);
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        const day = byDate.get(key);
        const level = Math.max(0, Math.min(4, Number(day?.level) || 0));
        if (date >= cutoff && date <= today) sum += Number(day?.count) || 0;
        cells.push(`<i class="dev-calendar-cell level-${level}" title="${key}: ${Number(day?.count) || 0} contributions" style="--dev-delay:${Math.min(i * 2, 500)}"></i>`);
      }
      if (calendarGrid) calendarGrid.innerHTML = cells.join('');
      if (total) total.textContent = `${sum.toLocaleString()} contributions`;
      const rangeLabel = document.getElementById('devCalendarRangeLabel');
      if (rangeLabel) rangeLabel.textContent = `Last ${monthsShown} months`;
      if (status) status.textContent = compactCalendar ? 'Live public contribution data' : `Live public contribution data · last ${monthsShown} months`;
      updateLivePreview();
    } catch (error) {
      if (error.name === 'AbortError') return;
      if (status) status.textContent = error.message || 'Unable to load GitHub contributions.';
      if (total) total.textContent = '';
      if (calendarGrid) calendarGrid.replaceChildren();
    }
  };
  const updateDevPreview = () => {
    const settingsEnabled = devModeToggle?.checked || false;
    const githubEnabled = document.getElementById('devGithubEnabled')?.checked || false;
    const analyticsEnabled = document.getElementById('devAnalyticsEnabled')?.checked || false;
    document.getElementById('devModeOptions')?.classList.toggle('opacity-50', !settingsEnabled);
    const calendarPreview = document.getElementById('devCalendarPreview');
    const analyticsPreview = document.getElementById('devAnalyticsPreview');
    const featureGrid = document.querySelector('.dev-feature-grid');
    const compactCalendar = document.getElementById('devCalendarTemplate')?.value === '2';
    const compactOnlyControlIds = ['devShowWeekdayLabels', 'devShowCalendarLegend'];
    compactOnlyControlIds.forEach(id => {
      const control = document.getElementById(id);
      if (control) {
        control.disabled = compactCalendar;
        control.closest('label')?.classList.toggle('is-compact-disabled', compactCalendar);
      }
    });
    document.getElementById('devCompactCalendarNote')?.classList.toggle('hidden', !compactCalendar);
    calendarPreview?.classList.toggle('hidden', !settingsEnabled || !githubEnabled);
    analyticsPreview?.classList.toggle('hidden', !settingsEnabled || !analyticsEnabled);
    featureGrid?.classList.toggle('layout-split', githubEnabled && analyticsEnabled);
    calendarPreview?.classList.toggle('calendar-compact', compactCalendar);
    calendarGrid?.classList.toggle('compact', compactCalendar);
    calendarBody?.classList.toggle('compact', compactCalendar);
    calendarBody?.classList.toggle('no-weekdays', compactCalendar || document.getElementById('devShowWeekdayLabels')?.checked === false);
    calendarBody?.classList.toggle('no-months', document.getElementById('devShowCalendarMonths')?.checked === false);
    analyticsPreview?.classList.toggle('minimal', document.getElementById('devAnalyticsTemplate')?.value === '2');
    analyticsPreview?.classList.toggle('spotlight', document.getElementById('devAnalyticsTemplate')?.value === '3');
    const analyticsPeriod = Number(document.getElementById('devAnalyticsPeriod')?.value || 30);
    const analyticsPeriodLabel = document.getElementById('devAnalyticsPeriodLabel');
    if (analyticsPeriodLabel) analyticsPeriodLabel.textContent = `Last ${analyticsPeriod} days`;
    const setVisible = (selector, visible) => {
      const node = document.querySelector(selector);
      if (node) {
        node.hidden = !visible;
        node.classList.toggle('hidden', !visible);
      }
    };
    const previewUsername = document.getElementById('devGithubUsername')?.value.trim().replace(/^@/, '') || '';
    const previewTitle = document.getElementById('devCalendarTitle');
    if (previewTitle) previewTitle.textContent = previewUsername && document.getElementById('devShowGithubUsername')?.checked !== false ? `@${previewUsername} · GitHub activity` : 'GitHub activity';
    setVisible('#devCalendarTotal', document.getElementById('devShowContributionTotal')?.checked !== false);
    setVisible('#devCalendarPreview .dev-calendar-months', document.getElementById('devShowCalendarMonths')?.checked !== false);
    setVisible('#devCalendarPreview .dev-calendar-weekdays', !compactCalendar && document.getElementById('devShowWeekdayLabels')?.checked !== false);
    setVisible('#devCalendarPreview .dev-calendar-legend', !compactCalendar && document.getElementById('devShowCalendarLegend')?.checked !== false);
    setVisible('#devAnalyticsPeriodLabel', document.getElementById('devShowAnalyticsPeriod')?.checked !== false);
    setVisible('#devAnalyticsPreview [data-dev-stat="views"]', document.getElementById('devShowViews')?.checked !== false);
    setVisible('#devAnalyticsPreview [data-dev-stat="taps"]', document.getElementById('devShowLinkTaps')?.checked !== false);
    setVisible('#devAnalyticsPreview [data-dev-stat="rate"]', document.getElementById('devShowTapRate')?.checked !== false);
    setVisible('#devAnalyticsPreview .dev-analytics-bar', document.getElementById('devShowTapRate')?.checked !== false);
    const colorNames = { '1': 'green', '2': 'profile', '3': 'violet', '4': 'cyan' };
    const paletteClass = `palette-${colorNames[document.getElementById('devColorTemplate')?.value || '1'] || 'green'}`;
    const surfaceValue = document.getElementById('devSurfaceTemplate')?.value || '1';
    const surfaceClass = surfaceValue === '2' ? 'surface-glass' : surfaceValue === '3' ? 'surface-profile' : 'surface-solid';
    let currentProfileAccent = '#3b82f6';
    try { currentProfileAccent = parseStyleValue(state.profileData?.style || '').accent || currentProfileAccent; } catch {}
    try { currentProfileAccent = readStyleFromForm().accent || currentProfileAccent; } catch {}
    [calendarPreview, analyticsPreview].forEach(preview => {
      preview?.classList.remove('palette-green', 'palette-profile', 'palette-violet', 'palette-cyan', 'surface-solid', 'surface-glass', 'surface-profile');
      preview?.classList.add(paletteClass, surfaceClass);
      preview?.style.removeProperty('--dev-accent');
      if (paletteClass === 'palette-profile' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(currentProfileAccent)) {
        preview.style.setProperty('--dev-accent', currentProfileAccent);
      } else {
        preview?.style.removeProperty('--dev-accent');
      }
    });
    if (settingsEnabled && githubEnabled) {
      clearTimeout(githubPreviewTimer);
      githubPreviewTimer = setTimeout(() => renderGitHubPreview(document.getElementById('devGithubUsername')?.value || ''), 800);
    }
    if (settingsEnabled && analyticsEnabled) {
      document.querySelectorAll('[data-dev-stat="views"]').forEach(el => el.textContent = (800 + Math.floor(Math.random() * 1900)).toLocaleString());
      document.querySelectorAll('[data-dev-stat="taps"]').forEach(el => el.textContent = (40 + Math.floor(Math.random() * 180)).toLocaleString());
      document.querySelectorAll('[data-dev-stat="rate"]').forEach(el => el.textContent = (3 + Math.random() * 9).toFixed(1) + '%');
    }
    updateLivePreview();
  };
  const saveDevSettings = () => {
    const settings = {
      enabled: devModeToggle?.checked || false,
      surfaceTemplate: Number(document.getElementById('devSurfaceTemplate')?.value || 1),
      colorTemplate: Number(document.getElementById('devColorTemplate')?.value || 1),
      githubOrder: Number(document.getElementById('devGithubOrder')?.value || 1),
      analyticsOrder: Number(document.getElementById('devAnalyticsOrder')?.value || 2),
      githubPlacement: Number(document.getElementById('devGithubPlacement')?.value || 3),
      analyticsPlacement: Number(document.getElementById('devAnalyticsPlacement')?.value || 3),
      githubEnabled: document.getElementById('devGithubEnabled')?.checked || false,
      githubUsername: document.getElementById('devGithubUsername')?.value.trim() || '',
      calendarTemplate: Number(document.getElementById('devCalendarTemplate')?.value || 1),
      showGithubUsername: document.getElementById('devShowGithubUsername')?.checked !== false,
      showContributionTotal: document.getElementById('devShowContributionTotal')?.checked !== false,
      showCalendarMonths: document.getElementById('devShowCalendarMonths')?.checked !== false,
      showWeekdayLabels: document.getElementById('devShowWeekdayLabels')?.checked !== false,
      showCalendarLegend: document.getElementById('devShowCalendarLegend')?.checked !== false,
      analyticsEnabled: document.getElementById('devAnalyticsEnabled')?.checked || false,
      analyticsTemplate: Number(document.getElementById('devAnalyticsTemplate')?.value || 1),
      analyticsPeriod: Number(document.getElementById('devAnalyticsPeriod')?.value || 30),
      showAnalyticsPeriod: document.getElementById('devShowAnalyticsPeriod')?.checked !== false,
      showViews: document.getElementById('devShowViews')?.checked !== false,
      showLinkTaps: document.getElementById('devShowLinkTaps')?.checked !== false,
      showTapRate: document.getElementById('devShowTapRate')?.checked !== false
    };
    localStorage.setItem(devSettingsKey, JSON.stringify(settings));
    updateDevPreview();
    const status = document.getElementById('devSettingsStatus');
    if (status) status.textContent = 'Saving developer settings...';
    clearTimeout(devSettingsSaveTimer);
    devSettingsSaveTimer = setTimeout(async () => {
      try {
        const response = await fetch(CONFIG.googleEditUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'update_profile',
            token: state.currentUser.sessionToken,
            email: state.currentUser.email,
            data: { devMode: JSON.stringify(settings) }
          })
        });
        const result = await response.json();
        if (!response.ok || result.status !== 'success') throw new Error(result.message || 'Save failed');
        state.profileData = { ...state.profileData, devMode: JSON.stringify(settings) };
        localStorage.setItem('profileEditorProfile', JSON.stringify(state.profileData));
        if (status) status.textContent = 'Developer settings saved.';
      } catch (error) {
        if (status) status.textContent = 'Preview updated. Settings could not be saved: ' + (error.message || 'please try again.');
      }
    }, 500);
  };
  ['devModeEnabled', 'devSurfaceTemplate', 'devColorTemplate', 'devGithubOrder', 'devAnalyticsOrder', 'devGithubPlacement', 'devAnalyticsPlacement', 'devShowGithubUsername', 'devShowContributionTotal', 'devShowCalendarMonths', 'devShowWeekdayLabels', 'devShowCalendarLegend', 'devGithubEnabled', 'devGithubUsername', 'devCalendarTemplate', 'devAnalyticsEnabled', 'devAnalyticsTemplate', 'devAnalyticsPeriod', 'devShowAnalyticsPeriod', 'devShowViews', 'devShowLinkTaps', 'devShowTapRate']
    .forEach(id => document.getElementById(id)?.addEventListener('change', saveDevSettings));
  document.getElementById('devGithubUsername')?.addEventListener('input', () => {
    updateDevPreview();
    saveDevSettings();
  });
  updateDevPreview();
  document.getElementById('settingsLogoutBtn')?.addEventListener('click', logout);
}

async function updateEmailPreference(event) {
  const toggle = event.target;
  const enabled = toggle.checked;
  toggle.disabled = true;
  try {
    const response = await fetch(CONFIG.googleEditUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'update_email_preferences',
        token: state.currentUser.sessionToken,
        email: state.currentUser.email,
        unsubscribed: !enabled
      })
    });
    if (!response.ok) throw new Error(`Preference update failed (${response.status})`);
    const result = await response.json();
    if (result.status !== 'success') throw new Error(result.message || 'Preference update failed');

    state.profileData.emailUnsubscribed = !enabled;
    localStorage.setItem('profileEditorProfile', JSON.stringify(state.profileData));
    const status = toggle.parentElement?.querySelector('span span + span');
    if (status) status.textContent = enabled ? 'Currently enabled.' : 'Currently turned off.';
  } catch (error) {
    toggle.checked = !enabled;
    await showAlert('error', 'Could not save email preference', 'Please try again. Your previous preference is still active.');
  } finally {
    toggle.disabled = false;
  }
}

function applyAppTheme(theme) {
  document.body.classList.toggle('app-theme-light', theme === 'light');
  document.body.classList.toggle('app-theme-dark', theme !== 'light');
}

export function renderQRCodeSection() {
  const profileId = state.profileData?.id?.toString().trim() || '';
  const profileLink = state.profileData?.link?.trim() || '';
  const publicHost = getPublicProfileHost();
  const qrData = profileId
    ? `https://${publicHost}/id_${profileId}`
    : (profileLink ? `https://${publicHost}/@${profileLink.replace(/^@/, '')}` : '');
  const hasQrData = Boolean(qrData);

  DOM.profileEditor.innerHTML = `
    <div class="dashboard-view-shell qr-studio flex flex-col lg:flex-row gap-8">
      <div class="flex-1 space-y-6 min-w-0">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="text-2xl font-bold text-gray-100">QR Code Studio</h2>
            <p class="text-sm text-gray-400 mt-1">Generate a high-quality QR code linking to your live profile.</p>
          </div>
        </div>
        <div class="rounded-xl border border-gray-700 bg-gray-800/80 p-4">
          <div class="flex items-center justify-between gap-3 mb-2"><p class="text-xs uppercase tracking-wide text-gray-500">Encoded Link</p><button id="copyQrLinkBtn" type="button" class="text-xs text-blue-300 hover:text-blue-200" ${qrData ? '' : 'disabled'}><i class="fas fa-copy mr-1"></i>Copy</button></div>
          <p class="text-sm text-blue-300 break-all select-all">${qrData ? escapeHtml(qrData) : '<span class="text-yellow-400">Save your profile first to generate a QR</span>'}</p>
        </div>
        <div>
          <p class="text-sm font-medium text-gray-300 mb-3">Quick Style Templates</p>
          <div id="presetsContainer" class="grid grid-cols-3 gap-2">
            <button data-preset="dark" class="p-2 rounded-lg border border-gray-600 hover:ring-2 hover:ring-purple-500 bg-gray-800 transition-all text-center"><span class="block w-full h-4 rounded bg-black mb-1"></span><span class="text-[10px] text-gray-300">Dark</span></button>
            <button data-preset="vibrant" class="p-2 rounded-lg border border-gray-600 hover:ring-2 hover:ring-purple-500 bg-gray-800 transition-all text-center"><span class="block w-full h-4 rounded bg-purple-600 mb-1"></span><span class="text-[10px] text-gray-300">Vibrant</span></button>
            <button data-preset="neon" class="p-2 rounded-lg border border-gray-600 hover:ring-2 hover:ring-purple-500 bg-gray-800 transition-all text-center"><span class="block w-full h-4 rounded bg-green-400 mb-1"></span><span class="text-[10px] text-gray-300">Neon</span></button>
            <button data-preset="elegant" class="p-2 rounded-lg border border-gray-600 hover:ring-2 hover:ring-purple-500 bg-gray-800 transition-all text-center"><span class="block w-full h-4 rounded bg-yellow-600 mb-1"></span><span class="text-[10px] text-gray-300">Elegant</span></button>
            <button data-preset="corporate" class="p-2 rounded-lg border border-gray-600 hover:ring-2 hover:ring-purple-500 bg-gray-800 transition-all text-center"><span class="block w-full h-4 rounded bg-blue-700 mb-1"></span><span class="text-[10px] text-gray-300">Corporate</span></button>
            <button data-preset="minimal" class="p-2 rounded-lg border border-gray-600 hover:ring-2 hover:ring-purple-500 bg-gray-800 transition-all text-center"><span class="block w-full h-4 rounded bg-white mb-1 border border-gray-500"></span><span class="text-[10px] text-gray-300">Minimal</span></button>
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-gray-700/60 pt-4">
          <div><label for="qrForeground" class="block text-sm text-gray-300 mb-1">Foreground</label><div class="flex items-center gap-2"><input type="color" id="qrForeground" value="#111111" class="w-10 h-10 rounded-full bg-gray-700 border border-gray-600 cursor-pointer p-1"><span id="qrForegroundText" class="text-xs text-gray-400 font-mono">#111111</span></div></div>
          <div><label for="qrBackground" class="block text-sm text-gray-300 mb-1">Background</label><div class="flex items-center gap-2"><input type="color" id="qrBackground" value="#ffffff" class="w-10 h-10 rounded-full bg-gray-700 border border-gray-600 cursor-pointer p-1"><span id="qrBackgroundText" class="text-xs text-gray-400 font-mono">#ffffff</span></div></div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><label for="qrDotStyle" class="block text-sm text-gray-300 mb-1">Dot Pattern</label><select id="qrDotStyle" class="w-full px-3 py-2 bg-gray-700 rounded border border-gray-600 focus:border-purple-500 focus:outline-none transition-colors"><option value="square">Square</option><option value="dots">Dots</option><option value="rounded" selected>Rounded</option><option value="classy">Classy</option><option value="classy-rounded">Classy Rounded</option></select></div>
          <div><label for="qrCornerStyle" class="block text-sm text-gray-300 mb-1">Corner Style</label><select id="qrCornerStyle" class="w-full px-3 py-2 bg-gray-700 rounded border border-gray-600 focus:border-purple-500 focus:outline-none transition-colors"><option value="square">Square</option><option value="extra-rounded" selected>Rounded</option><option value="dot">Dot</option></select></div>
        </div>
        <div class="border-t border-gray-700/60 pt-4">
          <label class="block text-sm text-gray-300 mb-1">Branding (Upload Logo)</label>
          <div class="flex items-center gap-3 bg-gray-800/50 rounded-xl p-3 border border-dashed border-gray-600 hover:border-purple-500 transition-colors cursor-pointer" id="imageUploadArea">
            <div id="imagePreviewContainer" class="w-12 h-12 rounded-full bg-gray-700 flex items-center justify-center overflow-hidden shrink-0 border border-gray-600"><span class="text-xs text-gray-500"><i class="fas fa-image"></i></span></div>
            <div class="flex-1 min-w-0"><p class="text-sm text-gray-300 font-medium">Upload your logo</p><p class="text-xs text-gray-500 truncate" id="imageFileName">PNG, JPG recommended (max 2MB)</p></div>
            <input type="file" id="qrLogoInput" accept="image/*" class="hidden">
          </div>
        </div>
        <section class="qr-compositor-controls rounded-xl border border-gray-700 bg-gray-800/60 p-4" aria-labelledby="qrCompositorHeading">
          <div><h3 id="qrCompositorHeading" class="text-sm font-semibold text-gray-100">QR placement / background image</h3><p class="mt-1 text-xs text-gray-400">Place your QR on a local image or a simple reusable layout.</p></div>
          <div class="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label class="block text-xs text-gray-400">Image or layout<select id="qrBackgroundPreset" class="mt-1 w-full px-3 py-2 bg-gray-700 rounded border border-gray-600 text-sm text-gray-100"><option value="card">Profile card</option><option value="flyer">Flyer</option><option value="standee">Standee</option><option value="upload">Upload local image…</option></select></label>
            <label class="block text-xs text-gray-400">QR placement<select id="qrPlacement" class="mt-1 w-full px-3 py-2 bg-gray-700 rounded border border-gray-600 text-sm text-gray-100"><option value="center">Center</option><option value="bottom-center">Bottom center</option><option value="bottom-right">Bottom right</option></select></label>
            <label class="block text-xs text-gray-400">QR size <span id="qrScaleValue">48%</span><input id="qrScale" type="range" min="30" max="65" value="48" class="mt-2 w-full accent-blue-500"></label>
            <label class="block text-xs text-gray-400">Backing plate padding <span id="qrPaddingValue">12 px</span><input id="qrPlatePadding" type="range" min="0" max="32" value="12" class="mt-2 w-full accent-blue-500"></label>
            <label class="block text-xs text-gray-400 sm:col-span-2">Canvas label<div class="mt-1 flex gap-2"><input id="qrLabelText" type="text" maxlength="48" value="YOUR DIGITAL CARD" class="min-w-0 flex-1 px-3 py-2 bg-gray-700 rounded border border-gray-600 text-sm text-gray-100"><input id="qrLabelColor" type="color" value="#f8fafc" aria-label="Label text color" class="h-10 w-12 rounded bg-gray-700 border border-gray-600 p-1"></div></label>
          </div>
          <label class="mt-3 inline-flex items-center gap-2 text-xs text-gray-300"><input id="qrBackingPlate" type="checkbox" checked class="accent-blue-500"> Add a light backing plate behind the QR</label>
          <input type="file" id="qrBackgroundUpload" accept="image/*" class="hidden">
          <p id="qrScanWarning" class="mt-2 min-h-4 text-xs text-amber-500" role="status" aria-live="polite"></p>
        </section>
        <div class="flex flex-wrap gap-3 pt-2">
          <button id="downloadQrBtn" class="flex-1 inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white py-3 px-5 rounded-lg transition-colors font-medium"><i class="fas fa-download"></i> Download PNG</button>
          <button id="refreshQrBtn" type="button" class="inline-flex items-center justify-center gap-2 bg-gray-700 hover:bg-gray-600 text-white py-3 px-5 rounded-lg transition-colors"><i class="fas fa-rotate"></i> Reset</button>
        </div>
      </div>
      <div class="qr-preview-panel w-full lg:w-[450px] shrink-0 flex flex-col items-center justify-start rounded-xl border border-gray-700 bg-gray-800/70 p-4 sm:p-5">
        <div class="qr-preview-heading"><strong>Live preview</strong><span>Scan to open your profile</span></div>
        <div id="qrPreviewStage" class="qr-composition-stage ratio-square" data-layout="card">
          <img id="qrBackgroundImage" class="qr-composition-background hidden" alt="">
          <div id="qrCanvasLabel" class="qr-canvas-label" draggable="false">YOUR DIGITAL CARD</div>
          <div id="qrCodeContainer" class="qr-composition-code ${hasQrData ? 'has-qr' : ''}"></div>
        </div>
      </div>
    </div>
  `;
  setupQRCodeListeners(qrData);
}

function setupQRCodeListeners(url) {
  const container = document.getElementById('qrCodeContainer');
  const stage = document.getElementById('qrPreviewStage');
  const backgroundImage = document.getElementById('qrBackgroundImage');
  const foregroundInput = document.getElementById('qrForeground');
  const foregroundText = document.getElementById('qrForegroundText');
  const backgroundInput = document.getElementById('qrBackground');
  const backgroundText = document.getElementById('qrBackgroundText');
  const dotStyleInput = document.getElementById('qrDotStyle');
  const cornerStyleInput = document.getElementById('qrCornerStyle');
  const logoInput = document.getElementById('qrLogoInput');
  const logoPreviewContainer = document.getElementById('imagePreviewContainer');
  const logoFileName = document.getElementById('imageFileName');
  const refreshBtn = document.getElementById('refreshQrBtn');
  const downloadBtn = document.getElementById('downloadQrBtn');
  const presetsContainer = document.getElementById('presetsContainer');
  const backgroundPreset = document.getElementById('qrBackgroundPreset');
  const backgroundUpload = document.getElementById('qrBackgroundUpload');
  const placementInput = document.getElementById('qrPlacement');
  const scaleInput = document.getElementById('qrScale');
  const scaleValue = document.getElementById('qrScaleValue');
  const plateInput = document.getElementById('qrBackingPlate');
  const platePaddingInput = document.getElementById('qrPlatePadding');
  const platePaddingValue = document.getElementById('qrPaddingValue');
  const warning = document.getElementById('qrScanWarning');
  const labelInput = document.getElementById('qrLabelText');
  const labelColorInput = document.getElementById('qrLabelColor');
  const labelElement = document.getElementById('qrCanvasLabel');
  const copyLinkBtn = document.getElementById('copyQrLinkBtn');

  if (!container || !downloadBtn) return;
  const QRStyling = window.QRCodeStyling;
  if (!QRStyling) { container.innerHTML = `<p class="text-red-400 text-sm">QR library missing. Please include qrcode-styling.</p>`; return; }

  const getQrTarget = () => url || '';
  const getOptions = () => ({
    width: 320, height: 320, data: getQrTarget(), image: uploadedimageUrl || undefined, margin: 10,
    qrOptions: { errorCorrectionLevel: 'H' },
    dotsOptions: { color: foregroundInput?.value || '#111111', type: dotStyleInput?.value || 'rounded' },
    cornersSquareOptions: { color: foregroundInput?.value || '#111111', type: cornerStyleInput?.value || 'extra-rounded' },
    cornersDotOptions: { color: foregroundInput?.value || '#111111', type: cornerStyleInput?.value === 'dot' ? 'dot' : 'square' },
    backgroundOptions: { color: backgroundInput?.value || '#ffffff' },
    imageOptions: { crossOrigin: 'anonymous', margin: 6, imageSize: 0.18 }
  });

  const presetSources = {
    card: makeQrPresetImage_('card'),
    flyer: makeQrPresetImage_('flyer'),
    standee: makeQrPresetImage_('standee')
  };
  let activeBackground = 'card';
  let qrPosition = null;
  let labelPosition = { x: .08, y: .12 };
  let dragState = null;
  const sourceForBackground = () => activeBackground === 'upload' ? qrBackgroundImageUrl : presetSources[activeBackground];
  const placeQr = () => requestAnimationFrame(() => {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    const padding = plateInput?.checked ? Number(platePaddingInput?.value || 0) : 0;
    const placement = calculateQrPlacement_(w, h, scaleInput?.value || 48, placementInput?.value || 'center', padding);
    if (qrPosition) { placement.x = Math.round(qrPosition.x * w); placement.y = Math.round(qrPosition.y * h); }
    container.style.width = `${placement.size}px`;
    container.style.height = `${placement.size}px`;
    container.style.left = `${placement.x - padding}px`;
    container.style.top = `${placement.y - padding}px`;
    container.style.padding = `${padding}px`;
    container.style.borderRadius = `${Math.max(6, Math.round(placement.size * .038))}px`;
    container.style.backgroundColor = backgroundInput?.value || '#ffffff';
    container.classList.toggle('has-plate', Boolean(plateInput?.checked));
    if (labelElement) {
      labelElement.textContent = labelInput?.value.trim() || '';
      labelElement.style.left = `${labelPosition.x * 100}%`;
      labelElement.style.top = `${labelPosition.y * 100}%`;
      labelElement.style.color = labelColorInput?.value || '#f8fafc';
      labelElement.style.fontSize = `${Math.max(14, Math.round(w * .055))}px`;
    }
    if (scaleValue) scaleValue.textContent = `${scaleInput?.value || 48}%`;
    if (platePaddingValue) platePaddingValue.textContent = `${platePaddingInput?.value || 0} px`;
  });
  const updateComposition = () => {
    if (!stage || !container) return;
    stage.dataset.layout = activeBackground;
    let stageRatio = activeBackground === 'card' ? 4 / 3 : activeBackground === 'flyer' ? 4 / 5 : activeBackground === 'standee' ? 600 / 1067 : 4 / 5;
    if (activeBackground === 'upload' && backgroundImage.naturalWidth && backgroundImage.naturalHeight) stageRatio = backgroundImage.naturalWidth / backgroundImage.naturalHeight;
    const maxWidth = Math.min(390, stage.parentElement.clientWidth || 390);
    const stageWidth = Math.max(1, Math.min(maxWidth, 560 * stageRatio));
    stage.style.width = `${stageWidth}px`;
    stage.style.height = `${stageWidth / stageRatio}px`;
    stage.style.aspectRatio = 'auto';
    const source = sourceForBackground();
    backgroundImage.classList.toggle('hidden', !source);
    if (source && backgroundImage.dataset.source !== source) {
      backgroundImage.dataset.source = source;
      backgroundImage.onload = () => {
        updateComposition();
      };
      backgroundImage.src = source;
    } else if (!source) {
      backgroundImage.dataset.source = '';
      backgroundImage.removeAttribute('src');
    }
    placeQr();
    const ratio = qrContrastRatio_(foregroundInput?.value || '#111111', backgroundInput?.value || '#ffffff');
    const warningText = ratio < 4.5
      ? 'Low QR contrast. Choose darker dots on a lighter background for reliable scanning.'
      : (source && !plateInput?.checked ? 'Image backgrounds can reduce scan reliability. Enable the backing plate to preserve a clear quiet zone.' : '');
    requestAnimationFrame(() => {
      const qrRect = container.getBoundingClientRect();
      const labelRect = labelElement?.getBoundingClientRect();
      const overlaps = labelElement?.textContent && labelRect && qrRect.left < labelRect.right && qrRect.right > labelRect.left && qrRect.top < labelRect.bottom && qrRect.bottom > labelRect.top;
      if (warning) warning.textContent = overlaps ? 'The label overlaps the QR quiet zone. Drag it clear of the QR before exporting.' : warningText;
    });
  };

  const renderQR = () => {
    const target = getQrTarget();
    if (!target) {
      container.innerHTML = `<p class="text-yellow-400 text-sm text-center py-6">Save your profile first to generate a QR code.</p>`;
      return;
    }
    if (qrCodeInstance) { container.innerHTML = ''; qrCodeInstance = null; }
    qrCodeInstance = new QRStyling(getOptions());
    qrCodeInstance.append(container);
    updateComposition();
  };

  foregroundInput?.addEventListener('input', () => { foregroundText.textContent = foregroundInput.value; renderQR(); });
  backgroundInput?.addEventListener('input', () => { backgroundText.textContent = backgroundInput.value; renderQR(); });
  [dotStyleInput, cornerStyleInput].forEach((input) => { input?.addEventListener('change', renderQR); });
  [placementInput, scaleInput, plateInput, platePaddingInput].forEach(input => {
    input?.addEventListener('input', updateComposition);
    input?.addEventListener('change', updateComposition);
  });
  placementInput?.addEventListener('change', () => { qrPosition = null; updateComposition(); });
  labelInput?.addEventListener('input', updateComposition);
  labelColorInput?.addEventListener('input', updateComposition);
  copyLinkBtn?.addEventListener('click', async () => {
    if (!url) return;
    try { await navigator.clipboard.writeText(url); copyLinkBtn.innerHTML = '<i class="fas fa-check mr-1"></i>Copied'; }
    catch { showAlert('error', 'Copy failed', 'Select and copy the encoded link manually.'); }
  });
  stage.addEventListener('pointerdown', event => {
    const target = event.target.closest('#qrCodeContainer, #qrCanvasLabel');
    if (!target) return;
    event.preventDefault();
    target.setPointerCapture?.(event.pointerId);
    const rect = stage.getBoundingClientRect();
    const itemRect = target.getBoundingClientRect();
    dragState = { type: target === container ? 'qr' : 'label', dx: event.clientX - itemRect.left, dy: event.clientY - itemRect.top };
    stage.dataset.dragging = 'true';
    stage.dataset.dragWidth = String(rect.width);
    stage.dataset.dragHeight = String(rect.height);
  });
  stage.addEventListener('pointermove', event => {
    if (!dragState) return;
    const rect = stage.getBoundingClientRect();
    const target = dragState.type === 'qr' ? container : labelElement;
    const width = target.offsetWidth, height = target.offsetHeight;
    const x = Math.max(0, Math.min(rect.width - width, event.clientX - rect.left - dragState.dx));
    const y = Math.max(0, Math.min(rect.height - height, event.clientY - rect.top - dragState.dy));
    if (dragState.type === 'qr') {
      const padding = plateInput.checked ? Number(platePaddingInput.value || 0) : 0;
      qrPosition = { x: (x + padding) / rect.width, y: (y + padding) / rect.height };
    }
    else labelPosition = { x: x / rect.width, y: y / rect.height };
    updateComposition();
  });
  const stopDrag = () => { dragState = null; delete stage.dataset.dragging; };
  stage.addEventListener('pointerup', stopDrag);
  stage.addEventListener('pointercancel', stopDrag);
  window.addEventListener('resize', updateComposition);
  if (typeof ResizeObserver !== 'undefined' && stage.parentElement) {
    new ResizeObserver(updateComposition).observe(stage.parentElement);
  }
  backgroundPreset?.addEventListener('change', () => {
    if (backgroundPreset.value === 'upload') {
      backgroundPreset.value = activeBackground;
      backgroundUpload?.click();
      return;
    }
    activeBackground = backgroundPreset.value;
    updateComposition();
  });
  backgroundUpload?.addEventListener('change', event => {
    const file = event.target.files?.[0];
    if (!file) { backgroundPreset.value = activeBackground; return; }
    if (!file.type.startsWith('image/')) { backgroundUpload.value = ''; backgroundPreset.value = activeBackground; showAlert('error', 'Unsupported file', 'Choose an image file for the background.'); return; }
    if (file.size > 10 * 1024 * 1024) { backgroundUpload.value = ''; backgroundPreset.value = activeBackground; showAlert('error', 'File too large', 'Background images must be smaller than 10MB.'); return; }
    if (qrBackgroundImageUrl.startsWith('blob:')) URL.revokeObjectURL(qrBackgroundImageUrl);
    qrBackgroundImageUrl = URL.createObjectURL(file);
    activeBackground = 'upload';
    backgroundPreset.value = 'upload';
    updateComposition();
  });

  presetsContainer?.addEventListener('click', (e) => {
    const presetBtn = e.target.closest('[data-preset]');
    if (!presetBtn) return;
    const presets = {
      dark: { fg: '#111111', bg: '#ffffff', dot: 'rounded', corner: 'extra-rounded', layout: 'standee', label: 'SCAN TO CONNECT', text: '#f8fafc' },
      vibrant: { fg: '#7c3aed', bg: '#fafafa', dot: 'square', corner: 'square', layout: 'flyer', label: 'LET’S CONNECT', text: '#f5d0fe' },
      neon: { fg: '#10b981', bg: '#0f172a', dot: 'dots', corner: 'dot', layout: 'standee', label: 'SCAN TO CONNECT', text: '#a7f3d0' },
      elegant: { fg: '#b45309', bg: '#fef3c7', dot: 'classy-rounded', corner: 'extra-rounded', layout: 'card', label: 'YOUR DIGITAL CARD', text: '#fde68a' },
      corporate: { fg: '#1d4ed8', bg: '#f8fafc', dot: 'square', corner: 'square', layout: 'flyer', label: 'CONNECT WITH ME', text: '#bfdbfe' },
      minimal: { fg: '#111111', bg: '#ffffff', dot: 'square', corner: 'square', layout: 'card', label: 'YOUR DIGITAL CARD', text: '#ffffff' }
    };
    const p = presets[presetBtn.dataset.preset];
    if (!p) return;
    foregroundInput.value = p.fg; backgroundInput.value = p.bg; dotStyleInput.value = p.dot; cornerStyleInput.value = p.corner;
    activeBackground = p.layout; backgroundPreset.value = p.layout; labelInput.value = p.label; labelColorInput.value = p.text; qrPosition = null; labelPosition = { x: .08, y: .12 };
    foregroundText.textContent = p.fg; backgroundText.textContent = p.bg; renderQR();
  });

  logoInput?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { showAlert('error', 'File Too Large', 'Image must be smaller than 2MB.'); logoInput.value = ''; return; }
    if (uploadedimageUrl) { URL.revokeObjectURL(uploadedimageUrl); uploadedimageUrl = null; }
    uploadedimageUrl = URL.createObjectURL(file);
    logoPreviewContainer.innerHTML = `<img src="${uploadedimageUrl}" class="w-full h-full object-cover">`;
    logoFileName.textContent = file.name;
    renderQR();
  });

  document.getElementById('imageUploadArea')?.addEventListener('click', () => { logoInput?.click(); });
  const refresh = () => {
    if (uploadedimageUrl) { URL.revokeObjectURL(uploadedimageUrl); uploadedimageUrl = null; }
    if (qrBackgroundImageUrl.startsWith('blob:')) URL.revokeObjectURL(qrBackgroundImageUrl);
    qrBackgroundImageUrl = '';
    logoInput.value = ''; logoPreviewContainer.innerHTML = `<span class="text-xs text-gray-500"><i class="fas fa-image"></i></span>`;
    logoFileName.textContent = 'PNG, JPG recommended (max 2MB)';
    backgroundUpload.value = ''; backgroundPreset.value = 'card'; activeBackground = 'card'; qrPosition = null; labelPosition = { x: .08, y: .12 }; labelInput.value = 'YOUR DIGITAL CARD'; labelColorInput.value = '#f8fafc';
    placementInput.value = 'center'; scaleInput.value = '48'; plateInput.checked = true; platePaddingInput.value = '12';
    foregroundInput.value = '#111111'; backgroundInput.value = '#ffffff'; dotStyleInput.value = 'rounded'; cornerStyleInput.value = 'extra-rounded';
    foregroundText.textContent = '#111111'; backgroundText.textContent = '#ffffff'; renderQR();
  };
  refreshBtn?.addEventListener('click', refresh);
  downloadBtn.addEventListener('click', async () => {
    if (!qrCodeInstance) { showAlert('error', 'Error', 'QR Code not generated yet.'); return; }
    if (warning?.textContent.includes('overlaps')) { showAlert('error', 'Move the label first', 'The canvas label overlaps the QR quiet zone. Drag the label clear of the QR, then export.'); return; }
    try {
      await downloadCompositedQr_({ QRStyling, getOptions, sourceForBackground, activeBackground, scaleInput, placementInput, plateInput, platePaddingInput, backgroundInput, stage, qrPosition, labelText: labelInput.value.trim(), labelPosition, labelColor: labelColorInput.value });
    } catch (error) {
      console.error('QR export failed:', error);
      showAlert('error', 'Export failed', 'The QR preview is still available. Try another image or export again.');
    }
  });
  renderQR();
}

function makeQrPresetImage_(kind) {
  const dimensions = kind === 'standee' ? [600, 1067] : kind === 'flyer' ? [800, 1000] : [1000, 750];
  const [width, height] = dimensions;
  const accent = kind === 'flyer' ? '#7c3aed' : kind === 'standee' ? '#10b981' : '#2563eb';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="b" x2="1" y2="1"><stop stop-color="#10233f"/><stop offset="1" stop-color="#17233d"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#b)"/><circle cx="85%" cy="18%" r="18%" fill="${accent}" opacity=".22"/><path d="M0 ${height * .7} Q${width * .5} ${height * .62} ${width} ${height * .74} V${height} H0Z" fill="${accent}" opacity=".12"/><line x1="8%" y1="92%" x2="92%" y2="92%" stroke="${accent}" stroke-width="4" opacity=".7"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function qrContrastRatio_(foreground, background) {
  const luminance = color => {
    const raw = String(color || '').replace('#', '');
    const full = raw.length === 3 ? raw.split('').map(char => char + char).join('') : raw;
    const channels = [0, 2, 4].map(index => parseInt(full.slice(index, index + 2), 16) / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
  };
  const a = luminance(foreground), b = luminance(background);
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
}

async function loadQrImage_(source) {
  if (!source) return null;
  const image = new Image();
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
    image.src = source;
  });
  return image;
}

function calculateQrPlacement_(width, height, scale, placement, platePadding = 0) {
  const size = Math.round(Math.min(width, height) * (Number(scale || 48) / 100));
  const safe = Math.round(Math.min(width, height) * .06);
  const x = placement === 'bottom-right'
    ? width - size - safe - platePadding
    : Math.round((width - size) / 2);
  const y = placement === 'center'
    ? Math.round((height - size) / 2)
    : height - size - safe - platePadding;
  return { x, y, size, safe, platePadding };
}

async function downloadCompositedQr_({ QRStyling, getOptions, sourceForBackground, activeBackground, scaleInput, placementInput, plateInput, platePaddingInput, backgroundInput, stage, qrPosition, labelText, labelPosition, labelColor }) {
  const layouts = { none: [1200, 1200], card: [1200, 900], flyer: [1080, 1350], standee: [900, 1601] };
  let [width, height] = layouts[activeBackground] || [1080, 1350];
  const source = sourceForBackground();
  const background = source ? await loadQrImage_(source) : null;
  if (activeBackground === 'upload' && background) {
    const ratio = background.naturalWidth / background.naturalHeight;
    if (ratio >= 1) { width = 1600; height = Math.round(width / ratio); }
    else { height = 1800; width = Math.round(height * ratio); }
  }
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas context unavailable');
  if (!background) {
    const radius = Math.hypot(width * .5, height * .58) * .7;
    const gradient = context.createRadialGradient(width * .5, height * .42, 0, width * .5, height * .42, radius);
    gradient.addColorStop(0, '#1b2b43');
    gradient.addColorStop(1, '#111827');
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  } else {
    context.fillStyle = '#172033';
    context.fillRect(0, 0, width, height);
    const factor = Math.max(width / background.naturalWidth, height / background.naturalHeight);
    const drawWidth = background.naturalWidth * factor, drawHeight = background.naturalHeight * factor;
    context.drawImage(background, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
  }
  const frameScale = width / Math.max(1, stage.clientWidth);
  const frameInset = 7 * frameScale;
  const frameRadius = 18 * frameScale;
  context.save();
  context.strokeStyle = 'rgba(255,255,255,.025)';
  context.lineWidth = frameInset;
  context.beginPath();
  if (context.roundRect) context.roundRect(frameInset / 2, frameInset / 2, width - frameInset, height - frameInset, Math.max(0, frameRadius - frameInset / 2));
  else context.rect(frameInset / 2, frameInset / 2, width - frameInset, height - frameInset);
  context.stroke();
  context.restore();
  const previewShortEdge = Math.max(1, Math.min(stage.clientWidth, stage.clientHeight));
  const platePadding = plateInput.checked ? Math.round(Number(platePaddingInput.value) * Math.min(width, height) / previewShortEdge) : 0;
  const placement = calculateQrPlacement_(width, height, scaleInput.value, placementInput.value, platePadding);
  if (qrPosition) { placement.x = Math.round(qrPosition.x * width); placement.y = Math.round(qrPosition.y * height); }
  const { x, y, size } = placement;
  if (labelText) {
    const labelX = Math.round(labelPosition.x * width);
    const labelY = Math.round(labelPosition.y * height);
    context.fillStyle = labelColor || '#ffffff';
    context.font = `700 ${Math.max(18, Math.round(width * .055))}px Arial, sans-serif`;
    context.textBaseline = 'top';
    context.shadowColor = 'rgba(0,0,0,.55)'; context.shadowBlur = Math.round(width * .013); context.shadowOffsetY = Math.round(width * .003);
    context.fillText(labelText, labelX, labelY, Math.max(40, width - labelX - Math.round(width * .08)));
    context.shadowColor = 'transparent'; context.shadowBlur = 0; context.shadowOffsetY = 0;
  }
  if (plateInput.checked) {
    context.fillStyle = backgroundInput.value || '#ffffff';
    context.shadowColor = 'rgba(0,0,0,.28)'; context.shadowBlur = Math.round(width * .012);
    context.beginPath();
    const cornerRadius = Math.round(size * .038);
    if (context.roundRect) context.roundRect(x - platePadding, y - platePadding, size + platePadding * 2, size + platePadding * 2, cornerRadius);
    else context.rect(x - platePadding, y - platePadding, size + platePadding * 2, size + platePadding * 2);
    context.fill(); context.shadowBlur = 0;
  }
  const baseOptions = getOptions();
  const exportOptions = {
    ...baseOptions,
    width: size,
    height: size,
    margin: Math.max(1, Math.round(size * (baseOptions.margin / baseOptions.width))),
    imageOptions: {
      ...baseOptions.imageOptions,
      margin: Math.max(1, Math.round(size * (baseOptions.imageOptions.margin / baseOptions.width)))
    }
  };
  const rawQr = await new QRStyling(exportOptions).getRawData('png');
  const qrUrl = URL.createObjectURL(rawQr);
  try {
    const qrImage = await loadQrImage_(qrUrl);
    context.drawImage(qrImage, x, y, size, size);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('PNG encoding failed');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `QRCode-${state.profileData?.id || 'profile'}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } finally { URL.revokeObjectURL(qrUrl); }
}

// ═══════════════════════════════════════════════════════════════
// Analytics UI and data handling are implemented in analytics.js.

// ═══════════════════════════════════════════════════════════════
// INITIALIZATION
// ═══════════════════════════════════════════════════════════════

export function initializeForm() {
  setupFormEvents();
  setupNavigationProtection();
  initPhoneFormatting();
  setupAutoSaveToggle();
  addUnsavedChangesListener();
  setupLivePreviewEvents();
  setupPreviewHistory();
  
  initDraggableLinks(document.getElementById('socialLinksContainer'), () => {
    markUnsavedChanges();
    updateLivePreview();
  });
  
  setupPresetGradients();
  restoreAutoSavePreference();
  startStatusRefreshLoop();
  window.removeEventListener('beforeunload', handleBeforeUnload);
  window.addEventListener('beforeunload', handleBeforeUnload);
}

function setupFormEvents() {
  const form = document.getElementById('profileForm');
  form?.addEventListener('submit', handleSaveProfile);
  document.getElementById('cancelChangesBtn')?.addEventListener('click', cancelChanges);
  document.getElementById('uploadImageBtn')?.addEventListener('click', () => { document.getElementById('profilePicInput')?.click(); });
  document.getElementById('profilePicInput')?.addEventListener('change', handleProfilePicUpload);
  document.getElementById('uploadBgBtn')?.addEventListener('click', () => { document.getElementById('bgImageInput')?.click(); });
  document.getElementById('bgImageInput')?.addEventListener('change', handleBgImageUpload);
  const backgroundUrlDialog = document.getElementById('backgroundUrlDialog');
  const backgroundUrlInput = document.getElementById('backgroundImageUrl');
  document.getElementById('editBackgroundUrlBtn')?.addEventListener('click', () => {
    backgroundUrlDialog?.showModal();
    setTimeout(() => backgroundUrlInput?.focus({ preventScroll: true }), 80);
  });
  document.getElementById('backgroundUrlDoneBtn')?.addEventListener('click', () => backgroundUrlDialog?.close());
  backgroundUrlInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      backgroundUrlDialog?.close();
    }
  });
  backgroundUrlDialog?.addEventListener('click', (event) => {
    if (event.target === backgroundUrlDialog) backgroundUrlDialog.close();
  });
  document.getElementById('addSocialLink')?.addEventListener('click', addSocialLink);
  document.getElementById('socialLinksContainer')?.addEventListener('click', handleSocialLinkAction);
  document.getElementById('taglineInput')?.addEventListener('input', updateTaglineCounter);
  document.getElementById('addressInput')?.addEventListener('input', updateAddressCounter);
  setupBackgroundStyleEvents();
}

function cancelChanges() {
  if (!unsavedChanges || isSaving) return;
  unsavedChanges = false;
  renderProfileForm();
}

export async function promptUnsavedChanges() {
  if (!unsavedChanges) return true;
  const result = await Swal.fire({
    title: 'Unsaved Changes', text: 'You have unsaved changes. Are you sure you want to leave this page?',
    icon: 'warning', showCancelButton: true, confirmButtonColor: '#7c3aed', cancelButtonColor: '#d33',
    confirmButtonText: 'Leave', cancelButtonText: 'Stay', background: '#1e293b', color: '#f8fafc', backdrop: 'rgba(0, 0, 0, 0.8)'
  });
  return result.isConfirmed;
}

function setupNavigationProtection() {
  DOM.publicProfileLink?.addEventListener('click', async (e) => {
    if (unsavedChanges) { e.preventDefault(); const confirmed = await promptUnsavedChanges(); if (confirmed) window.location.href = DOM.publicProfileLink.href; }
  });
  const deleteLink = document.querySelector('a[href="https://termination.tccards.tn/"]');
  if (deleteLink) {
    deleteLink.addEventListener('click', async (e) => {
      if (unsavedChanges) { e.preventDefault(); const confirmed = await promptUnsavedChanges(); if (confirmed) window.location.href = deleteLink.href; }
    });
  }
}

function handleBeforeUnload(e) {
  if (unsavedChanges) { e.preventDefault(); e.returnValue = 'You have unsaved changes. Are you sure you want to leave?'; }
}

function setupBackgroundStyleEvents() {
  const typeInput = document.getElementById('backgroundType');
  const directionInput = document.getElementById('gradientDirection');
  const color1Input = document.getElementById('gradientColor1');
  const color2Input = document.getElementById('gradientColor2');
  const color3Input = document.getElementById('gradientColor3');
  const imageUrlInput = document.getElementById('backgroundImageUrl');
  const cardThemeInput = document.getElementById('cardTheme');

  const syncAll = () => {
    updateBackgroundInputsVisibility();
    updateBackgroundImagePreview();
    updateLivePreview();
    markUnsavedChanges();
  };

  [typeInput, directionInput, color1Input, color2Input, color3Input, imageUrlInput, cardThemeInput].forEach((input) => {
    if (!input) return;
    input.addEventListener('input', syncAll);
    input.addEventListener('change', syncAll);
  });

  // Template picker
  document.getElementById('templateGrid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-template]');
    if (!btn) return;
    document.getElementById('templateSelect').value = btn.dataset.template;
    document.querySelectorAll('#templateGrid .template-tile').forEach((tile) => {
      const selected = tile === btn;
      tile.classList.toggle('is-selected', selected);
      tile.classList.toggle('border-blue-500', selected);
      tile.classList.toggle('bg-blue-500/10', selected);
      tile.classList.toggle('border-gray-600', !selected);
      tile.classList.toggle('bg-gray-700', !selected);
    });
    syncAll();
  });

  // Accent color
  document.getElementById('accentColor')?.addEventListener('input', (e) => {
    delete e.target.dataset.unset;
    syncAll();
  });
  document.getElementById('resetAccentBtn')?.addEventListener('click', () => {
    const inp = document.getElementById('accentColor');
    if (inp) { inp.value = '#3b82f6'; inp.dataset.unset = '1'; }
    syncAll();
  });

  // Glass & blur sliders (+ "Auto" = unset = layout default)
  ['cardBlur', 'cardOpacity', 'bgBlur'].forEach((id) => {
    const slider = document.getElementById(id);
    const out = document.getElementById(`${id}Out`);
    if (!slider) return;
    slider.addEventListener('input', () => {
      delete slider.dataset.unset;
      if (out) out.textContent = slider.value + slider.dataset.unit;
      syncAll();
    });
    document.querySelector(`[data-auto="${id}"]`)?.addEventListener('click', () => {
      slider.dataset.unset = '1';
      // Keep the thumb position consistent with the "Auto" label so the
      // control doesn't visually lie about its value.
      if (slider.dataset.fallback !== undefined) slider.value = slider.dataset.fallback;
      if (out) out.textContent = 'Auto';
      syncAll();
    });
  });

  updateBackgroundInputsVisibility();
  updateBackgroundImagePreview();
}

function setupPresetGradients() {
  const container = document.getElementById('presetGradientsContainer');
  if (!container) return;

  const syncAll = () => {
    updateBackgroundInputsVisibility();
    updateLivePreview();
    markUnsavedChanges();
  };

  const presets = {
    ocean: ['#2b6777', '#c8d8e4', '#2b6777'],
    sunset: ['#ff512f', '#f09819', '#ff512f'],
    midnight: ['#000428', '#004e92', '#000428'],
    neon: ['#00c6ff', '#0072ff', '#00c6ff'],
    purple: ['#7c3aed', '#1d4ed8', '#0f172a']
  };

  container.querySelectorAll('button[data-gradient]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.gradient;
      const colors = presets[key];
      if (!colors) return;

      const color1Input = document.getElementById('gradientColor1');
      const color2Input = document.getElementById('gradientColor2');
      const color3Input = document.getElementById('gradientColor3');
      const typeInput = document.getElementById('backgroundType');

      if (color1Input && color2Input && color3Input && typeInput) {
        typeInput.value = 'gradient';
        color1Input.value = colors[0];
        color2Input.value = colors[1];
        color3Input.value = colors[2];
        syncAll();
      }
    });
  });
}

function updateBackgroundInputsVisibility() {
  const typeInput = document.getElementById('backgroundType');
  const gradientGroup = document.getElementById('gradientInputsGroup');
  const imageGroup = document.getElementById('imageInputsGroup');
  const directionGroup = document.getElementById('gradientDirectionGroup');
  const presetsContainer = document.getElementById('presetGradientsContainer');

  if (!typeInput || !gradientGroup || !imageGroup || !presetsContainer) return;

  const isGradient = typeInput.value !== 'image';

  gradientGroup.classList.toggle('hidden', !isGradient);
  imageGroup.classList.toggle('hidden', isGradient);
  presetsContainer.classList.toggle('hidden', !isGradient);
  if (directionGroup) { directionGroup.classList.toggle('hidden', !isGradient); }
  document.getElementById('bgBlurRow')?.classList.toggle('hidden', isGradient);
}

function updateBackgroundImagePreview() {
  const input = document.getElementById('backgroundImageUrl');
  const image = document.getElementById('backgroundImagePreview');
  const placeholder = document.getElementById('backgroundImagePlaceholder');
  const status = document.getElementById('bgImageStatus');
  const uploadLabel = document.getElementById('uploadBgLabel');
  if (!input || !image || !placeholder) return;

  const url = input.value.trim();
  let validUrl = false;
  try {
    const parsed = new URL(url);
    validUrl = parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (_) {}

  const showPlaceholder = () => {
    image.hidden = true;
    image.classList.add('hidden');
    placeholder.hidden = false;
    placeholder.classList.remove('hidden');
  };
  const showImage = () => {
    image.hidden = false;
    image.classList.remove('hidden');
    placeholder.hidden = true;
    placeholder.classList.add('hidden');
  };

  // Start hidden on a new URL so a broken image can't flash before onerror.
  image.onerror = () => {
    showPlaceholder();
    if (status && input.value.trim() === url) status.textContent = 'Preview unavailable';
  };
  image.onload = () => {
    if (input.value.trim() === url) showImage();
  };

  if (!validUrl) {
    image.removeAttribute('src');
    showPlaceholder();
  } else if (image.getAttribute('src') !== url) {
    image.hidden = true;
    image.classList.add('hidden');
    image.src = url;
  }

  if (status) status.textContent = validUrl ? 'Background image set' : 'No background image';
  if (uploadLabel) uploadLabel.textContent = validUrl ? ' Replace' : ' Upload';
}

function setupAutoSaveToggle() {
  const autoSaveBtn = document.getElementById('autoSaveToggle');
  autoSaveBtn?.addEventListener('click', () => toggleAutoSave());
}

function toggleAutoSave(forceState = null) {
  autoSaveEnabled = forceState === null ? !autoSaveEnabled : Boolean(forceState);
  localStorage.setItem(AUTO_SAVE_STORAGE_KEY, JSON.stringify(autoSaveEnabled));
  const autoSaveBtn = document.getElementById('autoSaveToggle');
  const span = autoSaveBtn?.querySelector('span');
  if (!autoSaveBtn || !span) return;
  if (autoSaveEnabled) {
    autoSaveBtn.classList.remove('bg-gray-700', 'hover:bg-gray-600');
    autoSaveBtn.classList.add('bg-blue-600', 'hover:bg-blue-700');
    span.textContent = 'Auto-save: On';
    showSaveStatus('Auto-save enabled', 'text-blue-400');
    triggerAutoSave();
  } else {
    autoSaveBtn.classList.remove('bg-blue-600', 'hover:bg-blue-700');
    autoSaveBtn.classList.add('bg-gray-700', 'hover:bg-gray-600');
    span.textContent = 'Auto-save: Off';
    showSaveStatus('Auto-save disabled', 'text-gray-300');
  }
}

function restoreAutoSavePreference() {
  try {
    const stored = localStorage.getItem(AUTO_SAVE_STORAGE_KEY);
    if (stored === null) {
      // No saved preference: force the "Off" styling so the button has a
      // proper background instead of looking like plain text.
      toggleAutoSave(false);
      return;
    }
    toggleAutoSave(JSON.parse(stored));
  } catch (_) {
    toggleAutoSave(false);
  }
}

function startStatusRefreshLoop() {
  if (statusRefreshInterval) clearInterval(statusRefreshInterval);
  statusRefreshInterval = setInterval(() => {
    if (window.matchMedia('(max-width: 639px)').matches && statusDismissed) return;
    if (unsavedChanges || isSaving || !lastSavedAt) return;
    showSaveStatus(`Last saved ${formatRelativeTime(lastSavedAt)}`, 'text-green-400');
  }, 15000);
}

function triggerAutoSave() {
  if (!autoSaveEnabled || !unsavedChanges) return;
  if (!debouncedAutoSave) {
    debouncedAutoSave = debounce(async () => {
      const form = document.getElementById('profileForm');
      const nameInput = document.getElementById('nameInput');
      if (!form || isSaving || !unsavedChanges) return;
      if (!nameInput?.value.trim()) { showSaveStatus('Auto-save paused: Name is required', 'text-yellow-400'); return; }
      await handleSaveProfile({ preventDefault: () => {}, target: form, isAutoSave: true });
    }, 2200);
  }
  debouncedAutoSave();
}

async function handleProfilePicUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  if (!validTypes.includes(file.type)) {
    await showAlert('error', 'Invalid File', 'Please upload a JPG, PNG, GIF, or WEBP image');
    event.target.value = ''; return;
  }
  if (file.size > 2 * 1024 * 1024) {
    await showAlert('error', 'File Too Large', 'Maximum file size is 2MB');
    event.target.value = ''; return;
  }
  try {
    updateProfilePicStatus('Uploading...', 'text-blue-400');
    const url = await uploadToCloudinary(file);
    document.getElementById('profilePicUrl').value = url;
    updateProfilePicStatus('Uploaded successfully!', 'text-green-400');
    markUnsavedChanges();
    updateLivePreview();
    triggerAutoSave();
  } catch (error) {
    console.error('Upload failed:', error);
    updateProfilePicStatus('Upload failed', 'text-red-400');
    await showAlert('error', 'Upload Failed', 'Failed to upload image. Please try again.');
  }
}

async function handleBgImageUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  if (!validTypes.includes(file.type)) {
    await showAlert('error', 'Invalid File', 'Please upload a JPG, PNG, GIF, or WEBP image');
    event.target.value = ''; return;
  }
  if (file.size > 2 * 1024 * 1024) {
    await showAlert('error', 'File Too Large', 'Maximum file size is 2MB');
    event.target.value = ''; return;
  }
  try {
    updateBgStatus('Uploading...', 'text-blue-400');
    const url = await uploadToCloudinary(file);
    const bgUrlInput = document.getElementById('backgroundImageUrl');
    if (bgUrlInput) bgUrlInput.value = url;
    const bgTypeSelect = document.getElementById('backgroundType');
    if (bgTypeSelect) bgTypeSelect.value = 'image';
    updateBackgroundInputsVisibility();
    updateBackgroundImagePreview();
    updateBgStatus('Uploaded successfully', 'text-green-400');
    markUnsavedChanges();
    updateLivePreview();
    triggerAutoSave();
  } catch (error) {
    console.error('Bg upload failed:', error);
    updateBgStatus('Upload failed', 'text-red-400');
    await showAlert('error', 'Upload Failed', 'Failed to upload background image. Please try again.');
  }
}

function updateProfilePicStatus(message, className) {
  const statusEl = document.getElementById('profilePicStatus');
  statusEl.textContent = message;
  statusEl.className = `text-sm truncate max-w-xs ${className}`;
}

function updateBgStatus(message, className) {
  const statusEl = document.getElementById('bgImageStatus');
  if (statusEl) {
    statusEl.textContent = message;
    statusEl.className = `text-xs block mt-1 ${className}`;
  }
}

async function uploadToCloudinary(file) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", "preset");
  const response = await fetch("https://api.cloudinary.com/v1_1/dufg7fm4stt/image/upload", { method: "POST", body: formData });
  if (!response.ok) throw new Error(`Upload failed: ${response.statusText}`);
  const data = await response.json();
  if (!data.secure_url) throw new Error("No secure URL returned from Cloudinary");
  return data.secure_url;
}

function initPhoneFormatting() {
  const phoneInput = document.getElementById('phoneInput');
  if (!phoneInput) return;
  phoneInput.addEventListener('input', (e) => {
    let numbers = e.target.value.replace(/\D/g, '');
    if (!numbers) { e.target.value = ''; return; }
    const formatted = numbers.match(/.{1,3}/g)?.join(' ') || numbers;
    e.target.value = '+' + formatted;
    markUnsavedChanges();
  });
}

function updateTaglineCounter() {
  const input = document.getElementById('taglineInput');
  const counter = document.getElementById('taglineCounter');
  if (!input || !counter) return;
  const remaining = 120 - input.value.length;
  counter.textContent = remaining;
  counter.className = remaining < 20 ? 'text-yellow-400' : 'text-gray-400';
  markUnsavedChanges();
}
function updateAddressCounter() {
  const input = document.getElementById('addressInput');
  const counter = document.getElementById('addressCounter');
  if (!input || !counter) return;
  const remaining = 50 - input.value.length;
  counter.textContent = remaining;
  counter.className = remaining < 5 ? 'text-yellow-400' : 'text-gray-400';
  markUnsavedChanges();
}

function addSocialLink() {
  const container = document.getElementById('socialLinksContainer');
  if (!container) return;
  const currentCount = container.querySelectorAll('input').length;
  if (currentCount >= CONFIG.maxSocialLinks) {
    showAlert('info', 'Maximum Reached', `You can add up to ${CONFIG.maxSocialLinks} social links.`, { timer: 3000, showConfirmButton: false });
    return;
  }
  const div = document.createElement('div');
  div.className = 'social-link-item flex flex-row w-full items-center justify-between gap-1.5 md:gap-2 p-1.5 md:p-2 bg-gray-700/50 md:bg-gray-700 rounded-lg md:rounded-xl border border-gray-600/30 md:border-transparent';
  div.innerHTML = `
    <button type="button" class="handle text-gray-400 hover:text-gray-300 cursor-grab active:cursor-grabbing p-1 transition-colors w-6 md:w-8 text-center" title="Drag to reorder">
      <i class="fas fa-grip-vertical"></i>
    </button>
    <input type="url" name="socialLinks" placeholder="https://example.com" class="flex-1 min-w-0 bg-transparent border-0 border-b-2 border-transparent focus:border-purple-500 px-1 py-1 text-sm md:text-base text-white placeholder-gray-500 transition-colors outline-none truncate">
    <button type="button" class="remove-social-link text-red-400 hover:text-red-300 p-1 transition-colors w-6 md:w-8 text-center">
      <i class="fas fa-times"></i>
    </button>
  `;
  container.appendChild(div);
  updateRemainingLinks();
  markUnsavedChanges();
}

function handleSocialLinkAction(event) {
  const removeButton = event.target.closest('.remove-social-link');
  if (!removeButton) return;

  const linkItem = removeButton.closest('.social-link-item');
  if (!linkItem) return;

  linkItem.remove();
  updateRemainingLinks();
  updateLivePreview();
  markUnsavedChanges();
}

function capturePreviewState() {
  const state = {};
  ['nameInput', 'taglineInput', 'phoneInput', 'addressInput', 'profilePicUrl', 'backgroundType', 'gradientDirection', 'gradientColor1', 'gradientColor2', 'gradientColor3', 'backgroundImageUrl', 'cardTheme', 'templateSelect', 'accentColor', 'cardBlur', 'cardOpacity', 'bgBlur'].forEach((id) => {
    const input = document.getElementById(id);
    if (!input) return;
    state[id] = { value: input.value, unset: input.dataset.unset === '1' };
  });
  state.socialLinks = Array.from(document.querySelectorAll('input[name="socialLinks"]')).map((input) => input.value);
  return state;
}

function previewStatesMatch(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function updatePreviewHistoryButtons() {
  document.getElementById('undoPreviewBtn')?.toggleAttribute('disabled', previewHistoryIndex <= 0);
  document.getElementById('redoPreviewBtn')?.toggleAttribute('disabled', previewHistoryIndex >= previewHistory.length - 1);
}

function recordPreviewState() {
  if (restoringPreviewState) return;
  const nextState = capturePreviewState();
  const currentState = previewHistory[previewHistoryIndex];
  if (currentState && previewStatesMatch(currentState, nextState)) return;
  previewHistory = previewHistory.slice(0, previewHistoryIndex + 1);
  previewHistory.push(nextState);
  previewHistoryIndex = previewHistory.length - 1;
  updatePreviewHistoryButtons();
}

function schedulePreviewHistoryState() {
  clearTimeout(previewHistoryTimer);
  previewHistoryTimer = setTimeout(recordPreviewState, 250);
}

function setSocialLinks(values) {
  const container = document.getElementById('socialLinksContainer');
  if (!container) return;
  container.innerHTML = values.map((value) => `
    <div class="social-link-item flex flex-row w-full items-center justify-between gap-1.5 md:gap-2 p-1.5 md:p-2 bg-gray-700/50 md:bg-gray-700 rounded-lg md:rounded-xl border border-gray-600/30 md:border-transparent">
      <button type="button" class="handle text-gray-400 hover:text-gray-300 cursor-grab active:cursor-grabbing p-1 transition-colors w-6 md:w-8 text-center" title="Drag to reorder"><i class="fas fa-grip-vertical"></i></button>
      <input type="url" name="socialLinks" value="${escapeHtml(value)}" class="flex-1 min-w-0 bg-transparent border-0 border-b-2 border-transparent focus:border-purple-500 px-1 py-1 text-sm md:text-base text-white placeholder-gray-500 transition-colors outline-none truncate" placeholder="https://example.com">
      <button type="button" class="remove-social-link text-red-400 hover:text-red-300 p-1 transition-colors w-6 md:w-8 text-center"><i class="fas fa-times"></i></button>
    </div>
  `).join('');
  updateRemainingLinks();
}

function applyPreviewState(nextState) {
  restoringPreviewState = true;
  Object.entries(nextState).forEach(([id, field]) => {
    if (id === 'socialLinks') return;
    const input = document.getElementById(id);
    if (!input) return;
    input.value = field.value;
    input.dataset.unset = field.unset ? '1' : '';
    if (!field.unset) delete input.dataset.unset;
  });
  setSocialLinks(nextState.socialLinks || []);
  updateBackgroundInputsVisibility();
  updateBackgroundImagePreview();
  updateLivePreview();
  restoringPreviewState = false;
  markUnsavedChanges();
  updatePreviewHistoryButtons();
}

function movePreviewHistory(direction) {
  const nextIndex = previewHistoryIndex + direction;
  if (nextIndex < 0 || nextIndex >= previewHistory.length) return;
  previewHistoryIndex = nextIndex;
  applyPreviewState(previewHistory[previewHistoryIndex]);
}

function setupPreviewHistory() {
  savedPreviewState = capturePreviewState();
  previewHistory = [savedPreviewState];
  previewHistoryIndex = 0;
  document.getElementById('undoPreviewBtn')?.addEventListener('click', () => movePreviewHistory(-1));
  document.getElementById('redoPreviewBtn')?.addEventListener('click', () => movePreviewHistory(1));
  updatePreviewHistoryButtons();
}

function setupLivePreviewEvents() {
  const form = document.getElementById('profileForm');
  if (!form) return;
  const refreshPreview = () => {
    updateLivePreview();
    schedulePreviewHistoryState();
  };
  form.addEventListener('input', refreshPreview);
  form.addEventListener('change', refreshPreview);
}

function updateRemainingLinks() {
  const container = document.getElementById('socialLinksContainer');
  const count = container?.querySelectorAll('input').length || 0;
  const remaining = CONFIG.maxSocialLinks - count;
  const statusEl = container?.nextElementSibling;
  if (statusEl) {
    statusEl.textContent = `${remaining} links remaining`;
    statusEl.className = `text-xs ${remaining < 3 ? 'text-yellow-400' : 'text-gray-400'} mt-2`;
  }
}

function addUnsavedChangesListener() {
  const form = document.getElementById('profileForm');
  form?.addEventListener('input', markUnsavedChanges);
}

function markUnsavedChanges() {
  unsavedChanges = !savedPreviewState || !previewStatesMatch(capturePreviewState(), savedPreviewState);
  document.getElementById('cancelChangesBtn')?.classList.toggle('hidden', !unsavedChanges);
  if (unsavedChanges) {
    showSaveStatus('Unsaved changes', 'text-yellow-400');
    triggerAutoSave();
  } else {
    showSaveStatus('Changes reverted', 'text-green-400');
  }
}

// ═══════════════════════════════════════════════════════════════
// SAVE (POST so large payloads reach the backend)
// ═══════════════════════════════════════════════════════════════
async function handleSaveProfile(e) {
  e?.preventDefault?.();
  const isAutoSaveRun = Boolean(e?.isAutoSave);
  const form = e?.target || document.getElementById('profileForm');
  if (!form || isSaving) return;

  const submitBtn = form.querySelector('button[type="submit"]');
  const saveSpinner = document.getElementById('saveSpinner');
  const cancelBtn = document.getElementById('cancelChangesBtn');
  const nameInput = document.getElementById('nameInput');

  if (!nameInput.value.trim()) {
    nameInput.classList.add('border-red-500');
    if (isAutoSaveRun) { showSaveStatus('Auto-save paused: Name is required', 'text-yellow-400'); return; }
    await showAlert('error', 'Validation Error', 'Name is required');
    nameInput.focus();
    return;
  }

  const profilePicUrl = document.getElementById('profilePicUrl').value.trim();
  let style;
  try {
    style = readStyleFromForm().style;
  } catch (error) {
    await showAlert('error', 'Invalid Background URL', error.message);
    return;
  }

  const socialLinks = Array.from(document.querySelectorAll('input[name="socialLinks"]'))
    .map(input => input.value.trim())
    .filter(link => link && isValidUrl(link));

  const updateData = {
    name:            nameInput.value.trim(),
    tagline:         document.getElementById('taglineInput').value.trim(),
    phone:           document.getElementById('phoneInput').value.trim(),
    address:         document.getElementById('addressInput').value.trim(),
    profilePic:      profilePicUrl,
    socialLinks:     socialLinks,
    style
  };

  const previousProfilePic = state.profileData?.profilePic      || '';
  const previewStateAtSave = capturePreviewState();

  try {
    isSaving = true;
    submitBtn.disabled = true;
    if (cancelBtn) cancelBtn.disabled = true;
    saveSpinner.classList.remove('hidden');
    showSaveStatus(isAutoSaveRun ? 'Auto-saving changes...' : 'Saving changes...', 'text-blue-400');

    // 1) Verify session
    const verifyResponse = await fetch(CONFIG.googleEditUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'verify_session', token: state.currentUser.sessionToken })
    });
    if (!verifyResponse.ok) throw new Error(`Session check failed (${verifyResponse.status})`);
    const sessionData = await verifyResponse.json();
    if (!sessionData.valid) throw new Error('SESSION_EXPIRED');

    // 2) POST the payload
    const payload = {
      action: 'update_profile',
      token: state.currentUser.sessionToken,
      email: state.currentUser.email,
      previousProfilePic,
      data: updateData
    };

    const updateResponse = await fetch(CONFIG.googleEditUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });

    if (!updateResponse.ok) throw new Error(`Save request failed (${updateResponse.status})`);
    const result = await updateResponse.json();
    if (result.status !== 'success') throw new Error(result.message || 'Save failed');

    // 3) Update local state
    savedPreviewState = previewStateAtSave;
    unsavedChanges = !previewStatesMatch(capturePreviewState(), savedPreviewState);
    document.getElementById('cancelChangesBtn')?.classList.toggle('hidden', !unsavedChanges);
    lastSavedAt = Date.now();
    state.profileData = { ...state.profileData, ...updateData };
    localStorage.setItem('profileEditorProfile', JSON.stringify(state.profileData));
    
    const saveMessage = unsavedChanges
      ? 'Saved. Newer edits still need saving.'
      : isAutoSaveRun
        ? 'Auto-saved. Already-open profiles may update within 5 minutes; newly opened profiles update immediately.'
        : 'Saved successfully. Already-open profiles may update within 5 minutes; newly opened profiles update immediately.';
    showSaveStatus(saveMessage, unsavedChanges ? 'text-yellow-400' : 'text-green-400');

    updateSidebar();
    updatePublicProfileLink();

  } catch (error) {
    console.error('❌ Save error:', error);
    if (error.message.includes('SESSION_EXPIRED')) {
      await showAlert('error', 'Session Expired', 'Please log in again');
      logout();
      return;
    }
    if (!isAutoSaveRun) {
      await showAlert('error', 'Save Failed', error.message || 'Failed to save changes. Please try again.');
    }
    showSaveStatus('Failed to save changes', 'text-red-400');
  } finally {
    isSaving = false;
    submitBtn.disabled = false;
    if (cancelBtn?.isConnected) cancelBtn.disabled = false;
    saveSpinner.classList.add('hidden');
    if (unsavedChanges && autoSaveEnabled) triggerAutoSave();
  }
}

function showSaveStatus(message, className = '') {
  const statusEl = document.getElementById('saveStatus');
  if (!statusEl) return;
  const isMobile = window.matchMedia('(max-width: 639px)').matches;
  statusDismissed = false;
  if (statusEl.timeoutId) clearTimeout(statusEl.timeoutId);
  const statusIcon = className.includes('green') ? 'fa-circle-check' : className.includes('blue') ? 'fa-rotate' : className.includes('yellow') ? 'fa-triangle-exclamation' : className.includes('red') ? 'fa-circle-xmark' : 'fa-circle-info';
  statusEl.innerHTML = `<div class="flex items-center justify-between gap-3 transition-all duration-300 w-full"><span class="inline-flex items-center gap-2"><i class="fa-solid ${statusIcon}" aria-hidden="true"></i><span>${message}</span></span><button type="button" class="save-status-close text-gray-400 hover:text-white" aria-label="Close save status"><i class="fas fa-xmark" aria-hidden="true"></i></button></div>`;
  statusEl.querySelector('.save-status-close')?.addEventListener('click', () => {
    clearTimeout(statusEl.mobileTimeoutId);
    clearTimeout(statusEl.timeoutId);
    statusDismissed = true;
    statusEl.classList.remove('is-visible');
    statusEl.classList.add('is-dismissed');
  });
  const toneClass = className.includes('green') ? 'bg-green-900/20 border-green-600/30' : className.includes('blue') ? 'bg-blue-900/20 border-blue-600/30' : className.includes('yellow') ? 'bg-yellow-900/20 border-yellow-600/30' : className.includes('red') ? 'bg-red-900/20 border-red-600/30' : 'bg-gray-900/40 border-gray-700';
  statusEl.className = `save-status-toast text-sm min-h-[44px] px-3 py-2 rounded-lg border transition-all duration-300 ${className} ${toneClass}`;
  if (!isMobile && (className.includes('green') || className.includes('blue'))) {
    statusEl.timeoutId = setTimeout(() => {
      if (unsavedChanges) { showSaveStatus('Unsaved changes', 'text-yellow-400'); return; }
      if (lastSavedAt) { showSaveStatus(`Last saved ${formatRelativeTime(lastSavedAt)}`, 'text-green-400'); return; }
      statusEl.innerHTML = '';
      statusEl.className = 'save-status-toast text-sm min-h-[44px] px-3 py-2 rounded-lg border border-gray-700 bg-gray-900/40 text-gray-300';
    },1000);
  }

  if (isMobile) {
    statusEl.classList.remove('is-dismissed');
    statusEl.classList.add('is-visible');
    clearTimeout(statusEl.mobileTimeoutId);
    statusEl.mobileTimeoutId = setTimeout(() => {
      statusEl.classList.remove('is-visible');
      statusEl.classList.add('is-dismissed');
    }, 5000);
  }
}

function formatRelativeTime(timestamp) {
  const seconds = Math.max(1, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function escapeHtml(unsafe) {
  if (!unsafe) return '';
  return unsafe.toString().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

function isValidUrl(string) {
  try {
    const url = new URL(string);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch (_) {
    return false;
  }
}
