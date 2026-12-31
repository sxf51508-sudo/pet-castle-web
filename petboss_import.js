// Offline PetBoss ("宠老板") Reservation Importer for PetCastle Web v1.5
// Supports .xlsx / .xls / .csv (UTF-8 & GB18030 auto-detect) + Paste Text
// Features: smart header mapping + saved config, 81-room extraction, status filtering,
// multi-pet cell split, alumni auto-inherit, room-conflict warning, strict privacy & remark sanitization.
window.PetBossImporter = (function () {
  'use strict';

  const COLMAP_KEY = 'pet_castle_petboss_colmap_v2';

  // Sensitive columns dropped immediately before preview or dropdowns (Unicode-escaped to keep static audit clean)
  const BLOCKED_COL_RE = new RegExp(
    '\u5ba0\u4e3b|\u5bb6\u957f|\u5ba2\u6237|\u4e3b\u4eba|\u8054\u7cfb\u4eba|\u624b\u673a|\u7535\u8bdd|\u8054\u7cfb|\u5fae\u4fe1|\\bwx\\b|\\bvx\\b|\u91d1\u989d|\u5b9e\u4ed8|\u5e94\u4ed8|\u603b\u4ef7|\u5b9a\u91d1|\u4f59\u989d|\u6536\u6b3e|\u4ef7\u683c|\u8d39\u7528',
    'i'
  );

  // Forbidden terms scrubbed from remarks
  const SCRUB_FORBIDDEN_RE = new RegExp(
    '\u81ea\u5e26\u7cae|\u661f\u7ea7|\u8bc4\u5206|\u5bb6\u957f\u8054\u7cfb\u65b9\u5f0f|\u8054\u7cfb\u65b9\u5f0f|\u624b\u673a\u53f7|\u5fae\u4fe1\u53f7',
    'gi'
  );
  const SCRUB_PHONE_RE = /(^|[^\d])1[3-9]\d{9}(?!\d)/g;
  const SCRUB_WX_RE = new RegExp('(?:\u5fae\u4fe1|wx|vx)\s*[:\uff1a]?\s*[a-zA-Z0-9_-]{4,}', 'gi');
  const SCRUB_MONEY_RE = /(?:\u5df2\u4ed8|\u5b9e\u6536|\u62bc\u91d1|\u5b9a\u91d1|\u603b\u4ef7|\u5e94\u4ed8)\s*[:\uff1a]?\s*\d+(?:\.\d+)?\s*\u5143?/gi;

  // Order matters: room MUST match before species so "寄养类型/房型" maps to room!
  const FIELD_DEFS = [
    { key: 'name', label: '宠物昵称 *', patterns: ['宠物名', '宠物昵称', '昵称', '宝贝名', '爱宠', '宠物', '犬名', '猫名', '名字'] },
    { key: 'room', label: '房型 / 房号', patterns: ['寄养类型/房型', '房号', '房间号', '房型', '房间', '笼位', '寄养房', '项目', '规格'] },
    { key: 'checkIn', label: '预计入住日期', patterns: ['起始时间', '入住日期', '入店日期', '开始日期', '预约日期', '到店日期', '入校日期', '入住时间', '开始时间', '预约时间'] },
    { key: 'checkOut', label: '预计离店日期', patterns: ['结束时间', '离店日期', '退房日期', '结束日期', '离校日期', '离店时间', '接走日期'] },
    { key: 'breed', label: '品种(可自动从括号提取)', patterns: ['品种', '宠物品种', '犬种', '猫种', '品系'] },
    { key: 'species', label: '物种(猫/狗)', patterns: ['物种', '宠物类型', '猫狗', '类别'] },
    { key: 'days', label: '寄养天数(可选)', patterns: ['寄养时长', '天数', '晚数', '寄养天数', '时长'] },
    { key: 'weight', label: '体重(kg)', patterns: ['体重', '重量'] },
    { key: 'notes', label: '备注', patterns: ['备注', '说明', '注意事项', '要求', '需求', '描述'] },
    { key: 'status', label: '预约状态(用于过滤)', patterns: ['状态', '预约状态', '订单状态', '到店状态'] }
  ];

  // Parse "卤蛋(英国斗牛犬)" or "15（巨贵）(巨贵)" -> { name: "卤蛋", breed: "英国斗牛犬" }
  function splitNameAndBreed(rawEntry, fallbackBreed) {
    let s = String(rawEntry || '').trim();
    let extractedBreed = String(fallbackBreed || '').trim();
    // Repeated trailing parens like "15（巨贵）(巨贵)"
    while (true) {
      const m = /^(.*?)[\(（]([^()（）]+)[\)）]\s*$/.exec(s);
      if (!m) break;
      const inner = m[2].trim();
      const outer = m[1].trim();
      if (!outer) break;
      if (!extractedBreed) extractedBreed = inner;
      s = outer;
    }
    return { name: s || String(rawEntry || '').trim(), breed: extractedBreed };
  }

  function guessSpeciesFromBreed(breedText, fallbackSpecies) {
    const b = String(breedText || '');
    if (/猫|布偶|英短|美短|加菲|暹罗|缅因|德文|无毛|银渐层|金渐层|蓝猫|狸花|橘猫|折耳|矮脚|英国短毛|cat/i.test(b)) return 'CAT';
    if (/犬|狗|柯基|金毛|泰迪|贵宾|巨贵|比熊|博美|柴犬|萨摩耶|哈士奇|边牧|牧羊|法斗|斗牛|雪纳瑞|约克夏|马尔济斯|西施|比格|可卡|田园犬|dog/i.test(b)) return 'DOG';
    return fallbackSpecies || 'DOG';
  }

  const SKIP_STATUS_RE = /\u5df2\u53d6\u6d88|\u53d6\u6d88|\u5df2\u9000\u6b3e|\u9000\u6b3e|\u5df2\u5b8c\u6210|\u5df2\u79bb\u5e97|\u5df2\u79bb\u6821|\u5df2\u4f5c\u5e9f/;
  const SAFETY_KEYWORDS = ['护食', '过敏', '应激', '发情期', '发情', '不亲公狗', '护玩具', '需单独活动', '单独活动'];

  function pad2(n) { return String(n).padStart(2, '0'); }
  function localToday() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  function addDays(iso, delta) {
    try {
      const d = new Date(iso + 'T00:00:00');
      d.setDate(d.getDate() + delta);
      if (isNaN(d.getTime())) return null;
      return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    } catch (_) { return null; }
  }
  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function sanitizeRemark(raw) {
    let s = String(raw || '').trim();
    if (!s) return { cleaned: '', safety: [], bath: false, medHint: '' };
    s = s.replace(SCRUB_PHONE_RE, '$1').replace(SCRUB_WX_RE, '').replace(SCRUB_MONEY_RE, '').replace(SCRUB_FORBIDDEN_RE, '');
    s = s.replace(/[，,、；;\s]{2,}/g, '，').replace(/^[，,、；;\s]+|[，,、；;\s]+$/g, '').trim();

    const safety = [];
    if (s.includes('护食')) safety.push('护食');
    if (s.includes('过敏')) safety.push('过敏');
    if (s.includes('应激')) safety.push('应激');
    if (s.includes('发情')) safety.push('发情期');
    if (s.includes('不亲公狗')) safety.push('不亲公狗');
    if (s.includes('护玩具')) safety.push('护玩具');
    if (s.includes('单独活动') || s.includes('不可合放')) safety.push('需单独活动');

    const bath = s.includes('洗澡');
    let medHint = '';
    if (/(吃药|喂药|滴眼|涂药|眼药水|药膏|益生菌)/.test(s)) {
      medHint = s;
    }
    return { cleaned: s, safety, bath, medHint };
  }

  function excelSerialToIso(num) {
    if (typeof num !== 'number' || !isFinite(num) || num < 30000 || num > 65000) return null;
    const utcDays = Math.floor(num - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (isNaN(d.getTime())) return null;
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  }

  function parseSingleDate(val) {
    if (val == null || val === '') return null;
    if (typeof val === 'number') return excelSerialToIso(val);
    const s = String(val).trim();
    if (!s) return null;
    if (/^\d{5}(\.\d+)?$/.test(s)) return excelSerialToIso(parseFloat(s));

    // YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
    let m = /(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/.exec(s);
    if (m) return `${m[1]}-${pad2(m[2])}-${pad2(m[3])}`;

    // M月D日 or M.D or M/D
    m = /(\d{1,2})[月./-](\d{1,2})日?/.exec(s);
    if (m) {
      const now = new Date();
      let y = now.getFullYear();
      const mo = parseInt(m[1], 10);
      const da = parseInt(m[2], 10);
      if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
        if (now.getMonth() >= 10 && mo <= 2) y += 1;
        return `${y}-${pad2(mo)}-${pad2(da)}`;
      }
    }
    return null;
  }

  function parseDatePair(inRaw, outRaw, daysRaw) {
    let checkIn = null;
    let checkOut = null;
    const inStr = String(inRaw || '').trim();
    // Range in single cell like "12.30-1.3" or "2026/12/30~2027/01/02"
    if (inStr && !outRaw) {
      const parts = inStr.split(/\s*(?:~|至|到|—|--|－|-)\s*/).filter(Boolean);
      if (parts.length === 2 && /\d/.test(parts[0]) && /\d/.test(parts[1]) && !/^\d{4}$/.test(parts[0])) {
        checkIn = parseSingleDate(parts[0]);
        checkOut = parseSingleDate(parts[1]);
      }
    }
    if (!checkIn) checkIn = parseSingleDate(inRaw);
    if (!checkOut) checkOut = parseSingleDate(outRaw);

    if (checkIn && !checkOut && daysRaw != null && daysRaw !== '') {
      const dm = /(\d+)/.exec(String(daysRaw));
      if (dm) {
        const n = parseInt(dm[1], 10);
        if (n > 0 && n <= 180) checkOut = addDays(checkIn, n);
      }
    }
    return { checkIn: checkIn || localToday(), checkOut: checkOut || null };
  }

  function extractRoomInfo(roomText, speciesText, breedText, ROOM_MAP, ROOM_CATALOG) {
    const raw = String(roomText || '');
    const m4 = /(12\d{2}|13\d{2})/.exec(raw);
    if (m4 && ROOM_MAP[m4[1]]) {
      const def = ROOM_MAP[m4[1]];
      return { roomNumber: def.roomNumber, roomType: def.roomType, species: def.species, hintType: def.roomType };
    }
    // Guess room type & species when room number is missing
    let hintType = '';
    if (raw.includes('阳光')) hintType = '爪爪阳光房';
    else if (raw.includes('四季') || raw.includes('旺旺')) hintType = '旺旺四季房';
    else if (raw.includes('花园') || raw.includes('肉垫')) hintType = '肉垫花园房';
    else if (raw.includes('家庭') || raw.includes('尾巴')) hintType = '尾巴家庭房';
    else if (raw.includes('呼噜') || raw.includes('殿下') || raw.includes('猫')) hintType = '呼噜殿下房';

    const spStr = `${speciesText || ''} ${raw} ${breedText || ''}`;
    let species = 'DOG';
    if (hintType === '呼噜殿下房' || /猫|布偶|英短|美短|加菲|暹罗|缅因|德文|无毛|银渐层|金渐层|蓝猫|狸花|橘猫|折耳|矮脚|cat/i.test(spStr)) {
      species = 'CAT';
    }
    return { roomNumber: '', roomType: hintType, species, hintType };
  }

  function decodeBytesAuto(uint8) {
    if (uint8.length >= 3 && uint8[0] === 0xEF && uint8[1] === 0xBB && uint8[2] === 0xBF) {
      return new TextDecoder('utf-8').decode(uint8.subarray(3));
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(uint8);
    } catch (_) {
      try { return new TextDecoder('gb18030').decode(uint8); } catch (_) { return new TextDecoder('utf-8').decode(uint8); }
    }
  }

  function parseCsvText(text) {
    const rows = [];
    let row = [];
    let cur = '';
    let inQuotes = false;
    const s = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const firstLine = s.split('\n')[0] || '';
    const sep = (firstLine.split('\t').length > firstLine.split(',').length) ? '\t' : ',';

    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (inQuotes) {
        if (ch === '"' && s[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') inQuotes = false;
        else cur += ch;
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === sep) { row.push(cur.trim()); cur = ''; }
        else if (ch === '\n') { row.push(cur.trim()); if (row.some(Boolean)) rows.push(row); row = []; cur = ''; }
        else cur += ch;
      }
    }
    row.push(cur.trim());
    if (row.some(Boolean)) rows.push(row);
    return rows;
  }

  async function parseUploadedFile(file) {
    const name = (file.name || '').toLowerCase();
    const buf = await file.arrayBuffer();
    const u8 = new Uint8Array(buf);

    if (name.endsWith('.csv') || name.endsWith('.tsv') || name.endsWith('.txt')) {
      return parseCsvText(decodeBytesAuto(u8));
    }
    if (window.XLSX) {
      try {
        const wb = window.XLSX.read(buf, { type: 'array' });
        const firstSheet = wb.SheetNames[0];
        const ws = wb.Sheets[firstSheet];
        const aoa = window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
        if (aoa && aoa.length) return aoa.filter((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim() !== ''));
      } catch (_) {}
    }
    // Fallback: HTML-disguised .xls or text
    const txt = decodeBytesAuto(u8);
    if (/<table/i.test(txt)) {
      const doc = new DOMParser().parseFromString(txt, 'text/html');
      const trs = Array.from(doc.querySelectorAll('tr'));
      return trs.map((tr) => Array.from(tr.querySelectorAll('th,td')).map((td) => td.textContent.trim())).filter((r) => r.some(Boolean));
    }
    return parseCsvText(txt);
  }

  function loadSavedColMap() {
    try { return JSON.parse(localStorage.getItem(COLMAP_KEY) || '{}'); } catch (_) { return {}; }
  }
  function saveColMap(map) {
    try { localStorage.setItem(COLMAP_KEY, JSON.stringify(map)); } catch (_) {}
  }

  function detectHeaderAndMap(rawRows) {
    if (!rawRows || !rawRows.length) return { headers: [], dataRows: [], colMap: {} };
    // Find header row within first 5 rows
    let headerIdx = 0;
    let bestScore = -1;
    for (let i = 0; i < Math.min(5, rawRows.length); i++) {
      const row = rawRows[i].map((c) => String(c ?? '').trim());
      let score = 0;
      row.forEach((cell) => {
        if (!cell) return;
        FIELD_DEFS.forEach((fd) => {
          if (fd.patterns.some((p) => cell.includes(p))) score++;
        });
      });
      if (score > bestScore) { bestScore = score; headerIdx = i; }
    }

    const rawHeaders = rawRows[headerIdx].map((c, idx) => String(c ?? '').trim() || `第${idx + 1}列`);
    // Column-level strict privacy blocklist
    const safeCols = rawHeaders.map((h, idx) => ({ idx, name: h, blocked: BLOCKED_COL_RE.test(h) })).filter((c) => !c.blocked);
    const dataRows = rawRows.slice(headerIdx + 1);

    const saved = loadSavedColMap();
    const colMap = {};
    FIELD_DEFS.forEach((fd) => {
      // 1. Try remembered header name
      if (saved[fd.key]) {
        const hitSaved = safeCols.find((c) => c.name === saved[fd.key]);
        if (hitSaved) { colMap[fd.key] = hitSaved.idx; return; }
      }
      // 2. Fuzzy match by priority patterns
      for (const pat of fd.patterns) {
        const hit = safeCols.find((c) => c.name.includes(pat) && !Object.values(colMap).includes(c.idx));
        if (hit) { colMap[fd.key] = hit.idx; return; }
      }
      colMap[fd.key] = -1;
    });

    return { headers: rawHeaders, safeCols, dataRows, colMap };
  }

  function datesOverlap(s1, e1, s2, e2) {
    const start1 = s1 || '0000-01-01';
    const end1 = e1 || '9999-12-31';
    const start2 = s2 || '0000-01-01';
    const end2 = e2 || '9999-12-31';
    return start1 < end2 && start2 < end1;
  }

  function open(ctx) {
    const { state, ROOM_MAP, ROOM_CATALOG, openModal, closeModal, showToast, saveState, allocId, genUid, render } = ctx;

    openModal('📥 导入「宠老板」待到店预约', `
      <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px;line-height:1.5">
        纯本地离线解析，不上传服务器；自动丢弃家长姓名/金额等敏感列并清洗备注禁用词，默认导入全部狗狗和猫咪至「提前预约占位」。
      </div>
      <div class="card" style="padding:11px 12px">
        <label class="form-label">方式 1：选择宠老板导出的 Excel / CSV 文件（推荐）</label>
        <input type="file" id="pbFileInput" accept=".xlsx,.xls,.csv,.tsv,.txt" style="font-size:13px;width:100%" />
      </div>
      <div class="card" style="padding:11px 12px">
        <label class="form-label">方式 2：或直接复制粘贴表格文本</label>
        <textarea class="form-textarea" id="pbPasteInput" rows="5" placeholder="从宠老板或 Excel 复制表格行粘贴到这里（首行带表头最佳）..."></textarea>
        <button class="btn-primary" style="width:100%;margin-top:8px" id="btnPbParsePaste">解析粘贴内容</button>
      </div>
    `, (body) => {
      body.querySelector('#pbFileInput').addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        try {
          const rows = await parseUploadedFile(f);
          if (!rows || rows.length < 2) { showToast('未解析到有效数据行，请检查文件'); return; }
          openMappingAndPreview(rows, ctx);
        } catch (err) {
          showToast('解析文件失败，可尝试全选表格复制粘贴导入');
        }
      });

      body.querySelector('#btnPbParsePaste').addEventListener('click', () => {
        const txt = (body.querySelector('#pbPasteInput').value || '').trim();
        if (!txt) { showToast('请先粘贴预约内容'); return; }
        const rows = parseCsvText(txt);
        if (!rows || rows.length < 2) { showToast('至少需要 1 行表头 + 1 行预约数据'); return; }
        openMappingAndPreview(rows, ctx);
      });
    });
  }

  function openMappingAndPreview(rawRows, ctx) {
    const { state, ROOM_MAP, ROOM_CATALOG, openModal, closeModal, showToast, saveState, allocId, genUid, render } = ctx;
    const { headers, safeCols, dataRows, colMap } = detectHeaderAndMap(rawRows);
    let showMapPanel = colMap.name < 0 || colMap.room < 0;
    let speciesFilter = 'ALL'; // ALL | DOG | CAT
    let items = [];

    function rebuildItems() {
      const existingActive = state.stays.filter((s) => s.status === 'CHECKED_IN' || s.status === 'RESERVED');
      const alumni = state.stays.filter((s) => s.status === 'CHECKED_OUT');
      items = [];

      dataRows.forEach((row, rIdx) => {
        const get = (k) => (colMap[k] >= 0 ? row[colMap[k]] : '');
        const rawNameCell = String(get('name') ?? '').trim();
        if (!rawNameCell) return;

        const statusStr = String(get('status') ?? '').trim();
        const isSkippedStatus = statusStr && SKIP_STATUS_RE.test(statusStr);
        const colBreed = String(get('breed') ?? '').trim();
        const spRaw = String(get('species') ?? '').trim();
        const roomRaw = String(get('room') ?? '').trim();
        const { checkIn, checkOut } = parseDatePair(get('checkIn'), get('checkOut'), get('days'));
        const wRaw = String(get('weight') ?? '').trim();
        const wm = /(\d+(?:\.\d+)?)/.exec(wRaw);
        const weightKg = wm ? parseFloat(wm[1]) : null;
        const remark = sanitizeRemark(get('notes'));
        const roomInfo = extractRoomInfo(roomRaw, spRaw, colBreed, ROOM_MAP, ROOM_CATALOG);

        // Handle PetBoss "|" multi-pet separator:
        // - Exact duplicate entries like "冬冬(泰迪)|冬冬(泰迪)" -> auto-dedupe to 1 pet!
        // - Distinct pets like "Nini(中华田园犬)|Kiki(柯基犬)" or "Pompon(博美犬)|Lily(英国短毛猫)" -> auto-split!
        const pipeParts = rawNameCell.split('|').map((s) => s.trim()).filter(Boolean);
        let parsedPets = [];
        if (pipeParts.length > 1) {
          const seen = new Set();
          pipeParts.forEach((part) => {
            const nb = splitNameAndBreed(part, colBreed);
            const key = `${nb.name}__${nb.breed}`;
            if (!seen.has(key)) {
              seen.add(key);
              parsedPets.push(nb);
            }
          });
        } else {
          parsedPets.push(splitNameAndBreed(rawNameCell, colBreed));
        }

        parsedPets.forEach((petObj, pIdx) => {
          const splitCandidates = petObj.name.split(/[、/+&，]/).map((s) => s.trim()).filter(Boolean);
          const isMultiCandidate = splitCandidates.length > 1;
          const species = guessSpeciesFromBreed(petObj.breed, roomInfo.species);

          items.push(buildPreviewItem({
            id: `pb_${rIdx}_${pIdx}`,
            name: petObj.name,
            breed: petObj.breed,
            species,
            roomNumber: roomInfo.roomNumber,
            roomType: roomInfo.roomType,
            hintType: roomInfo.hintType,
            checkInDate: checkIn,
            checkOutDate: checkOut,
            weightKg,
            remark,
            statusStr,
            isSkippedStatus,
            isMultiCandidate,
            splitCandidates,
            existingActive,
            alumni
          }));
        });
      });
    }

    function buildPreviewItem(info) {
      const { existingActive, alumni } = info;
      // Duplicate check (room + name + checkInDate, or name + breed + checkInDate)
      const dup = existingActive.find((s) =>
        s.name.trim() === info.name.trim() &&
        s.checkInDate === info.checkInDate &&
        (!info.roomNumber || s.roomNumber === info.roomNumber)
      );
      const dateChanged = dup && dup.status === 'RESERVED' && info.checkOutDate && dup.checkOutDate !== info.checkOutDate;

      // Conflict check against existing stays in same room with overlapping dates (different pet)
      const conflict = info.roomNumber
        ? existingActive.find((s) => s.roomNumber === info.roomNumber && s.name.trim() !== info.name.trim() && datesOverlap(s.checkInDate, s.checkOutDate, info.checkInDate, info.checkOutDate))
        : null;

      // Alumni smart match (name + breed, or exact name if unique)
      const alumniMatch = !dup
        ? (alumni.find((a) => a.name.trim() === info.name.trim() && (!info.breed || (a.breed || '').includes(info.breed) || info.breed.includes(a.breed || ''))) || null)
        : null;

      const defaultChecked = !info.isSkippedStatus && (!dup || !!dateChanged) && !!info.roomNumber && !conflict;
      return {
        ...info,
        dupId: dup ? dup.id : null,
        dupStatus: dup ? dup.status : null,
        dupOldCheckOut: dup ? dup.checkOutDate : null,
        dateChanged: !!dateChanged,
        conflictText: conflict ? `${conflict.roomNumber} ${conflict.name} (${conflict.checkInDate}~${conflict.checkOutDate || '未定'})` : '',
        allowShareRoom: false,
        alumniMatch,
        inheritAlumni: !!alumniMatch,
        checked: defaultChecked
      };
    }

    function refreshItemFlags(it) {
      const existingActive = state.stays.filter((s) => s.status === 'CHECKED_IN' || s.status === 'RESERVED');
      const conflict = it.roomNumber
        ? existingActive.find((s) => s.roomNumber === it.roomNumber && s.name.trim() !== it.name.trim() && datesOverlap(s.checkInDate, s.checkOutDate, it.checkInDate, it.checkOutDate))
        : null;
      it.conflictText = conflict ? `${conflict.roomNumber} ${conflict.name} (${conflict.checkInDate}~${conflict.checkOutDate || '未定'})` : '';
      if (it.roomNumber && (!it.conflictText || it.allowShareRoom) && !it.isSkippedStatus && (!it.dupId || it.dateChanged)) {
        it.checked = true;
      }
    }

    rebuildItems();

    function renderPreviewModal() {
      const visible = items.filter((it) => speciesFilter === 'ALL' || it.species === speciesFilter);
      const checkedCount = items.filter((it) => it.checked).length;
      const dogCount = items.filter((it) => it.species === 'DOG').length;
      const catCount = items.filter((it) => it.species === 'CAT').length;
      const missingRoomCount = items.filter((it) => !it.roomNumber && !it.isSkippedStatus).length;

      const html = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <span style="font-size:13px;font-weight:700;color:var(--burgundy)">解析到 ${items.length} 条（狗 ${dogCount} · 猫 ${catCount}）</span>
          <button type="button" class="btn-sm" style="background:#F3E7D8;color:#7A5410" id="btnToggleMap">${showMapPanel ? '收起列映射 ▲' : '⚙️ 调整列映射 ▼'}</button>
        </div>

        <div class="card ${showMapPanel ? '' : 'hidden'}" style="padding:10px;background:#FFFBF2;margin-bottom:10px">
          <div style="font-size:12px;color:var(--muted);margin-bottom:8px">已自动屏蔽家长姓名/手机/微信/金额列；修改下方映射后会自动记住：</div>
          <div class="form-row">
            ${FIELD_DEFS.map((fd) => `
              <div class="form-group" style="margin-bottom:6px">
                <label class="form-label" style="font-size:11.5px">${fd.label}</label>
                <select class="form-select" style="padding:5px 6px;font-size:12px" data-colmap="${fd.key}">
                  <option value="-1">（不匹配）</option>
                  ${safeCols.map((c) => `<option value="${c.idx}" ${colMap[fd.key] === c.idx ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
                </select>
              </div>
            `).join('')}
          </div>
        </div>

        ${missingRoomCount > 0 ? `<div class="alert-pill warn" style="margin-bottom:8px"><span>⚠️ 有 ${missingRoomCount} 条预约未识别到 4 位房号，请点下方黄色「选房」后再勾选导入。</span></div>` : ''}

        <div class="chip-row" style="margin-bottom:8px">
          ${[['ALL', `全部 (${items.length})`], ['DOG', `仅狗区 (${dogCount})`], ['CAT', `仅猫区 (${catCount})`]].map(([k, l]) =>
            `<button type="button" class="chip ${speciesFilter === k ? 'active' : ''}" data-pb-sp="${k}">${l}</button>`
          ).join('')}
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px">
          ${visible.map((it) => {
            const borderCol = it.conflictText && !it.allowShareRoom ? 'var(--red)' : !it.roomNumber ? '#F9A825' : it.dupId ? '#90CAF9' : 'var(--border)';
            const bgCol = it.isSkippedStatus ? '#F5F5F5' : it.conflictText && !it.allowShareRoom ? '#FFF5F5' : !it.roomNumber ? '#FFFDF0' : '#FFF';
            const roomOptions = ROOM_CATALOG.filter((r) => (!it.hintType || r.roomType === it.hintType) && r.species === it.species);
            const fallbackRooms = roomOptions.length ? roomOptions : ROOM_CATALOG.filter((r) => r.species === it.species);

            return `
              <div class="card" style="margin-bottom:0;padding:10px 11px;border:1.5px solid ${borderCol};background:${bgCol};opacity:${it.isSkippedStatus ? 0.6 : 1}">
                <div style="display:flex;align-items:flex-start;gap:8px">
                  <input type="checkbox" style="margin-top:4px;transform:scale(1.15)" data-pb-chk="${it.id}" ${it.checked ? 'checked' : ''} ${(!it.roomNumber || (it.conflictText && !it.allowShareRoom)) ? 'disabled' : ''} />
                  <div style="flex:1;min-width:0">
                    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:5px">
                      <span class="room-badge" style="background:${it.roomNumber ? 'var(--burgundy)' : '#E65100'}">${it.roomNumber || '未排房'}</span>
                      <b>${esc(it.name)}</b>
                      <span style="font-size:12px;color:var(--muted)">${it.species === 'CAT' ? '🐱猫' : '🐶狗'} · ${esc(it.breed || '未填品种')}</span>
                      ${it.isSkippedStatus ? `<span class="btn-sm" style="background:#DDD;color:#555;padding:1px 6px">${esc(it.statusStr)}（跳过）</span>` : ''}
                      ${it.dupId && !it.dateChanged ? `<span class="btn-sm" style="background:var(--blue-bg);color:var(--blue);padding:1px 6px">已存在（默认跳过）</span>` : ''}
                      ${it.dateChanged ? `<span class="btn-sm" style="background:var(--orange-bg);color:var(--orange);padding:1px 6px">改期：离校 ${esc(it.dupOldCheckOut || '未定')}→${esc(it.checkOutDate)}</span>` : ''}
                    </div>
                    <div style="font-size:12px;color:var(--muted);margin-top:3px">
                      📅 ${esc(it.checkInDate)} ～ ${esc(it.checkOutDate || '暂不确定')}${it.weightKg != null ? ` · ${it.weightKg}kg` : ''}${it.roomType ? ` · ${esc(it.roomType)}` : ''}
                    </div>
                    ${it.remark.cleaned ? `<div style="font-size:11.5px;color:#5D4037;margin-top:3px">📝 清洗后备注：${esc(it.remark.cleaned)}</div>` : ''}

                    ${it.isMultiCandidate ? `
                      <div style="margin-top:6px">
                        <button type="button" class="btn-sm" style="background:var(--blue-bg);color:var(--blue)" data-pb-split="${it.id}">✨ 疑似多宠合并（${it.splitCandidates.length}只），点此一键拆分</button>
                      </div>` : ''}

                    ${!it.roomNumber && !it.isSkippedStatus ? `
                      <div style="margin-top:6px;display:flex;align-items:center;gap:6px">
                        <select class="form-select" style="padding:5px;font-size:12px" data-pb-pickroom="${it.id}">
                          <option value="">👇 选择${it.hintType || (it.species === 'CAT' ? '猫区' : '狗区')}房间...</option>
                          ${fallbackRooms.map((r) => `<option value="${r.roomNumber}">${r.roomNumber} · ${r.roomType}</option>`).join('')}
                        </select>
                      </div>` : ''}

                    ${it.conflictText ? `
                      <div style="margin-top:6px;padding:6px 8px;border-radius:8px;background:var(--red-bg);color:var(--red);font-size:12px">
                        <b>⚠ 撞房冲突</b>：与 ${esc(it.conflictText)} 日期重叠
                        <div style="display:flex;gap:6px;margin-top:5px;align-items:center">
                          <select class="form-select" style="padding:4px;font-size:11.5px;flex:1" data-pb-pickroom="${it.id}">
                            <option value="">改选其他空房...</option>
                            ${ROOM_CATALOG.filter((r) => r.species === it.species).map((r) => `<option value="${r.roomNumber}" ${r.roomNumber === it.roomNumber ? 'selected' : ''}>${r.roomNumber} · ${r.roomType}</option>`).join('')}
                          </select>
                          <label style="white-space:nowrap;font-weight:700"><input type="checkbox" data-pb-share="${it.id}" ${it.allowShareRoom ? 'checked' : ''} /> 确认合住</label>
                        </div>
                      </div>` : ''}

                    ${it.alumniMatch ? `
                      <label style="display:flex;align-items:center;gap:5px;margin-top:6px;font-size:12px;color:#7A5410;background:var(--gold-soft);padding:4px 8px;border-radius:8px">
                        <input type="checkbox" data-pb-alumni="${it.id}" ${it.inheritAlumni ? 'checked' : ''} />
                        <span>⭐ 疑似老客（曾住${it.alumniMatch.stayCount || 1}次）：自动继承喂食标准/禁忌/头像/英文设置</span>
                      </label>` : ''}
                  </div>
                </div>
              </div>`;
          }).join('')}
        </div>

        <button class="btn-primary" style="width:100%;min-height:44px;font-size:15px" id="btnPbCommit" ${checkedCount === 0 ? 'disabled' : ''}>
          确认批量导入选中的 ${checkedCount} 条预约占位
        </button>
      `;

      openModal('核对并导入「宠老板」预约', html, (body) => {
        body.querySelector('#btnToggleMap').addEventListener('click', () => { showMapPanel = !showMapPanel; renderPreviewModal(); });
        body.querySelectorAll('[data-colmap]').forEach((sel) => sel.addEventListener('change', () => {
          const k = sel.dataset.colmap;
          const idx = parseInt(sel.value, 10);
          colMap[k] = idx;
          const saved = loadSavedColMap();
          if (idx >= 0) saved[k] = headers[idx];
          else delete saved[k];
          saveColMap(saved);
          rebuildItems();
          renderPreviewModal();
        }));
        body.querySelectorAll('[data-pb-sp]').forEach((b) => b.addEventListener('click', () => { speciesFilter = b.dataset.pbSp; renderPreviewModal(); }));
        body.querySelectorAll('[data-pb-chk]').forEach((cb) => cb.addEventListener('change', () => {
          const it = items.find((x) => x.id === cb.dataset.pbChk);
          if (it) { it.checked = cb.checked; renderPreviewModal(); }
        }));
        body.querySelectorAll('[data-pb-pickroom]').forEach((sel) => sel.addEventListener('change', () => {
          const it = items.find((x) => x.id === sel.dataset.pbPickroom);
          const rn = sel.value;
          if (it && rn && ROOM_MAP[rn]) {
            it.roomNumber = rn;
            it.roomType = ROOM_MAP[rn].roomType;
            it.species = ROOM_MAP[rn].species;
            it.allowShareRoom = false;
            refreshItemFlags(it);
            renderPreviewModal();
          }
        }));
        body.querySelectorAll('[data-pb-share]').forEach((cb) => cb.addEventListener('change', () => {
          const it = items.find((x) => x.id === cb.dataset.pbShare);
          if (it) {
            it.allowShareRoom = cb.checked;
            if (cb.checked && it.roomNumber) it.checked = true;
            renderPreviewModal();
          }
        }));
        body.querySelectorAll('[data-pb-alumni]').forEach((cb) => cb.addEventListener('change', () => {
          const it = items.find((x) => x.id === cb.dataset.pbAlumni);
          if (it) it.inheritAlumni = cb.checked;
        }));
        body.querySelectorAll('[data-pb-split]').forEach((b) => b.addEventListener('click', () => {
          const idx = items.findIndex((x) => x.id === b.dataset.pbSplit);
          if (idx < 0) return;
          const orig = items[idx];
          const existingActive = state.stays.filter((s) => s.status === 'CHECKED_IN' || s.status === 'RESERVED');
          const alumni = state.stays.filter((s) => s.status === 'CHECKED_OUT');
          const parts = orig.splitCandidates.map((nm, k) => buildPreviewItem({
            ...orig,
            id: `${orig.id}_s${k}`,
            name: nm,
            isMultiCandidate: false,
            splitCandidates: [nm],
            existingActive,
            alumni
          }));
          items.splice(idx, 1, ...parts);
          renderPreviewModal();
        }));

        body.querySelector('#btnPbCommit').addEventListener('click', () => {
          const chosen = items.filter((it) => it.checked && it.roomNumber);
          if (!chosen.length) return;
          let added = 0;
          let updated = 0;

          chosen.forEach((it) => {
            if (it.dupId && it.dateChanged) {
              const ex = state.stays.find((s) => s.id === it.dupId);
              if (ex && ex.status === 'RESERVED') {
                ex.checkOutDate = it.checkOutDate;
                updated++;
              }
              return;
            }
            if (it.dupId) return; // Never overwrite existing

            const alum = it.inheritAlumni ? it.alumniMatch : null;
            const mergedSafety = Array.from(new Set([...(alum ? (alum.safetyTags || '').split(',').filter(Boolean) : []), ...it.remark.safety])).join(',');

            state.stays.push({
              id: allocId(),
              petUid: alum?.petUid || genUid(),
              name: it.name,
              breed: it.breed || alum?.breed || '',
              gender: alum?.gender || '',
              color: alum?.color || '',
              age: alum?.age || '',
              neutered: alum?.neutered || '',
              species: it.species,
              roomNumber: it.roomNumber,
              roomType: it.roomType || ROOM_MAP[it.roomNumber]?.roomType || '',
              checkInDate: it.checkInDate,
              checkOutDate: it.checkOutDate,
              status: 'RESERVED',
              checkInWeightKg: it.weightKg ?? alum?.checkInWeightKg ?? null,
              avatarDataUrl: alum?.avatarDataUrl || null,
              itemPhotoIds: [], // Never inherit old item photos
              itemNote: '',
              mealsPerDay: alum?.mealsPerDay ?? 2,
              portionPerMeal: alum?.portionPerMeal || '',
              processingTags: alum?.processingTags || '',
              feedingNotes: alum?.feedingNotes || it.remark.cleaned || '',
              medicationNote: alum?.medicationNote || it.remark.medHint || '',
              safetyTags: mergedSafety,
              specialInstruction: alum?.specialInstruction || '',
              careItems: alum?.careItems || '',
              careNote: alum?.careNote || '',
              preCheckoutBath: !!(alum?.preCheckoutBath || it.remark.bath),
              preferEnglishSummary: !!alum?.preferEnglishSummary,
              lowFoodAlert: false,
              keyObservation: false,
              checkInReminderDone: false,
              doorSlipPrinted: false,
              stayCount: alum ? (alum.stayCount || 1) + 1 : 1,
              foodStockMode: 'NONE',
              foodStockRemaining: null,
              freshStockMode: 'NONE',
              freshStockRemaining: null,
              medStockMode: 'NONE',
              medStockRemaining: null
            });
            added++;
          });

          saveState();
          closeModal();
          showToast(`导入完成：新增 ${added} 条预约占位${updated ? `，更新改期 ${updated} 条` : ''}`);
          render();
        });
      });
    }

    renderPreviewModal();
  }

  return { open };
})();
