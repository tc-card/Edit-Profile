export function renderBentoCard(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  // 1. Define Tabs and Content data matching your analytics
  const TABS = [
    {
      id: "visits",
      label: "Visits",
      icon: "fa-chart-line",
      header: "Profile Visits",
      description: "Daily summary of profile opens.",
    },
    {
      id: "clicks",
      label: "Clicks",
      icon: "fa-arrow-pointer",
      badge: "12",
      header: "Link Clicks",
      description: "Domains people clicked most.",
    },
    {
      id: "actions",
      label: "Actions",
      icon: "fa-address-book",
      header: "Contact Actions",
      description: "Emails, phones, and location taps.",
    },
    {
      id: "shares",
      label: "Shares",
      icon: "fa-share-nodes",
      header: "Shares & Copies",
      description: "Times your card was shared.",
    },
  ];

  // 2. Helper to generate the inner content based on active tab
  const getContentHTML = (tabId) => {
    switch (tabId) {
      case "visits":
        return `
          <div class="flex flex-col gap-3 h-full animate-[fadeIn_0.3s_ease-out]">
            <div class="relative p-3.5 rounded-xl border border-zinc-800 bg-gradient-to-br from-zinc-900 to-zinc-900/50 overflow-hidden">
              <div class="flex flex-col gap-2 relative z-10">
                <div class="flex items-center justify-between">
                  <span class="text-[9px] font-medium text-zinc-400">Total Visits</span>
                  <i class="fas fa-arrow-up-right text-[10px] text-orange-400"></i>
                </div>
                <div class="flex flex-col gap-0.5">
                  <span class="text-xl font-medium tracking-tight text-white">1,248</span>
                  <div class="w-full h-1 bg-zinc-800 rounded-full overflow-hidden mt-1">
                    <div class="h-full bg-orange-500 rounded-full w-[84%]"></div>
                  </div>
                </div>
                <span class="text-[9px] text-zinc-500">+12% from last month</span>
              </div>
              <div class="absolute -right-2 -bottom-2 opacity-5 scale-150 rotate-12 text-white">
                <i class="fas fa-chart-line text-[64px]"></i>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div class="p-3 rounded-xl border border-zinc-800 bg-zinc-900/50 flex items-center justify-between">
                <div class="flex flex-col">
                  <span class="text-[10px] font-medium text-white">842</span>
                  <span class="text-[8px] text-zinc-500 uppercase font-medium">Unique</span>
                </div>
                <i class="fas fa-user text-[14px] opacity-20 text-white"></i>
              </div>
              <div class="p-3 rounded-xl border border-zinc-800 bg-zinc-900/50 flex items-center justify-between">
                <div class="flex flex-col">
                  <span class="text-[10px] font-medium text-white">Nov 19</span>
                  <span class="text-[8px] text-zinc-500 uppercase font-medium">Peak Day</span>
                </div>
                <i class="fas fa-calendar text-[14px] opacity-20 text-white"></i>
              </div>
            </div>
          </div>`;

      case "clicks":
        return `
          <div class="flex flex-col h-full not-prose animate-[fadeIn_0.3s_ease-out]">
            <div class="rounded-xl border border-zinc-800 overflow-hidden flex flex-col h-full bg-zinc-900/50">
              <div class="bg-zinc-800/30 px-3 py-2 border-b border-zinc-800 flex items-center justify-between">
                <span class="text-[9px] font-semibold text-zinc-400 uppercase tracking-wider">Popular Links</span>
                <i class="fas fa-search text-[10px] text-zinc-500"></i>
              </div>
              <div class="p-1 flex flex-col gap-0.5">
                ${[
                  { label: "linkedin.com/in/john", count: "450", color: "bg-blue-400" },
                  { label: "portfolio.john.com", count: "210", color: "bg-emerald-400" },
                  { label: "twitter.com/johndoe", count: "120", color: "bg-sky-400" },
                  { label: "instagram.com/johndoe", count: "120", color: "bg-sky-400" },
                ].map((link) => `
                  <div class="flex items-center gap-3 p-2 rounded-lg hover:bg-zinc-800/50 transition-colors group cursor-pointer">
                    <div class="w-6 h-6 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center relative">
                      <i class="fas fa-link text-[10px] text-zinc-400"></i>
                      <div class="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-zinc-900 ${link.color}"></div>
                    </div>
                    <div class="flex flex-col min-w-0 flex-1">
                      <span class="text-[10px] font-medium text-white truncate">${link.label}</span>
                    </div>
                    <div class="text-[9px] text-zinc-400 font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                      ${link.count} clicks
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>`;

      case "actions":
        return `
          <div class="flex flex-col gap-3 h-full animate-[fadeIn_0.3s_ease-out]">
            <div class="grid grid-cols-2 gap-3">
              ${[
                { title: "Email Taps", desc: "Direct emails", count: "150", icon: "fa-envelope" },
                { title: "Phone Calls", desc: "Direct dials", count: "80", icon: "fa-phone" },
                { title: "Location Taps", desc: "Map views", count: "80", icon: "fa-map-marker-alt" },
                { title: "Shares", desc: "Share Link", count: "80", icon: "fa-share-dots" },
                
              ].map((card) => `
                <div class="p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/50 flex flex-col gap-3 relative overflow-hidden group">
                  <div class="flex flex-col gap-1 z-10">
                    <span class="text-[12px] font-medium text-white leading-tight">${card.title}</span>
                    <span class="text-[9px] text-zinc-400 leading-tight">${card.desc}</span>
                  </div>
                  <div class="w-fit flex items-center gap-1.5 px-2 py-1 rounded-md bg-zinc-800 text-white text-[8px] font-semibold z-10">
                    ${card.count} total
                  </div>
                </div>
              `).join('')}
            </div>
            <div class="mt-auto p-3 rounded-xl bg-zinc-900/30 border border-zinc-800/50 flex items-center justify-between">
              <div class="flex items-center gap-2">
                <div class="p-1 px-1.5 rounded-md bg-zinc-800 border border-zinc-700">
                  <i class="fas fa-map-marker-alt text-[10px] text-zinc-400"></i>
                </div>
                <span class="text-[9px] text-zinc-400 font-medium">Location Taps</span>
              </div>
              <span class="text-[10px] font-medium text-white">45</span>
            </div>
          </div>`;

      case "shares":
        return `
          <div class="flex flex-col gap-3 h-full overflow-hidden animate-[fadeIn_0.3s_ease-out]">
            <div class="flex-1 rounded-xl border border-zinc-800 flex flex-col bg-zinc-900/50 overflow-hidden">
              <div class="bg-zinc-800/30 px-3 py-2 border-b border-zinc-800 flex items-center justify-between">
                <span class="text-[9px] font-semibold text-zinc-400 uppercase tracking-wider">Engagement</span>
                <i class="fas fa-database text-[12px] text-zinc-500"></i>
              </div>
              <div class="flex-1 p-1 overflow-y-auto">
                ${[
                  { action: "Card Shared via Link", count: "35", type: "Link" },
                  { action: "Contact Details Copied", count: "28", type: "Copy" },
                  { action: "QR Code Scanned", count: "112", type: "QR" },
                ].map((item) => `
                  <div class="flex items-center gap-2.5 p-2 rounded-lg hover:bg-zinc-800/50 transition-colors cursor-pointer group">
                    <div class="w-6 h-6 rounded-md bg-zinc-800 border border-zinc-700 flex items-center justify-center text-zinc-400 group-hover:text-orange-400 transition-colors">
                      <i class="fas fa-share-nodes text-[10px]"></i>
                    </div>
                    <div class="flex flex-col min-w-0 flex-1">
                      <span class="text-[10px] font-medium text-white truncate">${item.action}</span>
                      <span class="text-[8px] text-zinc-500 uppercase">${item.type}</span>
                    </div>
                    <span class="text-[10px] font-medium text-white">${item.count}</span>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>`;
      default:
        return "";
    }
  };

  // 3. Inject the main structure
  container.innerHTML = `
    <div class="flex items-center justify-center w-full antialiased">
      <div class="group relative w-full max-w-xl overflow-hidden rounded-3xl sm:rounded-[2rem] border border-zinc-800 bg-zinc-950 shadow-2xl transition-all duration-500 hover:-translate-y-1 m-0">
        
        <div class="p-4 space-y-1.5 z-10 relative">
          <h2 class="text-xs text-zinc-500 uppercase tracking-widest font-semibold">Analytics Dashboard</h2>
          <p class="text-lg sm:text-2xl text-white font-medium leading-snug max-w-[480px]">
            Manage, and monitor your digital business cards with ease.
          </p>
        </div>

        <div class="relative w-full h-[260px] sm:h-[370px] overflow-hidden rounded-2xl sm:rounded-[2rem]">
          
          <!-- Background Layer -->
          <div class="absolute top-14 left-10 w-full h-full bg-zinc-800/50 rounded-3xl border border-zinc-800/80 opacity-80" />
          
          <!-- Foreground Window Layer -->
          <div class="absolute top-10 left-10 w-full h-full bg-zinc-950 rounded-tl-3xl shadow-xl flex flex-col overflow-hidden ring-[6px] ring-zinc-800/80">
            
            <!-- Browser Header -->
            <div class="px-5 py-4 rounded-tl-3xl border-b border-zinc-800 flex items-center relative bg-zinc-900/50 backdrop-blur-sm">
              <div class="flex gap-1.5">
                <div class="w-2 h-2 rounded-full bg-zinc-700"></div>
                <div class="w-2 h-2 rounded-full bg-zinc-700"></div>
                <div class="w-2 h-2 rounded-full bg-zinc-700"></div>
              </div>
              <div class="absolute left-1/2 -translate-x-1/2 flex items-center gap-2">
                <span class="text-xs text-zinc-500 uppercase tracking-widest font-medium">Workspace</span>
              </div>
            </div>

            <div class="flex flex-1 overflow-hidden">
              
              <!-- Sidebar Tabs -->
              <div class="w-36 border-r border-zinc-800/50 p-2 flex flex-col gap-1 pt-6 bg-zinc-900/20" id="bento-sidebar">
                ${TABS.map((tab) => `
                  <button data-tab="${tab.id}" class="bento-tab relative flex items-center gap-1.5 p-2 rounded-xl text-xs transition-colors cursor-pointer text-zinc-400 hover:text-white">
                    <i class="fas ${tab.icon} z-20 shrink-0 relative text-[13px]"></i>
                    <span class="truncate z-20 relative font-medium">${tab.label}</span>
                    ${tab.badge ? `
                      <span class="ml-auto text-[8px] leading-none py-0.5 px-1 rounded-md tabular-nums transition-all z-20 relative bg-zinc-800 text-zinc-400 border border-transparent">
                        ${tab.badge}
                      </span>
                    ` : ''}
                  </button>
                `).join('')}
              </div>

              <!-- Main Content Area -->
              <div class="flex-1 bg-zinc-950 p-5 pt-4 flex flex-col gap-4 overflow-hidden relative">
                <header class="flex flex-col gap-0.5">
                  <h3 class="text-xs font-semibold text-white tracking-tight line-clamp-1 uppercase opacity-60" id="bento-header">Profile Visits</h3>
                  <p class="text-[10px] text-zinc-400 font-normal leading-tight line-clamp-1" id="bento-desc">Daily summary of profile opens.</p>
                </header>

                <div id="bento-content" class="flex-1"></div>

                <!-- Gradient Fade at bottom -->
                <div class="absolute bottom-0 left-0 right-0 h-10 bg-gradient-to-t from-zinc-950 to-transparent pointer-events-none z-20"></div>
              </div>

            </div>
          </div>
        </div>
      </div>
    </div>
    
    <style>
      @keyframes fadeIn {
        from { opacity: 0; transform: translateY(6px); filter: blur(2px); }
        to { opacity: 1; transform: translateY(0); filter: blur(0); }
      }
      .bento-tab.active {
        color: #ffffff;
        background-color: #27272a; /* zinc-800 */
        border: 1px solid #3f3f46; /* zinc-700 */
      }
      .bento-tab.active .badge-active {
        background-color: rgba(249, 115, 22, 0.1) !important; /* orange-500/10 */
        color: #fb923c !important; /* orange-400 */
        border-color: rgba(249, 115, 22, 0.2) !important;
      }
      .bento-tab .active-pill {
        position: absolute;
        left: 0;
        width: 2px;
        height: 1rem;
        border-radius: 9999px;
        background-color: #fb923c; /* orange-400 */
        z-index: 30;
        opacity: 0;
        transition: opacity 0.2s;
      }
      .bento-tab.active .active-pill {
        opacity: 1;
      }
    </style>
  `;

  // 4. Add Interaction Logic
  const tabs = container.querySelectorAll('.bento-tab');
  const header = container.querySelector('#bento-header');
  const desc = container.querySelector('#bento-desc');
  const content = container.querySelector('#bento-content');

  // Add the pill element to each tab dynamically
  tabs.forEach(tab => {
    const pill = document.createElement('div');
    pill.className = 'active-pill';
    tab.appendChild(pill);
  });

  const switchTab = (tabId) => {
    const tabData = TABS.find(t => t.id === tabId);
    if (!tabData) return;

    // Update active classes
    tabs.forEach(tab => {
      const isActive = tab.dataset.tab === tabId;
      tab.classList.toggle('active', isActive);
      
      // Update badge styling if it exists
      const badge = tab.querySelector('span:not(.truncate)');
      if (badge) {
        badge.classList.toggle('badge-active', isActive);
      }
    });

    // Update Header
    header.textContent = tabData.header;
    desc.textContent = tabData.description;

    // Update Content with a tiny stagger/fade effect
    content.innerHTML = getContentHTML(tabId);
  };

  // Attach click listeners
  tabs.forEach(tab => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });

  // Initialize first tab
  switchTab(TABS[0].id);
}