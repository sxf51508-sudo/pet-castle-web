// PetCastle Room Door Slip Exporter (A4 Landscape 2x2 - 4 slips per page) v1.6
// Exact replica of store template "入房单小纸条.pdf" with:
// - Real crest logo + "宠物城堡 Pet Castle"
// - Fixed cell heights + dynamic font-size shrink + overflow clamp (never breaks 2x2 grid)
// - Multi-pet roommate badge ("合住 1/2", "合住 2/2")
// - Optional blank spare handwritten templates for remaining slots (< 4)
// - Native A4 Landscape Print/PDF + HD 2480x1754 PNG export
window.PetCastleDoorSlip = (function () {
  'use strict';

  const PAGE_W = 2480; // 297mm @ 212dpi (exact A4 landscape ratio 297:210)
  const PAGE_H = 1754; // 210mm
  const MARGIN_X = 96;
  const MARGIN_Y = 86;
  const GAP_X = 120;
  const GAP_Y = 104;
  const SLIP_W = Math.floor((PAGE_W - MARGIN_X * 2 - GAP_X) / 2); // 1084
  const SLIP_H = Math.floor((PAGE_H - MARGIN_Y * 2 - GAP_Y) / 2); // 739

  const FORBIDDEN_RE = new RegExp(
    '\u81ea\u5e26\u7cae|\u661f\u7ea7|\u8bc4\u5206|\u5bb6\u957f\u8054\u7cfb\u65b9\u5f0f|\u8054\u7cfb\u65b9\u5f0f|\u624b\u673a\u53f7|\u5fae\u4fe1\u53f7',
    'gi'
  );
  function cleanText(s) {
    return String(s || '').replace(FORBIDDEN_RE, '').replace(/\s+/g, ' ').trim();
  }

  let cachedLogo = null;
  function loadLogo() {
    if (cachedLogo) return Promise.resolve(cachedLogo);
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { cachedLogo = img; resolve(img); };
      img.onerror = () => resolve(null);
      img.src = './pet_castle_logo.png';
    });
  }

  function buildFeedingText(pet) {
    const parts = [];
    const meals = Number(pet.mealsPerDay ?? 2);
    if (meals === 0) parts.push('自助采食');
    else parts.push(`每日${meals}顿`);
    if (pet.portionPerMeal) parts.push(`每顿${pet.portionPerMeal}`);
    if (pet.processingTags) parts.push(String(pet.processingTags).split(',').filter(Boolean).join('/'));
    if (pet.freshStockMode && pet.freshStockMode !== 'NONE') {
      parts.push(`鲜食${pet.freshPerServing || 1}${pet.freshUnitLabel || '袋'}/份`);
    }
    if (pet.feedingNotes) parts.push(pet.feedingNotes);
    return cleanText(parts.join('；'));
  }

  function buildCareText(pet) {
    const parts = [];
    if (pet.careItems) parts.push(String(pet.careItems).split(',').filter(Boolean).join('、'));
    if (pet.careNote) parts.push(pet.careNote);
    if (pet.medicationNote) parts.push(`喂药：${pet.medicationNote}`);
    if (pet.preCheckoutBath) parts.push('离校前约洗澡');
    return cleanText(parts.join('；'));
  }

  function buildNoticeText(pet) {
    const parts = [];
    if (pet.safetyTags) {
      const tags = String(pet.safetyTags).split(',').filter(Boolean);
      if (tags.length) parts.push(`【${tags.join(' / ')}】`);
    }
    if (pet.specialInstruction) parts.push(pet.specialInstruction);
    return cleanText(parts.join(' '));
  }

  function formatDates(pet) {
    const ci = pet.checkInDate || '';
    const co = pet.checkOutDate || '暂不确定';
    return ci ? `${ci} ~ ${co}` : '';
  }

  function wrapLines(ctx, text, maxWidth) {
    const lines = [];
    let cur = '';
    for (const ch of String(text || '')) {
      if (ch === '\n') { lines.push(cur); cur = ''; continue; }
      const test = cur + ch;
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = ch;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function drawMultilineFit(ctx, prefix, body, x, y, w, h) {
    const full = body ? `${prefix}${body}` : prefix;
    const sizes = [27, 23, 20, 18];
    const padX = 16;
    const padY = 12;
    const availW = w - padX * 2;
    const availH = h - padY * 2;

    let chosenSize = sizes[sizes.length - 1];
    let chosenLines = [];

    for (const sz of sizes) {
      ctx.font = `400 ${sz}px "SimSun", "Songti SC", "Noto Serif SC", "PingFang SC", serif`;
      const lh = Math.round(sz * 1.32);
      const lines = wrapLines(ctx, full, availW);
      const maxLines = Math.max(1, Math.floor(availH / lh));
      if (lines.length <= maxLines) {
        chosenSize = sz;
        chosenLines = lines;
        break;
      }
      chosenSize = sz;
      chosenLines = lines.slice(0, maxLines);
      if (sz === sizes[sizes.length - 1] && lines.length > maxLines) {
        const suffix = '…(详见系统)';
        let last = chosenLines[maxLines - 1] || '';
        while (last.length > 2 && ctx.measureText(last + suffix).width > availW) {
          last = last.slice(0, -1);
        }
        chosenLines[maxLines - 1] = last + suffix;
      }
    }

    ctx.font = `400 ${chosenSize}px "SimSun", "Songti SC", "Noto Serif SC", "PingFang SC", serif`;
    ctx.fillStyle = '#111111';
    ctx.textBaseline = 'top';
    const lh = Math.round(chosenSize * 1.32);
    const totalH = chosenLines.length * lh;
    const startY = chosenLines.length === 1 ? (y + (h - chosenSize) / 2) : (y + Math.max(padY, (h - totalH) / 2));
    chosenLines.forEach((line, idx) => {
      ctx.fillText(line, x + padX, startY + idx * lh);
    });
  }

  function drawSingleLine(ctx, label, val, x, y, w, h) {
    const padX = 16;
    const availW = w - padX * 2;
    let sz = 27;
    const text = val ? `${label}${val}` : label;
    while (sz > 18) {
      ctx.font = `400 ${sz}px "SimSun", "Songti SC", "Noto Serif SC", "PingFang SC", serif`;
      if (ctx.measureText(text).width <= availW) break;
      sz -= 2;
    }
    ctx.font = `400 ${sz}px "SimSun", "Songti SC", "Noto Serif SC", "PingFang SC", serif`;
    ctx.fillStyle = '#111111';
    ctx.textBaseline = 'middle';
    let out = text;
    if (ctx.measureText(out).width > availW) {
      while (out.length > 2 && ctx.measureText(out + '…').width > availW) out = out.slice(0, -1);
      out += '…';
    }
    ctx.fillText(out, x + padX, y + h / 2);
  }

  function drawNeuteredCell(ctx, neutered, x, y, w, h) {
    ctx.font = '400 27px "SimSun", "Songti SC", "Noto Serif SC", "PingFang SC", serif';
    ctx.fillStyle = '#111111';
    ctx.textBaseline = 'middle';
    const midY = y + h / 2;
    const yesBox = neutered === 'YES' ? '☑' : '□';
    const noBox = neutered === 'NO' ? '☑' : '□';
    ctx.fillText(`绝育：是 ${yesBox}    否 ${noBox}`, x + 16, midY);
  }

  function drawSlip(ctx, slot, x, y, w, h, logoImg) {
    // Row heights proportional to exact store PDF template
    const rHeader = 88;
    const rSmall = 66; // rows 1..4 (4 rows = 264)
    const rDate = 68;  // row 5
    const rLarge = Math.floor((h - rHeader - rSmall * 4 - rDate) / 3); // rows 6..8 (~106 each)
    const rowY = [
      y,
      y + rHeader,
      y + rHeader + rSmall,
      y + rHeader + rSmall * 2,
      y + rHeader + rSmall * 3,
      y + rHeader + rSmall * 4,
      y + rHeader + rSmall * 4 + rDate,
      y + rHeader + rSmall * 4 + rDate + rLarge,
      y + rHeader + rSmall * 4 + rDate + rLarge * 2,
      y + h
    ];
    const colMid = x + Math.round(w * 0.48);

    // White background & crisp black outer border
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(x, y, w, h);

    // Horizontal lines
    ctx.lineWidth = 1.6;
    for (let i = 1; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(x, rowY[i]);
      ctx.lineTo(x + w, rowY[i]);
      ctx.stroke();
    }
    // Vertical divider for rows 1..4
    ctx.beginPath();
    ctx.moveTo(colMid, rowY[1]);
    ctx.lineTo(colMid, rowY[5]);
    ctx.stroke();

    // Header: Logo + "宠物城堡 Pet Castle"
    const titleText = '宠物城堡 Pet Castle';
    ctx.font = '600 32px "SimSun", "Songti SC", "Noto Serif SC", "PingFang SC", serif';
    const tw = ctx.measureText(titleText).width;
    const logoH = 66;
    const logoW = logoImg ? Math.round(logoH * (logoImg.width / logoImg.height)) : 0;
    const gap = logoImg ? 12 : 0;
    const totalTitleW = logoW + gap + tw;
    const titleStartX = x + (w - totalTitleW) / 2;
    if (logoImg) {
      ctx.drawImage(logoImg, titleStartX, y + (rHeader - logoH) / 2, logoW, logoH);
    }
    ctx.fillStyle = '#111111';
    ctx.textBaseline = 'middle';
    ctx.fillText(titleText, titleStartX + logoW + gap, y + rHeader / 2);

    // Multi-pet roommate badge in top-right corner
    if (slot && slot.roommateBadge) {
      const badge = slot.roommateBadge;
      ctx.font = '700 22px "PingFang SC", "Microsoft YaHei", sans-serif';
      const bw = ctx.measureText(badge).width + 20;
      const bh = 34;
      const bx = x + w - bw - 14;
      const by = y + (rHeader - bh) / 2;
      ctx.fillStyle = '#7A1C1C';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge, bx + 10, by + bh / 2);
    }

    const pet = slot && slot.pet ? slot.pet : null;
    const leftW = colMid - x;
    const rightW = (x + w) - colMid;

    // Row 1: 名字 / 性别
    drawSingleLine(ctx, '名字：', pet ? cleanText(pet.name) : '', x, rowY[1], leftW, rSmall);
    drawSingleLine(ctx, '性别：', pet ? cleanText(pet.gender) : '', colMid, rowY[1], rightW, rSmall);

    // Row 2: 品种 / 颜色
    drawSingleLine(ctx, '品种：', pet ? cleanText(pet.breed) : '', x, rowY[2], leftW, rSmall);
    drawSingleLine(ctx, '颜色：', pet ? cleanText(pet.color) : '', colMid, rowY[2], rightW, rSmall);

    // Row 3: 体重 / 年龄
    const wTxt = pet && pet.checkInWeightKg != null && pet.checkInWeightKg !== '' ? `${pet.checkInWeightKg} kg` : '';
    drawSingleLine(ctx, '体重：', wTxt, x, rowY[3], leftW, rSmall);
    drawSingleLine(ctx, '年龄：', pet ? cleanText(pet.age) : '', colMid, rowY[3], rightW, rSmall);

    // Row 4: 绝育 / 房型
    drawNeuteredCell(ctx, pet ? (pet.neutered || '') : '', x, rowY[4], leftW, rSmall);
    const roomTxt = pet ? `${pet.roomNumber || ''} ${pet.roomType || ''}`.trim() : '';
    drawSingleLine(ctx, '房型：', roomTxt, colMid, rowY[4], rightW, rSmall);

    // Row 5: 训练/住宿日期
    drawSingleLine(ctx, '训练/住宿日期：', pet ? formatDates(pet) : '', x, rowY[5], w, rDate);

    // Rows 6..8: 1.喂法 / 2.护理 / 3.注意
    drawMultilineFit(ctx, '1.喂法：', pet ? buildFeedingText(pet) : '', x, rowY[6], w, rowY[7] - rowY[6]);
    drawMultilineFit(ctx, '2.护理：', pet ? buildCareText(pet) : '', x, rowY[7], w, rowY[8] - rowY[7]);
    drawMultilineFit(ctx, '3.注意：', pet ? buildNoticeText(pet) : '', x, rowY[8], w, rowY[9] - rowY[8]);
  }

  async function renderPageCanvas(fourSlots) {
    const logoImg = await loadLogo();
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    const coords = [
      [MARGIN_X, MARGIN_Y],
      [MARGIN_X + SLIP_W + GAP_X, MARGIN_Y],
      [MARGIN_X, MARGIN_Y + SLIP_H + GAP_Y],
      [MARGIN_X + SLIP_W + GAP_X, MARGIN_Y + SLIP_H + GAP_Y]
    ];

    fourSlots.forEach((slot, idx) => {
      if (!slot) return; // null = leave completely blank pure white space
      drawSlip(ctx, slot, coords[idx][0], coords[idx][1], SLIP_W, SLIP_H, logoImg);
    });

    return canvas;
  }

  function buildSlots(pets, fillBlankSpare) {
    // Sort by roomNumber so multi-pet roommates are adjacent
    const sorted = [...pets].sort((a, b) => String(a.roomNumber || '').localeCompare(String(b.roomNumber || '')) || (a.id - b.id));
    const roomTotals = {};
    sorted.forEach((p) => {
      const rn = p.roomNumber || '';
      if (rn) roomTotals[rn] = (roomTotals[rn] || 0) + 1;
    });
    const roomIdx = {};
    const slots = sorted.map((p) => {
      const rn = p.roomNumber || '';
      let badge = '';
      if (rn && roomTotals[rn] > 1) {
        roomIdx[rn] = (roomIdx[rn] || 0) + 1;
        badge = `合住 ${roomIdx[rn]}/${roomTotals[rn]}`;
      }
      return { pet: p, roommateBadge: badge };
    });

    // Pad to multiple of 4
    const rem = slots.length % 4;
    if (rem !== 0) {
      const need = 4 - rem;
      for (let i = 0; i < need; i++) {
        slots.push(fillBlankSpare ? { pet: null, roommateBadge: '' } : null);
      }
    }
    return slots;
  }

  async function renderAllPages(pets, fillBlankSpare) {
    const slots = buildSlots(pets, fillBlankSpare);
    const pages = [];
    for (let i = 0; i < slots.length; i += 4) {
      const c = await renderPageCanvas(slots.slice(i, i + 4));
      pages.push(c);
    }
    return pages;
  }

  function openPrintPdf(pages, title) {
    const imgsHtml = pages.map((c) => `<div class="page"><img src="${c.toDataURL('image/png')}" /></div>`).join('');
    const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<title>${title || '宠物城堡_入房单小纸条'}</title>
<style>
  @page { size: A4 landscape; margin: 0; }
  html, body { margin: 0; padding: 0; background: #fff; }
  .page { width: 297mm; height: 210mm; page-break-after: always; break-after: page; overflow: hidden; display: flex; align-items: center; justify-content: center; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .page img { width: 100%; height: 100%; object-fit: contain; display: block; }
  @media screen {
    body { background: #333; padding: 12px; display: flex; flex-direction: column; align-items: center; gap: 16px; }
    .page { width: 100%; max-width: 960px; height: auto; aspect-ratio: 297 / 210; box-shadow: 0 6px 24px rgba(0,0,0,0.45); background: #fff; }
  }
</style>
</head>
<body>${imgsHtml}
<script>window.onload = function () { setTimeout(function () { window.print(); }, 350); };</script>
</body>
</html>`;
    const w = window.open('', '_blank');
    if (w) {
      w.document.open();
      w.document.write(html);
      w.document.close();
      return true;
    }
    // Fallback iframe print if popup blocked (common on iOS Home Screen PWA)
    let iframe = document.getElementById('petCastlePrintFrame');
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.id = 'petCastlePrintFrame';
      iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
      document.body.appendChild(iframe);
    }
    iframe.contentDocument.open();
    iframe.contentDocument.write(html);
    iframe.contentDocument.close();
    return true;
  }

  function openModalUI(ctx) {
    const { state, localDateStr, esc, openModal, closeModal, showToast, saveState, render, openEditPet, presetPetIds, presetFilter } = ctx;
    const today = localDateStr();
    const checkedIn = state.stays.filter((s) => s.status === 'CHECKED_IN')
      .sort((a, b) => String(a.roomNumber || '').localeCompare(String(b.roomNumber || '')));
    const reserved = state.stays.filter((s) => s.status === 'RESERVED')
      .sort((a, b) => String(a.roomNumber || '').localeCompare(String(b.roomNumber || '')));
    const unprintedNew = checkedIn.filter((p) => p.checkInDate === today && !p.doorSlipPrinted);

    let filter = presetFilter || (unprintedNew.length ? 'UNPRINTED_NEW' : 'CHECKED_IN');
    let showPreview = true;
    const selectedIds = new Set();

    const getMissingBadges = (p) => {
      const critical = [];
      const basic = [];
      if (!p.portionPerMeal && !p.feedingNotes) critical.push('必填：缺喂法');
      if (!p.checkOutDate) basic.push('离校日未定');
      if (!p.gender) basic.push('性别');
      if (!p.neutered) basic.push('绝育');
      if (!p.color) basic.push('颜色');
      if (!p.age) basic.push('年龄');
      if (p.checkInWeightKg == null || p.checkInWeightKg === '') basic.push('体重');
      return { critical, basic };
    };
    const isMissingFeeding = (p) => !String(p.portionPerMeal || '').trim() && !String(p.feedingNotes || '').trim();

    const getListForFilter = (f) => {
      if (f === 'UNPRINTED_NEW') return unprintedNew;
      if (f === 'TODAY_IN') return checkedIn.filter((p) => p.checkInDate === today);
      if (f === 'RESERVED') return reserved;
      return checkedIn;
    };

    if (Array.isArray(presetPetIds) && presetPetIds.length) {
      presetPetIds.forEach((id) => selectedIds.add(id));
      if (!presetFilter) filter = 'CHECKED_IN';
    } else {
      getListForFilter(filter).forEach((p) => selectedIds.add(p.id));
    }

    const renderBody = (body) => {
      const list = getListForFilter(filter);
      const selCount = selectedIds.size;
      const pageCount = selCount > 0 ? Math.ceil(selCount / 4) : 0;

      body.innerHTML = `
        <div style="font-size:12.5px;color:var(--muted);margin-bottom:8px">
          标准 <b>A4 横向 2×2（4 拼 1）</b>《宠物城堡》入房单小纸条；同房合住自动标「合住 1/2」，文字超长自动缩字防撑爆。
        </div>

        <div class="chip-scroll" style="margin-bottom:8px">
          <button type="button" class="chip ${filter === 'UNPRINTED_NEW' ? 'active' : ''}" data-ds-f="UNPRINTED_NEW">今日待打印 (${unprintedNew.length})</button>
          <button type="button" class="chip ${filter === 'TODAY_IN' ? 'active' : ''}" data-ds-f="TODAY_IN">今日入住 (${checkedIn.filter((p) => p.checkInDate === today).length})</button>
          <button type="button" class="chip ${filter === 'CHECKED_IN' ? 'active' : ''}" data-ds-f="CHECKED_IN">全部在店 (${checkedIn.length})</button>
          <button type="button" class="chip ${filter === 'RESERVED' ? 'active' : ''}" data-ds-f="RESERVED">提前预约 (${reserved.length})</button>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px">
          <span style="font-size:12.5px;font-weight:700;color:var(--burgundy)">已选 ${selCount} 只（共 ${pageCount} 页 A4 横向）</span>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn-sm" style="background:var(--cream);color:var(--text);border:1px solid var(--border)" id="dsPickAll">全选当前</button>
            <button type="button" class="btn-sm" style="background:var(--cream);color:var(--text);border:1px solid var(--border)" id="dsClearAll">清空</button>
          </div>
        </div>

        <div style="max-height:240px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;padding:6px;background:#FFF;margin-bottom:10px">
          ${list.length === 0 ? '<div style="text-align:center;padding:18px;font-size:13px;color:var(--muted)">当前筛选下暂无宠物</div>' : list.map((p) => `
            <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 8px;border-bottom:1px dashed var(--border);cursor:pointer">
              <div style="display:flex;align-items:center;gap:8px">
                <input type="checkbox" data-ds-pick="${p.id}" ${selectedIds.has(p.id) ? 'checked' : ''} />
                <span style="font-size:13.5px"><b>${esc(p.roomNumber)} ${esc(p.name)}</b> <span style="color:var(--muted);font-size:12px">${esc(p.breed || '')}${p.gender ? ' · ' + esc(p.gender) : ''}</span></span>
              </div>
              <span style="font-size:11px;padding:2px 6px;border-radius:999px;${p.doorSlipPrinted ? 'background:#E8F5E9;color:#2E7D32' : 'background:#FFF3CD;color:#856404'}">${p.doorSlipPrinted ? '已导出' : '待打印'}</span>
            </label>
          `).join('')}
        </div>

        ${selCount > 0 ? `
          <div style="margin-bottom:10px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <span style="font-size:12.5px;font-weight:700;color:var(--burgundy)">👁️ 导出前内容预览与缺漏核对（${selCount} 张）</span>
              <button type="button" class="btn-sm" style="background:var(--cream);color:var(--text);border:1px solid var(--border)" id="dsTogglePreview">${showPreview ? '收起预览 ▲' : '展开预览 ▼'}</button>
            </div>
            ${showPreview ? `
              <div style="max-height:240px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding-right:2px">
                ${state.stays.filter((s) => selectedIds.has(s.id))
                  .sort((a, b) => String(a.roomNumber || '').localeCompare(String(b.roomNumber || '')))
                  .map((p) => {
                    const { critical, basic } = getMissingBadges(p);
                    const neutTxt = p.neutered === 'YES' ? '是☑ 否□' : p.neutered === 'NO' ? '是□ 否☑' : '是□ 否□';
                    return `
                      <div style="border:1px solid ${critical.length ? '#E65100' : 'var(--border)'};border-radius:10px;padding:8px 10px;background:#FFFDF9;font-size:12px;line-height:1.55">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px">
                          <b style="color:var(--burgundy);font-size:13px">${esc(p.roomNumber)} ${esc(p.roomType || '')} · ${esc(p.name)}</b>
                          ${openEditPet ? `<button type="button" class="btn-sm" style="background:var(--gold-soft);color:#6B4708;border:1px solid var(--gold)" data-ds-edit="${p.id}">✏️ 去补充</button>` : ''}
                        </div>
                        ${(critical.length || basic.length) ? `
                          <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:5px">
                            ${critical.map((c) => `<span style="background:#FFE0B2;color:#BF360C;padding:1px 6px;border-radius:999px;font-size:11px;font-weight:700">⚠ ${esc(c)}</span>`).join('')}
                            ${basic.length ? `<span style="background:#FFF8E1;color:#8D6E00;padding:1px 6px;border-radius:999px;font-size:11px">缺：${esc(basic.join('、'))}</span>` : ''}
                          </div>` : '<div style="font-size:11px;color:#2E7D32;font-weight:700;margin-bottom:4px">✓ 纸条信息齐全</div>'}
                        <div style="color:#333">
                          <b>品种</b>:${esc(p.breed || '—')} ｜ <b>性别</b>:${esc(p.gender || '—')} ｜ <b>颜色</b>:${esc(p.color || '—')} ｜ <b>体重</b>:${p.checkInWeightKg != null && p.checkInWeightKg !== '' ? esc(p.checkInWeightKg) + 'kg' : '—'} ｜ <b>年龄</b>:${esc(p.age || '—')} ｜ <b>绝育</b>:${neutTxt}<br/>
                          <b>日期</b>:${esc(formatDates(p) || '—')}<br/>
                          <b>1.喂法</b>:${esc(buildFeedingText(p) || '（空）')}<br/>
                          <b>2.护理</b>:${esc(buildCareText(p) || '（空）')}<br/>
                          <b>3.注意</b>:${esc(buildNoticeText(p) || '（空）')}
                        </div>
                      </div>`;
                  }).join('')}
              </div>` : ''}
          </div>` : ''}

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <button type="button" class="btn-primary" id="dsBtnPdf" ${selCount === 0 ? 'disabled' : ''}>🖨️ 打印 / 存 A4 PDF</button>
          <button type="button" class="btn-gold" id="dsBtnPng" ${selCount === 0 ? 'disabled' : ''}>🖼️ 生成高清 A4 图片</button>
        </div>
        <div id="dsPreviewOut" style="margin-top:12px"></div>
      `;

      body.querySelectorAll('[data-ds-f]').forEach((b) => b.addEventListener('click', () => {
        filter = b.dataset.dsF;
        renderBody(body);
      }));
      body.querySelector('#dsPickAll').addEventListener('click', () => {
        list.forEach((p) => selectedIds.add(p.id));
        renderBody(body);
      });
      body.querySelector('#dsClearAll').addEventListener('click', () => {
        selectedIds.clear();
        renderBody(body);
      });
      body.querySelectorAll('[data-ds-pick]').forEach((cb) => cb.addEventListener('change', () => {
        const id = Number(cb.dataset.dsPick);
        if (cb.checked) selectedIds.add(id); else selectedIds.delete(id);
        renderBody(body);
      }));
      const tPrev = body.querySelector('#dsTogglePreview');
      if (tPrev) tPrev.addEventListener('click', () => {
        showPreview = !showPreview;
        renderBody(body);
      });
      if (openEditPet) {
        body.querySelectorAll('[data-ds-edit]').forEach((btn) => btn.addEventListener('click', () => {
          const petObj = state.stays.find((x) => x.id === Number(btn.dataset.dsEdit));
          if (!petObj) return;
          const keepIds = Array.from(selectedIds);
          const keepFilter = filter;
          openEditPet(petObj, () => {
            openModalUI({ ...ctx, presetPetIds: keepIds, presetFilter: keepFilter });
          });
        }));
      }

      const getSelectedPets = () => state.stays.filter((s) => selectedIds.has(s.id));
      const markPrinted = (pets) => {
        let changed = false;
        pets.forEach((p) => {
          if (!p.doorSlipPrinted) { p.doorSlipPrinted = true; changed = true; }
        });
        if (changed) { saveState(); render(); }
      };

      const runPdfExport = async (pets) => {
        const pages = await renderAllPages(pets, false);
        markPrinted(pets);
        openPrintPdf(pages, `宠物城堡_入房单小纸条_${today}`);
        showToast(`已生成 ${pages.length} 页 A4 横向入房单，并标记为已导出`);
      };

      const runPngExport = async (pets) => {
        const out = body.querySelector('#dsPreviewOut');
        out.innerHTML = '<div style="font-size:13px;color:var(--burgundy);font-weight:700">正在渲染高清 A4 拼版图片...</div>';
        const pages = await renderAllPages(pets, false);
        markPrinted(pets);

        const items = [];
        const files = [];
        for (let i = 0; i < pages.length; i++) {
          const dataUrl = pages[i].toDataURL('image/png');
          const fileName = `宠物城堡_入房单_${today}_第${i + 1}页.png`;
          items.push({ fileName, dataUrl });
          const blob = await window.PetCastleExporters.canvasToBlob(pages[i]);
          files.push(new File([blob], fileName, { type: 'image/png' }));
        }

        out.innerHTML = `
          <div style="font-size:12px;color:var(--burgundy);font-weight:700;margin-bottom:8px;text-align:center">
            📱 可点击下方「分享到微信」发电脑打印，或长按图片存相册（已自动标记为已导出）
          </div>
          <button type="button" class="btn-primary" style="width:100%;margin-bottom:10px" id="dsShareAllPng">📤 分享 / 保存全部 ${files.length} 页 A4 图片</button>
          ${items.map((it) => `
            <div class="card" style="padding:8px">
              <div style="font-size:12px;font-weight:700;margin-bottom:6px">${esc(it.fileName)}</div>
              <img src="${it.dataUrl}" class="preview-img" style="border:1px solid #DDD" />
            </div>`).join('')}
        `;

        out.querySelector('#dsShareAllPng').addEventListener('click', async () => {
          if (navigator.canShare && navigator.canShare({ files })) {
            try { await navigator.share({ files, title: `宠物城堡_入房单_${today}` }); return; } catch (_) {}
          }
          items.forEach((it, idx) => {
            setTimeout(() => {
              const a = document.createElement('a');
              a.href = it.dataUrl;
              a.download = it.fileName;
              a.click();
            }, idx * 250);
          });
          showToast('已触发下载，苹果手机也可直接长按图片保存');
        });
      };

      const guardFeedingThen = (pets, proceedFn) => {
        const missing = pets.filter(isMissingFeeding);
        if (!missing.length) {
          proceedFn(pets);
          return;
        }
        const names = missing.map((p) => `${p.roomNumber} ${p.name}`).join('、');
        const keepIds = Array.from(selectedIds);
        const keepFilter = filter;
        openModal('⚠️ 喂法尚未填写', `
          <div style="font-size:13.5px;line-height:1.6;margin-bottom:12px">
            以下毛孩子尚未填写<b>「1.喂法（份量或喂食备注）」</b>：<br/>
            <b style="color:var(--burgundy)">${esc(names)}</b><br/>
            <span style="font-size:12px;color:var(--muted)">喂法为小纸条必填项，建议先补全再打印（护理与注意为选填）。</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${openEditPet ? '<button type="button" class="btn-primary" id="dsGoFillFeed">✏️ 立即去补充喂法</button>' : ''}
            <button type="button" class="btn-outline" id="dsProceedAnyway">仍直接导出</button>
          </div>
        `, (mBody) => {
          const goBtn = mBody.querySelector('#dsGoFillFeed');
          if (goBtn) goBtn.addEventListener('click', () => {
            openEditPet(missing[0], () => {
              openModalUI({ ...ctx, presetPetIds: keepIds, presetFilter: keepFilter });
            });
          });
          mBody.querySelector('#dsProceedAnyway').addEventListener('click', () => {
            openModalUI({ ...ctx, presetPetIds: keepIds, presetFilter: keepFilter });
            setTimeout(() => proceedFn(pets), 80);
          });
        });
      };

      body.querySelector('#dsBtnPdf').addEventListener('click', () => {
        const pets = getSelectedPets();
        if (!pets.length) return;
        guardFeedingThen(pets, runPdfExport);
      });

      body.querySelector('#dsBtnPng').addEventListener('click', () => {
        const pets = getSelectedPets();
        if (!pets.length) return;
        guardFeedingThen(pets, runPngExport);
      });
    };

    openModal('🖨️ 导出房门「入房单小纸条」', '<div id="dsMount"></div>', (body) => {
      renderBody(body.querySelector('#dsMount'));
    });
  }

  return { openModalUI, renderAllPages, buildSlots };
})();
