(function (global) {
  'use strict';

  const { WEAPON_CATEGORIES, WEAPON_DICTIONARY } = global.DFRandomizerData;

  // 严格按词长/特异性排序，防止“狙击步枪”“精确射手步枪”被“步枪”误判
  const CATEGORY_KEYWORD_PRIORITY = [
    { id: 'dmr', keywords: ['精确射手步枪', '射手步枪', '连狙', 'DMR'] },
    { id: 'sniper', keywords: ['狙击步枪', '狙击枪', '栓狙', 'SNIPER'] },
    { id: 'shotgun', keywords: ['霰弹枪', '散弹枪', '喷子', 'SHOTGUN'] },
    { id: 'lmg', keywords: ['轻机枪', '通用机枪', '机枪', 'LMG'] },
    { id: 'smg', keywords: ['冲锋枪', '微冲', 'SMG'] },
    { id: 'pistol', keywords: ['手枪', '左轮', '副武器', 'PISTOL'] },
    { id: 'rifle', keywords: ['突击步枪', '战斗步枪', '自动步枪', '步枪', 'AR'] }
  ];

  // 预处理武器词典，按名称长度降序，避免短词误匹配
  const SORTED_WEAPON_MATCHERS = [];
  for (const [catId, list] of Object.entries(WEAPON_DICTIONARY)) {
    for (const weapon of list) {
      SORTED_WEAPON_MATCHERS.push({
        catId,
        weapon,
        normalized: weapon.toUpperCase().replace(/[\s\-_]/g, '')
      });
    }
  }
  SORTED_WEAPON_MATCHERS.sort((a, b) => b.normalized.length - a.normalized.length);

  function detectCategory(text, fallbackCategory) {
    const upper = text.toUpperCase();

    // 1. 优先匹配显式中文大类关键词
    for (const group of CATEGORY_KEYWORD_PRIORITY) {
      for (const kw of group.keywords) {
        if (upper.includes(kw.toUpperCase())) {
          return { category: group.id, detectedBy: 'keyword' };
        }
      }
    }

    // 2. 其次匹配游戏内已知枪械型号
    const compact = upper.replace(/[\s\-_]/g, '');
    for (const item of SORTED_WEAPON_MATCHERS) {
      if (compact.includes(item.normalized)) {
        return { category: item.catId, detectedBy: 'weapon' };
      }
    }

    return { category: fallbackCategory || 'rifle', detectedBy: 'fallback' };
  }

  function extractShortCode(raw) {
    // 三角洲行动改枪码核心段：通常以 6 开头或 14-32 位大写字母+数字组合
    const dashMatch = raw.match(/[-—–]([A-Z0-9]{12,36})(?:\s|$)/i);
    if (dashMatch) {
      return dashMatch[1].toUpperCase();
    }
    const tokenMatch = raw.match(/\b([0-9A-Z]{14,36})\b/i);
    if (tokenMatch) {
      return tokenMatch[1].toUpperCase();
    }
    return raw.trim();
  }

  function parseLine(rawLine, fallbackCategory) {
    let line = rawLine.trim();
    if (!line) return null;

    // 去除常见列表编号如 "1. "、"① "、"- "
    line = line.replace(/^(?:\d+[.、)\]]\s*|[-*•]\s*)/, '').trim();
    if (!line) return null;

    // 提取末尾 #标签 备注
    let tag = '';
    const hashIdx = line.indexOf('#');
    if (hashIdx > -1) {
      tag = line.slice(hashIdx + 1).trim();
      line = line.slice(0, hashIdx).trim();
    }

    // 提取开头的【标签】
    const bracketMatch = line.match(/^【([^】]+)】\s*(.+)$/);
    if (bracketMatch) {
      tag = tag ? `${bracketMatch[1]} · ${tag}` : bracketMatch[1];
      line = bracketMatch[2].trim();
    }

    // 标准格式：[枪械名]-[游戏模式]-[代码]
    const stdMatch = line.match(/^(.+?)-(烽火地带|全面战场|危险行动|黑鹰坠落)-([A-Z0-9]{10,40})(.*)$/i);
    let weaponName = '';
    let fullCode = line;
    let shortCode = '';

    if (stdMatch) {
      weaponName = stdMatch[1].trim();
      const modeName = stdMatch[2].trim();
      shortCode = stdMatch[3].toUpperCase();
      fullCode = `${weaponName}-${modeName}-${shortCode}`;
      const trailing = (stdMatch[4] || '').trim();
      if (trailing && !tag) {
        tag = trailing.replace(/^[-–—:：/\s]+/, '');
      }
    } else {
      shortCode = extractShortCode(line);
      // 尝试从代码段前面截取武器名
      const codeIndex = line.toUpperCase().indexOf(shortCode);
      if (codeIndex > 0) {
        weaponName = line
          .slice(0, codeIndex)
          .replace(/[-–—:：/\s]+$/, '')
          .trim();
        fullCode = line;
      } else {
        weaponName = '';
        fullCode = shortCode;
      }
    }

    const { category, detectedBy } = detectCategory(`${weaponName} ${line}`, fallbackCategory);
    const catMeta = WEAPON_CATEGORIES.find((c) => c.id === category) || WEAPON_CATEGORIES[0];

    if (!weaponName) {
      weaponName = `${catMeta.name}配装方案`;
    }

    return {
      category,
      categoryName: catMeta.name,
      detectedBy,
      weaponName,
      fullCode,
      shortCode,
      tag: tag || ''
    };
  }

  function parseBatch(text, fallbackCategory) {
    const lines = String(text || '').split(/\r?\n/);
    const results = [];
    for (const line of lines) {
      const parsed = parseLine(line, fallbackCategory);
      if (parsed && parsed.shortCode) {
        results.push(parsed);
      }
    }
    return results;
  }

  global.DFRandomizerParser = {
    detectCategory,
    extractShortCode,
    parseLine,
    parseBatch
  };
})(window);
