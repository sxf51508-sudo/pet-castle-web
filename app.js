(function () {
  'use strict';

  const STORAGE_KEY = 'pet_castle_manager_v1';

  // ===== 1. 81 Real Rooms Catalog =====
  const ROOM_CATALOG = (() => {
    const list = [];
    for (let n = 1201; n <= 1224; n++) list.push({ roomNumber: String(n), roomType: '爪爪阳光房', species: 'DOG' });
    for (let n = 1225; n <= 1237; n++) list.push({ roomNumber: String(n), roomType: '旺旺四季房', species: 'DOG' });
    [1238, 1239, 1341, 1342].forEach((n) => list.push({ roomNumber: String(n), roomType: '尾巴家庭房', species: 'DOG' }));
    for (let n = 1301; n <= 1320; n++) list.push({ roomNumber: String(n), roomType: '呼噜殿下房', species: 'CAT' });
    for (let n = 1321; n <= 1340; n++) list.push({ roomNumber: String(n), roomType: '肉垫花园房', species: 'DOG' });
    return list.sort((a, b) => Number(a.roomNumber) - Number(b.roomNumber));
  })();
  const ROOM_MAP = Object.fromEntries(ROOM_CATALOG.map((r) => [r.roomNumber, r]));
  const ROOM_TYPES = ['爪爪阳光房', '肉垫花园房', '旺旺四季房', '尾巴家庭房', '呼噜殿下房'];

  const SAFETY_OPTIONS = ['护食', '过敏', '应激', '发情期', '不亲公狗', '护玩具', '需单独活动'];
  const CARE_OPTIONS = ['梳毛', '擦泪痕', '清耳道', '刷牙', '擦脚', '喂化毛膏', '剪指甲'];
  const PROCESS_OPTIONS = ['温水泡软', '拌罐头', '加益生菌', '加冻干', '少食多餐'];
  const MEAL_STATUSES = ['光盘', '吃大半', '吃少许', '拒食'];

  const SUMMARY_OPTIONS = {
    DOG: {
      feeding: ['食欲良好', '食欲一般', '都能吃完', '会剩下一点点'],
      stool: ['成型正常', '偏软', '稀便', '未排便'],
      urine: ['正常规律', '偏少', '未见排尿'],
      room: ['安静休息', '干净整洁', '看见人经过会吠叫', '会挠门', '会在房间大小便', '会在房间小便', '会拆东西'],
      social: ['亲人亲宠', '友好合群', '需单独活动', '较慢热', '胆小紧张'],
      temperament: ['温顺乖巧', '活泼粘人', '安静独立', '胆小敏感', '护食警惕']
    },
    CAT: {
      feeding: ['食欲良好', '食欲一般', '都能吃完', '会剩下一点点', '饮水正常', '饮水偏少'],
      stool: ['成型正常', '偏软', '稀便', '未排便'],
      urine: ['尿团正常', '尿团偏少', '频繁刨砂', '未排尿'],
      room: ['放松休息', '干净整洁', '爱用猫爬架', '躲藏在窝里', '会乱尿'],
      social: ['亲人可摸', '爱玩逗猫棒', '慢热观察中', '警惕哈气', '拒绝触碰'],
      temperament: ['温顺粘人', '情绪稳定', '胆小敏感', '轻微应激']
    }
  };

  // ===== 2. Date & Utility Helpers =====
  function pad2(n) { return String(n).padStart(2, '0'); }
  function localDateStr(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  function nowTimestamp() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  function genUid() {
    return 'pet_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }
  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function splitTags(str) {
    return (str || '').split(',').map((s) => s.trim()).filter(Boolean);
  }
  function computeDayNum(checkIn) {
    try {
      const diff = Math.floor((new Date(localDateStr() + 'T00:00:00') - new Date(checkIn + 'T00:00:00')) / 86400000) + 1;
      return Math.max(1, isNaN(diff) ? 1 : diff);
    } catch (_) { return 1; }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  // ===== 3. Persistent State =====
  function defaultState() {
    return {
      nextId: 1,
      stays: [],
      roomStates: {},      // roomNumber -> 'TO_DISINFECT' | 'NORMAL'
      dailyLogs: [],       // { id, stayId, date, breakfastStatus, lunchStatus, dinnerStatus, medicationDone, completedCareItems }
      dailySummaries: [],  // { id, stayId, date, weightKg, feedingOptions, feedingCustom, stoolStatus, urineStatus, excretionCustom, roomOptions, roomCustom, socialOptions, socialCustom, temperamentOptions, temperamentCustom }
      weightRecords: [],   // { id, stayId, recordDate, baselineWeightKg, fridayWeightKg }
      incidentLogs: [],    // { id, stayId, timestamp, content }
      stickyNotes: [],     // { id, content, isDone, createdAt }
      settings: {
        remindCheckoutMorning: true,
        remindCheckoutEvening: true,
        remindSummaryNight: true,
        remindFridayWeight: true
      }
    };
  }

  let state = loadState();
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return Object.assign(defaultState(), parsed);
    } catch (_) {
      return defaultState();
    }
  }
  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      showToast('本地存储空间不足，请先导出备份或减少高清头像');
    }
  }
  function allocId() {
    const id = state.nextId || 1;
    state.nextId = id + 1;
    return id;
  }

  // UI transient state
  const ui = {
    tab: 'today',
    search: '',
    filter: 'ALL',        // ALL | DOG | CAT | UNFED | LOW_FOOD
    stickyOpen: false,
    roomZone: 'ALL',      // ALL | DOG | CAT
    roomType: 'ALL',
    weightScope: 'ALL',   // ALL | DOG | CAT
    alumniSearch: ''
  };

  // ===== 4. Data Access Helpers =====
  function getCheckedIn() {
    return state.stays
      .filter((s) => s.status === 'CHECKED_IN')
      .sort((a, b) => {
        if (!!b.keyObservation !== !!a.keyObservation) return b.keyObservation ? 1 : -1;
        return Number(a.roomNumber) - Number(b.roomNumber);
      });
  }
  function getReserved() {
    return state.stays.filter((s) => s.status === 'RESERVED').sort((a, b) => (a.checkInDate || '').localeCompare(b.checkInDate || ''));
  }
  function getAlumni() {
    return state.stays.filter((s) => s.status === 'CHECKED_OUT').sort((a, b) => (b.id || 0) - (a.id || 0));
  }
  function getOrCreateDailyLog(stayId, date = localDateStr()) {
    let log = state.dailyLogs.find((l) => l.stayId === stayId && l.date === date);
    if (!log) {
      log = { id: allocId(), stayId, date, breakfastStatus: '', lunchStatus: '', dinnerStatus: '', extraMealsJson: '[]', freshServedCount: 0, medicationDone: false, completedCareItems: '' };
      state.dailyLogs.push(log);
    }
    if (!log.extraMealsJson) log.extraMealsJson = '[]';
    if (typeof log.freshServedCount !== 'number') log.freshServedCount = 0;
    return log;
  }
  function parseExtraMeals(log) {
    if (!log || !log.extraMealsJson) return [];
    try { const a = JSON.parse(log.extraMealsJson); return Array.isArray(a) ? a : []; } catch (_) { return []; }
  }
  function saveExtraMeals(log, arr) {
    log.extraMealsJson = JSON.stringify(arr || []);
  }

  // ===== v1.4 Inventory Deduction & 2-Day Smart Alert Helpers =====
  function extractGramsFromText(str) {
    const m = /(\d+(?:\.\d+)?)\s*(?:g|G|克)/.exec(String(str || ''));
    return m ? parseFloat(m[1]) : null;
  }
  function daysUntilCheckOut(pet) {
    if (!pet.checkOutDate) return null;
    try {
      const diff = Math.ceil((new Date(pet.checkOutDate + 'T00:00:00') - new Date(localDateStr() + 'T00:00:00')) / 86400000);
      return isNaN(diff) ? null : Math.max(0, diff);
    } catch (_) { return null; }
  }
  function getEffectivePerMealGrams(pet) {
    if (pet.foodPerMealGrams != null && pet.foodPerMealGrams > 0) return Number(pet.foodPerMealGrams);
    return extractGramsFromText(pet.portionPerMeal) || 0;
  }
  function countFedMealsInLog(log) {
    if (!log) return 0;
    let c = 0;
    if (log.breakfastStatus) c++;
    if (log.lunchStatus) c++;
    if (log.dinnerStatus) c++;
    c += parseExtraMeals(log).filter((e) => e && e.status).length;
    return c;
  }
  function applyMainFoodStockDelta(pet, prevFedCount, newFedCount) {
    const mode = pet.foodStockMode || 'NONE';
    if (mode === 'NONE' || pet.foodStockRemaining == null) return;
    let deltaMeals = newFedCount - prevFedCount;
    if (deltaMeals === 0) return;
    if (mode === 'GRAMS') {
      const perMeal = getEffectivePerMealGrams(pet);
      if (perMeal > 0) pet.foodStockRemaining = Math.max(0, Math.round((Number(pet.foodStockRemaining) - deltaMeals * perMeal) * 100) / 100);
    } else if (mode === 'PER_MEAL_PACK') {
      pet.foodStockRemaining = Math.max(0, Math.round((Number(pet.foodStockRemaining) - deltaMeals) * 100) / 100);
    } else if (mode === 'PER_DAY_PACK') {
      if (prevFedCount === 0 && newFedCount > 0) {
        pet.foodStockRemaining = Math.max(0, Math.round((Number(pet.foodStockRemaining) - 1) * 100) / 100);
      } else if (prevFedCount > 0 && newFedCount === 0) {
        pet.foodStockRemaining = Math.round((Number(pet.foodStockRemaining) + 1) * 100) / 100;
      }
    }
  }
  function computeStockStatus(pet) {
    const leftDaysOut = daysUntilCheckOut(pet);
    const shouldWarn = (remDays) => {
      if (remDays == null) return false;
      if (remDays > 2.0) return false;
      if (leftDaysOut !== null && remDays >= leftDaysOut) return false;
      return true;
    };
    const res = { food: null, fresh: null, med: null, anyWarn: !!pet.lowFoodAlert };

    // Main food
    const fm = pet.foodStockMode || 'NONE';
    if (fm !== 'NONE' && pet.foodStockRemaining != null) {
      const rem = Number(pet.foodStockRemaining);
      const mpd = Math.max(1, Number(pet.mealsPerDay) || 2);
      let remDays = null;
      let label = '';
      if (fm === 'GRAMS') {
        const g = getEffectivePerMealGrams(pet);
        remDays = g > 0 ? rem / (g * mpd) : null;
        label = `${rem}g`;
      } else if (fm === 'PER_MEAL_PACK') {
        remDays = rem / mpd;
        label = `${rem}包`;
      } else if (fm === 'PER_DAY_PACK') {
        remDays = rem;
        label = `${rem}袋`;
      }
      const warn = shouldWarn(remDays);
      if (warn) res.anyWarn = true;
      res.food = { label, remDays, warn };
    }

    // Fresh food
    const frm = pet.freshStockMode || 'NONE';
    if (frm !== 'NONE' && pet.freshStockRemaining != null) {
      const rem = Number(pet.freshStockRemaining);
      const per = Math.max(0.1, Number(pet.freshPerServing) || 1);
      const unit = pet.freshUnitLabel || (frm === 'GRAMS' ? 'g' : '袋');
      const remServings = rem / per;
      const warn = shouldWarn(remServings);
      if (warn) res.anyWarn = true;
      res.fresh = { label: `${rem}${unit}`, remDays: remServings, warn };
    }

    // Medication
    const mm = pet.medStockMode || 'NONE';
    if (mm !== 'NONE' && pet.medStockRemaining != null) {
      const rem = Number(pet.medStockRemaining);
      const dose = Math.max(0.1, Number(pet.medDoseAmount) || 1);
      const dpd = Math.max(1, Number(pet.medDosesPerDay) || 1);
      const unit = pet.medUnitLabel || (mm === 'DOSES' ? '次' : '粒');
      const remDays = rem / (dose * dpd);
      const warn = shouldWarn(remDays);
      if (warn) res.anyWarn = true;
      res.med = { label: `${rem}${unit}`, remDays, warn };
    }
    return res;
  }
  function findDailyLog(stayId, date = localDateStr()) {
    return state.dailyLogs.find((l) => l.stayId === stayId && l.date === date) || null;
  }
  function findSummary(stayId, date = localDateStr()) {
    return state.dailySummaries.find((s) => s.stayId === stayId && s.date === date) || null;
  }
  function findLatestSummary(stayId) {
    const list = state.dailySummaries.filter((s) => s.stayId === stayId).sort((a, b) => b.date.localeCompare(a.date));
    return list[0] || null;
  }
  function isUnfedToday(pet) {
    if (pet.mealsPerDay === 0) return false;
    const log = findDailyLog(pet.id, localDateStr());
    if (!log) return true;
    const extras = parseExtraMeals(log);
    if (pet.mealsPerDay === 1) return !log.breakfastStatus;
    if (pet.mealsPerDay === 2) return !log.breakfastStatus || !log.dinnerStatus;
    if (pet.mealsPerDay === 3) return !log.breakfastStatus || !log.lunchStatus || !log.dinnerStatus;
    // 4-6 custom meals
    const doneBase = (log.breakfastStatus ? 1 : 0) + (log.lunchStatus ? 1 : 0) + (log.dinnerStatus ? 1 : 0);
    const doneExtra = extras.filter((e) => e && e.status).length;
    return (doneBase + doneExtra) < pet.mealsPerDay;
  }
  function checkKeyObservationTrigger(pet, mealStatus, summary) {
    let trigger = false;
    if (mealStatus === '拒食') trigger = true;
    if (summary) {
      if (summary.stoolStatus === '稀便') trigger = true;
      if (summary.urineStatus === '未排尿' || summary.urineStatus === '未见排尿') trigger = true;
      if ((summary.temperamentOptions || '').includes('应激') || (summary.temperamentCustom || '').includes('应激')) trigger = true;
    }
    if (trigger && !pet.keyObservation) {
      pet.keyObservation = true;
      showToast(`已将 ${pet.name} 自动置顶为「重点观察」`);
    }
  }

  // Compress uploaded avatar image to small JPEG DataURL for localStorage efficiency
  function compressAvatarFile(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const max = 220;
          const scale = Math.min(max / img.width, max / img.height, 1);
          const cw = Math.round(img.width * scale);
          const ch = Math.round(img.height * scale);
          const c = document.createElement('canvas');
          c.width = cw; c.height = ch;
          c.getContext('2d').drawImage(img, 0, 0, cw, ch);
          resolve(c.toDataURL('image/jpeg', 0.78));
        };
        img.onerror = () => resolve(null);
        img.src = reader.result;
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  }

  // ===== 5. Modal System =====
  const modalBackdrop = document.getElementById('modalBackdrop');
  const modalTitle = document.getElementById('modalTitle');
  const modalBody = document.getElementById('modalBody');

  function openModal(title, html, onMount) {
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    modalBackdrop.classList.remove('hidden');
    if (onMount) onMount(modalBody);
  }
  function closeModal() {
    modalBackdrop.classList.add('hidden');
    modalBody.innerHTML = '';
  }
  document.getElementById('modalClose').addEventListener('click', closeModal);
  modalBackdrop.addEventListener('click', (e) => { if (e.target === modalBackdrop) closeModal(); });

  // ===== 6. Header & Navigation =====
  function updateHeader() {
    const active = getCheckedIn();
    const dogs = active.filter((p) => p.species === 'DOG').length;
    const cats = active.filter((p) => p.species === 'CAT').length;
    const occRooms = new Set(active.map((p) => p.roomNumber)).size;
    document.getElementById('headerStats').textContent = `在店 ${active.length} 只（狗 ${dogs} · 猫 ${cats}）｜ 已住 ${occRooms}/81 间`;
  }

  function render() {
    updateHeader();
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === ui.tab);
    });
    const main = document.getElementById('mainContent');
    if (ui.tab === 'today') renderTodayTab(main);
    else if (ui.tab === 'rooms') renderRoomsTab(main);
    else if (ui.tab === 'weight') renderWeightTab(main);
    else if (ui.tab === 'alumni') renderAlumniTab(main);
    else if (ui.tab === 'settings') renderSettingsTab(main);
  }

  // ===== 7. TAB 1: 今日打卡 =====
  function renderTodayTab(container) {
    const today = localDateStr();
    const tomorrow = localDateStr(1);
    const active = getCheckedIn();
    const reserved = getReserved();
    const filledCount = active.filter((p) => !!findSummary(p.id, today)).length;

    // Alerts
    const alerts = [];
    const todayOut = active.filter((p) => p.checkOutDate === today);
    const tmrOut = active.filter((p) => p.checkOutDate === tomorrow);
    const todayRes = reserved.filter((p) => !isExpiredReservation2Plus(p, today) && p.checkInDate <= today);
    const todayNew = active.filter((p) => p.checkInDate === today && !p.checkInReminderDone);
    const isFriday = new Date().getDay() === 5;

    if (todayOut.length) {
      const names = todayOut.map((p) => `${p.roomNumber} ${p.name}${p.preCheckoutBath ? '(约洗澡)' : ''}`).join('、');
      alerts.push(`<div class="alert-pill danger"><span>🚪 <b>今日离校 (${todayOut.length})</b>：${esc(names)}</span></div>`);
    }
    if (tmrOut.length) {
      const names = tmrOut.map((p) => `${p.roomNumber} ${p.name}${p.preCheckoutBath ? '(约洗澡)' : ''}`).join('、');
      alerts.push(`<div class="alert-pill warn"><span>⏰ <b>明日离校 (${tmrOut.length})</b>：${esc(names)}</span></div>`);
    }
    if (todayRes.length) {
      todayRes.forEach((p) => {
        const overdue1 = isOverdueReservation1Day(p, today);
        alerts.push(`
          <div class="alert-pill ${overdue1 ? 'warn' : 'info'}" style="flex-wrap:wrap;gap:6px">
            <span style="cursor:pointer;text-decoration:underline" data-open-res-detail="${p.id}">${overdue1 ? '⚠️ <b>逾期 1 天未到</b>' : '📅 <b>今日预约到店</b>'}：${esc(p.roomNumber)} ${esc(p.name)}（${esc(p.breed || (p.species === 'CAT' ? '猫' : '狗'))}）→</span>
            <div style="display:flex;gap:5px;flex-wrap:wrap">
              <button class="btn-sm" style="background:var(--blue);color:#fff" data-confirm-arrive="${p.id}">确认到店</button>
              <button class="btn-sm" style="background:var(--gold);color:#3A160B" data-reschedule-res="${p.id}">📅 推迟改期</button>
              <button class="btn-sm" style="background:var(--red-bg);color:var(--red)" data-del-res="${p.id}">删除不来了</button>
            </div>
          </div>`);
      });
    }
    if (todayNew.length) {
      const names = todayNew.map((p) => `${p.roomNumber} ${p.name}`).join('、');
      alerts.push(`<div class="alert-pill gold"><span>✨ <b>今日新入住</b>：${esc(names)}（记得入校检查与物品登记）</span></div>`);
    }
    const unprintedNew = active.filter((p) => p.checkInDate === today && !p.doorSlipPrinted);
    if (unprintedNew.length) {
      const names = unprintedNew.map((p) => `${p.roomNumber} ${p.name}`).join('、');
      alerts.push(`
        <div class="alert-pill warn">
          <span>🖨️ <b>今日有 ${unprintedNew.length} 只新入住未导出房门小纸条</b>：${esc(names)}</span>
          <button class="btn-sm" style="background:var(--burgundy);color:#fff" id="btnBannerDoorSlip">一键导出</button>
        </div>`);
    }
    const lowStockPets = active.filter((p) => computeStockStatus(p).anyWarn);
    if (lowStockPets.length) {
      const names = lowStockPets.map((p) => `${p.roomNumber} ${p.name}`).join('、');
      alerts.push(`<div class="alert-pill danger"><span>🥣 <b>余粮/鲜食/药物预警 (${lowStockPets.length})</b>：${esc(names)}（预计剩余 ≤ 2 天，请及时联系家长补备）</span></div>`);
    }
    if (isFriday && active.length) {
      alerts.push(`
        <div class="alert-pill gold">
          <span>⚖️ <b>今天是周五称重日</b>，点击前往批量录入与导出体重长图</span>
          <button class="btn-sm" style="background:var(--burgundy);color:#fff" data-goto-weight="1">去称重</button>
        </div>`);
    }

    // Sticky notes
    const pendingNotes = state.stickyNotes.filter((n) => !n.isDone).length;
    const stickyHtml = `
      <div class="sticky-box">
        <div class="sticky-header" id="toggleSticky">
          <span>📝 今日临时便签（待办 ${pendingNotes} 条）</span>
          <span>${ui.stickyOpen ? '收起 ▲' : '展开 ▼'}</span>
        </div>
        <div class="sticky-body ${ui.stickyOpen ? '' : 'hidden'}">
          <div class="sticky-add-row">
            <input class="search-input" style="height:34px;font-size:13px" id="stickyInput" placeholder="如：1208 改下午4点接，提前2点洗澡..." />
            <button class="btn-sm" style="background:var(--burgundy);color:#fff" id="btnAddSticky">添加</button>
          </div>
          ${state.stickyNotes.length === 0 ? '<div style="font-size:12px;color:#9E8E78;padding:4px 0">暂无临时便签</div>' : state.stickyNotes.map((n) => `
            <div class="sticky-item ${n.isDone ? 'done' : ''}">
              <span class="sticky-text" data-toggle-note="${n.id}">${n.isDone ? '☑' : '☐'} ${esc(n.content)}</span>
              <button class="btn-sm" style="background:#F3E7D8;color:#7A5410" data-del-note="${n.id}">删</button>
            </div>
          `).join('')}
        </div>
      </div>`;

    // Filtered pets
    const q = ui.search.trim().toLowerCase();
    const filtered = active.filter((p) => {
      if (ui.filter === 'DOG' && p.species !== 'DOG') return false;
      if (ui.filter === 'CAT' && p.species !== 'CAT') return false;
      if (ui.filter === 'UNFED' && !isUnfedToday(p)) return false;
      if (ui.filter === 'NO_SUMMARY' && !!findSummary(p.id, today)) return false;
      if (ui.filter === 'LOW_FOOD' && !computeStockStatus(p).anyWarn) return false;
      if (q && !(p.roomNumber.toLowerCase().includes(q) || p.name.toLowerCase().includes(q) || (p.breed || '').toLowerCase().includes(q))) return false;
      return true;
    });

    const petsHtml = filtered.length === 0
      ? `<div class="card empty-state">
           <div style="font-size:36px;margin-bottom:8px">🐾</div>
           <div style="font-weight:700;margin-bottom:6px">${active.length === 0 ? '当前暂无在店宠物' : '没有符合筛选条件的宠物'}</div>
           <div style="font-size:13px;margin-bottom:14px">${active.length === 0 ? '点击右上角「+ 入住/预约」办理第一只毛孩子入住，或去「设置」导入同事发来的档案。' : '试试切换筛选条件或清空搜索词。'}</div>
           ${active.length === 0 ? '<button class="btn-primary" style="max-width:200px;margin:0 auto" id="btnEmptyCheckIn">+ 办理入住 / 预约</button>' : ''}
         </div>`
      : filtered.map((p) => renderPetCard(p, today)).join('');

    container.innerHTML = `
      ${stickyHtml}
      ${alerts.length ? `<div class="alert-strip">${alerts.join('')}</div>` : ''}
      <div class="top-tools">
        <input class="search-input" id="todaySearch" placeholder="搜房号 / 昵称 / 品种..." value="${esc(ui.search)}" />
        <button class="btn-batch" style="background:#5C3A21;color:#FFF" id="btnDoorSlip">🖨️ 小纸条</button>
        <button class="btn-batch" style="background:var(--gold);color:#3A160B" id="btnFeedingSheet">🥣 喂食清单</button>
        <button class="btn-batch" id="btnBatchExport">批量小结 (${filledCount}/${active.length})</button>
      </div>
      <div class="chip-scroll">
        ${[
          ['ALL', `全部 (${active.length})`],
          ['DOG', `狗 (${active.filter((x) => x.species === 'DOG').length})`],
          ['CAT', `猫 (${active.filter((x) => x.species === 'CAT').length})`],
          ['UNFED', `待喂 (${active.filter((x) => isUnfedToday(x)).length})`],
          ['NO_SUMMARY', `未写小结 (${active.length - filledCount})`],
          ['LOW_FOOD', `余粮/库存预警 (${active.filter((x) => computeStockStatus(x).anyWarn).length})`]
        ].map(([k, lbl]) => `<button class="chip ${ui.filter === k ? 'active' : ''}" data-filter="${k}">${lbl}</button>`).join('')}
      </div>
      ${petsHtml}
    `;

    // Wire events
    document.getElementById('toggleSticky').addEventListener('click', () => { ui.stickyOpen = !ui.stickyOpen; render(); });
    const addSticky = () => {
      const val = (document.getElementById('stickyInput').value || '').trim();
      if (!val) return;
      state.stickyNotes.unshift({ id: allocId(), content: val, isDone: false, createdAt: Date.now() });
      saveState(); render();
    };
    document.getElementById('btnAddSticky').addEventListener('click', addSticky);
    document.getElementById('stickyInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') addSticky(); });

    container.querySelectorAll('[data-toggle-note]').forEach((el) => el.addEventListener('click', () => {
      const n = state.stickyNotes.find((x) => x.id === Number(el.dataset.toggleNote));
      if (n) { n.isDone = !n.isDone; saveState(); render(); }
    }));
    container.querySelectorAll('[data-del-note]').forEach((el) => el.addEventListener('click', () => {
      state.stickyNotes = state.stickyNotes.filter((x) => x.id !== Number(el.dataset.delNote));
      saveState(); render();
    }));
    container.querySelectorAll('[data-confirm-arrive]').forEach((el) => el.addEventListener('click', () => {
      const p = state.stays.find((x) => x.id === Number(el.dataset.confirmArrive));
      if (p) {
        p.status = 'CHECKED_IN';
        p.checkInDate = localDateStr();
        p.doorSlipPrinted = !!p.doorSlipPrinted;
        state.roomStates[p.roomNumber] = 'NORMAL';
        saveState();
        showToast(p.doorSlipPrinted ? `${p.name} 已确认到店入住 ${p.roomNumber}（小纸条已提前打印）` : `${p.name} 已确认到店入住 ${p.roomNumber}，记得导出房门小纸条`);
        render();
      }
    }));
    container.querySelectorAll('[data-open-res-detail]').forEach((el) => el.addEventListener('click', () => {
      openPetDetailModal(Number(el.dataset.openResDetail));
    }));
    container.querySelectorAll('[data-reschedule-res]').forEach((el) => el.addEventListener('click', () => {
      const p = state.stays.find((x) => x.id === Number(el.dataset.rescheduleRes));
      if (p) openRescheduleReservationModal(p);
    }));
    container.querySelectorAll('[data-del-res]').forEach((el) => el.addEventListener('click', () => {
      const p = state.stays.find((x) => x.id === Number(el.dataset.delRes));
      if (p && window.confirm(`确认删除「${p.roomNumber} ${p.name}」的预约并释放房位吗？`)) {
        state.stays = state.stays.filter((x) => x.id !== p.id);
        saveState();
        showToast(`已删除 ${p.name} 的预约`);
        render();
      }
    }));
    const gw = container.querySelector('[data-goto-weight]');
    if (gw) gw.addEventListener('click', () => { ui.tab = 'weight'; render(); });

    const sInput = document.getElementById('todaySearch');
    sInput.addEventListener('input', (e) => { ui.search = e.target.value; render(); });
    const openDoorSlip = (opts = {}) => window.PetCastleDoorSlip.openModalUI({
      state, localDateStr, esc, openModal, closeModal, showToast, saveState, render,
      openEditPet: (petObj, onDone) => openCheckInModal({ editPet: petObj, onAfterSave: onDone }),
      ...opts
    });
    const bds = document.getElementById('btnBannerDoorSlip');
    if (bds) bds.addEventListener('click', () => openDoorSlip({ presetFilter: 'UNPRINTED_NEW' }));
    document.getElementById('btnDoorSlip').addEventListener('click', () => openDoorSlip());
    document.getElementById('btnFeedingSheet').addEventListener('click', openFeedingSheetModal);
    document.getElementById('btnBatchExport').addEventListener('click', openBatchExportModal);

    container.querySelectorAll('[data-filter]').forEach((btn) => btn.addEventListener('click', () => {
      ui.filter = btn.dataset.filter; render();
    }));

    const emptyBtn = document.getElementById('btnEmptyCheckIn');
    if (emptyBtn) emptyBtn.addEventListener('click', () => openCheckInModal());

    // Pet card interactions
    container.querySelectorAll('[data-low-food]').forEach((btn) => btn.addEventListener('click', () => {
      const p = state.stays.find((x) => x.id === Number(btn.dataset.lowFood));
      if (p) { p.lowFoodAlert = !p.lowFoodAlert; saveState(); render(); }
    }));
    container.querySelectorAll('[data-clear-obs]').forEach((btn) => btn.addEventListener('click', () => {
      const p = state.stays.find((x) => x.id === Number(btn.dataset.clearObs));
      if (p) { p.keyObservation = false; saveState(); showToast(`已解除 ${p.name} 的重点观察`); render(); }
    }));
    container.querySelectorAll('[data-meal]').forEach((btn) => btn.addEventListener('click', () => {
      const [idStr, slot] = btn.dataset.meal.split(':');
      openMealPicker(Number(idStr), slot);
    }));
    container.querySelectorAll('[data-extra-meal]').forEach((btn) => btn.addEventListener('click', () => {
      const [idStr, token] = btn.dataset.extraMeal.split(':');
      openExtraMealPicker(Number(idStr), token);
    }));
    container.querySelectorAll('[data-med]').forEach((btn) => btn.addEventListener('click', () => {
      const stayId = Number(btn.dataset.med);
      const pet = state.stays.find((x) => x.id === stayId);
      const log = getOrCreateDailyLog(stayId, today);
      const nextDone = !log.medicationDone;
      log.medicationDone = nextDone;
      if (pet && (pet.medStockMode || 'NONE') !== 'NONE' && pet.medStockRemaining != null) {
        const dose = Math.max(0.1, Number(pet.medDoseAmount) || 1);
        const cur = Number(pet.medStockRemaining);
        pet.medStockRemaining = nextDone
          ? Math.max(0, Math.round((cur - dose) * 100) / 100)
          : Math.round((cur + dose) * 100) / 100;
      }
      saveState(); render();
    }));
    container.querySelectorAll('[data-fresh-serve]').forEach((btn) => btn.addEventListener('click', () => {
      const [idStr, act] = btn.dataset.freshServe.split(':');
      const stayId = Number(idStr);
      const pet = state.stays.find((x) => x.id === stayId);
      if (!pet) return;
      const log = getOrCreateDailyLog(stayId, today);
      const per = Math.max(0.1, Number(pet.freshPerServing) || 1);
      if (act === 'add') {
        log.freshServedCount = (log.freshServedCount || 0) + 1;
        if (pet.freshStockRemaining != null) {
          pet.freshStockRemaining = Math.max(0, Math.round((Number(pet.freshStockRemaining) - per) * 100) / 100);
        }
        showToast(`${pet.name} 已喂 1 份鲜食`);
      } else if (act === 'undo' && (log.freshServedCount || 0) > 0) {
        log.freshServedCount -= 1;
        if (pet.freshStockRemaining != null) {
          pet.freshStockRemaining = Math.round((Number(pet.freshStockRemaining) + per) * 100) / 100;
        }
        showToast(`已撤销 1 份鲜食并退回库存`);
      }
      saveState(); render();
    }));
    container.querySelectorAll('[data-restock]').forEach((btn) => btn.addEventListener('click', () => {
      const [idStr, kind] = btn.dataset.restock.split(':');
      openRestockModal(Number(idStr), kind);
    }));
    container.querySelectorAll('[data-care]').forEach((btn) => btn.addEventListener('click', () => {
      const [idStr, item] = btn.dataset.care.split('::');
      const log = getOrCreateDailyLog(Number(idStr), today);
      const done = new Set(splitTags(log.completedCareItems));
      if (done.has(item)) done.delete(item); else done.add(item);
      log.completedCareItems = Array.from(done).join(',');
      saveState(); render();
    }));
    container.querySelectorAll('[data-summary]').forEach((btn) => btn.addEventListener('click', () => {
      openSummaryModal(Number(btn.dataset.summary));
    }));
    container.querySelectorAll('[data-detail]').forEach((btn) => btn.addEventListener('click', () => {
      openPetDetailModal(Number(btn.dataset.detail));
    }));
  }

  function renderPetCard(p, today) {
    const log = findDailyLog(p.id, today);
    const hasSummary = !!findSummary(p.id, today);
    const safety = splitTags(p.safetyTags);
    const careList = splitTags(p.careItems);
    const careDone = new Set(splitTags(log?.completedCareItems));
    const dayNum = computeDayNum(p.checkInDate);
    const outLabel = p.checkOutDate ? `${p.checkOutDate.slice(5)}离` : '离校暂不确定';

    const extras = parseExtraMeals(log);
    const mealButtons = [];
    const mealCls = (v) => v === '光盘' || v === '吃大半' ? 'done' : v === '吃少许' ? 'partial' : v === '拒食' ? 'refuse' : '';

    if (p.mealsPerDay === 1) {
      const v = log?.breakfastStatus || '';
      mealButtons.push(`<button class="meal-btn ${mealCls(v)}" data-meal="${p.id}:breakfastStatus">第1顿${v ? `·${v}` : ''}</button>`);
    } else if (p.mealsPerDay === 2) {
      [['breakfastStatus', '早餐'], ['dinnerStatus', '晚餐']].forEach(([f, l]) => {
        const v = log?.[f] || '';
        mealButtons.push(`<button class="meal-btn ${mealCls(v)}" data-meal="${p.id}:${f}">${l}${v ? `·${v}` : ''}</button>`);
      });
    } else if (p.mealsPerDay >= 3) {
      [['breakfastStatus', '早餐'], ['lunchStatus', '午餐'], ['dinnerStatus', '晚餐']].forEach(([f, l]) => {
        const v = log?.[f] || '';
        mealButtons.push(`<button class="meal-btn ${mealCls(v)}" data-meal="${p.id}:${f}">${l}${v ? `·${v}` : ''}</button>`);
      });
      for (let m = 4; m <= p.mealsPerDay; m++) {
        const lbl = `第${m}顿`;
        const idx = extras.findIndex((e) => e.label === lbl);
        const v = idx >= 0 ? (extras[idx].status || '') : '';
        mealButtons.push(`<button class="meal-btn ${mealCls(v)}" data-extra-meal="${p.id}:${idx >= 0 ? idx : 'NEW_' + m}">${lbl}${v ? `·${v}` : ''}</button>`);
      }
    }
    // Ad-hoc extra meals already recorded
    extras.forEach((em, idx) => {
      if (!/^第[4-6]顿$/.test(em.label || '')) {
        mealButtons.push(`<button class="meal-btn ${mealCls(em.status)}" data-extra-meal="${p.id}:${idx}">${esc(em.label)}${em.status ? `·${esc(em.status)}` : ''}</button>`);
      }
    });
    // Always show compact + 加餐 button
    mealButtons.push(`<button class="meal-btn" style="flex:0 0 auto;padding:5px 10px;border-style:dashed;color:var(--burgundy)" data-extra-meal="${p.id}:NEW">+ 加餐</button>`);

    return `
      <div class="card ${p.keyObservation ? 'key-obs' : ''}">
        <div class="pet-head">
          ${p.avatarDataUrl
            ? `<img src="${p.avatarDataUrl}" class="pet-avatar" alt="${esc(p.name)}" />`
            : `<div class="pet-avatar">${p.species === 'CAT' ? '🐱' : '🐶'}</div>`}
          <div class="pet-info">
            <div class="pet-name-row">
              <span class="room-badge">${esc(p.roomNumber)}</span>
              <span class="pet-name">${esc(p.name)}</span>
              ${p.preferEnglishSummary ? '<span class="room-badge" style="background:var(--blue);font-size:10.5px">EN</span>' : ''}
              ${p.keyObservation ? `<span class="obs-badge" data-clear-obs="${p.id}" title="点击解除">重点观察 ✕</span>` : ''}
            </div>
            <div class="pet-meta">
              ${esc(p.roomType)} · ${esc(p.breed || (p.species === 'CAT' ? '猫咪' : '狗狗'))} · 第${dayNum}天 · ${esc(outLabel)}${p.preCheckoutBath ? ' · 🛁约洗澡' : ''}
            </div>
          </div>
          <button class="low-food-btn ${p.lowFoodAlert ? 'active' : ''}" data-low-food="${p.id}">
            ${p.lowFoodAlert ? '⚠️ 余粮告急' : '余粮正常'}
          </button>
        </div>

        ${safety.length ? `<div class="safety-row">${safety.map((t) => `<span class="safety-tag">⚠️ ${esc(t)}</span>`).join('')}</div>` : ''}
        ${p.specialInstruction ? `<div class="special-box">📌 特别注意：${esc(p.specialInstruction)}</div>` : ''}

        <div class="feed-std">
          🥣 喂食：${p.mealsPerDay === 0 ? '自助采食' : `每日${p.mealsPerDay}顿`}${p.portionPerMeal ? ` · 每顿 ${esc(p.portionPerMeal)}` : ''}${p.processingTags ? ` · ${esc(p.processingTags.replace(/,/g, ' / '))}` : ''}${p.feedingNotes ? `（${esc(p.feedingNotes)}）` : ''}
        </div>

        <div class="meal-row" style="flex-wrap:wrap">
          ${mealButtons.join('')}
        </div>

        ${p.medicationNote ? `
          <button class="med-btn ${log?.medicationDone ? 'done' : ''}" data-med="${p.id}">
            💊 喂药/涂药：${esc(p.medicationNote)} ${log?.medicationDone ? '✓ 已完成' : '（点此打卡）'}
          </button>` : ''}

        ${renderStockStrip(p, log)}

        ${careList.length ? `
          <div class="care-row">
            ${careList.map((item) => `
              <button class="care-chip ${careDone.has(item) ? 'done' : ''}" data-care="${p.id}::${esc(item)}">
                ${careDone.has(item) ? '✓ ' : ''}${esc(item)}
              </button>`).join('')}
          </div>` : ''}

        <div class="card-footer">
          <button class="btn-outline" data-detail="${p.id}">详情 / 物品(${(p.itemPhotoIds || []).length}) / 离校</button>
          <button class="${hasSummary ? 'btn-gold' : 'btn-primary'}" data-summary="${p.id}">
            ${hasSummary ? '✓ 今日小结（可导出）' : '📝 写今日小结'}
          </button>
        </div>
      </div>`;
  }

  function renderStockStrip(p, log) {
    const st = computeStockStatus(p);
    const lines = [];
    if (st.food) {
      const dTxt = st.food.remDays != null ? `（约剩 ${st.food.remDays.toFixed(1)} 天）` : '';
      lines.push(`
        <div class="stock-line ${st.food.warn ? 'warn' : ''}">
          <span>🥣 主粮剩 ${esc(st.food.label)}${dTxt}${st.food.warn ? ' · 即将吃完！' : ''}</span>
          <div class="stock-actions">
            <button class="btn-sm" style="background:var(--gold-soft);color:#6B4708" data-restock="${p.id}:food">+ 补粮</button>
          </div>
        </div>`);
    }
    if (st.fresh) {
      const served = log?.freshServedCount || 0;
      lines.push(`
        <div class="stock-line ${st.fresh.warn ? 'warn' : ''}">
          <span>🥩 鲜食剩 ${esc(st.fresh.label)}${served ? `（今日已喂${served}份）` : ''}${st.fresh.warn ? ' · 即将吃完！' : ''}</span>
          <div class="stock-actions">
            <button class="btn-sm" style="background:var(--burgundy);color:#fff" data-fresh-serve="${p.id}:add">喂1份</button>
            ${served > 0 ? `<button class="btn-sm" style="background:#EEE;color:#555" data-fresh-serve="${p.id}:undo">撤销</button>` : ''}
            <button class="btn-sm" style="background:var(--gold-soft);color:#6B4708" data-restock="${p.id}:fresh">+补</button>
          </div>
        </div>`);
    }
    if (st.med) {
      const dTxt = st.med.remDays != null ? `（约${st.med.remDays.toFixed(1)}天）` : '';
      lines.push(`
        <div class="stock-line ${st.med.warn ? 'warn' : ''}">
          <span>💊 药物剩 ${esc(st.med.label)}${dTxt}${st.med.warn ? ' · 即将用完！' : ''}</span>
          <div class="stock-actions">
            <button class="btn-sm" style="background:var(--gold-soft);color:#6B4708" data-restock="${p.id}:med">+ 补药</button>
          </div>
        </div>`);
    }
    return lines.length ? `<div class="stock-strip">${lines.join('')}</div>` : '';
  }

  function openRestockModal(stayId, kind) {
    const pet = state.stays.find((x) => x.id === stayId);
    if (!pet) return;
    const labelMap = { food: '补主粮', fresh: '补鲜食', med: '补药物' };
    const unit = kind === 'food'
      ? (pet.foodStockMode === 'GRAMS' ? 'g' : pet.foodStockMode === 'PER_DAY_PACK' ? '袋' : '包')
      : kind === 'fresh'
        ? (pet.freshUnitLabel || (pet.freshStockMode === 'GRAMS' ? 'g' : '袋'))
        : (pet.medUnitLabel || (pet.medStockMode === 'DOSES' ? '次' : '粒'));

    openModal(`${pet.roomNumber} ${pet.name} · ${labelMap[kind]}`, `
      <div class="form-group">
        <label class="form-label">本次新增补入数量（单位：${esc(unit)}）</label>
        <input class="form-input" type="number" step="0.5" id="restockAmt" placeholder="如：500 或 5" />
      </div>
      <button class="btn-primary" style="width:100%" id="btnDoRestock">确认累加库存</button>
    `, (body) => {
      body.querySelector('#btnDoRestock').addEventListener('click', () => {
        const add = parseFloat(body.querySelector('#restockAmt').value);
        if (isNaN(add) || add <= 0) { showToast('请输入大于 0 的数量'); return; }
        if (kind === 'food') {
          pet.foodStockRemaining = Math.round(((Number(pet.foodStockRemaining) || 0) + add) * 100) / 100;
          pet.lowFoodAlert = false;
        } else if (kind === 'fresh') {
          pet.freshStockRemaining = Math.round(((Number(pet.freshStockRemaining) || 0) + add) * 100) / 100;
        } else if (kind === 'med') {
          pet.medStockRemaining = Math.round(((Number(pet.medStockRemaining) || 0) + add) * 100) / 100;
        }
        saveState();
        closeModal();
        showToast(`已为 ${pet.name} ${labelMap[kind]} +${add}${unit}`);
        render();
      });
    });
  }

  function openFeedingSheetModal() {
    const active = getCheckedIn();
    const today = localDateStr();
    openModal('🥣 导出今日喂食清单高清长图', `
      <div style="font-size:13px;color:var(--muted);margin-bottom:12px">
        按房号顺序（1201→1342）生成高清长图，包含每只宠物的喂食标准、鲜食、安全防打架提醒、独立用药、今日已喂进度及剩余库存，方便直接发微信给代班同事。
      </div>
      <div class="form-group">
        <label class="form-label">选择导出范围</label>
        <select class="form-select" id="feedSheetScope">
          <option value="ALL">全店在店 (${active.length} 只)</option>
          <option value="DOG">仅狗区 (${active.filter((p) => p.species === 'DOG').length} 只)</option>
          <option value="CAT">仅猫区 (${active.filter((p) => p.species === 'CAT').length} 只)</option>
        </select>
      </div>
      <button class="btn-primary" style="width:100%;min-height:44px" id="btnGenFeedSheet">生成高清喂食清单长图</button>
    `, (body) => {
      body.querySelector('#btnGenFeedSheet').addEventListener('click', async () => {
        const scope = body.querySelector('#feedSheetScope').value;
        const scopeLabel = scope === 'DOG' ? '仅狗区' : scope === 'CAT' ? '仅猫区' : '全店';
        const targets = active
          .filter((p) => scope === 'ALL' || p.species === scope)
          .sort((a, b) => Number(a.roomNumber) - Number(b.roomNumber));

        const entries = targets.map((p) => {
          const log = findDailyLog(p.id, today);
          const mealDesc = p.mealsPerDay === 0 ? '自助采食' : `每日${p.mealsPerDay}顿`;
          const feedParts = [mealDesc];
          if (p.portionPerMeal) feedParts.push(`每顿 ${p.portionPerMeal}`);
          if (p.processingTags) feedParts.push(p.processingTags.replace(/,/g, '·'));
          if (p.feedingNotes) feedParts.push(`备注：${p.feedingNotes}`);

          const safetyParts = splitTags(p.safetyTags);
          if (p.specialInstruction) safetyParts.push(p.specialInstruction);

          const progParts = [];
          if (p.mealsPerDay === 0) {
            progParts.push('自助采食');
          } else if (p.mealsPerDay === 1) {
            progParts.push(log?.breakfastStatus ? `第1顿✓(${log.breakfastStatus})` : '第1顿待喂');
          } else if (p.mealsPerDay === 2) {
            progParts.push(log?.breakfastStatus ? `早✓(${log.breakfastStatus})` : '早待喂');
            progParts.push(log?.dinnerStatus ? `晚✓(${log.dinnerStatus})` : '晚待喂');
          } else {
            progParts.push(log?.breakfastStatus ? `早✓(${log.breakfastStatus})` : '早待喂');
            progParts.push(log?.lunchStatus ? `午✓(${log.lunchStatus})` : '午待喂');
            progParts.push(log?.dinnerStatus ? `晚✓(${log.dinnerStatus})` : '晚待喂');
            parseExtraMeals(log).forEach((em) => { if (em.status) progParts.push(`${em.label}✓(${em.status})`); });
          }

          const st = computeStockStatus(p);
          const stParts = [];
          if (st.food) stParts.push(`主粮剩${st.food.label}`);
          if (st.fresh) stParts.push(`鲜食剩${st.fresh.label}`);
          if (st.med) stParts.push(`药剩${st.med.label}`);

          let freshText = '';
          if (st.fresh) {
            const per = p.freshPerServing || 1;
            const unit = p.freshUnitLabel || (p.freshStockMode === 'GRAMS' ? 'g' : '袋');
            freshText = `每次 ${per}${unit}（剩余 ${st.fresh.label}${log?.freshServedCount ? `，今日已喂${log.freshServedCount}份` : ''}）`;
          }

          return {
            roomNumber: p.roomNumber,
            roomType: p.roomType,
            name: p.name,
            breed: p.breed,
            species: p.species,
            feedingText: feedParts.join(' · '),
            freshText,
            safetyText: safetyParts.join(' ｜ '),
            medText: p.medicationNote ? `${p.medicationNote}${log?.medicationDone ? '（今日已喂✓）' : '（今日待喂）'}` : '',
            progressText: progParts.join(' · '),
            stockText: stParts.join(' / '),
            stockLow: st.anyWarn
          };
        });

        const canvas = await window.PetCastleExporters.renderFeedingSheetCanvas(entries, scopeLabel, today);
        openImagePreviewModal(`宠物城堡 · 今日喂食清单（${scopeLabel}）`, canvas, `宠物城堡_喂食清单_${scopeLabel}_${today}.png`);
      });
    });
  }

  function openMealPicker(stayId, field) {
    const pet = state.stays.find((x) => x.id === stayId);
    if (!pet) return;
    const today = localDateStr();
    const log = getOrCreateDailyLog(stayId, today);
    const cur = log[field] || '';
    const slotLabel = field === 'breakfastStatus' ? '早饭' : field === 'lunchStatus' ? '中饭' : '晚饭';

    openModal(`${pet.roomNumber} ${pet.name} · ${slotLabel}打卡`, `
      <div style="font-size:13px;color:var(--muted);margin-bottom:12px">点击选项完成打卡，再次点击已选项可撤销（防手滑）。</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        ${MEAL_STATUSES.map((st) => `
          <button class="btn-outline" style="min-height:48px;font-size:15px;${cur === st ? 'background:var(--burgundy);color:#fff;border-color:var(--burgundy)' : ''}" data-pick-meal="${st}">
            ${cur === st ? '✓ ' : ''}${st}
          </button>
        `).join('')}
      </div>
    `, (body) => {
      body.querySelectorAll('[data-pick-meal]').forEach((btn) => btn.addEventListener('click', () => {
        const picked = btn.dataset.pickMeal;
        const prevFed = countFedMealsInLog(log);
        log[field] = cur === picked ? '' : picked;
        const newFed = countFedMealsInLog(log);
        applyMainFoodStockDelta(pet, prevFed, newFed);
        if (log[field]) checkKeyObservationTrigger(pet, log[field], null);
        saveState();
        closeModal();
        render();
      }));
    });
  }

  function openExtraMealPicker(stayId, token) {
    const pet = state.stays.find((x) => x.id === stayId);
    if (!pet) return;
    const today = localDateStr();
    const log = getOrCreateDailyLog(stayId, today);
    const extras = parseExtraMeals(log);
    const isFixedCustom = String(token).startsWith('NEW_');
    const fixedNum = isFixedCustom ? token.replace('NEW_', '') : null;
    const isNewAdhoc = token === 'NEW';
    const existingIdx = (!isFixedCustom && !isNewAdhoc) ? Number(token) : -1;
    const existing = existingIdx >= 0 ? extras[existingIdx] : null;
    const d = new Date();
    const defaultLabel = existing ? existing.label : (fixedNum ? `第${fixedNum}顿` : `${pad2(d.getHours())}:${pad2(d.getMinutes())} 加餐`);
    const cur = existing ? existing.status : '';

    openModal(`${pet.roomNumber} ${pet.name} · ${defaultLabel}`, `
      <div style="font-size:13px;color:var(--muted);margin-bottom:12px">选择本次进食状态；已记录的餐次可点击下方「删除此餐」。</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        ${MEAL_STATUSES.map((st) => `
          <button class="btn-outline" style="min-height:48px;font-size:15px;${cur === st ? 'background:var(--burgundy);color:#fff;border-color:var(--burgundy)' : ''}" data-pick-extra="${st}">
            ${cur === st ? '✓ ' : ''}${st}
          </button>
        `).join('')}
      </div>
      ${existing ? '<button class="btn-danger" style="width:100%;margin-top:12px" id="btnDelExtra">删除此餐记录</button>' : ''}
    `, (body) => {
      body.querySelectorAll('[data-pick-extra]').forEach((btn) => btn.addEventListener('click', () => {
        const picked = btn.dataset.pickExtra;
        const prevFed = countFedMealsInLog(log);
        if (existingIdx >= 0) {
          if (cur === picked) extras.splice(existingIdx, 1);
          else extras[existingIdx].status = picked;
        } else {
          extras.push({ label: defaultLabel, status: picked });
        }
        saveExtraMeals(log, extras);
        const newFed = countFedMealsInLog(log);
        applyMainFoodStockDelta(pet, prevFed, newFed);
        checkKeyObservationTrigger(pet, picked, null);
        saveState();
        closeModal();
        render();
      }));
      const bDel = body.querySelector('#btnDelExtra');
      if (bDel) bDel.addEventListener('click', () => {
        const prevFed = countFedMealsInLog(log);
        extras.splice(existingIdx, 1);
        saveExtraMeals(log, extras);
        const newFed = countFedMealsInLog(log);
        applyMainFoodStockDelta(pet, prevFed, newFed);
        saveState();
        closeModal();
        render();
        if (typeof opts.onAfterSave === 'function') opts.onAfterSave();
      });
    });
  }

  function daysDiffIso(fromIso, toIso) {
    if (!fromIso || !toIso) return 0;
    const a = new Date(fromIso + 'T00:00:00');
    const b = new Date(toIso + 'T00:00:00');
    if (isNaN(a.getTime()) || isNaN(b.getTime())) return 0;
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }
  function shiftIsoDate(iso, deltaDays) {
    if (!iso) return null;
    const d = new Date(iso + 'T00:00:00');
    if (isNaN(d.getTime())) return null;
    d.setDate(d.getDate() + deltaDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function isExpiredReservation7Plus(stay, today) {
    if (stay.status !== 'RESERVED') return false;
    if (stay.checkOutDate && daysDiffIso(stay.checkOutDate, today) >= 7) return true;
    return daysDiffIso(stay.checkInDate, today) >= 7;
  }
  function autoPurgeOldExpiredReservations() {
    const today = localDateStr();
    const before = state.stays.length;
    state.stays = state.stays.filter((s) => !isExpiredReservation7Plus(s, today));
    if (state.stays.length !== before) saveState();
  }
  function isExpiredReservation2Plus(stay, today) {
    if (stay.status !== 'RESERVED') return false;
    if (stay.checkOutDate && stay.checkOutDate < today) return true;
    return daysDiffIso(stay.checkInDate, today) >= 2;
  }
  function isOverdueReservation1Day(stay, today) {
    if (stay.status !== 'RESERVED' || isExpiredReservation2Plus(stay, today)) return false;
    return daysDiffIso(stay.checkInDate, today) === 1;
  }
  function openRescheduleReservationModal(pet, onDone) {
    const today = localDateStr();
    const defaultNewIn = shiftIsoDate(today, 1) || today;
    const origDuration = pet.checkOutDate ? Math.max(1, daysDiffIso(pet.checkInDate, pet.checkOutDate)) : null;
    const defaultNewOut = origDuration ? shiftIsoDate(defaultNewIn, origDuration) : '';
    openModal(`📅 推迟预约日期 · ${pet.roomNumber} ${pet.name}`, `
      <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">
        原预约：${esc(pet.checkInDate)} ~ ${esc(pet.checkOutDate || '暂不确定')}${origDuration ? `（共 ${origDuration} 天，改入住日会自动同步顺延离校日）` : ''}
      </div>
      <div class="form-group">
        <label class="form-label">新的预计入住日期 *</label>
        <input class="form-input" type="date" id="rsNewIn" value="${defaultNewIn}" />
      </div>
      <div class="form-group">
        <label class="form-label">新的预计离校日期（选填）</label>
        <input class="form-input" type="date" id="rsNewOut" value="${defaultNewOut || ''}" />
      </div>
      <button class="btn-primary" style="width:100%" id="btnSaveReschedule">确认顺延预约</button>
    `, (body) => {
      const inEl = body.querySelector('#rsNewIn');
      const outEl = body.querySelector('#rsNewOut');
      inEl.addEventListener('change', () => {
        if (origDuration && inEl.value) {
          outEl.value = shiftIsoDate(inEl.value, origDuration) || '';
        }
      });
      body.querySelector('#btnSaveReschedule').addEventListener('click', () => {
        if (!inEl.value) { showToast('请选择新的入住日期'); return; }
        pet.checkInDate = inEl.value;
        pet.checkOutDate = outEl.value || null;
        saveState();
        closeModal();
        showToast(`已将 ${pet.name} 推迟至 ${pet.checkInDate}`);
        render();
        if (typeof onDone === 'function') onDone();
      });
    });
  }
  function openExpiredReservationsModal(expiredList) {
    openModal(`⏰ 过期未到预约（${expiredList.length} 条 · 已自动释放房间）`, `
      <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">
        超过预计入住日 2 天以上（或已过离校日）的预约已自动移出房态，不再占房。您可以选择推迟改期或直接删除：
      </div>
      ${expiredList.map((p) => `
        <div class="card" style="padding:10px 12px;margin-bottom:8px">
          <div style="font-size:13.5px;font-weight:700;color:var(--burgundy)">${esc(p.roomNumber)} ${esc(p.name)}（${esc(p.breed || (p.species === 'CAT' ? '猫' : '狗'))}）</div>
          <div style="font-size:12px;color:var(--muted);margin:3px 0 8px">原预约：${esc(p.checkInDate)} ~ ${esc(p.checkOutDate || '暂不确定')}</div>
          <div style="display:flex;gap:6px">
            <button class="btn-sm" style="background:var(--gold);color:#3A160B;flex:1" data-exp-resched="${p.id}">📅 推迟改期</button>
            <button class="btn-sm" style="background:var(--red-bg);color:var(--red);flex:1" data-exp-del="${p.id}">🗑️ 删除不来了</button>
          </div>
        </div>
      `).join('')}
      ${expiredList.length > 1 ? '<button class="btn-danger" style="width:100%;margin-top:4px" id="btnClearAllExp">🗑️ 一键全部删除</button>' : ''}
    `, (body) => {
      body.querySelectorAll('[data-exp-resched]').forEach((b) => b.addEventListener('click', () => {
        const p = state.stays.find((x) => x.id === Number(b.dataset.expResched));
        if (p) openRescheduleReservationModal(p);
      }));
      body.querySelectorAll('[data-exp-del]').forEach((b) => b.addEventListener('click', () => {
        const id = Number(b.dataset.expDel);
        state.stays = state.stays.filter((x) => x.id !== id);
        saveState();
        showToast('已删除该过期预约');
        closeModal();
        render();
      }));
      const clearAll = body.querySelector('#btnClearAllExp');
      if (clearAll) clearAll.addEventListener('click', () => {
        if (!window.confirm(`确认一键删除全部 ${expiredList.length} 条过期预约吗？`)) return;
        const ids = new Set(expiredList.map((x) => x.id));
        state.stays = state.stays.filter((x) => !ids.has(x.id));
        saveState();
        showToast(`已清空 ${ids.size} 条过期预约`);
        closeModal();
        render();
      });
    });
  }

  // ===== 8. TAB 2: 房态看板 (81 间) =====
  function renderRoomsTab(container) {
    const todayRooms = localDateStr();
    const active = getCheckedIn();
    const allReserved = getReserved();
    const expiredReserved = allReserved.filter((p) => isExpiredReservation2Plus(p, todayRooms));
    const reserved = allReserved.filter((p) => !isExpiredReservation2Plus(p, todayRooms));

    const occByRoom = {};
    active.forEach((p) => { (occByRoom[p.roomNumber] ||= []).push(p); });
    const resByRoom = {};
    reserved.forEach((p) => { (resByRoom[p.roomNumber] ||= []).push(p); });

    const rooms = ROOM_CATALOG.filter((r) => {
      if (ui.roomZone !== 'ALL' && r.species !== ui.roomZone) return false;
      if (ui.roomType !== 'ALL' && r.roomType !== ui.roomType) return false;
      return true;
    });

    let cntFree = 0, cntOcc = 0, cntRes = 0, cntDis = 0;
    ROOM_CATALOG.forEach((r) => {
      if (occByRoom[r.roomNumber]?.length) cntOcc++;
      else if (state.roomStates[r.roomNumber] === 'TO_DISINFECT') cntDis++;
      else if (resByRoom[r.roomNumber]?.length) cntRes++;
      else cntFree++;
    });

    const dogPetsTotal = active.filter((p) => p.species === 'DOG').length;
    const catPetsTotal = active.filter((p) => p.species === 'CAT').length;
    const unprintedRooms = active.filter((p) => p.checkInDate === todayRooms && !p.doorSlipPrinted);

    const typeStatHtml = ROOM_TYPES.map((t) => {
      const tRooms = ROOM_CATALOG.filter((r) => r.roomType === t);
      const isCatType = tRooms[0]?.species === 'CAT';
      let tOccRooms = 0, tResRooms = 0, tFreeRooms = 0, tPets = 0;
      tRooms.forEach((r) => {
        const occ = occByRoom[r.roomNumber] || [];
        if (occ.length) { tOccRooms++; tPets += occ.length; }
        else if (state.roomStates[r.roomNumber] === 'TO_DISINFECT') { /* disinfecting */ }
        else if (resByRoom[r.roomNumber]?.length) tResRooms++;
        else tFreeRooms++;
      });
      const isSel = ui.roomType === t;
      return `
        <button class="chip ${isSel ? 'active' : ''}" data-rtype="${t}" style="display:flex;flex-direction:column;align-items:flex-start;padding:6px 10px;border-radius:10px;line-height:1.35;text-align:left">
          <span style="font-weight:700;font-size:12.5px">${t}</span>
          <span style="font-size:11px;opacity:0.9">${tPets}只${isCatType ? '猫' : '狗'} · 住${tOccRooms} · 约${tResRooms} · 空${tFreeRooms}</span>
        </button>`;
    }).join('');

    container.innerHTML = `
      ${unprintedRooms.length ? `
        <div class="alert-pill warn" style="margin-bottom:8px">
          <span>🖨️ <b>今日有 ${unprintedRooms.length} 只新入住未导出小纸条</b>：${esc(unprintedRooms.map((p) => `${p.roomNumber} ${p.name}`).join('、'))}</span>
          <button class="btn-sm" style="background:var(--burgundy);color:#fff" id="btnRoomsDoorSlipBanner">一键导出</button>
        </div>` : ''}
      <div class="card" style="padding:10px 12px;background:#FFFBF2;border-color:var(--gold)">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
          <span style="font-size:13px;font-weight:700;color:var(--burgundy)">🐾 全店在店 ${active.length} 只（狗 ${dogPetsTotal} · 猫 ${catPetsTotal}）</span>
          ${expiredReserved.length ? `<button class="btn-sm" style="background:#FFE0B2;color:#BF360C" id="btnExpiredRes">⏰ 过期预约(${expiredReserved.length})</button>` : ''}
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
          <span style="font-size:11.5px;color:var(--muted)">已住 ${cntOcc}/81间 · 空闲 ${cntFree} · 预约 ${cntRes} · 待消毒 ${cntDis}</span>
          <div style="display:flex;gap:6px">
            <button class="btn-sm" style="background:#5C3A21;color:#fff" id="btnRoomsDoorSlip">🖨️ 小纸条</button>
            <button class="btn-sm" style="background:var(--burgundy);color:#fff" id="btnRoomsPetBoss">导入宠老板</button>
          </div>
        </div>
      </div>

      <div class="room-stats">
        <div class="stat-box"><div class="stat-num" style="color:var(--green)">${cntFree}</div><div class="stat-lbl">空闲(间)</div></div>
        <div class="stat-box"><div class="stat-num" style="color:var(--burgundy)">${cntOcc}</div><div class="stat-lbl">已住(间)</div></div>
        <div class="stat-box"><div class="stat-num" style="color:var(--blue)">${cntRes}</div><div class="stat-lbl">预约(间)</div></div>
        <div class="stat-box"><div class="stat-num" style="color:var(--purple)">${cntDis}</div><div class="stat-lbl">待消毒</div></div>
      </div>

      ${cntDis > 0 ? `
        <div class="card" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;background:var(--purple-bg);border-color:var(--purple)">
          <span style="font-size:13px;font-weight:700;color:var(--purple)">🧼 当前有 ${cntDis} 间房待消毒</span>
          <button class="btn-sm" style="background:var(--purple);color:#fff" id="btnBatchClean">一键全部标为空闲</button>
        </div>` : ''}

      <div class="chip-scroll">
        ${[['ALL', `全部(81间·${active.length}只)`], ['DOG', `狗区(61间·${dogPetsTotal}只)`], ['CAT', `猫区(20间·${catPetsTotal}只)`]].map(([k, l]) =>
          `<button class="chip ${ui.roomZone === k ? 'active' : ''}" data-zone="${k}">${l}</button>`
        ).join('')}
      </div>
      <div class="chip-scroll">
        <button class="chip ${ui.roomType === 'ALL' ? 'active' : ''}" data-rtype="ALL" style="display:flex;flex-direction:column;align-items:flex-start;padding:6px 10px;border-radius:10px;line-height:1.35">
          <span style="font-weight:700;font-size:12.5px">全部房型</span>
          <span style="font-size:11px;opacity:0.9">${active.length}只 · 住${cntOcc}/81间</span>
        </button>
        ${typeStatHtml}
      </div>

      <div class="room-grid">
        ${rooms.map((r) => {
          const occ = occByRoom[r.roomNumber] || [];
          const res = resByRoom[r.roomNumber] || [];
          const isDis = !occ.length && state.roomStates[r.roomNumber] === 'TO_DISINFECT';
          let cls = '', statusTxt = '空闲';
          if (occ.length) {
            cls = 'occupied';
            statusTxt = occ.map((p) => p.name).join('、') + (occ.length > 1 ? ` (${occ.length}只)` : '');
          } else if (isDis) {
            cls = 'disinfect';
            statusTxt = '待消毒（点此完成）';
          } else if (res.length) {
            cls = 'reserved';
            statusTxt = `预约：${res.map((p) => p.name).join('、')}`;
          }
          return `
            <div class="room-tile ${cls}" data-room="${r.roomNumber}">
              <div>
                <div class="room-num">${r.roomNumber}</div>
                <div class="room-type-lbl">${r.roomType}</div>
              </div>
              <div class="room-status-lbl">${esc(statusTxt)}</div>
            </div>`;
        }).join('')}
      </div>
    `;

    document.getElementById('btnRoomsPetBoss').addEventListener('click', () => {
      window.PetBossImporter.open({ state, ROOM_MAP, ROOM_CATALOG, openModal, closeModal, showToast, saveState, allocId, genUid, render });
    });
    const openRoomsDS = (opts = {}) => window.PetCastleDoorSlip.openModalUI({
      state, localDateStr, esc, openModal, closeModal, showToast, saveState, render,
      openEditPet: (petObj, onDone) => openCheckInModal({ editPet: petObj, onAfterSave: onDone }),
      ...opts
    });
    document.getElementById('btnRoomsDoorSlip').addEventListener('click', () => openRoomsDS());
    const rbds = document.getElementById('btnRoomsDoorSlipBanner');
    if (rbds) rbds.addEventListener('click', () => openRoomsDS({ presetFilter: 'UNPRINTED_NEW' }));
    const bexp = document.getElementById('btnExpiredRes');
    if (bexp) bexp.addEventListener('click', () => openExpiredReservationsModal(expiredReserved));
    const bc = document.getElementById('btnBatchClean');
    if (bc) bc.addEventListener('click', () => {
      Object.keys(state.roomStates).forEach((k) => { state.roomStates[k] = 'NORMAL'; });
      saveState();
      showToast('已将所有待消毒房间标为空闲');
      render();
    });
    container.querySelectorAll('[data-zone]').forEach((b) => b.addEventListener('click', () => { ui.roomZone = b.dataset.zone; render(); }));
    container.querySelectorAll('[data-rtype]').forEach((b) => b.addEventListener('click', () => { ui.roomType = b.dataset.rtype; render(); }));
    container.querySelectorAll('[data-room]').forEach((tile) => tile.addEventListener('click', () => {
      const rn = tile.dataset.room;
      const occ = occByRoom[rn] || [];
      const res = resByRoom[rn] || [];
      if (occ.length) {
        openRoomPetsModal(rn, occ);
      } else if (state.roomStates[rn] === 'TO_DISINFECT') {
        state.roomStates[rn] = 'NORMAL';
        saveState();
        showToast(`${rn} 已完成消毒，恢复空闲`);
        render();
      } else if (res.length) {
        openRoomPetsModal(rn, res);
      } else {
        openCheckInModal({ roomNumber: rn });
      }
    }));
  }

  function openRoomPetsModal(roomNumber, pets) {
    const def = ROOM_MAP[roomNumber];
    openModal(`${roomNumber} · ${def?.roomType || ''}`, `
      ${pets.map((p) => `
        <div class="card" style="margin-bottom:10px">
          <div style="font-weight:700;font-size:15px">${esc(p.name)}（${esc(p.breed || (p.species === 'CAT' ? '猫' : '狗'))}）</div>
          <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">
            状态：${p.status === 'RESERVED' ? '已预约' : '在店中'} · 入住 ${esc(p.checkInDate)} · 离校 ${esc(p.checkOutDate || '暂不确定')}
          </div>
          <div style="display:flex;gap:8px">
            <button class="btn-outline" data-open-pet="${p.id}">查看详情</button>
            ${p.status === 'CHECKED_IN' ? `<button class="btn-primary" data-open-sum="${p.id}">写健康小结</button>` : ''}
          </div>
        </div>`).join('')}
      <button class="btn-gold" style="width:100%" id="btnAddSameRoom">+ 同房合住登记（一房多宠）</button>
    `, (body) => {
      body.querySelectorAll('[data-open-pet]').forEach((b) => b.addEventListener('click', () => openPetDetailModal(Number(b.dataset.openPet))));
      body.querySelectorAll('[data-open-sum]').forEach((b) => b.addEventListener('click', () => openSummaryModal(Number(b.dataset.openSum))));
      document.getElementById('btnAddSameRoom').addEventListener('click', () => openCheckInModal({ roomNumber }));
    });
  }

  // ===== 9. TAB 3: 周五称重 =====
  function renderWeightTab(container) {
    const today = localDateStr();
    const active = getCheckedIn().filter((p) => ui.weightScope === 'ALL' || p.species === ui.weightScope);

    container.innerHTML = `
      <div class="card">
        <div class="section-bar">
          <h3 class="section-title">⚖️ 周五批量称重（${today}）</h3>
          <button class="btn-sm" style="background:var(--burgundy);color:#fff" id="btnExportWeightImg">导出高清体重长图</button>
        </div>
        <div class="chip-row" style="margin-bottom:6px">
          ${[['ALL', '全店'], ['DOG', '仅狗区'], ['CAT', '仅猫区']].map(([k, l]) =>
            `<button class="chip ${ui.weightScope === k ? 'active' : ''}" data-wscope="${k}">${l}</button>`
          ).join('')}
        </div>
        <div style="font-size:12px;color:var(--muted)">左侧固定显示入校基准体重，右侧填写周五体重；减重 ≥ 0.3kg 自动红标提醒。</div>
      </div>

      <div class="card">
        ${active.length === 0 ? '<div class="empty-state">当前范围内暂无在店宠物</div>' : active.map((p) => {
          const rec = state.weightRecords.find((w) => w.stayId === p.id && w.recordDate === today);
          const base = p.checkInWeightKg;
          const fw = rec ? rec.fridayWeightKg : '';
          const delta = base != null && fw !== '' ? Number(fw) - Number(base) : null;
          const cls = delta == null ? '' : delta <= -0.3 ? 'warn' : delta >= 0 ? 'good' : '';
          return `
            <div class="weight-row">
              <div class="weight-pet">
                <div style="font-weight:700">${esc(p.roomNumber)} ${esc(p.name)}</div>
                <div style="font-size:12px;color:var(--muted)">${esc(p.breed || '')} · 入校：${base != null ? `${base} kg` : '未录'}</div>
              </div>
              <input type="number" step="0.05" class="weight-input" placeholder="kg" value="${fw}" data-winput="${p.id}" />
              <div class="delta-badge ${cls}">${delta == null ? '待录入' : `${delta >= 0 ? '+' : ''}${delta.toFixed(2)}kg`}</div>
            </div>`;
        }).join('')}
      </div>
    `;

    container.querySelectorAll('[data-wscope]').forEach((b) => b.addEventListener('click', () => { ui.weightScope = b.dataset.wscope; render(); }));
    container.querySelectorAll('[data-winput]').forEach((inp) => inp.addEventListener('change', () => {
      const stayId = Number(inp.dataset.winput);
      const pet = state.stays.find((x) => x.id === stayId);
      const val = parseFloat(inp.value);
      const idx = state.weightRecords.findIndex((w) => w.stayId === stayId && w.recordDate === today);
      if (isNaN(val)) {
        if (idx >= 0) state.weightRecords.splice(idx, 1);
      } else if (idx >= 0) {
        state.weightRecords[idx].fridayWeightKg = val;
      } else {
        state.weightRecords.push({ id: allocId(), stayId, recordDate: today, baselineWeightKg: pet?.checkInWeightKg ?? null, fridayWeightKg: val });
      }
      saveState();
      render();
    }));

    document.getElementById('btnExportWeightImg').addEventListener('click', async () => {
      const scopeLabel = ui.weightScope === 'DOG' ? '仅狗区' : ui.weightScope === 'CAT' ? '仅猫区' : '全店';
      const rows = active.map((p) => {
        const rec = state.weightRecords.find((w) => w.stayId === p.id && w.recordDate === today);
        const base = p.checkInWeightKg != null ? Number(p.checkInWeightKg) : null;
        const fw = rec ? Number(rec.fridayWeightKg) : null;
        return {
          roomNumber: p.roomNumber,
          roomType: p.roomType,
          name: p.name,
          breed: p.breed,
          species: p.species,
          baseWeight: base,
          fridayWeight: fw,
          delta: base != null && fw != null ? fw - base : null
        };
      });
      const canvas = await window.PetCastleExporters.renderWeightCanvas(rows, scopeLabel, today);
      openImagePreviewModal(`周五体重长图（${scopeLabel}）`, canvas, `宠物城堡_周五体重_${scopeLabel}_${today}.png`);
    });
  }

  // ===== 10. TAB 4: 老客库 =====
  function renderAlumniTab(container) {
    const q = ui.alumniSearch.trim().toLowerCase();
    const list = getAlumni().filter((p) => !q || p.name.toLowerCase().includes(q) || (p.breed || '').toLowerCase().includes(q));

    container.innerHTML = `
      <div class="top-tools">
        <input class="search-input" id="alumniSearch" placeholder="按昵称或品种搜索老客..." value="${esc(ui.alumniSearch)}" />
      </div>
      ${list.length === 0 ? '<div class="card empty-state">暂无离校归档的老客记录</div>' : list.map((p) => `
        <div class="card">
          <div class="pet-head">
            ${p.avatarDataUrl ? `<img src="${p.avatarDataUrl}" class="pet-avatar" />` : `<div class="pet-avatar">${p.species === 'CAT' ? '🐱' : '🐶'}</div>`}
            <div class="pet-info">
              <div class="pet-name-row">
                <span class="pet-name">${esc(p.name)}</span>
                <span class="room-badge" style="background:var(--gold);color:#3A160B">第 ${p.stayCount || 1} 次</span>
              </div>
              <div class="pet-meta">${esc(p.breed || (p.species === 'CAT' ? '猫' : '狗'))} · 上次房号 ${esc(p.roomNumber)}（${esc(p.checkInDate)} ~ ${esc(p.checkOutDate || '已离校')}）</div>
              ${p.safetyTags ? `<div class="safety-row">${splitTags(p.safetyTags).map((t) => `<span class="safety-tag">${esc(t)}</span>`).join('')}</div>` : ''}
            </div>
          </div>
          <div class="card-footer">
            <button class="btn-outline" data-alumni-hist="${p.id}">历史记录</button>
            <button class="btn-primary" data-recheckin="${p.id}">✨ 一键再次入住</button>
          </div>
        </div>
      `).join('')}
    `;

    document.getElementById('alumniSearch').addEventListener('input', (e) => { ui.alumniSearch = e.target.value; render(); });
    container.querySelectorAll('[data-recheckin]').forEach((b) => b.addEventListener('click', () => {
      const old = state.stays.find((x) => x.id === Number(b.dataset.recheckin));
      if (old) openCheckInModal({ template: old });
    }));
    container.querySelectorAll('[data-alumni-hist]').forEach((b) => b.addEventListener('click', () => {
      openPetDetailModal(Number(b.dataset.alumniHist));
    }));
  }

  // ===== 11. TAB 5: 设置 & 同事互传 =====
  function renderSettingsTab(container) {
    const lastBackupTs = Number(localStorage.getItem('pet_castle_last_backup_at') || '0');
    const daysSinceBackup = lastBackupTs ? Math.floor((Date.now() - lastBackupTs) / 86400000) : 999;
    const needBackupRemind = daysSinceBackup >= 7;

    container.innerHTML = `
      ${needBackupRemind ? `
        <div class="alert-pill warn" style="margin-bottom:10px">
          <span>💾 <b>${lastBackupTs ? `距离上次全量备份已过 ${daysSinceBackup} 天` : '您尚未导出过全量备份'}</b>，建议导出一份发微信文件传输助手留底，防误清缓存丢数据。</span>
        </div>` : ''}
      <div class="card">
        <h3 class="section-title" style="margin-bottom:8px">📲 苹果手机桌面安装指南</h3>
        <div style="font-size:13px;color:var(--muted);line-height:1.6">
          在 iPhone <b>Safari</b> 中打开本页面 → 点击底部中间的 <b>分享图标（↑）</b> → 选择 <b>「添加到主屏幕」</b> → 即可像原生 App 一样全屏离线使用，数据完全保存在本机浏览器中。
        </div>
      </div>

      <div class="card">
        <h3 class="section-title" style="margin-bottom:8px">📥 导入「宠老板」待到店预约</h3>
        <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">
          支持离线解析 Excel / CSV 及粘贴文本，全量导入狗区+猫区预约至提前占位，自动清洗隐私与禁用词。
        </div>
        <button class="btn-primary" style="width:100%" id="btnSettingsPetBoss">📥 导入宠老板预约</button>
      </div>

      <div class="card">
        <h3 class="section-title" style="margin-bottom:8px">🤝 同事档案一键互传（安卓/苹果互通）</h3>
        <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">
          导出格式与安卓版 100% 兼容（含识别头像），可通过微信互发；导入时仅<b>增量合并</b>，绝不覆盖本机其他在店记录。
        </div>
        <div style="display:flex;gap:8px">
          <button class="btn-primary" id="btnShareColleague">分享档案给同事</button>
          <button class="btn-gold" id="btnImportColleague">导入同事档案</button>
        </div>
      </div>

      <div class="card">
        <h3 class="section-title" style="margin-bottom:8px">💾 全量本地备份与恢复</h3>
        <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">
          建议每周导出一次全量 .json 备份发给自己微信留底，防止清理浏览器缓存导致数据丢失。
        </div>
        <div style="display:flex;gap:8px">
          <button class="btn-outline" id="btnExportFull">导出全量备份</button>
          <button class="btn-outline" id="btnImportFull">恢复全量备份</button>
        </div>
      </div>

      <div class="card">
        <h3 class="section-title" style="margin-bottom:8px">🔔 门店每日提醒时间表</h3>
        <div style="font-size:13px;color:var(--text);line-height:1.8">
          • 每天 09:00 / 18:00：今/明离校与预约洗澡预警<br/>
          • 每天 17:00：新入住未打印房门小纸条提醒<br/>
          • 每晚 21:00：未填今日健康小结宠物核对<br/>
          • 每周五 09:30：全员称重与体重长图导出
        </div>
      </div>

      <div class="card">
        <h3 class="section-title" style="margin-bottom:6px">🔄 版本与缓存刷新（当前 v1.7）</h3>
        <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">
          更新版本后如页面异常，点下方按钮可一键清理旧版网页缓存并加载最新版（<b>绝不会清空任何宠物档案和照片数据</b>）。
        </div>
        <button class="btn-outline" style="width:100%" id="btnForceRefresh">🔄 清理旧缓存并刷新到最新版</button>
      </div>
    `;

    document.getElementById('btnForceRefresh').addEventListener('click', async () => {
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        if ('serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
      } catch (_) {}
      showToast('已清理旧缓存，正在重新加载最新版...');
      setTimeout(() => { window.location.href = window.location.pathname + '?r=' + Date.now(); }, 350);
    });

    document.getElementById('btnSettingsPetBoss').addEventListener('click', () => {
      window.PetBossImporter.open({ state, ROOM_MAP, ROOM_CATALOG, openModal, closeModal, showToast, saveState, allocId, genUid, render });
    });
    document.getElementById('btnShareColleague').addEventListener('click', openColleagueShareModal);
    document.getElementById('btnImportColleague').addEventListener('click', () => document.getElementById('importColleagueInput').click());
    document.getElementById('btnExportFull').addEventListener('click', exportFullBackup);
    document.getElementById('btnImportFull').addEventListener('click', () => document.getElementById('importBackupInput').click());
  }

  // ===== 12. Check-In / Reservation Modal =====
  function openCheckInModal(opts = {}) {
    const tpl = opts.template || null;
    const editPet = opts.editPet || null;
    const isEdit = !!editPet;
    const src = editPet || tpl || {};
    const defaultRoom = opts.roomNumber || src.roomNumber || '1201';
    const def = ROOM_MAP[defaultRoom] || ROOM_CATALOG[0];

    let chosenAvatar = src.avatarDataUrl || null;
    // Alumni re-check-in MUST clear old item photos & itemNote
    let itemPhotoIds = isEdit ? [...(src.itemPhotoIds || [])] : [];
    const selectedSafety = new Set(splitTags(src.safetyTags));
    const selectedCare = new Set(splitTags(src.careItems));
    const selectedProc = new Set(splitTags(src.processingTags));

    openModal(isEdit ? `修改档案 · ${src.name}` : tpl ? `一键再次入住 · ${tpl.name}` : '办理入住 / 提前预约', `
      ${!isEdit ? `
        <div class="form-group">
          <div style="display:flex;gap:8px">
            <button type="button" class="opt-btn selected" id="modeNow" style="flex:1;text-align:center">立即入住</button>
            <button type="button" class="opt-btn" id="modeRes" style="flex:1;text-align:center">提前预约占位</button>
          </div>
        </div>` : ''}

      <div class="form-row">
        <div class="form-group">
          <label class="form-label">宠物昵称 *</label>
          <input class="form-input" id="fName" value="${esc(src.name || '')}" placeholder="如：豆包" />
        </div>
        <div class="form-group">
          <label class="form-label">品种</label>
          <input class="form-input" id="fBreed" value="${esc(src.breed || '')}" placeholder="如：柯基 / 布偶" />
        </div>
      </div>

      ${!isEdit && !tpl ? '<div id="alumniSuggestBox"></div>' : ''}

      <div class="form-row">
        <div class="form-group">
          <label class="form-label">性别（选填，用于入房单）</label>
          <select class="form-select" id="fGender">
            <option value="" ${!src.gender ? 'selected' : ''}>未填</option>
            <option value="公" ${src.gender === '公' ? 'selected' : ''}>公（弟弟）</option>
            <option value="母" ${src.gender === '母' ? 'selected' : ''}>母（妹妹）</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">颜色 / 毛色（选填）</label>
          <input class="form-input" id="fColor" value="${esc(src.color || '')}" placeholder="如：奶油色 / 三花" />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label class="form-label">年龄（选填）</label>
          <input class="form-input" id="fAge" value="${esc(src.age || '')}" placeholder="如：2岁 / 8个月" />
        </div>
        <div class="form-group">
          <label class="form-label">绝育状态（选填）</label>
          <select class="form-select" id="fNeutered">
            <option value="" ${!src.neutered ? 'selected' : ''}>未填（纸条留空手勾）</option>
            <option value="YES" ${src.neutered === 'YES' ? 'selected' : ''}>已绝育（是 ☑）</option>
            <option value="NO" ${src.neutered === 'NO' ? 'selected' : ''}>未绝育（否 ☑）</option>
          </select>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label class="form-label">房号（自动匹配房型）*</label>
          <select class="form-select" id="fRoom">
            ${ROOM_CATALOG.map((r) => `<option value="${r.roomNumber}" ${r.roomNumber === defaultRoom ? 'selected' : ''}>${r.roomNumber} · ${r.roomType}（${r.species === 'CAT' ? '猫' : '狗'}）</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">入校体重 (kg)</label>
          <input class="form-input" type="number" step="0.05" id="fWeight" value="${src.checkInWeightKg ?? ''}" placeholder="如：12.5" />
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">识别头像（选填，防重名认错）</label>
        <div style="display:flex;align-items:center;gap:10px">
          <div id="avatarPrevWrap">${chosenAvatar ? `<img src="${chosenAvatar}" class="pet-avatar" />` : `<div class="pet-avatar">${def.species === 'CAT' ? '🐱' : '🐶'}</div>`}</div>
          <input type="file" id="fAvatar" accept="image/*" style="font-size:12.5px" />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label class="form-label">入住日期</label>
          <input class="form-input" type="date" id="fCheckIn" value="${isEdit ? src.checkInDate : localDateStr()}" />
        </div>
        <div class="form-group">
          <label class="form-label">预计离校日期</label>
          <input class="form-input" type="date" id="fCheckOut" value="${isEdit ? (src.checkOutDate || '') : ''}" ${isEdit && !src.checkOutDate ? 'disabled' : ''} />
          <label style="display:flex;align-items:center;gap:5px;font-size:12px;margin-top:5px;color:var(--muted)">
            <input type="checkbox" id="fUncertain" ${!isEdit || !src.checkOutDate ? 'checked' : ''} /> 离校日期暂不确定
          </label>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label class="form-label">每日餐次</label>
          <select class="form-select" id="fMeals">
            <option value="2" ${(src.mealsPerDay ?? 2) === 2 ? 'selected' : ''}>每日 2 顿（早/晚）</option>
            <option value="3" ${src.mealsPerDay === 3 ? 'selected' : ''}>每日 3 顿（早/中/晚）</option>
            <option value="0" ${src.mealsPerDay === 0 ? 'selected' : ''}>自助采食</option>
            <option value="1" ${src.mealsPerDay === 1 ? 'selected' : ''}>自定义：每日 1 顿</option>
            <option value="4" ${src.mealsPerDay === 4 ? 'selected' : ''}>自定义：每日 4 顿</option>
            <option value="5" ${src.mealsPerDay === 5 ? 'selected' : ''}>自定义：每日 5 顿</option>
            <option value="6" ${src.mealsPerDay === 6 ? 'selected' : ''}>自定义：每日 6 顿</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">每顿份量</label>
          <input class="form-input" id="fPortion" value="${esc(src.portionPerMeal || '')}" placeholder="如：120g / 两勺" />
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">加工方式</label>
        <div class="opt-grid" id="procGrid">
          ${PROCESS_OPTIONS.map((t) => `<button type="button" class="opt-btn ${selectedProc.has(t) ? 'selected' : ''}" data-val="${t}">${t}</button>`).join('')}
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">喂食备注</label>
        <input class="form-input" id="fFeedNote" value="${esc(src.feedingNotes || '')}" placeholder="如：不吃鸡肉，睡前加半根磨牙棒" />
      </div>

      <div class="form-group">
        <label class="form-label">💊 独立喂药 / 外用药备注（填写后首页生成橙色独立按钮）</label>
        <input class="form-input" id="fMed" value="${esc(src.medicationNote || '')}" placeholder="如：早晚各滴 2 滴眼药水" />
      </div>

      <div class="form-group">
        <label class="form-label">⚠️ 安全 / 社交防打架标签（高亮置顶）</label>
        <div class="opt-grid" id="safetyGrid">
          ${SAFETY_OPTIONS.map((t) => `<button type="button" class="opt-btn ${selectedSafety.has(t) ? 'selected' : ''}" data-val="${t}">${t}</button>`).join('')}
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">特别操作提示</label>
        <input class="form-input" id="fSpecial" value="${esc(src.specialInstruction || '')}" placeholder="如：开门注意防冲出，不可与大型公犬同放" />
      </div>

      <div class="form-group">
        <label class="form-label">每日护理项</label>
        <div class="opt-grid" id="careGrid">
          ${CARE_OPTIONS.map((t) => `<button type="button" class="opt-btn ${selectedCare.has(t) ? 'selected' : ''}" data-val="${t}">${t}</button>`).join('')}
        </div>
        <input class="form-input" style="margin-top:6px" id="fCareNote" value="${esc(src.careNote || '')}" placeholder="护理补充（选填，打印进小纸条「2.护理」，如：隔天梳毛、擦泪痕）" />
      </div>

      <div class="card" style="padding:10px 12px;background:#FFFBF2">
        <div class="form-label" style="margin-bottom:8px">🎒 入校物品图（最多 10 张，直接拍照不占手机相册）</div>
        <div style="display:flex;gap:8px;margin-bottom:8px">
          <label class="btn-sm" style="background:var(--burgundy);color:#fff;cursor:pointer;flex:1;text-align:center;padding:8px 0">📷 直接拍照<input type="file" id="fItemCam" accept="image/*" capture="environment" class="hidden" /></label>
          <label class="btn-sm" style="background:var(--gold-soft);color:#6B4708;border:1px solid var(--gold);cursor:pointer;flex:1;text-align:center;padding:8px 0">🖼️ 相册多选<input type="file" id="fItemPhotos" accept="image/*" multiple class="hidden" /></label>
        </div>
        <div class="photo-grid" id="itemPhotoGrid"></div>
        <input class="form-input" style="margin-top:8px" id="fItemNote" value="${isEdit ? esc(src.itemNote || '') : ''}" placeholder="物品短备注（如：红牵引绳1、慢食碗1、益生菌半盒）" />
      </div>

      <div class="card" style="padding:10px 12px;background:#FAF7F2">
        <div class="form-label" style="margin-bottom:8px">🥣 主粮 / 🥩 鲜食 / 💊 药物 库存自动扣减（选填）</div>
        <div class="form-row">
          <div class="form-group" style="margin-bottom:6px">
            <label class="form-label" style="font-size:12px">主粮库存模式</label>
            <select class="form-select" id="fFoodMode">
              <option value="NONE" ${(src.foodStockMode || 'NONE') === 'NONE' ? 'selected' : ''}>不计库存</option>
              <option value="GRAMS" ${src.foodStockMode === 'GRAMS' ? 'selected' : ''}>按克重 (g)</option>
              <option value="PER_MEAL_PACK" ${src.foodStockMode === 'PER_MEAL_PACK' ? 'selected' : ''}>按顿分装 (包)</option>
              <option value="PER_DAY_PACK" ${src.foodStockMode === 'PER_DAY_PACK' ? 'selected' : ''}>按天分装 (袋)</option>
            </select>
          </div>
          <div class="form-group" style="margin-bottom:6px">
            <label class="form-label" style="font-size:12px">主粮总数量 (g/包/袋)</label>
            <input class="form-input" type="number" step="0.5" id="fFoodTotal" value="${isEdit ? (src.foodStockRemaining ?? '') : ''}" placeholder="如：2000 或 10" />
          </div>
        </div>
        <div class="form-group" style="margin-bottom:8px">
          <label class="form-label" style="font-size:12px">每顿消耗克数（按克重时选填，留空自动从上方份量提取数字）</label>
          <input class="form-input" type="number" step="1" id="fFoodPerMeal" value="${src.foodPerMealGrams ?? ''}" placeholder="如：120（写勺时可填一勺对应克数）" />
        </div>

        <div class="form-row">
          <div class="form-group" style="margin-bottom:6px">
            <label class="form-label" style="font-size:12px">🥩 鲜食库存</label>
            <select class="form-select" id="fFreshMode">
              <option value="NONE" ${(src.freshStockMode || 'NONE') === 'NONE' ? 'selected' : ''}>不计鲜食</option>
              <option value="PACKS" ${src.freshStockMode === 'PACKS' ? 'selected' : ''}>按袋/盒</option>
              <option value="GRAMS" ${src.freshStockMode === 'GRAMS' ? 'selected' : ''}>按克重 (g)</option>
            </select>
          </div>
          <div class="form-group" style="margin-bottom:6px">
            <label class="form-label" style="font-size:12px">鲜食总数 / 每次份量</label>
            <div style="display:flex;gap:4px">
              <input class="form-input" type="number" step="0.5" id="fFreshTotal" value="${isEdit ? (src.freshStockRemaining ?? '') : ''}" placeholder="总数" />
              <input class="form-input" type="number" step="0.5" id="fFreshPer" value="${src.freshPerServing ?? 1}" placeholder="每次" />
            </div>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group" style="margin-bottom:0">
            <label class="form-label" style="font-size:12px">💊 药物库存</label>
            <select class="form-select" id="fMedMode">
              <option value="NONE" ${(src.medStockMode || 'NONE') === 'NONE' ? 'selected' : ''}>不计药物</option>
              <option value="UNITS" ${src.medStockMode === 'UNITS' ? 'selected' : ''}>按粒/片/包</option>
              <option value="DOSES" ${src.medStockMode === 'DOSES' ? 'selected' : ''}>按次数</option>
            </select>
          </div>
          <div class="form-group" style="margin-bottom:0">
            <label class="form-label" style="font-size:12px">药物总数 / 每次用量</label>
            <div style="display:flex;gap:4px">
              <input class="form-input" type="number" step="0.5" id="fMedTotal" value="${isEdit ? (src.medStockRemaining ?? '') : ''}" placeholder="总数" />
              <input class="form-input" type="number" step="0.5" id="fMedDose" value="${src.medDoseAmount ?? 1}" placeholder="每次" />
            </div>
          </div>
        </div>
      </div>

      <div class="form-group" style="display:flex;flex-direction:column;gap:8px">
        <label style="display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:700;color:var(--burgundy)">
          <input type="checkbox" id="fBath" ${src.preCheckoutBath ? 'checked' : ''} /> 🛁 离校前预约洗澡
        </label>
        <label style="display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:700;color:var(--blue)">
          <input type="checkbox" id="fPreferEn" ${src.preferEnglishSummary ? 'checked' : ''} /> 🇬🇧 英文小结（外籍客户，批量导出自动出英文版）
        </label>
      </div>

      <button class="btn-primary" style="width:100%;min-height:44px;font-size:15px" id="btnSavePet">
        ${isEdit ? '保存修改' : '确认提交'}
      </button>
    `, (body) => {
      let mode = 'CHECKED_IN';
      let matchedAlumniUid = tpl?.petUid || null;
      let matchedAlumniStayCount = tpl ? (tpl.stayCount || 1) : 0;
      const mNow = body.querySelector('#modeNow');
      const mRes = body.querySelector('#modeRes');
      if (mNow && mRes) {
        mNow.addEventListener('click', () => { mode = 'CHECKED_IN'; mNow.classList.add('selected'); mRes.classList.remove('selected'); });
        mRes.addEventListener('click', () => { mode = 'RESERVED'; mRes.classList.add('selected'); mNow.classList.remove('selected'); });
      }

      // Name + Breed dual-condition alumni auto-suggest (prevents duplicate-name mix-ups)
      const suggestBox = body.querySelector('#alumniSuggestBox');
      if (suggestBox) {
        const fNameEl = body.querySelector('#fName');
        const fBreedEl = body.querySelector('#fBreed');
        const checkAlumniSuggest = () => {
          const nm = (fNameEl.value || '').trim().toLowerCase();
          const br = (fBreedEl.value || '').trim().toLowerCase();
          if (!nm || !br) { suggestBox.innerHTML = ''; return; }
          const hit = getAlumni().find((a) => {
            const an = (a.name || '').trim().toLowerCase();
            const ab = (a.breed || '').trim().toLowerCase();
            return an === nm && ab && (ab === br || ab.includes(br) || br.includes(ab));
          });
          if (!hit) { suggestBox.innerHTML = ''; return; }
          suggestBox.innerHTML = `
            <div class="card" style="padding:10px 12px;margin-bottom:10px;background:#FFFBF2;border-color:var(--gold);display:flex;align-items:center;justify-content:space-between;gap:8px">
              <div style="font-size:12.5px;line-height:1.45">
                <b style="color:var(--burgundy)">🐾 发现历史老客：${esc(hit.name)}（${esc(hit.breed)}）</b><br/>
                <span style="color:var(--muted)">曾住 ${esc(hit.roomNumber)} · 共来过 ${hit.stayCount || 1} 次（不带旧物品图与旧余粮）</span>
              </div>
              <button type="button" class="btn-sm" style="background:var(--burgundy);color:#fff;white-space:nowrap" id="btnApplyAlumniHit">一键填入</button>
            </div>`;
          suggestBox.querySelector('#btnApplyAlumniHit').addEventListener('click', () => {
            matchedAlumniUid = hit.petUid || null;
            matchedAlumniStayCount = hit.stayCount || 1;
            body.querySelector('#fGender').value = hit.gender || '';
            body.querySelector('#fColor').value = hit.color || '';
            body.querySelector('#fAge').value = hit.age || '';
            body.querySelector('#fNeutered').value = hit.neutered || '';
            if (hit.checkInWeightKg != null) body.querySelector('#fWeight').value = hit.checkInWeightKg;
            body.querySelector('#fMeals').value = String(hit.mealsPerDay ?? 2);
            body.querySelector('#fPortion').value = hit.portionPerMeal || '';
            body.querySelector('#fFeedNote').value = hit.feedingNotes || '';
            body.querySelector('#fMed').value = hit.medicationNote || '';
            body.querySelector('#fSpecial').value = hit.specialInstruction || '';
            body.querySelector('#fCareNote').value = hit.careNote || '';
            body.querySelector('#fPreferEn').checked = !!hit.preferEnglishSummary;
            const applyTagSet = (gridId, setObj, csv) => {
              setObj.clear();
              splitTags(csv).forEach((t) => setObj.add(t));
              body.querySelectorAll(`#${gridId} .opt-btn`).forEach((b) => b.classList.toggle('selected', setObj.has(b.dataset.val)));
            };
            applyTagSet('procGrid', selectedProc, hit.processingTags);
            applyTagSet('safetyGrid', selectedSafety, hit.safetyTags);
            applyTagSet('careGrid', selectedCare, hit.careItems);
            if (hit.avatarDataUrl) {
              chosenAvatar = hit.avatarDataUrl;
              body.querySelector('#avatarPrevWrap').innerHTML = `<img src="${chosenAvatar}" class="pet-avatar" />`;
            }
            suggestBox.innerHTML = `<div style="font-size:12px;color:var(--green);font-weight:700;margin-bottom:8px">✓ 已填入老客「${esc(hit.name)}」上次档案（年龄、体重与房号可按本次微调）</div>`;
            showToast(`已填入老客 ${hit.name} 的上次记录`);
          });
        };
        fNameEl.addEventListener('input', checkAlumniSuggest);
        fBreedEl.addEventListener('input', checkAlumniSuggest);
      }

      const unc = body.querySelector('#fUncertain');
      const fOut = body.querySelector('#fCheckOut');
      const syncUnc = () => { fOut.disabled = unc.checked; if (unc.checked) fOut.value = ''; };
      unc.addEventListener('change', syncUnc);
      syncUnc();

      const bindToggle = (gridId, setObj) => {
        body.querySelectorAll(`#${gridId} .opt-btn`).forEach((b) => b.addEventListener('click', () => {
          const v = b.dataset.val;
          if (setObj.has(v)) { setObj.delete(v); b.classList.remove('selected'); }
          else { setObj.add(v); b.classList.add('selected'); }
        }));
      };
      bindToggle('procGrid', selectedProc);
      bindToggle('safetyGrid', selectedSafety);
      bindToggle('careGrid', selectedCare);

      body.querySelector('#fAvatar').addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const dataUrl = await compressAvatarFile(f);
        if (dataUrl) {
          chosenAvatar = dataUrl;
          body.querySelector('#avatarPrevWrap').innerHTML = `<img src="${dataUrl}" class="pet-avatar" />`;
        }
      });

      const renderFormItemPhotos = async () => {
        const grid = body.querySelector('#itemPhotoGrid');
        if (!grid) return;
        const photos = await window.PetCastleMediaDB.getPhotos(itemPhotoIds);
        grid.innerHTML = photos.map((ph) => `
          <div class="photo-thumb-wrap">
            <img src="${ph.dataUrl}" class="photo-thumb" data-zoom-photo="${ph.id}" />
            <button type="button" class="photo-del-btn" data-rm-photo="${ph.id}">✕</button>
          </div>
        `).join('');
        grid.querySelectorAll('[data-rm-photo]').forEach((b) => b.addEventListener('click', () => {
          itemPhotoIds = itemPhotoIds.filter((id) => id !== b.dataset.rmPhoto);
          renderFormItemPhotos();
        }));
      };
      renderFormItemPhotos();

      const handleFormPhotoFiles = async (fileList) => {
        const files = Array.from(fileList || []);
        for (const f of files) {
          if (itemPhotoIds.length >= 10) { showToast('最多支持 10 张入校物品图'); break; }
          const dataUrl = await window.PetCastleMediaDB.compressItemPhoto(f);
          if (dataUrl) {
            const pid = 'item_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
            await window.PetCastleMediaDB.putPhoto(pid, dataUrl);
            itemPhotoIds.push(pid);
          }
        }
        renderFormItemPhotos();
      };
      body.querySelector('#fItemCam').addEventListener('change', async (e) => {
        await handleFormPhotoFiles(e.target.files);
        e.target.value = '';
      });
      body.querySelector('#fItemPhotos').addEventListener('change', async (e) => {
        await handleFormPhotoFiles(e.target.files);
        e.target.value = '';
      });

      body.querySelector('#btnSavePet').addEventListener('click', () => {
        const name = body.querySelector('#fName').value.trim();
        if (!name) { showToast('请填写宠物昵称'); return; }
        const rn = body.querySelector('#fRoom').value;
        const rDef = ROOM_MAP[rn];
        const wRaw = body.querySelector('#fWeight').value;
        const foodTotalRaw = body.querySelector('#fFoodTotal').value;
        const foodPerRaw = body.querySelector('#fFoodPerMeal').value;
        const freshTotalRaw = body.querySelector('#fFreshTotal').value;
        const freshPerRaw = body.querySelector('#fFreshPer').value;
        const medTotalRaw = body.querySelector('#fMedTotal').value;
        const medDoseRaw = body.querySelector('#fMedDose').value;
        const foodMode = body.querySelector('#fFoodMode').value;
        const freshMode = body.querySelector('#fFreshMode').value;
        const medMode = body.querySelector('#fMedMode').value;

        const payload = {
          name,
          breed: body.querySelector('#fBreed').value.trim(),
          gender: body.querySelector('#fGender').value,
          color: body.querySelector('#fColor').value.trim(),
          age: body.querySelector('#fAge').value.trim(),
          neutered: body.querySelector('#fNeutered').value,
          species: rDef.species,
          roomNumber: rn,
          roomType: rDef.roomType,
          checkInDate: body.querySelector('#fCheckIn').value || localDateStr(),
          checkOutDate: unc.checked ? null : (fOut.value || null),
          checkInWeightKg: wRaw !== '' ? parseFloat(wRaw) : null,
          avatarDataUrl: chosenAvatar,
          itemPhotoIds,
          itemNote: body.querySelector('#fItemNote').value.trim(),
          mealsPerDay: parseInt(body.querySelector('#fMeals').value, 10),
          portionPerMeal: body.querySelector('#fPortion').value.trim(),
          processingTags: Array.from(selectedProc).join(','),
          feedingNotes: body.querySelector('#fFeedNote').value.trim(),
          medicationNote: body.querySelector('#fMed').value.trim(),
          safetyTags: Array.from(selectedSafety).join(','),
          specialInstruction: body.querySelector('#fSpecial').value.trim(),
          careItems: Array.from(selectedCare).join(','),
          careNote: body.querySelector('#fCareNote').value.trim(),
          preCheckoutBath: body.querySelector('#fBath').checked,
          preferEnglishSummary: body.querySelector('#fPreferEn').checked,
          foodStockMode: foodMode,
          foodStockRemaining: foodMode !== 'NONE' && foodTotalRaw !== '' ? parseFloat(foodTotalRaw) : null,
          foodPerMealGrams: foodPerRaw !== '' ? parseFloat(foodPerRaw) : null,
          freshStockMode: freshMode,
          freshStockRemaining: freshMode !== 'NONE' && freshTotalRaw !== '' ? parseFloat(freshTotalRaw) : null,
          freshPerServing: freshPerRaw !== '' ? parseFloat(freshPerRaw) : 1,
          freshUnitLabel: freshMode === 'GRAMS' ? 'g' : '袋',
          medStockMode: medMode,
          medStockRemaining: medMode !== 'NONE' && medTotalRaw !== '' ? parseFloat(medTotalRaw) : null,
          medDoseAmount: medDoseRaw !== '' ? parseFloat(medDoseRaw) : 1,
          medDosesPerDay: 1,
          medUnitLabel: medMode === 'DOSES' ? '次' : '粒'
        };

        if (isEdit) {
          const slipChanged = (editPet.roomNumber !== payload.roomNumber) ||
            ((editPet.checkOutDate || '') !== (payload.checkOutDate || '')) ||
            (editPet.mealsPerDay !== payload.mealsPerDay) ||
            ((editPet.portionPerMeal || '') !== (payload.portionPerMeal || '')) ||
            ((editPet.feedingNotes || '') !== (payload.feedingNotes || ''));
          Object.assign(editPet, payload);
          if (slipChanged && editPet.doorSlipPrinted) {
            editPet.doorSlipPrinted = false;
            showToast(`已更新 ${name}（房号/日期/喂法已变更，记得重打小纸条）`);
          } else {
            showToast(`已更新 ${name} 的档案`);
          }
        } else {
          state.stays.push({
            id: allocId(),
            petUid: matchedAlumniUid || genUid(),
            status: mode,
            lowFoodAlert: false,
            keyObservation: false,
            checkInReminderDone: false,
            doorSlipPrinted: false,
            stayCount: matchedAlumniStayCount ? matchedAlumniStayCount + 1 : 1,
            ...payload
          });
          if (mode === 'CHECKED_IN') state.roomStates[rn] = 'NORMAL';
          showToast(mode === 'RESERVED' ? `已为 ${name} 预约 ${rn}` : `${name} 已办理入住 ${rn}（记得导出房门小纸条）`);
        }
        saveState();
        closeModal();
        render();
        if (typeof opts.onAfterSave === 'function') opts.onAfterSave();
      });
    });
  }

  // ===== 13. Pet Detail, Room Swap, Checkout & Incident Timeline =====
  function openPetDetailModal(stayId) {
    const pet = state.stays.find((x) => x.id === stayId);
    if (!pet) return;
    const incidents = state.incidentLogs.filter((i) => i.stayId === stayId).sort((a, b) => b.id - a.id);
    const summaries = state.dailySummaries.filter((s) => s.stayId === stayId).sort((a, b) => b.date.localeCompare(a.date));

    openModal(`${pet.roomNumber} ${pet.name} · 档案管理`, `
      <div class="card">
        <div style="font-size:13.5px;line-height:1.7">
          <b>品种</b>：${esc(pet.breed || (pet.species === 'CAT' ? '猫' : '狗'))} ｜ <b>房型</b>：${esc(pet.roomType)}<br/>
          ${(pet.gender || pet.color || pet.age || pet.neutered) ? `<b>档案</b>：${esc([pet.gender ? '性别:' + pet.gender : '', pet.color ? '颜色:' + pet.color : '', pet.age ? '年龄:' + pet.age : '', pet.neutered === 'YES' ? '已绝育' : pet.neutered === 'NO' ? '未绝育' : ''].filter(Boolean).join(' ｜ '))}<br/>` : ''}
          <b>入住</b>：${esc(pet.checkInDate)} ｜ <b>离校</b>：${esc(pet.checkOutDate || '暂不确定')}<br/>
          <b>入校体重</b>：${pet.checkInWeightKg != null ? `${pet.checkInWeightKg} kg` : '未录'} ｜ <b>约洗澡</b>：${pet.preCheckoutBath ? '是' : '否'}
        </div>
        ${pet.status !== 'CHECKED_OUT' ? `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px">
            <button class="btn-outline" id="btnEditPet">✏️ 修改标准/日期</button>
            ${pet.status === 'CHECKED_IN' ? '<button class="btn-gold" id="btnSwapRoom">🔄 一键换房</button>' : '<button class="btn-primary" id="btnArriveNow">✅ 确认到店</button>'}
            <button class="btn-outline" style="grid-column:span 2;border-color:#5C3A21;color:#5C3A21" id="btnPetDoorSlip">🖨️ 导出房门小纸条（${pet.doorSlipPrinted ? '已导出，可重打' : '待打印'}）</button>
            ${pet.status === 'CHECKED_IN'
              ? '<button class="btn-danger" style="grid-column:span 2" id="btnCheckout">🚪 办理 / 提前离校</button>'
              : '<button class="btn-gold" id="btnReschedulePet">📅 推迟改期</button><button class="btn-danger" id="btnCancelRes">🗑️ 删除不来了</button>'}
          </div>` : ''}
      </div>

      <div class="card">
        <div class="section-bar" style="margin-bottom:6px">
          <h3 class="section-title">🎒 入校物品图（${(pet.itemPhotoIds || []).length}/10 张）</h3>
          ${pet.status !== 'CHECKED_OUT' && (pet.itemPhotoIds || []).length < 10 ? `
            <div style="display:flex;gap:5px">
              <label class="btn-sm" style="background:var(--burgundy);color:#fff;cursor:pointer">📷 拍照<input type="file" id="detailCamItemPhoto" accept="image/*" capture="environment" class="hidden" /></label>
              <label class="btn-sm" style="background:var(--gold-soft);color:#6B4708;cursor:pointer">🖼️ 相册<input type="file" id="detailAddItemPhoto" accept="image/*" multiple class="hidden" /></label>
            </div>` : ''}
        </div>
        ${pet.itemNote ? `<div style="font-size:12.5px;color:var(--text);margin-bottom:6px">备注：${esc(pet.itemNote)}</div>` : ''}
        <div class="photo-grid" id="detailItemPhotoGrid"></div>
        ${(pet.itemPhotoIds || []).length === 0 ? '<div style="font-size:12.5px;color:var(--muted)">暂未拍摄入校物品图</div>' : ''}
      </div>

      <div class="card">
        <h3 class="section-title" style="margin-bottom:8px">⏱️ 偶发异常时间轴（留痕防扯皮）</h3>
        <div class="sticky-add-row">
          <input class="search-input" style="height:36px;font-size:13px" id="incInput" placeholder="记一条动态（自动带精确时间）..." />
          <button class="btn-sm" style="background:var(--burgundy);color:#fff" id="btnAddInc">记录</button>
        </div>
        ${incidents.length === 0 ? '<div style="font-size:12.5px;color:var(--muted)">暂无异常动态记录</div>' : incidents.map((i) => `
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding:7px 0;border-top:1px dashed var(--border)">
            <div style="font-size:13px"><span style="color:var(--burgundy);font-weight:700">${esc(i.timestamp)}</span><br/>${esc(i.content)}</div>
            <button class="btn-sm" style="background:var(--red-bg);color:var(--red)" data-del-inc="${i.id}">删</button>
          </div>
        `).join('')}
      </div>

      <div class="card">
        <h3 class="section-title" style="margin-bottom:8px">📖 历史健康小结（${summaries.length} 篇）</h3>
        ${summaries.length === 0 ? '<div style="font-size:12.5px;color:var(--muted)">暂无历史小结</div>' : summaries.map((s) => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-top:1px dashed var(--border)">
            <div style="font-size:13px"><b>${esc(s.date)}</b> · 大便:${esc(s.stoolStatus)} · 小便:${esc(s.urineStatus)}</div>
            <button class="btn-sm" style="background:var(--gold-soft);color:#6B4708" data-reexport="${s.date}">查看/导出</button>
          </div>
        `).join('')}
      </div>
    `, (body) => {
      const bEdit = body.querySelector('#btnEditPet');
      if (bEdit) bEdit.addEventListener('click', () => openCheckInModal({ editPet: pet }));

      const bSwap = body.querySelector('#btnSwapRoom');
      if (bSwap) bSwap.addEventListener('click', () => openRoomSwapModal(pet));

      const bArr = body.querySelector('#btnArriveNow');
      if (bArr) bArr.addEventListener('click', () => {
        pet.status = 'CHECKED_IN';
        pet.checkInDate = localDateStr();
        pet.doorSlipPrinted = !!pet.doorSlipPrinted;
        state.roomStates[pet.roomNumber] = 'NORMAL';
        saveState(); closeModal(); showToast(pet.doorSlipPrinted ? `${pet.name} 已转为在住（小纸条已提前打印）` : `${pet.name} 已转为在住，记得导出房门小纸条`); render();
      });

      const bResched = body.querySelector('#btnReschedulePet');
      if (bResched) bResched.addEventListener('click', () => openRescheduleReservationModal(pet));

      const bSlip = body.querySelector('#btnPetDoorSlip');
      if (bSlip) bSlip.addEventListener('click', () => {
        window.PetCastleDoorSlip.openModalUI({
          state, localDateStr, esc, openModal, closeModal, showToast, saveState, render,
          openEditPet: (petObj, onDone) => openCheckInModal({ editPet: petObj, onAfterSave: onDone }),
          presetPetIds: [pet.id], presetFilter: pet.status === 'RESERVED' ? 'RESERVED' : 'CHECKED_IN'
        });
      });

      const bOut = body.querySelector('#btnCheckout');
      if (bOut) bOut.addEventListener('click', () => openCheckoutConfirmModal(pet));

      // Load detail item photos from IndexedDB
      const loadDetailPhotos = async () => {
        const grid = body.querySelector('#detailItemPhotoGrid');
        if (!grid) return;
        const photos = await window.PetCastleMediaDB.getPhotos(pet.itemPhotoIds || []);
        grid.innerHTML = photos.map((ph) => `
          <div class="photo-thumb-wrap">
            <img src="${ph.dataUrl}" class="photo-thumb" data-zoom-src="${ph.id}" />
            ${pet.status !== 'CHECKED_OUT' ? `<button type="button" class="photo-del-btn" data-del-item-photo="${ph.id}">✕</button>` : ''}
          </div>
        `).join('');
        grid.querySelectorAll('[data-zoom-src]').forEach((img) => img.addEventListener('click', () => {
          const found = photos.find((x) => x.id === img.dataset.zoomSrc);
          if (found) openModal(`${pet.name} · 入校物品大图`, `<img src="${found.dataUrl}" class="preview-img" />`);
        }));
        grid.querySelectorAll('[data-del-item-photo]').forEach((b) => b.addEventListener('click', async () => {
          if (!window.confirm('确认删除这张入校物品图吗？')) return;
          const pid = b.dataset.delItemPhoto;
          pet.itemPhotoIds = (pet.itemPhotoIds || []).filter((id) => id !== pid);
          await window.PetCastleMediaDB.deletePhoto(pid);
          saveState();
          openPetDetailModal(pet.id);
        }));
      };
      loadDetailPhotos();

      const handleDetailPhotoAdd = async (fileList) => {
        const files = Array.from(fileList || []);
        pet.itemPhotoIds = pet.itemPhotoIds || [];
        for (const f of files) {
          if (pet.itemPhotoIds.length >= 10) { showToast('最多支持 10 张入校物品图'); break; }
          const dataUrl = await window.PetCastleMediaDB.compressItemPhoto(f);
          if (dataUrl) {
            const pid = 'item_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
            await window.PetCastleMediaDB.putPhoto(pid, dataUrl);
            pet.itemPhotoIds.push(pid);
          }
        }
        saveState();
        openPetDetailModal(pet.id);
      };
      const camInp = body.querySelector('#detailCamItemPhoto');
      if (camInp) camInp.addEventListener('change', async (e) => {
        await handleDetailPhotoAdd(e.target.files);
        e.target.value = '';
      });
      const addInp = body.querySelector('#detailAddItemPhoto');
      if (addInp) addInp.addEventListener('change', async (e) => {
        await handleDetailPhotoAdd(e.target.files);
        e.target.value = '';
      });

      const bCan = body.querySelector('#btnCancelRes');
      if (bCan) bCan.addEventListener('click', () => {
        if (!window.confirm(`确认取消「${pet.name}」的预约占位吗？`)) return;
        state.stays = state.stays.filter((x) => x.id !== pet.id);
        saveState(); closeModal(); showToast('已取消预约'); render();
      });

      body.querySelector('#btnAddInc').addEventListener('click', () => {
        const txt = body.querySelector('#incInput').value.trim();
        if (!txt) return;
        state.incidentLogs.push({ id: allocId(), stayId: pet.id, timestamp: nowTimestamp(), content: txt });
        saveState();
        openPetDetailModal(pet.id);
      });

      body.querySelectorAll('[data-del-inc]').forEach((b) => b.addEventListener('click', () => {
        if (!window.confirm('确认删除这条异常记录吗？')) return;
        state.incidentLogs = state.incidentLogs.filter((x) => x.id !== Number(b.dataset.delInc));
        saveState();
        openPetDetailModal(pet.id);
      }));

      body.querySelectorAll('[data-reexport]').forEach((b) => b.addEventListener('click', () => {
        openSummaryModal(pet.id, b.dataset.reexport);
      }));
    });
  }

  function openCheckoutConfirmModal(pet) {
    const cnt = (pet.itemPhotoIds || []).length;
    openModal(`确认办理离校 · ${pet.roomNumber} ${pet.name}`, `
      <div class="card">
        <div style="font-size:14px;font-weight:700;margin-bottom:6px">离校前请对照核对随身物品！</div>
        ${pet.itemNote ? `<div style="font-size:13px;color:var(--burgundy);margin-bottom:6px">📝 物品备注：${esc(pet.itemNote)}</div>` : ''}
        <div style="font-size:12.5px;color:var(--muted)">已存入校物品图：<b>${cnt} 张</b>（点图可放大核对）</div>
        <div class="photo-grid" id="checkoutItemGrid"></div>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn-outline" id="btnCancelOut">再核对一下</button>
        <button class="btn-danger" id="btnConfirmOut">✓ 物品已齐，确认离校</button>
      </div>
    `, async (body) => {
      const photos = await window.PetCastleMediaDB.getPhotos(pet.itemPhotoIds || []);
      const grid = body.querySelector('#checkoutItemGrid');
      grid.innerHTML = photos.map((ph) => `
        <div class="photo-thumb-wrap"><img src="${ph.dataUrl}" class="photo-thumb" data-co-zoom="${ph.id}" /></div>
      `).join('');
      grid.querySelectorAll('[data-co-zoom]').forEach((img) => img.addEventListener('click', () => {
        const found = photos.find((x) => x.id === img.dataset.coZoom);
        if (found) openModal(`${pet.name} · 物品核对大图`, `<img src="${found.dataUrl}" class="preview-img" />`);
      }));
      body.querySelector('#btnCancelOut').addEventListener('click', () => openPetDetailModal(pet.id));
      body.querySelector('#btnConfirmOut').addEventListener('click', () => {
        const oldRoom = pet.roomNumber;
        pet.status = 'CHECKED_OUT';
        pet.checkOutDate = localDateStr();
        pet.keyObservation = false;
        const remainingInRoom = state.stays.filter((x) => x.status === 'CHECKED_IN' && x.roomNumber === oldRoom).length;
        if (remainingInRoom === 0) state.roomStates[oldRoom] = 'TO_DISINFECT';
        saveState();
        closeModal();
        showToast(remainingInRoom === 0 ? `${pet.name} 已离校，${oldRoom} 已标为待消毒` : `${pet.name} 已离校，${oldRoom} 仍有同住宠物保持已入住`);
        render();
      });
    });
  }

  function openRoomSwapModal(pet) {
    const sameSpeciesRooms = ROOM_CATALOG.filter((r) => r.species === pet.species && r.roomNumber !== pet.roomNumber);
    openModal(`一键换房 · ${pet.name}`, `
      <div style="font-size:13px;color:var(--muted);margin-bottom:10px">
        换房后寄养天数、入校体重、打卡与历史小结全部无缝跟随；原房 ${esc(pet.roomNumber)} 若无其他在店宠物将自动变为「待消毒」。
      </div>
      <div class="form-group">
        <label class="form-label">选择新房间</label>
        <select class="form-select" id="swapRoomSel">
          ${sameSpeciesRooms.map((r) => `<option value="${r.roomNumber}">${r.roomNumber} · ${r.roomType}</option>`).join('')}
        </select>
      </div>
      <button class="btn-primary" style="width:100%" id="btnConfirmSwap">确认换房</button>
    `, (body) => {
      body.querySelector('#btnConfirmSwap').addEventListener('click', () => {
        const oldRoom = pet.roomNumber;
        const newRoom = body.querySelector('#swapRoomSel').value;
        const def = ROOM_MAP[newRoom];
        pet.roomNumber = newRoom;
        pet.roomType = def.roomType;
        pet.doorSlipPrinted = false;
        state.roomStates[newRoom] = 'NORMAL';
        const rem = state.stays.filter((x) => x.status === 'CHECKED_IN' && x.roomNumber === oldRoom).length;
        if (rem === 0) state.roomStates[oldRoom] = 'TO_DISINFECT';
        saveState();
        closeModal();
        showToast(`已将 ${pet.name} 换至 ${newRoom}（记得重打房门小纸条）`);
        render();
      });
    });
  }

  // ===== 14. Dual-Species Daily Summary Modal + Single & Batch HD Export =====
  function openSummaryModal(stayId, targetDate = localDateStr()) {
    const pet = state.stays.find((x) => x.id === stayId);
    if (!pet) return;
    const opts = SUMMARY_OPTIONS[pet.species === 'CAT' ? 'CAT' : 'DOG'];
    const existing = findSummary(stayId, targetDate);
    const inherited = existing || findLatestSummary(stayId) || {};

    const sel = {
      feeding: new Set(splitTags(inherited.feedingOptions || '食欲良好')),
      stool: inherited.stoolStatus || '成型正常',
      urine: inherited.urineStatus || (pet.species === 'CAT' ? '尿团正常' : '正常规律'),
      room: new Set(splitTags(inherited.roomOptions || (pet.species === 'CAT' ? '放松休息,干净整洁' : '安静休息,干净整洁'))),
      social: new Set(splitTags(inherited.socialOptions || (pet.species === 'CAT' ? '亲人可摸' : '亲人亲宠,友好合群'))),
      temperament: new Set(splitTags(inherited.temperamentOptions || (pet.species === 'CAT' ? '温顺粘人' : '温顺乖巧')))
    };

    const today = localDateStr();
    const yesterday = localDateStr(-1);

    const initialLang = existing?.summaryLang || (pet.preferEnglishSummary ? 'en' : 'zh');

    openModal(`${pet.roomNumber} ${pet.name} · 每日健康小结`, `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;background:#FFF;padding:8px 10px;border-radius:10px;border:1px solid var(--border)">
        <span style="font-size:13px;font-weight:700">小结日期：${esc(targetDate)}</span>
        <div style="display:flex;gap:6px">
          <button type="button" class="btn-sm" style="background:${targetDate === today ? 'var(--burgundy)' : '#EEE'};color:${targetDate === today ? '#fff' : '#333'}" id="btnDateToday">今天</button>
          <button type="button" class="btn-sm" style="background:${targetDate === yesterday ? 'var(--burgundy)' : '#EEE'};color:${targetDate === yesterday ? '#fff' : '#333'}" id="btnDateYest">昨天(跨午夜补填)</button>
        </div>
      </div>

      ${renderMultiBlock('1. 饮食情况', 'sFeed', opts.feeding, sel.feeding, inherited.feedingCustom || '')}

      <div class="form-group">
        <label class="form-label">2. 健康排泄（大便）</label>
        <div class="opt-grid" id="sStool">
          ${opts.stool.map((t) => `<button type="button" class="opt-btn ${sel.stool === t ? 'selected' : ''}" data-val="${t}">${t}</button>`).join('')}
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">健康排泄（小便）</label>
        <div class="opt-grid" id="sUrine">
          ${opts.urine.map((t) => `<button type="button" class="opt-btn ${sel.urine === t ? 'selected' : ''}" data-val="${t}">${t}</button>`).join('')}
        </div>
        <input class="form-input" style="margin-top:6px" id="sExCustom" value="${esc(inherited.excretionCustom || '')}" placeholder="+ 自定义排泄补充说明" />
      </div>

      ${renderMultiBlock('3. 房间状态', 'sRoom', opts.room, sel.room, inherited.roomCustom || '')}
      ${renderMultiBlock(pet.species === 'CAT' ? '4. 互动表现' : '4. 社交表现', 'sSocial', opts.social, sel.social, inherited.socialCustom || '')}
      ${renderMultiBlock('5. 精神性格', 'sTemp', opts.temperament, sel.temperament, inherited.temperamentCustom || '')}

      <div class="form-group">
        <label class="form-label">导出图片语言（保存时将记住该语言，导出与批量导出均保持一致）</label>
        <div style="display:flex;gap:8px">
          <button type="button" class="opt-btn ${initialLang !== 'en' ? 'selected' : ''}" id="langZh" style="flex:1;text-align:center">🇨🇳 中文版</button>
          <button type="button" class="opt-btn ${initialLang === 'en' ? 'selected' : ''}" id="langEn" style="flex:1;text-align:center">🇬🇧 English 英文版</button>
        </div>
      </div>

      <div style="display:flex;gap:8px;margin-top:14px">
        <button class="btn-outline" id="btnSaveOnly">保存小结</button>
        <button class="btn-primary" id="btnSaveAndExport">保存并生成高清图</button>
      </div>
    `, (body) => {
      let exportLang = initialLang;
      const bZh = body.querySelector('#langZh');
      const bEn = body.querySelector('#langEn');
      const updateCustomPlaceholders = () => {
        const ph = exportLang === 'en' ? '+ 自定义补充（英文版卡片建议填英文）' : '+ 自定义补充内容';
        ['#sFeedCustom', '#sExCustom', '#sRoomCustom', '#sSocialCustom', '#sTempCustom'].forEach((selId) => {
          const el = body.querySelector(selId);
          if (el) el.placeholder = ph;
        });
      };
      updateCustomPlaceholders();
      bZh.addEventListener('click', () => { exportLang = 'zh'; bZh.classList.add('selected'); bEn.classList.remove('selected'); updateCustomPlaceholders(); });
      bEn.addEventListener('click', () => { exportLang = 'en'; bEn.classList.add('selected'); bZh.classList.remove('selected'); updateCustomPlaceholders(); });
      body.querySelector('#btnDateToday').addEventListener('click', () => openSummaryModal(stayId, today));
      body.querySelector('#btnDateYest').addEventListener('click', () => openSummaryModal(stayId, yesterday));

      const bindMulti = (id, setObj) => {
        body.querySelectorAll(`#${id} .opt-btn`).forEach((b) => b.addEventListener('click', () => {
          const v = b.dataset.val;
          if (setObj.has(v)) { setObj.delete(v); b.classList.remove('selected'); }
          else { setObj.add(v); b.classList.add('selected'); }
        }));
      };
      bindMulti('sFeed', sel.feeding);
      bindMulti('sRoom', sel.room);
      bindMulti('sSocial', sel.social);
      bindMulti('sTemp', sel.temperament);

      const bindSingle = (id, key) => {
        body.querySelectorAll(`#${id} .opt-btn`).forEach((b) => b.addEventListener('click', () => {
          sel[key] = b.dataset.val;
          body.querySelectorAll(`#${id} .opt-btn`).forEach((x) => x.classList.toggle('selected', x === b));
        }));
      };
      bindSingle('sStool', 'stool');
      bindSingle('sUrine', 'urine');

      const saveSummaryObj = () => {
        const rec = existing || { id: allocId(), stayId, date: targetDate };
        rec.summaryLang = exportLang;
        pet.preferEnglishSummary = (exportLang === 'en');
        rec.weightKg = pet.checkInWeightKg;
        rec.feedingOptions = Array.from(sel.feeding).join(',');
        rec.feedingCustom = body.querySelector('#sFeedCustom').value.trim();
        rec.stoolStatus = sel.stool;
        rec.urineStatus = sel.urine;
        rec.excretionCustom = body.querySelector('#sExCustom').value.trim();
        rec.roomOptions = Array.from(sel.room).join(',');
        rec.roomCustom = body.querySelector('#sRoomCustom').value.trim();
        rec.socialOptions = Array.from(sel.social).join(',');
        rec.socialCustom = body.querySelector('#sSocialCustom').value.trim();
        rec.temperamentOptions = Array.from(sel.temperament).join(',');
        rec.temperamentCustom = body.querySelector('#sTempCustom').value.trim();
        if (!existing) state.dailySummaries.push(rec);
        checkKeyObservationTrigger(pet, null, rec);
        saveState();
        return rec;
      };

      body.querySelector('#btnSaveOnly').addEventListener('click', () => {
        saveSummaryObj();
        showToast('今日健康小结已保存');
        closeModal();
        render();
      });

      body.querySelector('#btnSaveAndExport').addEventListener('click', async () => {
        const rec = saveSummaryObj();
        const log = findDailyLog(pet.id, targetDate);
        const canvas = await window.PetCastleExporters.renderSummaryCanvas(pet, rec, log, exportLang);
        const suffix = exportLang === 'en' ? '_EN' : '';
        const fileName = `${pet.roomNumber}_${pet.name}_${pet.breed || (pet.species === 'CAT' ? '猫' : '狗')}${suffix}.png`;
        render();
        openImagePreviewModal(`${pet.roomNumber} ${pet.name} · ${exportLang === 'en' ? 'Daily Summary (EN)' : '每日健康小结（中文）'}`, canvas, fileName);
      });
    });
  }

  function renderMultiBlock(label, id, options, selectedSet, customVal) {
    return `
      <div class="form-group">
        <label class="form-label">${label}</label>
        <div class="opt-grid" id="${id}">
          ${options.map((t) => `<button type="button" class="opt-btn ${selectedSet.has(t) ? 'selected' : ''}" data-val="${t}">${t}</button>`).join('')}
        </div>
        <input class="form-input" style="margin-top:6px" id="${id}Custom" value="${esc(customVal)}" placeholder="+ 自定义补充内容" />
      </div>`;
  }

  function openImagePreviewModal(title, canvas, fileName) {
    const dataUrl = canvas.toDataURL('image/png');
    openModal(title, `
      <div style="font-size:12.5px;color:var(--burgundy);font-weight:700;margin-bottom:8px;text-align:center">
        📱 苹果手机可直接「长按下方图片 → 存储到照片」，或点击下方按钮一键分享到微信
      </div>
      <img src="${dataUrl}" class="preview-img" alt="${esc(fileName)}" />
      <div style="display:flex;gap:8px;margin-top:12px">
        <button class="btn-primary" id="btnShareImg">📤 分享 / 存相册</button>
        <button class="btn-outline" id="btnDlImg">⬇️ 下载 PNG</button>
      </div>
    `, (body) => {
      body.querySelector('#btnDlImg').addEventListener('click', () => {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = fileName;
        a.click();
      });
      body.querySelector('#btnShareImg').addEventListener('click', async () => {
        const blob = await window.PetCastleExporters.canvasToBlob(canvas);
        const file = new File([blob], fileName, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: fileName });
            return;
          } catch (_) {}
        }
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = fileName;
        a.click();
        showToast('请长按图片或查看下载列表保存');
      });
    });
  }

  function openBatchExportModal() {
    const today = localDateStr();
    const active = getCheckedIn();
    const filled = active.filter((p) => !!findSummary(p.id, today));
    const missing = active.filter((p) => !findSummary(p.id, today));

    const enCount = filled.filter((p) => {
      const s = findSummary(p.id, today);
      return (s?.summaryLang || (p.preferEnglishSummary ? 'en' : 'zh')) === 'en';
    }).length;
    const zhCount = filled.length - enCount;

    openModal('一键批量导出今日小结', `
      <div class="card">
        <div style="font-size:14px;font-weight:700">今日已填：${filled.length} / ${active.length} 只（中文 ${zhCount} · 英文 ${enCount}）</div>
        ${missing.length ? `<div style="font-size:12.5px;color:var(--red);margin-top:6px">⚠️ 尚未填写（防漏提醒）：${esc(missing.map((p) => `${p.roomNumber} ${p.name}`).join('、'))}</div>` : '<div style="font-size:12.5px;color:var(--green);margin-top:6px">✓ 全员今日小结均已填完！</div>'}
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">导出范围</label>
          <select class="form-select" id="batchScope">
            <option value="ALL">全部已填 (${filled.length} 张)</option>
            <option value="DOG">仅狗区 (${filled.filter((p) => p.species === 'DOG').length} 张)</option>
            <option value="CAT">仅猫区 (${filled.filter((p) => p.species === 'CAT').length} 张)</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">导出语言</label>
          <select class="form-select" id="batchLang">
            <option value="auto">✨ 按档案自动匹配（中${zhCount}/英${enCount}）</option>
            <option value="zh">🇨🇳 强制全部中文</option>
            <option value="en">🇬🇧 强制全部英文</option>
          </select>
        </div>
      </div>
      <button class="btn-primary" style="width:100%;min-height:44px" id="btnRunBatch" ${filled.length === 0 ? 'disabled' : ''}>开始批量生成高清图片</button>
      <div id="batchOutput" style="margin-top:12px"></div>
    `, (body) => {
      body.querySelector('#btnRunBatch').addEventListener('click', async () => {
        const scope = body.querySelector('#batchScope').value;
        const langMode = body.querySelector('#batchLang').value;
        const targets = filled.filter((p) => scope === 'ALL' || p.species === scope);
        if (!targets.length) { showToast('该范围内暂无已填小结'); return; }
        const out = body.querySelector('#batchOutput');
        out.innerHTML = `<div style="font-size:13px;color:var(--burgundy);font-weight:700">正在生成 0 / ${targets.length}...</div>`;

        const files = [];
        const items = [];
        for (let i = 0; i < targets.length; i++) {
          const p = targets[i];
          const sum = findSummary(p.id, today);
          const log = findDailyLog(p.id, today);
          const petLang = langMode === 'auto' ? (sum?.summaryLang || (p.preferEnglishSummary ? 'en' : 'zh')) : langMode;
          const canvas = await window.PetCastleExporters.renderSummaryCanvas(p, sum, log, petLang);
          const suffix = petLang === 'en' ? '_EN' : '';
          const fileName = `${p.roomNumber}_${p.name}_${p.breed || (p.species === 'CAT' ? '猫' : '狗')}${suffix}.png`;
          const blob = await window.PetCastleExporters.canvasToBlob(canvas);
          files.push(new File([blob], fileName, { type: 'image/png' }));
          items.push({ fileName, dataUrl: canvas.toDataURL('image/png') });
          out.innerHTML = `<div style="font-size:13px;color:var(--burgundy);font-weight:700">正在生成 ${i + 1} / ${targets.length}...</div>`;
        }

        out.innerHTML = `
          <button class="btn-gold" style="width:100%;margin-bottom:10px" id="btnShareAllBatch">📤 一键批量分享 / 保存全部 ${files.length} 张</button>
          <div style="font-size:12px;color:var(--muted);margin-bottom:8px">下方按房号排好序，也可逐张长按保存到相册：</div>
          ${items.map((it) => `
            <div class="card" style="padding:8px">
              <div style="font-size:12.5px;font-weight:700;margin-bottom:6px">${esc(it.fileName)}</div>
              <img src="${it.dataUrl}" class="preview-img" />
            </div>`).join('')}
        `;

        out.querySelector('#btnShareAllBatch').addEventListener('click', async () => {
          if (navigator.canShare && navigator.canShare({ files })) {
            try { await navigator.share({ files, title: `宠物城堡_每日小结_${today}` }); return; } catch (_) {}
          }
          items.forEach((it, idx) => {
            setTimeout(() => {
              const a = document.createElement('a');
              a.href = it.dataUrl;
              a.download = it.fileName;
              a.click();
            }, idx * 250);
          });
          showToast('已触发批量下载，iPhone 也可直接长按下方每张图存相册');
        });
      });
    });
  }

  // ===== 15. Colleague Transfer (Android-compatible) & Full Backup =====
  function openColleagueShareModal() {
    const today = localDateStr();
    const active = getCheckedIn();
    const todayLeft = state.stays.filter((s) => s.status === 'CHECKED_OUT' && s.checkOutDate === today);
    const sharePool = [...active, ...todayLeft];
    if (!sharePool.length) { showToast('当前暂无在店或今日离校宠物可分享'); return; }
    const picked = new Set(sharePool.map((p) => p.id));

    openModal('分享档案给同事（交接班同步）', `
      <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">默认勾选在店 + 今日已离校宠物（含头像与入校物品图），同事导入后自动合并去重并同步消房，绝不覆盖其他在店记录。</div>
      ${sharePool.map((p) => `
        <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;background:#FFF;border:1px solid var(--border);border-radius:10px;margin-bottom:6px">
          <div style="display:flex;align-items:center;gap:8px">
            <input type="checkbox" checked data-pick-share="${p.id}" />
            <span><b>${esc(p.roomNumber)} ${esc(p.name)}</b>（${esc(p.breed || '')}）</span>
          </div>
          ${p.status === 'CHECKED_OUT' ? '<span style="font-size:11px;background:#ECEFF1;color:#546E7A;padding:1px 6px;border-radius:999px">今日已离校</span>' : ''}
        </label>`).join('')}
      <button class="btn-primary" style="width:100%;margin-top:10px" id="btnDoColleagueShare">生成交接班档案并分享</button>
    `, (body) => {
      body.querySelectorAll('[data-pick-share]').forEach((cb) => cb.addEventListener('change', () => {
        const id = Number(cb.dataset.pickShare);
        if (cb.checked) picked.add(id); else picked.delete(id);
      }));
      body.querySelector('#btnDoColleagueShare').addEventListener('click', async () => {
        const list = sharePool.filter((p) => picked.has(p.id));
        if (!list.length) { showToast('请至少勾选 1 只宠物'); return; }
        const petsPayload = [];
        for (const p of list) {
          const { avatarDataUrl, ...stayRest } = p;
          const b64 = avatarDataUrl && avatarDataUrl.includes(',') ? avatarDataUrl.split(',')[1] : null;
          let itemPhotosBase64 = [];
          if ((p.itemPhotoIds || []).length && window.PetCastleMediaDB) {
            const phs = await window.PetCastleMediaDB.getPhotos(p.itemPhotoIds);
            itemPhotosBase64 = phs.map((x) => (x.dataUrl && x.dataUrl.includes(',') ? x.dataUrl.split(',')[1] : '')).filter(Boolean);
          }
          petsPayload.push({ stay: { ...stayRest, id: 0 }, avatarBase64: b64, itemPhotosBase64 });
        }
        const packet = {
          type: 'PET_CASTLE_COLLEAGUE_SHARE',
          version: 2,
          pets: petsPayload
        };
        const fileName = list.length === 1
          ? `${list[0].roomNumber}_${list[0].name}_档案.json`
          : `宠物城堡_同事互传_${list.length}只_${today}.json`;
        await shareOrDownloadJson(JSON.stringify(packet, null, 2), fileName);
        closeModal();
      });
    });
  }

  async function shareOrDownloadJson(jsonStr, fileName) {
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const file = new File([blob], fileName, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: fileName }); return; } catch (_) {}
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = fileName; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`已导出 ${fileName}`);
  }

  function exportFullBackup() {
    const avatarBase64Map = {};
    const staysClean = state.stays.map((p) => {
      const { avatarDataUrl, ...rest } = p;
      if (avatarDataUrl && avatarDataUrl.includes(',') && p.petUid) {
        avatarBase64Map[p.petUid] = avatarDataUrl.split(',')[1];
      }
      return rest;
    });
    const roomStatesArr = Object.entries(state.roomStates || {}).map(([roomNumber, disinfectState]) => ({
      roomNumber,
      disinfectState
    }));
    const packet = {
      type: 'PET_CASTLE_FULL_BACKUP',
      version: 2,
      exportedAt: nowTimestamp(),
      stays: staysClean,
      avatarBase64Map,
      roomStates: roomStatesArr,
      dailyLogs: state.dailyLogs,
      dailySummaries: state.dailySummaries,
      weightRecords: state.weightRecords,
      incidentLogs: state.incidentLogs,
      stickyNotes: state.stickyNotes
    };
    localStorage.setItem('pet_castle_last_backup_at', String(Date.now()));
    shareOrDownloadJson(JSON.stringify(packet, null, 2), `宠物城堡_全量备份_${localDateStr()}.json`);
  }

  function normStr(v) { return String(v || '').trim().toLowerCase(); }
  function isSamePetStay(a, b) {
    if (!a || !b) return false;
    if (a.petUid && b.petUid && a.petUid === b.petUid) return true;
    const na = normStr(a.name), nb = normStr(b.name);
    if (!na || na !== nb) return false;
    const ba = normStr(a.breed), bb = normStr(b.breed);
    // Same name + same breed (or substring match like 金毛 / 金毛巡回犬) -> definitely same pet
    if (ba && bb && (ba === bb || ba.includes(bb) || bb.includes(ba))) return true;
    // Fallback when breed is missing on either side: same roomNumber + same name
    const ra = normStr(a.roomNumber), rb = normStr(b.roomNumber);
    if ((!ba || !bb) && ra && ra === rb) return true;
    return false;
  }
  function mergeCsvTags(a, b) {
    return Array.from(new Set([...splitTags(a), ...splitTags(b)])).join(',');
  }
  function mergeTextNotes(a, b) {
    const sa = String(a || '').trim(), sb = String(b || '').trim();
    if (!sa) return sb;
    if (!sb) return sa;
    if (sa.includes(sb)) return sa;
    if (sb.includes(sa)) return sb;
    return `${sa}；${sb}`;
  }
  function mergeStayNonEmpty(target, incoming, avatarDataUrl) {
    target.breed = target.breed || incoming.breed || '';
    target.gender = target.gender || incoming.gender || '';
    target.color = target.color || incoming.color || '';
    target.age = target.age || incoming.age || '';
    target.neutered = target.neutered || incoming.neutered || '';
    target.roomNumber = incoming.roomNumber || target.roomNumber;
    target.roomType = incoming.roomType || target.roomType;
    if (incoming.status === 'CHECKED_OUT' && target.status !== 'CHECKED_OUT') {
      target.status = 'CHECKED_OUT';
      target.checkOutDate = incoming.checkOutDate || localDateStr();
    } else if (incoming.status === 'CHECKED_IN' && target.status === 'RESERVED') {
      target.status = 'CHECKED_IN';
    }
    target.checkInDate = target.checkInDate || incoming.checkInDate;
    target.checkOutDate = incoming.checkOutDate || target.checkOutDate || null;
    if (target.checkInWeightKg == null && incoming.checkInWeightKg != null) target.checkInWeightKg = incoming.checkInWeightKg;
    target.portionPerMeal = target.portionPerMeal || incoming.portionPerMeal || '';
    target.processingTags = mergeCsvTags(target.processingTags, incoming.processingTags);
    target.feedingNotes = mergeTextNotes(target.feedingNotes, incoming.feedingNotes);
    target.medicationNote = mergeTextNotes(target.medicationNote, incoming.medicationNote);
    target.safetyTags = mergeCsvTags(target.safetyTags, incoming.safetyTags);
    target.specialInstruction = mergeTextNotes(target.specialInstruction, incoming.specialInstruction);
    target.careItems = mergeCsvTags(target.careItems, incoming.careItems);
    target.careNote = mergeTextNotes(target.careNote, incoming.careNote);
    target.itemNote = mergeTextNotes(target.itemNote, incoming.itemNote);
    target.itemPhotoIds = Array.from(new Set([...(target.itemPhotoIds || []), ...(incoming.itemPhotoIds || [])])).slice(0, 10);
    target.preCheckoutBath = !!(target.preCheckoutBath || incoming.preCheckoutBath);
    target.preferEnglishSummary = !!(target.preferEnglishSummary || incoming.preferEnglishSummary);
    target.doorSlipPrinted = !!(target.doorSlipPrinted || incoming.doorSlipPrinted);
    if (avatarDataUrl && !target.avatarDataUrl) target.avatarDataUrl = avatarDataUrl;
    if (incoming.petUid) target.petUid = incoming.petUid;
  }
  function autoDeduplicateActiveStays() {
    const active = state.stays.filter((s) => s.status !== 'CHECKED_OUT');
    const kept = [];
    const removedIds = new Set();
    const idRemap = {};
    for (const s of active) {
      const hit = kept.find((k) => isSamePetStay(k, s));
      if (hit) {
        mergeStayNonEmpty(hit, s, s.avatarDataUrl);
        removedIds.add(s.id);
        idRemap[s.id] = hit.id;
      } else {
        kept.push(s);
      }
    }
    if (!removedIds.size) return;
    state.stays = state.stays.filter((s) => !removedIds.has(s.id));
    ['dailyLogs', 'dailySummaries', 'weightRecords', 'incidentLogs'].forEach((k) => {
      (state[k] || []).forEach((rec) => {
        if (idRemap[rec.stayId]) rec.stayId = idRemap[rec.stayId];
      });
    });
    saveState();
  }

  document.getElementById('importColleagueInput').addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const packet = JSON.parse(reader.result);
        if (packet.type !== 'PET_CASTLE_COLLEAGUE_SHARE' || !Array.isArray(packet.pets)) {
          showToast('文件格式不对，请选择同事导出的档案 .json'); return;
        }
        const names = packet.pets.map((x) => `${x.stay.roomNumber} ${x.stay.name}${x.stay.status === 'CHECKED_OUT' ? '(已离校)' : ''}`).join('、');
        if (!window.confirm(`确认导入同事发来的 ${packet.pets.length} 只宠物档案吗？\n（${names}）\n同名字+同品种自动合并，已离校宠物将同步消房，绝不覆盖其他在店记录。`)) return;
        let count = 0;
        let merged = 0;
        let syncedOut = 0;
        for (const item of packet.pets) {
          const s = item.stay;
          const avatarDataUrl = item.avatarBase64 ? `data:image/jpeg;base64,${item.avatarBase64}` : null;
          // Restore item photos from Base64 into local IndexedDB
          const importedPhotoIds = [];
          if (Array.isArray(item.itemPhotosBase64) && item.itemPhotosBase64.length && window.PetCastleMediaDB) {
            for (const b64 of item.itemPhotosBase64.slice(0, 10)) {
              if (!b64) continue;
              const pid = 'item_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
              const dataUrl = b64.startsWith('data:') ? b64 : `data:image/jpeg;base64,${b64}`;
              await window.PetCastleMediaDB.putPhoto(pid, dataUrl);
              importedPhotoIds.push(pid);
            }
          }
          const incomingWithPhotos = { ...s, itemPhotoIds: importedPhotoIds };
          const existing = state.stays.find((x) => x.status !== 'CHECKED_OUT' && isSamePetStay(x, s))
            || state.stays.find((x) => x.petUid && s.petUid && x.petUid === s.petUid);
          if (existing) {
            const wasActive = existing.status === 'CHECKED_IN';
            const oldRoom = existing.roomNumber;
            mergeStayNonEmpty(existing, incomingWithPhotos, avatarDataUrl);
            if (wasActive && existing.status === 'CHECKED_OUT') {
              syncedOut++;
              const stillIn = state.stays.filter((x) => x.status === 'CHECKED_IN' && x.roomNumber === oldRoom).length;
              if (stillIn === 0 && oldRoom) state.roomStates[oldRoom] = 'TO_DISINFECT';
            }
            merged++;
          } else {
            state.stays.push({ ...incomingWithPhotos, id: allocId(), avatarDataUrl });
          }
          count++;
        }
        autoDeduplicateActiveStays();
        saveState();
        showToast(`导入完成：共 ${count} 只（合并 ${merged} 只${syncedOut ? ` · 同步离校 ${syncedOut} 只` : ''}）`);
        render();
      } catch (_) {
        showToast('解析同事档案失败');
      }
    };
    reader.readAsText(f);
  });

  document.getElementById('importBackupInput').addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const packet = JSON.parse(reader.result);
        if (packet.type !== 'PET_CASTLE_FULL_BACKUP') { showToast('不是有效的全量备份文件'); return; }
        if (!window.confirm(`确认恢复这份全量备份吗？（包含 ${(packet.stays || []).length} 条宠物记录）`)) return;
        const avMap = packet.avatarBase64Map || packet.avatars || {};
        const normalizedStays = (packet.stays || []).map((s) => {
          let avatarDataUrl = s.avatarDataUrl || null;
          if (!avatarDataUrl && s.petUid && avMap[s.petUid]) {
            const b64 = avMap[s.petUid];
            avatarDataUrl = b64.startsWith('data:') ? b64 : `data:image/jpeg;base64,${b64}`;
          }
          return { ...s, avatarDataUrl, preferEnglishSummary: !!s.preferEnglishSummary };
        });
        let normalizedRooms = {};
        if (Array.isArray(packet.roomStates)) {
          packet.roomStates.forEach((r) => {
            if (r && r.roomNumber) normalizedRooms[r.roomNumber] = r.disinfectState || 'NORMAL';
          });
        } else if (packet.roomStates && typeof packet.roomStates === 'object') {
          normalizedRooms = packet.roomStates;
        }
        state = Object.assign(defaultState(), {
          stays: normalizedStays,
          roomStates: normalizedRooms,
          dailyLogs: packet.dailyLogs || [],
          dailySummaries: packet.dailySummaries || [],
          weightRecords: packet.weightRecords || [],
          incidentLogs: packet.incidentLogs || [],
          stickyNotes: packet.stickyNotes || []
        });
        state.nextId = Math.max(1, ...state.stays.map((x) => x.id || 0), ...state.dailyLogs.map((x) => x.id || 0)) + 10;
        saveState();
        showToast('全量备份已恢复');
        render();
      } catch (_) {
        showToast('解析全量备份失败');
      }
    };
    reader.readAsText(f);
  });

  // ===== 16. Boot =====
  document.getElementById('btnQuickCheckIn').addEventListener('click', () => openCheckInModal());
  document.querySelectorAll('.nav-item').forEach((btn) => btn.addEventListener('click', () => {
    ui.tab = btn.dataset.tab;
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }));

  autoPurgeOldExpiredReservations();
  autoDeduplicateActiveStays();
  render();
})();
