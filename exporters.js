// PetCastle HD Canvas Exporters v1.3
// - Selectable pure ZH vs pure EN 1080x1480 Daily Summary
// - 60+ Dog & Cat breed fuzzy keyword mapping (EN shows "中文 (English)", ZH stays pure Chinese)
// - Extra meals / custom 1-6 meals support + Auto-Height Friday Weight Long Image
window.PetCastleExporters = (function () {
  const COLOR_BG = '#FAF6EE';
  const COLOR_BURGUNDY = '#7A1C1C';
  const COLOR_GOLD = '#C59B43';
  const COLOR_TEXT_DARK = '#2B2320';
  const COLOR_TEXT_MUTED = '#6B5B53';
  const COLOR_CARD_BG = '#FFFDF9';

  const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const ROOM_EN = {
    '爪爪阳光房': 'Paw Sunshine Room',
    '旺旺四季房': 'Woof Four-Season Room',
    '肉垫花园房': 'Pawpad Garden Room',
    '尾巴家庭房': 'Tail Family Room',
    '呼噜殿下房': 'Purr Highness Room'
  };

  // 65+ common Dog & Cat breeds for fuzzy keyword matching
  const BREED_KEYWORDS = [
    // Dogs
    ['柯基', 'Corgi'], ['金毛', 'Golden Retriever'], ['拉布拉多', 'Labrador Retriever'],
    ['泰迪', 'Toy Poodle'], ['贵宾', 'Poodle'], ['巨贵', 'Standard Poodle'],
    ['比熊', 'Bichon Frise'], ['博美', 'Pomeranian'], ['柴犬', 'Shiba Inu'],
    ['秋田', 'Akita'], ['萨摩耶', 'Samoyed'], ['哈士奇', 'Siberian Husky'],
    ['二哈', 'Siberian Husky'], ['阿拉斯加', 'Alaskan Malamute'], ['边牧', 'Border Collie'],
    ['边境牧羊', 'Border Collie'], ['喜乐蒂', 'Shetland Sheepdog'], ['法斗', 'French Bulldog'],
    ['英斗', 'English Bulldog'], ['斗牛', 'Bulldog'], ['雪纳瑞', 'Schnauzer'],
    ['约克夏', 'Yorkshire Terrier'], ['马尔济斯', 'Maltese'], ['西高地', 'West Highland Terrier'],
    ['比格', 'Beagle'], ['巴哥', 'Pug'], ['腊肠', 'Dachshund'],
    ['德牧', 'German Shepherd'], ['牧羊犬', 'Shepherd'], ['杰克罗素', 'Jack Russell Terrier'],
    ['吉娃娃', 'Chihuahua'], ['蝴蝶犬', 'Papillon'], ['西施', 'Shih Tzu'],
    ['京巴', 'Pekingese'], ['松狮', 'Chow Chow'], ['杜宾', 'Doberman'],
    ['罗威纳', 'Rottweiler'], ['大丹', 'Great Dane'], ['伯恩山', 'Bernese Mountain Dog'],
    ['古牧', 'Old English Sheepdog'], ['可卡', 'Cocker Spaniel'], ['史宾格', 'Springer Spaniel'],
    ['骑士查理', 'Cavalier King Charles'], ['查理王', 'Cavalier King Charles'], ['小鹿犬', 'Miniature Pinscher'],
    ['斑点', 'Dalmatian'], ['惠比特', 'Whippet'], ['灵缇', 'Greyhound'],
    ['意大利灰狗', 'Italian Greyhound'], ['中华田园犬', 'Chinese Rural Dog'], ['田园犬', 'Mixed Breed'],
    ['串串', 'Mixed Breed'], ['米克斯', 'Mixed Breed'], ['马犬', 'Belgian Malinois'],
    ['卡斯罗', 'Cane Corso'], ['牛头梗', 'Bull Terrier'], ['澳牧', 'Australian Shepherd'],
    // Cats
    ['布偶', 'Ragdoll'], ['英短', 'British Shorthair'], ['美短', 'American Shorthair'],
    ['银渐层', 'British Shorthair Silver Shaded'], ['金渐层', 'British Shorthair Golden Shaded'],
    ['蓝猫', 'British Shorthair Blue'], ['蓝白', 'British Shorthair Bicolor'],
    ['加菲', 'Exotic Shorthair'], ['异国短毛', 'Exotic Shorthair'], ['波斯', 'Persian'],
    ['暹罗', 'Siamese'], ['无毛', 'Sphynx'], ['斯芬克斯', 'Sphynx'],
    ['缅因', 'Maine Coon'], ['德文', 'Devon Rex'], ['阿比西尼亚', 'Abyssinian'],
    ['矮脚', 'Munchkin'], ['曼基康', 'Munchkin'], ['折耳', 'Scottish Fold'],
    ['孟加拉', 'Bengal'], ['豹猫', 'Bengal'], ['俄蓝', 'Russian Blue'],
    ['俄罗斯蓝', 'Russian Blue'], ['挪威森林', 'Norwegian Forest'], ['西伯利亚', 'Siberian Cat'],
    ['橘猫', 'Orange Tabby'], ['狸花', 'Dragon Li / Tabby'], ['三花', 'Calico'],
    ['奶牛猫', 'Tuxedo Cat'], ['中华田园猫', 'Domestic Shorthair'], ['田园猫', 'Domestic Shorthair'],
    ['金吉拉', 'Chinchilla Persian'], ['起司', 'American Shorthair'], ['美卷', 'American Curl']
  ];

  function formatBreedForEn(breed, isCat) {
    const raw = String(breed || '').trim();
    if (!raw) return isCat ? 'Cat' : 'Dog';
    // If user already wrote English letters, keep as-is
    if (/[A-Za-z]{2,}/.test(raw)) return raw;
    for (const [kw, en] of BREED_KEYWORDS) {
      if (raw.includes(kw)) return `${raw} (${en})`;
    }
    return raw;
  }

  const TERM_EN = {
    '光盘': 'Finished',
    '吃大半': 'Ate Most',
    '吃少许': 'Ate a Little',
    '拒食': 'Refused',
    '温水泡软': 'Soaked in Warm Water',
    '拌罐头': 'Mixed with Wet Food',
    '加益生菌': 'Added Probiotics',
    '加冻干': 'Added Freeze-Dried',
    '少食多餐': 'Small Frequent Meals',
    '食欲良好': 'Good Appetite',
    '食欲一般': 'Fair Appetite',
    '都能吃完': 'Finished All',
    '会剩下一点点': 'Left a Little',
    '饮水正常': 'Normal Water Intake',
    '饮水偏少': 'Low Water Intake',
    '成型正常': 'Normal & Formed',
    '偏软': 'Soft',
    '稀便': 'Loose / Diarrhea',
    '未排便': 'No Stool',
    '正常规律': 'Normal & Regular',
    '偏少': 'Less than Usual',
    '未见排尿': 'No Urination',
    '尿团正常': 'Normal Clumps',
    '尿团偏少': 'Fewer Clumps',
    '频繁刨砂': 'Frequent Digging',
    '未排尿': 'No Urination',
    '安静休息': 'Calm & Resting',
    '放松休息': 'Relaxed & Resting',
    '干净整洁': 'Clean & Tidy',
    '看见人经过会吠叫': 'Barks at Passersby',
    '会挠门': 'Scratches Door',
    '会在房间大小便': 'Soiled Room',
    '会在房间小便': 'Urinated in Room',
    '会拆东西': 'Chews Items',
    '爱用猫爬架': 'Enjoys Cat Tree',
    '躲藏在窝里': 'Hiding in Bed',
    '会乱尿': 'Inappropriate Urination',
    '亲人亲宠': 'Friendly with People & Pets',
    '友好合群': 'Sociable',
    '需单独活动': 'Needs Solo Play',
    '较慢热': 'Takes Time to Warm Up',
    '胆小紧张': 'Shy & Nervous',
    '亲人可摸': 'Friendly & Pettable',
    '爱玩逗猫棒': 'Loves Feather Wand',
    '慢热观察中': 'Warming Up Slowly',
    '警惕哈气': 'Alert & Hissing',
    '拒绝触碰': 'Prefers No Touch',
    '温顺乖巧': 'Gentle & Sweet',
    '活泼粘人': 'Lively & Affectionate',
    '安静独立': 'Calm & Independent',
    '胆小敏感': 'Shy & Sensitive',
    '护食警惕': 'Food-Guarding',
    '温顺粘人': 'Gentle & Affectionate',
    '情绪稳定': 'Calm & Stable',
    '轻微应激': 'Mildly Stressed',
    '状态稳定': 'Stable'
  };

  function toEn(term) {
    const t = String(term || '').trim();
    return TERM_EN[t] || t;
  }

  function translateMealLabelEn(label) {
    const s = String(label || '');
    const mMeal = /^第(\d+)顿$/.exec(s);
    if (mMeal) return `Meal ${mMeal[1]}`;
    if (s.includes('加餐')) return s.replace('加餐', 'Extra').trim();
    return s;
  }

  let cachedLogoImg = null;
  function loadLogo() {
    if (cachedLogoImg && cachedLogoImg.complete && cachedLogoImg.naturalWidth > 0) {
      return Promise.resolve(cachedLogoImg);
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => { cachedLogoImg = img; resolve(img); };
      img.onerror = () => resolve(null);
      img.src = './pet_castle_logo.png';
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapText(ctx, text, maxWidth) {
    const str = String(text || '');
    const lines = [];
    let line = '';
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '\n') { lines.push(line); line = ''; continue; }
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line.length > 0) {
        lines.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
  }

  function formatCnDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? `${m[1]}年${parseInt(m[2], 10)}月${parseInt(m[3], 10)}日` : (iso || '');
  }

  function formatEnDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? `${MONTHS_EN[parseInt(m[2], 10) - 1] || m[2]} ${parseInt(m[3], 10)}, ${m[1]}` : (iso || '');
  }

  function formatMdCn(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? `${parseInt(m[2], 10)}月${parseInt(m[3], 10)}日` : (iso || '');
  }

  function formatMdEn(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? `${MONTHS_EN[parseInt(m[2], 10) - 1] || m[2]} ${parseInt(m[3], 10)}` : (iso || '');
  }

  function computeBoardingDay(checkIn, current) {
    try {
      const diff = Math.floor((new Date(current + 'T00:00:00') - new Date(checkIn + 'T00:00:00')) / 86400000) + 1;
      return Math.max(1, isNaN(diff) ? 1 : diff);
    } catch (_) { return 1; }
  }

  function mergeOpts(opts, custom, isEn, fallbackList) {
    const arr = (opts || '').split(',').map((s) => s.trim()).filter(Boolean).map((t) => (isEn ? toEn(t) : t));
    if (custom && custom.trim()) arr.push(custom.trim());
    if (!arr.length && fallbackList) return fallbackList.map((t) => (isEn ? toEn(t) : t)).join(isEn ? ' · ' : ' ｜ ');
    return arr.join(isEn ? ' · ' : ' ｜ ');
  }

  function parseExtraMeals(extraMealsJson) {
    if (!extraMealsJson) return [];
    try {
      const arr = JSON.parse(extraMealsJson);
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
  }

  function buildMealSummary(pet, log, isEn) {
    const portion = (pet.portionPerMeal || '').trim() || (isEn ? 'Standard' : '按标准');
    const procList = (pet.processingTags || '').split(',').map((s) => s.trim()).filter(Boolean).map((t) => (isEn ? toEn(t) : t));
    const tags = procList.length ? ' · ' + procList.join(' · ') : '';
    if (!log) return `${portion}${tags}`;
    const parts = [];
    if (log.breakfastStatus) parts.push(isEn ? `Breakfast: ${toEn(log.breakfastStatus)}` : `早饭：${log.breakfastStatus}`);
    if (log.lunchStatus) parts.push(isEn ? `Lunch: ${toEn(log.lunchStatus)}` : `中饭：${log.lunchStatus}`);
    if (log.dinnerStatus) parts.push(isEn ? `Dinner: ${toEn(log.dinnerStatus)}` : `晚饭：${log.dinnerStatus}`);
    parseExtraMeals(log.extraMealsJson).forEach((em) => {
      if (em && em.status) {
        const lbl = isEn ? translateMealLabelEn(em.label) : em.label;
        parts.push(isEn ? `${lbl}: ${toEn(em.status)}` : `${lbl}：${em.status}`);
      }
    });
    if (!parts.length) return `${portion}${tags}`;
    return isEn ? `${parts.join(' | ')} (${portion}${tags})` : `${parts.join(' ｜ ')}（${portion}${tags}）`;
  }

  async function renderSummaryCanvas(pet, summary, dailyLog, lang = 'zh') {
    const isEn = lang === 'en';
    const logo = await loadLogo();
    const width = 1080;
    const height = 1480;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = COLOR_BG;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = COLOR_BURGUNDY;
    ctx.lineWidth = 28;
    ctx.strokeRect(14, 14, width - 28, height - 28);

    ctx.strokeStyle = COLOR_GOLD;
    ctx.lineWidth = 4;
    ctx.strokeRect(44, 44, width - 88, height - 88);

    let cursorY = 64;
    if (logo) {
      const scale = Math.min(185 / logo.naturalWidth, 120 / logo.naturalHeight);
      const dw = Math.round(logo.naturalWidth * scale);
      const dh = Math.round(logo.naturalHeight * scale);
      ctx.drawImage(logo, (width - dw) / 2, cursorY, dw, dh);
      cursorY += dh + 10;
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = COLOR_GOLD;
    if (isEn) {
      ctx.font = 'bold 34px "PingFang SC", "Helvetica Neue", sans-serif';
      ctx.fillText('PET CASTLE', width / 2, cursorY + 30);
      cursorY += 46;

      ctx.fillStyle = COLOR_BURGUNDY;
      ctx.font = 'bold 46px "PingFang SC", "Helvetica Neue", sans-serif';
      ctx.fillText('DAILY HEALTH SUMMARY', width / 2, cursorY + 42);
      cursorY += 64;

      roundRect(ctx, width / 2 - 210, cursorY, 420, 46, 10);
      ctx.fillStyle = COLOR_BURGUNDY;
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 24px "PingFang SC", "Helvetica Neue", sans-serif';
      ctx.fillText(`Date: ${formatEnDate(summary.date)}`, width / 2, cursorY + 31);
      cursorY += 66;
    } else {
      ctx.font = 'bold 34px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('宠物城堡', width / 2, cursorY + 30);
      cursorY += 40;

      ctx.font = '600 18px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('P E T   C A S T L E', width / 2, cursorY + 16);
      cursorY += 28;

      ctx.fillStyle = COLOR_BURGUNDY;
      ctx.font = 'bold 52px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('每日健康小结', width / 2, cursorY + 46);
      cursorY += 62;

      ctx.fillStyle = COLOR_GOLD;
      ctx.font = '600 18px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('D A I L Y   H E A L T H   S U M M A R Y', width / 2, cursorY + 16);
      cursorY += 28;

      roundRect(ctx, width / 2 - 210, cursorY, 420, 46, 10);
      ctx.fillStyle = COLOR_BURGUNDY;
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 25px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(`日期：${formatCnDate(summary.date)}`, width / 2, cursorY + 32);
      cursorY += 64;
    }

    const isCat = pet.species === 'CAT';
    const dayNum = computeBoardingDay(pet.checkInDate, summary.date);
    const weightVal = summary.weightKg ?? pet.checkInWeightKg;

    let sections;
    if (isEn) {
      const roomEn = ROOM_EN[pet.roomType] || pet.roomType;
      const dateRange = `${formatMdEn(pet.checkInDate)} - ${pet.checkOutDate ? formatMdEn(pet.checkOutDate) : 'TBD'}`;
      const weightDisplay = weightVal != null && weightVal !== '' ? `${weightVal} kg` : 'N/A';

      const feedLines = [
        `Meals: ${buildMealSummary(pet, dailyLog, true)}`,
        `Appetite: ${mergeOpts(summary.feedingOptions, summary.feedingCustom, true, ['食欲良好'])}`
      ];
      if (pet.feedingNotes && pet.feedingNotes.trim()) feedLines.push(`Notes: ${pet.feedingNotes.trim()}`);

      const exLines = [
        `Stool: ✓ ${toEn(summary.stoolStatus || '成型正常')}      Urine: ✓ ${toEn(summary.urineStatus || (isCat ? '尿团正常' : '正常规律'))}`
      ];
      if (summary.excretionCustom && summary.excretionCustom.trim()) exLines.push(`Notes: ${summary.excretionCustom.trim()}`);

      sections = [
        {
          title: 'Pet Profile',
          lines: [
            `Name: ${pet.name}      Breed: ${formatBreedForEn(pet.breed, isCat)}`,
            `Room: ${pet.roomNumber} ${roomEn}      Weight: ${weightDisplay}`,
            `Stay: Day ${dayNum}      Dates: ${dateRange}`
          ]
        },
        { title: 'Feeding & Appetite', lines: feedLines },
        { title: 'Bathroom & Health', lines: exLines },
        {
          title: 'Room Behavior',
          lines: [`Behavior: ${mergeOpts(summary.roomOptions, summary.roomCustom, true, [isCat ? '放松休息' : '安静休息', '干净整洁'])}`]
        },
        {
          title: isCat ? 'Interaction' : 'Social Behavior',
          lines: [`${isCat ? 'Interaction' : 'Social'}: ${mergeOpts(summary.socialOptions, summary.socialCustom, true, isCat ? ['亲人可摸'] : ['亲人亲宠', '友好合群'])}`]
        },
        {
          title: 'Mood & Temperament',
          lines: [`Mood: ${mergeOpts(summary.temperamentOptions, summary.temperamentCustom, true, [isCat ? '温顺粘人' : '温顺乖巧', '状态稳定'])}`]
        }
      ];
    } else {
      const dateRange = `${formatMdCn(pet.checkInDate)} - ${pet.checkOutDate ? formatMdCn(pet.checkOutDate) : '暂不确定'}`;
      const weightDisplay = weightVal != null && weightVal !== '' ? `${weightVal} kg` : '未称重';

      const feedLines = [
        `进食：${buildMealSummary(pet, dailyLog, false)}`,
        `食欲表现：${mergeOpts(summary.feedingOptions, summary.feedingCustom, false, ['食欲良好'])}`
      ];
      if (pet.feedingNotes && pet.feedingNotes.trim()) feedLines.push(`喂食备注：${pet.feedingNotes.trim()}`);

      const exLines = [
        `大便状态：✓ ${summary.stoolStatus || '成型正常'}      小便状态：✓ ${summary.urineStatus || (isCat ? '尿团正常' : '正常规律')}`
      ];
      if (summary.excretionCustom && summary.excretionCustom.trim()) exLines.push(`补充说明：${summary.excretionCustom.trim()}`);

      sections = [
        {
          title: '宝贝档案',
          lines: [
            `宠物姓名：${pet.name}      宠物品种：${pet.breed || (isCat ? '猫咪' : '狗狗')}`,
            `房号：${pet.roomNumber} ${pet.roomType}      当前体重：${weightDisplay}`,
            `入住状态：寄养第 ${dayNum} 天      寄养时间：${dateRange}`
          ]
        },
        { title: '饮食情况', lines: feedLines },
        { title: '健康排泄', lines: exLines },
        {
          title: '房间状态',
          lines: [`房间表现：${mergeOpts(summary.roomOptions, summary.roomCustom, false, [isCat ? '放松休息' : '安静休息', '干净整洁'])}`]
        },
        {
          title: isCat ? '互动表现' : '社交表现',
          lines: [`${isCat ? '互动状态' : '社交状态'}：${mergeOpts(summary.socialOptions, summary.socialCustom, false, isCat ? ['亲人可摸'] : ['亲人亲宠', '友好合群'])}`]
        },
        {
          title: '精神性格',
          lines: [`精神状态：${mergeOpts(summary.temperamentOptions, summary.temperamentCustom, false, [isCat ? '温顺粘人' : '温顺乖巧', '状态稳定'])}`]
        }
      ];
    }

    const left = 78;
    const boxW = width - left * 2;
    const textMaxW = boxW - 52;
    const availH = 1345 - cursorY;
    const gap = 14;

    let fontSize = 24;
    let lineH = 34;
    let measured = null;

    for (let attempt = 0; attempt < 3; attempt++) {
      ctx.textAlign = 'left';
      ctx.font = `${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      measured = sections.map((sec) => {
        const wrapped = [];
        sec.lines.forEach((l) => wrapped.push(...wrapText(ctx, l, textMaxW)));
        return { title: sec.title, lines: wrapped };
      });
      const totalLines = measured.reduce((acc, s) => acc + s.lines.length, 0);
      const totalOverhead = sections.length * 60 + (sections.length - 1) * gap;
      if (totalOverhead + totalLines * lineH <= availH) break;
      fontSize -= 2;
      lineH -= 3;
    }

    measured.forEach((sec) => {
      const boxH = 48 + sec.lines.length * lineH + 14;
      roundRect(ctx, left, cursorY, boxW, boxH, 14);
      ctx.fillStyle = COLOR_CARD_BG;
      ctx.fill();
      ctx.strokeStyle = COLOR_GOLD;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = COLOR_BURGUNDY;
      ctx.font = 'bold 26px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(sec.title, left + 26, cursorY + 36);

      ctx.fillStyle = COLOR_TEXT_DARK;
      ctx.font = `${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      let ty = cursorY + 44 + lineH;
      sec.lines.forEach((ln) => {
        ctx.fillText(ln, left + 26, ty);
        ty += lineH;
      });
      cursorY += boxH + gap;
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = COLOR_BURGUNDY;
    ctx.font = 'bold 34px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(isEn ? 'PET CASTLE' : '宠物城堡', width / 2, height - 96);

    ctx.fillStyle = COLOR_TEXT_MUTED;
    ctx.font = '24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(isEn ? 'Loving Care for Every Pet · 24/7 Boarding' : '用心呵护每只宝贝 · 24小时贴心寄养', width / 2, height - 60);

    return canvas;
  }

  async function renderWeightCanvas(rows, scopeLabel, dateStr) {
    const logo = await loadLogo();
    const width = 1080;
    const rowH = 74;
    const headerH = 380;
    const tableHeadH = 62;
    const footerH = 140;
    const height = Math.max(820, headerH + tableHeadH + Math.max(1, rows.length) * rowH + footerH);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = COLOR_BG;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = COLOR_BURGUNDY;
    ctx.lineWidth = 24;
    ctx.strokeRect(12, 12, width - 24, height - 24);

    ctx.strokeStyle = COLOR_GOLD;
    ctx.lineWidth = 3.5;
    ctx.strokeRect(40, 40, width - 80, height - 80);

    let y = 64;
    if (logo) {
      const scale = Math.min(150 / logo.naturalWidth, 116 / logo.naturalHeight);
      const dw = Math.round(logo.naturalWidth * scale);
      const dh = Math.round(logo.naturalHeight * scale);
      ctx.drawImage(logo, (width - dw) / 2, y, dw, dh);
      y += dh + 12;
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = COLOR_BURGUNDY;
    ctx.font = 'bold 46px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('宠物城堡 · 周五体重记录表', width / 2, y + 42);
    y += 62;

    const warnCount = rows.filter((r) => r.delta != null && r.delta <= -0.3).length;
    ctx.fillStyle = COLOR_TEXT_MUTED;
    ctx.font = '24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(`范围：${scopeLabel} ｜ 日期：${formatCnDate(dateStr)} ｜ 共 ${rows.length} 只${warnCount ? `（偏轻预警 ${warnCount} 只）` : ''}`, width / 2, y + 26);

    const tableX = 64;
    const tableW = width - 128;
    const cols = [0, 185, 430, 610, 780, tableW];
    let ty = headerH;

    roundRect(ctx, tableX, ty, tableW, tableHeadH, 10);
    ctx.fillStyle = COLOR_BURGUNDY;
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    const headers = ['房号/房型', '宠物/品种', '入校体重', '周五体重', '变化'];
    headers.forEach((h, i) => {
      const cx = tableX + (cols[i] + cols[i + 1]) / 2;
      ctx.fillText(h, cx, ty + 40);
    });
    ty += tableHeadH;

    if (!rows.length) {
      ctx.fillStyle = COLOR_TEXT_MUTED;
      ctx.font = '26px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('暂无称重记录', width / 2, ty + 60);
    } else {
      rows.forEach((r, idx) => {
        const isWarn = r.delta != null && r.delta <= -0.3;
        ctx.fillStyle = isWarn ? '#FDECEA' : idx % 2 === 0 ? '#FFFDF9' : '#F6EFE3';
        ctx.fillRect(tableX, ty, tableW, rowH);
        ctx.strokeStyle = '#E5DAC5';
        ctx.lineWidth = 1;
        ctx.strokeRect(tableX, ty, tableW, rowH);

        ctx.textAlign = 'center';
        ctx.fillStyle = COLOR_BURGUNDY;
        ctx.font = 'bold 23px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(r.roomNumber, tableX + (cols[0] + cols[1]) / 2, ty + 32);
        ctx.fillStyle = COLOR_TEXT_MUTED;
        ctx.font = '18px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(r.roomType, tableX + (cols[0] + cols[1]) / 2, ty + 58);

        ctx.fillStyle = COLOR_TEXT_DARK;
        ctx.font = 'bold 24px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(r.name, tableX + (cols[1] + cols[2]) / 2, ty + 32);
        ctx.fillStyle = COLOR_TEXT_MUTED;
        ctx.font = '18px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(r.breed || (r.species === 'CAT' ? '猫咪' : '狗狗'), tableX + (cols[1] + cols[2]) / 2, ty + 58);

        ctx.fillStyle = COLOR_TEXT_DARK;
        ctx.font = '24px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(r.baseWeight != null ? `${r.baseWeight} kg` : '-', tableX + (cols[2] + cols[3]) / 2, ty + 45);
        ctx.fillText(r.fridayWeight != null ? `${r.fridayWeight} kg` : '待称', tableX + (cols[3] + cols[4]) / 2, ty + 45);

        let deltaTxt = '-';
        ctx.fillStyle = COLOR_TEXT_MUTED;
        if (r.delta != null) {
          deltaTxt = `${r.delta >= 0 ? '+' : ''}${r.delta.toFixed(2)} kg`;
          ctx.fillStyle = isWarn ? '#C62828' : r.delta >= 0 ? '#2E7D32' : '#E65100';
        }
        ctx.font = 'bold 23px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(deltaTxt, tableX + (cols[4] + cols[5]) / 2, ty + 45);

        ty += rowH;
      });
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = COLOR_BURGUNDY;
    ctx.font = 'bold 32px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('宠物城堡 PET CASTLE', width / 2, height - 86);
    ctx.fillStyle = COLOR_TEXT_MUTED;
    ctx.font = '22px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('用心呵护每只宝贝 · 24小时贴心寄养', width / 2, height - 52);

    return canvas;
  }

  async function renderFeedingSheetCanvas(entries, scopeLabel, dateStr) {
    const logo = await loadLogo();
    const width = 1080;
    const left = 60;
    const cardW = width - left * 2;
    const textMaxW = cardW - 44;

    // Pre-measure each pet card height
    const tmpCanvas = document.createElement('canvas');
    const tctx = tmpCanvas.getContext('2d');
    const measuredCards = entries.map((e) => {
      const blocks = [];
      tctx.font = '23px "PingFang SC", "Microsoft YaHei", sans-serif';
      const feedLines = wrapText(tctx, `🥣 喂食标准：${e.feedingText}`, textMaxW);
      blocks.push({ lines: feedLines, color: COLOR_TEXT_DARK, bold: false });
      if (e.freshText) {
        blocks.push({ lines: wrapText(tctx, `🥩 鲜食：${e.freshText}`, textMaxW), color: '#5D4037', bold: false });
      }
      if (e.safetyText) {
        blocks.push({ lines: wrapText(tctx, `⚠️ 安全提醒：${e.safetyText}`, textMaxW), color: '#C62828', bold: true });
      }
      if (e.medText) {
        blocks.push({ lines: wrapText(tctx, `💊 独立用药：${e.medText}`, textMaxW), color: '#E65100', bold: true });
      }
      blocks.push({
        lines: wrapText(tctx, `📋 今日进度：${e.progressText}${e.stockText ? ` ｜ ${e.stockText}` : ''}`, textMaxW),
        color: e.stockLow ? '#C62828' : COLOR_TEXT_MUTED,
        bold: !!e.stockLow
      });
      const totalLines = blocks.reduce((acc, b) => acc + b.lines.length, 0);
      const cardH = 62 + totalLines * 32 + 18;
      return { ...e, blocks, cardH };
    });

    const headerH = 330;
    const footerH = 130;
    const cardsTotalH = measuredCards.length
      ? measuredCards.reduce((acc, c) => acc + c.cardH + 16, 0)
      : 120;
    const height = Math.max(820, headerH + cardsTotalH + footerH);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = COLOR_BG;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = COLOR_BURGUNDY;
    ctx.lineWidth = 24;
    ctx.strokeRect(12, 12, width - 24, height - 24);

    ctx.strokeStyle = COLOR_GOLD;
    ctx.lineWidth = 3.5;
    ctx.strokeRect(40, 40, width - 80, height - 80);

    let y = 58;
    if (logo) {
      const scale = Math.min(145 / logo.naturalWidth, 110 / logo.naturalHeight);
      const dw = Math.round(logo.naturalWidth * scale);
      const dh = Math.round(logo.naturalHeight * scale);
      ctx.drawImage(logo, (width - dw) / 2, y, dw, dh);
      y += dh + 10;
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = COLOR_BURGUNDY;
    ctx.font = 'bold 44px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('宠物城堡 · 今日喂食清单', width / 2, y + 40);
    y += 58;

    ctx.fillStyle = COLOR_TEXT_MUTED;
    ctx.font = '23px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(`范围：${scopeLabel} ｜ 日期：${formatCnDate(dateStr)} ｜ 共 ${entries.length} 只（按房号顺序）`, width / 2, y + 26);

    let cy = headerH;
    if (!measuredCards.length) {
      ctx.fillStyle = COLOR_TEXT_MUTED;
      ctx.font = '26px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('当前范围内暂无在店宠物', width / 2, cy + 50);
    } else {
      measuredCards.forEach((c) => {
        roundRect(ctx, left, cy, cardW, c.cardH, 14);
        ctx.fillStyle = c.safetyText ? '#FFF9F9' : '#FFFDF9';
        ctx.fill();
        ctx.strokeStyle = c.safetyText ? '#EF9A9A' : COLOR_GOLD;
        ctx.lineWidth = c.safetyText ? 2.5 : 2;
        ctx.stroke();

        // Card header bar
        ctx.textAlign = 'left';
        roundRect(ctx, left + 18, cy + 14, 96, 34, 8);
        ctx.fillStyle = COLOR_BURGUNDY;
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 22px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(c.roomNumber, left + 66, cy + 39);

        ctx.textAlign = 'left';
        ctx.fillStyle = COLOR_TEXT_DARK;
        ctx.font = 'bold 26px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(`${c.name}（${c.breed || (c.species === 'CAT' ? '猫咪' : '狗狗')}）`, left + 126, cy + 40);

        ctx.textAlign = 'right';
        ctx.fillStyle = COLOR_TEXT_MUTED;
        ctx.font = '20px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(c.roomType, left + cardW - 20, cy + 39);

        ctx.textAlign = 'left';
        let ty = cy + 82;
        c.blocks.forEach((b) => {
          ctx.fillStyle = b.color;
          ctx.font = `${b.bold ? 'bold ' : ''}23px "PingFang SC", "Microsoft YaHei", sans-serif`;
          b.lines.forEach((ln) => {
            ctx.fillText(ln, left + 22, ty);
            ty += 32;
          });
        });
        cy += c.cardH + 16;
      });
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = COLOR_BURGUNDY;
    ctx.font = 'bold 30px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('宠物城堡 PET CASTLE', width / 2, height - 80);
    ctx.fillStyle = COLOR_TEXT_MUTED;
    ctx.font = '21px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('用心呵护每只宝贝 · 24小时贴心寄养', width / 2, height - 48);

    return canvas;
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png', 1.0));
  }

  return {
    renderSummaryCanvas,
    renderWeightCanvas,
    renderFeedingSheetCanvas,
    canvasToBlob,
    formatBreedForEn
  };
})();
