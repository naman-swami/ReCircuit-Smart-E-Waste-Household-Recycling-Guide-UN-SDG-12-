// ReCircuit v3 — js/shared.js
// State persistence, Cmd/Ctrl+K Command Palette, Achievements, Scroll Reveal, Dark Mode, Mobile Dock & Live Telemetry

const STORAGE_KEYS = {
  MANIFEST: 'recircuit_manifest_v3',
  REGION: 'recircuit_region_v3',
  THEME: 'recircuit_theme_v3',
  ACHIEVEMENTS: 'recircuit_achievements_v3',
  VISIT_LOG: 'recircuit_visits_v3',
  NIST_CHECKS: 'recircuit_nist_checks_v3',
  SAFETY_SIGNOFF: 'recircuit_safety_signoff_v3'
};

const ALL_ACHIEVEMENTS = [
  { id: 'first_item', label: 'First Step', icon: 'flag', desc: 'Added your first device to the Drop-Off Manifest' },
  { id: 'collector', label: 'Responsible Collector', icon: 'package-check', desc: 'Queued 5+ items for certified recycling' },
  { id: 'diversifier', label: 'Stream Diversifier', icon: 'layers', desc: 'Sorted 4+ distinct e-waste categories' },
  { id: 'urban_miner', label: 'Urban Miner', icon: 'pickaxe', desc: 'Staged 10+ devices for critical mineral recovery' },
  { id: 'data_guardian', label: 'Data Wipe Pro', icon: 'shield-check', desc: 'Completed a NIST SP 800-88 wipe checklist' },
  { id: 'myth_buster', label: 'SDG 12 Champion', icon: 'trophy', desc: 'Scored 5/6 or higher on the Wish-Cycling Quiz' }
];

function safeRead(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch (e) {
    return fallback;
  }
}

function safeWrite(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch (e) {}
}

// =================== APP STATE ===================
const AppState = {
  region: safeRead(STORAGE_KEYS.REGION, 'IN'),
  manifest: safeRead(STORAGE_KEYS.MANIFEST, []),
  theme: safeRead(STORAGE_KEYS.THEME, 'light'),
  achievements: safeRead(STORAGE_KEYS.ACHIEVEMENTS, []),
  visits: safeRead(STORAGE_KEYS.VISIT_LOG, {}),

  saveManifest() {
    safeWrite(STORAGE_KEYS.MANIFEST, this.manifest);
    this.updateManifestBadges();
  },

  setRegion(reg) {
    this.region = reg;
    safeWrite(STORAGE_KEYS.REGION, reg);
    window.dispatchEvent(new CustomEvent('regionChanged', { detail: reg }));
    const label = reg === 'IN' ? 'India (CPCB Rules 2022)' : reg === 'US' ? 'USA (EPA / RCRA)' : 'Global / EU (WEEE)';
    this.showToast(`Protocol switched to ${label}`);
  },

  addToManifest(itemId, qtyToAdd = 1) {
    const existing = this.manifest.find(item => item.id === itemId);
    if (existing) {
      existing.qty = (existing.qty || 1) + qtyToAdd;
    } else {
      this.manifest.push({ id: itemId, qty: qtyToAdd, addedAt: Date.now() });
    }
    this.saveManifest();
    const found = (typeof ITEMS !== 'undefined') ? ITEMS.find(i => i.id === itemId) : null;
    this.showToast(found ? `Added "${found.name}" to Drop-Off Manifest` : 'Added item to Drop-Off Manifest', 2600, 'success');
    window.dispatchEvent(new CustomEvent('manifestUpdated'));
    this.checkAchievements();
  },

  removeFromManifest(itemId) {
    this.manifest = this.manifest.filter(item => item.id !== itemId);
    this.saveManifest();
    this.showToast('Removed item from Manifest');
    window.dispatchEvent(new CustomEvent('manifestUpdated'));
  },

  updateQty(itemId, qty) {
    const item = this.manifest.find(i => i.id === itemId);
    if (!item) return;
    if (qty <= 0) {
      this.removeFromManifest(itemId);
    } else {
      item.qty = qty;
      this.saveManifest();
      window.dispatchEvent(new CustomEvent('manifestUpdated'));
    }
  },

  loadSampleJunkDrawer() {
    this.manifest = [
      { id: 1, qty: 2, addedAt: Date.now() },
      { id: 2, qty: 1, addedAt: Date.now() },
      { id: 13, qty: 1, addedAt: Date.now() },
      { id: 14, qty: 3, addedAt: Date.now() },
      { id: 17, qty: 2, addedAt: Date.now() },
      { id: 30, qty: 4, addedAt: Date.now() }
    ];
    this.saveManifest();
    this.showToast('Loaded sample household junk drawer (6 item types)', 2600, 'success');
    window.dispatchEvent(new CustomEvent('manifestUpdated'));
    this.checkAchievements();
  },

  clearManifest() {
    this.manifest = [];
    this.saveManifest();
    this.showToast('Cleared Drop-Off Manifest');
    window.dispatchEvent(new CustomEvent('manifestUpdated'));
  },

  updateManifestBadges() {
    const totalCount = this.manifest.reduce((acc, curr) => acc + (curr.qty || 1), 0);
    document.querySelectorAll('.manifest-counter').forEach(el => {
      el.textContent = String(totalCount);
      el.style.display = totalCount > 0 ? 'inline-flex' : 'none';
    });
  },

  // ===== THEME =====
  toggleTheme() {
    this.theme = this.theme === 'light' ? 'dark' : 'light';
    safeWrite(STORAGE_KEYS.THEME, this.theme);
    document.documentElement.setAttribute('data-theme', this.theme);
    window.dispatchEvent(new CustomEvent('themeChanged', { detail: this.theme }));
    this.showToast(this.theme === 'dark' ? 'Dark obsidian mode enabled' : 'Editorial paper mode enabled');
  },

  applyTheme() {
    if (!localStorage.getItem(STORAGE_KEYS.THEME)) {
      this.theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.setAttribute('data-theme', this.theme);
  },

  // ===== ACHIEVEMENTS =====
  unlockAchievement(id, silent = false) {
    if (this.achievements.includes(id)) return null;
    const def = ALL_ACHIEVEMENTS.find(a => a.id === id);
    if (!def) return null;
    this.achievements.push(id);
    safeWrite(STORAGE_KEYS.ACHIEVEMENTS, this.achievements);
    if (!silent) setTimeout(() => this.showAchievementToast(def), 350);
    window.dispatchEvent(new CustomEvent('achievementsUpdated'));
    return def;
  },

  checkAchievements() {
    const totalItems = this.manifest.reduce((a, b) => a + (b.qty || 1), 0);
    const uniqueItems = this.manifest.length;
    const unlockedNow = [];

    if (totalItems >= 1) unlockedNow.push(this.unlockAchievement('first_item', true));
    if (totalItems >= 5) unlockedNow.push(this.unlockAchievement('collector', true));
    if (uniqueItems >= 4) unlockedNow.push(this.unlockAchievement('diversifier', true));
    if (totalItems >= 10) unlockedNow.push(this.unlockAchievement('urban_miner', true));

    const fresh = unlockedNow.filter(Boolean);
    if (fresh.length === 1) {
      setTimeout(() => this.showAchievementToast(fresh[0]), 350);
    } else if (fresh.length > 1) {
      const top = fresh[fresh.length - 1];
      setTimeout(() => this.showAchievementToast({
        icon: top.icon,
        label: `${top.label} (+${fresh.length - 1} more)`,
        desc: `Unlocked ${fresh.length} SDG 12 milestones — click Badges to inspect`
      }), 350);
    }
  },

  showAchievementToast(achievement) {
    let container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'pointer-events-auto bg-forest text-white text-xs font-medium px-4 py-3 rounded-xl shadow-2xl border border-limeaccent/30 flex items-center gap-3 transform translate-y-3 opacity-0 transition-all duration-300 badge-pop';
    toast.innerHTML = `
      <div class="w-8 h-8 rounded-lg bg-obsidian text-limeaccent flex items-center justify-center shrink-0">
        <i data-lucide="${achievement.icon}" class="w-4 h-4"></i>
      </div>
      <div>
        <div class="font-semibold text-limeaccent">Milestone Unlocked: ${achievement.label}</div>
        <div class="text-[11px] text-emerald-100 mt-0.5">${achievement.desc}</div>
      </div>
    `;
    container.appendChild(toast);
    if (window.lucide) lucide.createIcons({ root: toast });
    requestAnimationFrame(() => toast.classList.remove('translate-y-3', 'opacity-0'));
    setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(() => toast.remove(), 300);
    }, 4200);
  },

  // ===== PAGE VISIT TRACKING =====
  logPageVisit(pageName) {
    this.visits[pageName] = (this.visits[pageName] || 0) + 1;
    safeWrite(STORAGE_KEYS.VISIT_LOG, this.visits);
  },

  getExplorationProgress() {
    const allPages = ['index', 'lookup', 'calculator', 'triage', 'dropoff', 'quiz'];
    const visited = allPages.filter(p => (this.visits[p] || 0) > 0);
    return { visited: visited.length, total: allPages.length, pages: visited };
  },

  // ===== TOAST =====
  showToast(message, duration = 2600, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none';
      document.body.appendChild(container);
    }

    const dotColor = type === 'success' ? 'bg-limeaccent' : type === 'warning' ? 'bg-amber-400' : 'bg-limeaccent';
    const toast = document.createElement('div');
    toast.className = 'pointer-events-auto bg-obsidian text-paper text-xs font-medium px-4 py-2.5 rounded-xl shadow-2xl border border-white/15 flex items-center gap-2.5 transform translate-y-3 opacity-0 transition-all duration-200';
    toast.innerHTML = `<span class="w-2 h-2 rounded-full ${dotColor} shrink-0"></span><span>${message}</span>`;

    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.remove('translate-y-3', 'opacity-0'));

    setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(() => toast.remove(), 220);
    }, duration);
  }
};

// =================== SCROLL REVEAL (IntersectionObserver) ===================
function initScrollReveal() {
  const targets = Array.from(document.querySelectorAll('.reveal, .reveal-left, .reveal-right, .reveal-scale, .stagger-children'));
  if (!targets.length) return;

  // Immediately reveal anything already in or near viewport on initial paint
  targets.forEach(el => {
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) {
      el.classList.add('revealed');
    }
  });

  if (!('IntersectionObserver' in window)) {
    targets.forEach(el => el.classList.add('revealed'));
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('revealed');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.05, rootMargin: '0px 0px -20px 0px' });

  targets.forEach(el => {
    if (!el.classList.contains('revealed')) observer.observe(el);
  });
}

// =================== ANIMATED COUNTERS ===================
function animateCounter(element, target, duration = 1100, suffix = '', prefix = '', decimals = 0) {
  const startTime = performance.now();
  function update(currentTime) {
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = target * eased;
    element.textContent = prefix + current.toFixed(decimals) + suffix;
    if (progress < 1) requestAnimationFrame(update);
  }
  requestAnimationFrame(update);
}

function initAnimatedCounters() {
  const els = Array.from(document.querySelectorAll('.counter-animated'));
  if (!els.length) return;

  const trigger = (el) => {
    if (el.dataset.counted) return;
    el.dataset.counted = 'true';
    animateCounter(
      el,
      parseFloat(el.dataset.target || '0'),
      parseInt(el.dataset.duration || '1100', 10),
      el.dataset.suffix || '',
      el.dataset.prefix || '',
      parseInt(el.dataset.decimals || '0', 10)
    );
  };

  if (!('IntersectionObserver' in window)) {
    els.forEach(trigger);
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        trigger(entry.target);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });

  els.forEach(el => observer.observe(el));
}

// =================== LIVE E-WASTE TICKER ===================
function initLiveEwasteTicker() {
  const tickerEl = document.getElementById('live-ewaste-counter');
  if (!tickerEl) return;

  // Global generation rate (~65 Mt/year => ~2,060 kg/sec) computed Year-To-Date
  const kgPerSecond = (65 * 1e9) / (365.25 * 24 * 3600);
  const yearStart = new Date(new Date().getFullYear(), 0, 1);

  function updateTicker() {
    const elapsedSec = Math.max(0, (Date.now() - yearStart.getTime()) / 1000);
    const totalMt = (kgPerSecond * elapsedSec) / 1e9;
    const formatted = totalMt.toFixed(6) + ' Mt';
    tickerEl.textContent = formatted;
    const dup = document.getElementById('live-ewaste-counter-dup');
    if (dup) dup.textContent = formatted;
  }

  updateTicker();
  setInterval(updateTicker, 120);
}

// =================== "DID YOU KNOW?" ROTATING FACTS ===================
const DID_YOU_KNOW_FACTS = [
  'Recycling 1 million smartphones recovers ~16 tonnes of copper, 350 kg of silver, 34 kg of gold, and 15 kg of palladium.',
  'A swollen lithium-ion battery can exceed 600°C in thermal runaway — hotter than molten aluminum.',
  'Only 22.3% of global e-waste was formally collected and documented as recycled (UN Global E-waste Monitor 2024).',
  'Circuit boards contain gold at ~300 ppm — roughly 100× richer than natural primary gold ore (~3 ppm).',
  'Extending a smartphone lifespan from 2.5 to 3.5 years saves ~14.3 kg CO₂e — 4× more than recycling it early.',
  'Improperly discarded lithium-ion cells trigger 240+ waste truck & sorting facility fires every year in North America alone (US EPA).',
  'Discarded global e-waste in 2022 contained US $91 billion worth of metals, including $19B copper and $15B gold (UNITAR).',
  'By 2030, global e-waste is projected to hit 82 million tonnes — outpacing documented recycling growth fivefold.',
  'Quick-formatting does not erase flash storage — NIST SP 800-88 requires cryptographic erasure or physical destruction.',
  'Disposable vapes trap rechargeable Li-ion cells inside single-use plastic — never place them in curbside bins.'
];

function initRotatingFacts() {
  const factEl = document.getElementById('rotating-fact');
  if (!factEl) return;

  let currentIdx = Math.floor(Math.random() * DID_YOU_KNOW_FACTS.length);
  factEl.textContent = DID_YOU_KNOW_FACTS[currentIdx];

  const nextFactBtn = document.getElementById('next-fact-btn');
  const advance = () => {
    factEl.style.opacity = '0';
    factEl.style.transform = 'translateY(6px)';
    setTimeout(() => {
      currentIdx = (currentIdx + 1) % DID_YOU_KNOW_FACTS.length;
      factEl.textContent = DID_YOU_KNOW_FACTS[currentIdx];
      factEl.style.opacity = '1';
      factEl.style.transform = 'translateY(0)';
    }, 280);
  };

  if (nextFactBtn) nextFactBtn.addEventListener('click', advance);
  setInterval(advance, 7500);
}

// =================== BACK TO TOP ===================
function initBackToTop() {
  const btn = document.getElementById('back-to-top');
  if (!btn) return;
  window.addEventListener('scroll', () => btn.classList.toggle('visible', window.scrollY > 380), { passive: true });
  btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
}

// =================== PARTICLES ===================
function initParticles() {
  if (document.querySelector('.particle-container')) return;
  const container = document.createElement('div');
  container.className = 'particle-container no-print';
  for (let i = 0; i < 8; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    container.appendChild(p);
  }
  document.body.prepend(container);
}

// =================== GLOBAL COMMAND PALETTE ===================
function initCommandPalette() {
  if (document.getElementById('cmd-palette')) return;

  const modal = document.createElement('div');
  modal.id = 'cmd-palette';
  modal.className = 'fixed inset-0 z-50 hidden items-start justify-center pt-[12vh] px-4 drawer-backdrop no-print';
  modal.innerHTML = `
    <div class="bg-white w-full max-w-xl rounded-2xl border hairline shadow-2xl overflow-hidden animate-fade-up">
      <div class="flex items-center gap-3 px-4 py-3.5 border-b hairline">
        <i data-lucide="search" class="w-4 h-4 text-neutral-400 shrink-0"></i>
        <input id="cmd-input" type="text" placeholder="Jump to any of 36 items, tools, or Red Box emergency..." class="w-full text-sm text-ink placeholder:text-neutral-400 focus:outline-none bg-transparent" />
        <kbd class="font-code text-[10px] px-1.5 py-0.5 rounded bg-paper border hairline text-neutral-500">ESC</kbd>
      </div>
      <div id="cmd-results" class="max-h-80 overflow-y-auto divide-y divide-[#EFECE5] p-2"></div>
      <div class="px-4 py-2.5 bg-paper border-t hairline flex items-center justify-between text-[11px] text-neutral-500 font-code">
        <span>ReCircuit Command Palette</span>
        <span>Press ⌘K or Ctrl+K anywhere</span>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const input = document.getElementById('cmd-input');
  const results = document.getElementById('cmd-results');

  const quickPages = [
    { label: 'Smart Item Directory (36 Items)', sub: 'Search hazards, minerals & NIST wipe guides', href: 'lookup.html', icon: 'search' },
    { label: 'Urban Mine & Right-to-Repair Calculator', sub: 'Model Gold, Copper, Cobalt & avoided CO₂e', href: 'calculator.html', icon: 'calculator' },
    { label: '15-Second Triage & Red Box Emergency', sub: 'Swollen lithium-ion containment protocol', href: 'triage.html', icon: 'flame' },
    { label: 'Drop-Off Manifest & 12 Certified Hubs', sub: 'Print dispatch slip & find CPCB / EPA / WEEE recyclers', href: 'dropoff.html', icon: 'map-pin' },
    { label: 'Wish-Cycling Myth-Buster Quiz', sub: '6 real-world UN SDG 12 scenarios', href: 'quiz.html', icon: 'award' },
    { label: 'ReCircuit Android App (Verified APK)', sub: 'Download APK (1.35 MB), verify SHA-256 & install guide', href: 'android.html', icon: 'smartphone' }
  ];

  function renderCmd(q) {
    const query = (q || '').trim().toLowerCase();
    let html = '';

    if (!query) {
      html += `<div class="px-2.5 py-1.5 font-code text-[10px] uppercase tracking-wider text-neutral-400">Navigation</div>`;
      html += quickPages.map(p => `
        <a href="${p.href}" class="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-paper transition text-ink">
          <div class="w-8 h-8 rounded-lg bg-paper border hairline flex items-center justify-center text-ink shrink-0">
            <i data-lucide="${p.icon}" class="w-4 h-4"></i>
          </div>
          <div class="min-w-0">
            <div class="text-xs font-semibold">${p.label}</div>
            <div class="text-[11px] text-neutral-500 truncate">${p.sub}</div>
          </div>
        </a>
      `).join('');
    } else {
      const matchedItems = (typeof ITEMS !== 'undefined' ? ITEMS : []).filter(it =>
        it.name.toLowerCase().includes(query) ||
        it.code.toLowerCase().includes(query) ||
        (it.aliases || []).some(a => a.toLowerCase().includes(query)) ||
        (it.criticalMinerals || []).some(m => m.toLowerCase().includes(query))
      ).slice(0, 6);

      if (matchedItems.length) {
        html += `<div class="px-2.5 py-1.5 font-code text-[10px] uppercase tracking-wider text-neutral-400">Matched Items (${matchedItems.length})</div>`;
        html += matchedItems.map(it => `
          <a href="lookup.html?item=${it.id}" class="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg hover:bg-paper transition text-ink">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-8 h-8 rounded-lg bg-paper border hairline flex items-center justify-center text-ink shrink-0">
                <i data-lucide="${it.icon || 'box'}" class="w-4 h-4"></i>
              </div>
              <div class="min-w-0">
                <div class="text-xs font-semibold truncate">${it.name}</div>
                <div class="text-[11px] text-neutral-500 truncate">${it.code} · ${it.category}</div>
              </div>
            </div>
            <span class="font-code text-[10px] uppercase px-2 py-0.5 rounded bg-paper border hairline text-neutral-600 shrink-0">${it.stream}</span>
          </a>
        `).join('');
      } else {
        html = `<div class="p-6 text-center text-xs text-neutral-500">No items match "${query}". <a href="triage.html" class="underline font-semibold text-ink">Run 15-Sec Triage →</a></div>`;
      }
    }

    results.innerHTML = html;
    if (window.lucide) lucide.createIcons({ root: modal });
  }

  function openCmd() {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    input.value = '';
    renderCmd('');
    setTimeout(() => input.focus(), 30);
  }

  function closeCmd() {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }

  window.openCommandPalette = openCmd;
  input.addEventListener('input', e => renderCmd(e.target.value));
  modal.addEventListener('click', e => { if (e.target.id === 'cmd-palette') closeCmd(); });

  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (modal.classList.contains('hidden')) openCmd();
      else closeCmd();
    } else if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
      closeCmd();
    }
  });
}

// =================== ACHIEVEMENTS MODAL ===================
function initAchievementsModal() {
  if (document.getElementById('achievements-modal')) return;
  const modal = document.createElement('div');
  modal.id = 'achievements-modal';
  modal.className = 'fixed inset-0 z-50 hidden items-center justify-center p-4 drawer-backdrop no-print';
  modal.innerHTML = `
    <div class="bg-white w-full max-w-lg rounded-2xl border hairline shadow-2xl overflow-hidden animate-fade-up">
      <div class="px-6 py-4 bg-obsidian text-white flex items-center justify-between">
        <div>
          <div class="font-code text-[10px] uppercase tracking-wider text-limeaccent">SDG 12 CIRCULAR MILESTONES</div>
          <h3 class="font-editorial text-xl mt-0.5">Your Achievements</h3>
        </div>
        <button type="button" id="close-ach-btn" class="p-1.5 rounded-lg border border-white/15 hover:bg-white/10 text-white" aria-label="Close">
          <i data-lucide="x" class="w-4 h-4"></i>
        </button>
      </div>
      <div id="ach-list" class="p-5 grid sm:grid-cols-2 gap-3 max-h-[65vh] overflow-y-auto"></div>
    </div>
  `;
  document.body.appendChild(modal);

  function renderAch() {
    const unlocked = AppState.achievements || [];
    const list = document.getElementById('ach-list');
    list.innerHTML = ALL_ACHIEVEMENTS.map(a => {
      const ok = unlocked.includes(a.id);
      return `
        <div class="p-3.5 rounded-xl border ${ok ? 'bg-emerald-50 border-forest' : 'bg-paper hairline opacity-65'} flex items-start gap-3">
          <div class="w-8 h-8 rounded-lg ${ok ? 'bg-obsidian text-limeaccent' : 'bg-white border hairline text-neutral-400'} flex items-center justify-center shrink-0">
            <i data-lucide="${a.icon}" class="w-4 h-4"></i>
          </div>
          <div>
            <div class="text-xs font-semibold text-ink">${a.label}</div>
            <p class="text-[11px] text-neutral-600 mt-0.5 leading-snug">${a.desc}</p>
            <div class="font-code text-[9px] mt-1.5 uppercase ${ok ? 'text-forest font-bold' : 'text-neutral-400'}">${ok ? '✓ UNLOCKED' : 'LOCKED'}</div>
          </div>
        </div>
      `;
    }).join('');
    if (window.lucide) lucide.createIcons({ root: modal });
  }

  window.openAchievementsModal = () => {
    renderAch();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  };

  document.getElementById('close-ach-btn').addEventListener('click', () => {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  });
  modal.addEventListener('click', e => {
    if (e.target.id === 'achievements-modal') {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  });
}

// =================== MOBILE BOTTOM DOCK ===================
function createMobileDock(currentPath) {
  if (document.getElementById('mobile-dock')) return;
  const dock = document.createElement('nav');
  dock.id = 'mobile-dock';
  dock.className = 'lg:hidden fixed bottom-0 inset-x-0 z-40 mobile-dock border-t hairline px-2 py-1.5 flex items-center justify-around no-print';
  const links = [
    { href: 'index.html', icon: 'home', label: 'Home' },
    { href: 'lookup.html', icon: 'search', label: 'Items' },
    { href: 'calculator.html', icon: 'calculator', label: 'Mine' },
    { href: 'triage.html', icon: 'flame', label: 'Triage' },
    { href: 'dropoff.html', icon: 'layers', label: 'Manifest' }
  ];
  dock.innerHTML = links.map(l => {
    const active = currentPath === l.href || (currentPath === '' && l.href === 'index.html');
    return `
      <a href="${l.href}" class="flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg ${active ? 'text-forest font-semibold' : 'text-neutral-500'}">
        <i data-lucide="${l.icon}" class="w-4 h-4"></i>
        <span class="font-code text-[9px]">${l.label}</span>
      </a>
    `;
  }).join('');
  document.body.appendChild(dock);
  document.body.classList.add('pb-16', 'lg:pb-0');
}

// =================== UI CONTROLS IN HEADER ===================
function createBackToTop() {
  if (document.getElementById('back-to-top')) return;
  const btn = document.createElement('button');
  btn.id = 'back-to-top';
  btn.className = 'back-to-top no-print';
  btn.setAttribute('aria-label', 'Back to top');
  btn.innerHTML = '<i data-lucide="arrow-up" class="w-4 h-4"></i>';
  document.body.appendChild(btn);
}

function createThemeToggle() {
  const regionWrapper = document.querySelector('#region-selector')?.parentElement;
  if (!regionWrapper || document.querySelector('.theme-toggle')) return;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'theme-toggle';
  toggle.setAttribute('aria-label', 'Toggle dark mode');
  toggle.setAttribute('title', 'Toggle light / dark theme');
  toggle.innerHTML = '<span>☀</span><span>🌙</span>';
  toggle.addEventListener('click', () => AppState.toggleTheme());
  regionWrapper.parentElement.insertBefore(toggle, regionWrapper);
}

// =================== INIT ===================
document.addEventListener('DOMContentLoaded', () => {
  AppState.applyTheme();
  AppState.updateManifestBadges();
  initCommandPalette();
  initAchievementsModal();

  const currentPath = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-link').forEach(link => {
    const href = link.getAttribute('href');
    link.classList.toggle('active', href === currentPath || (currentPath === '' && href === 'index.html'));
  });

  const regionSelector = document.getElementById('region-selector');
  if (regionSelector) {
    regionSelector.value = AppState.region;
    regionSelector.addEventListener('change', e => AppState.setRegion(e.target.value));
  }

  document.querySelectorAll('[data-open-cmd]').forEach(btn => {
    btn.addEventListener('click', () => window.openCommandPalette && window.openCommandPalette());
  });

  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const mobileMenu = document.getElementById('mobile-menu');
  if (mobileMenuBtn && mobileMenu) {
    mobileMenuBtn.addEventListener('click', () => mobileMenu.classList.toggle('hidden'));
  }

  const pageName = currentPath.replace('.html', '') || 'index';
  AppState.logPageVisit(pageName);

  createThemeToggle();
  createMobileDock(currentPath);
  createBackToTop();
  initParticles();
  initScrollReveal();
  initAnimatedCounters();
  initLiveEwasteTicker();
  initRotatingFacts();
  initBackToTop();

  if (window.lucide) lucide.createIcons();
});
