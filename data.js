(function (global) {
  'use strict';

  const WEAPON_CATEGORIES = [
    { id: 'rifle', name: '步枪' },
    { id: 'smg', name: '冲锋枪' },
    { id: 'sniper', name: '狙击步枪' },
    { id: 'lmg', name: '轻机枪' },
    { id: 'dmr', name: '精确射手步枪' },
    { id: 'shotgun', name: '霰弹枪' },
    { id: 'pistol', name: '手枪' }
  ];

  // 独立抽枪系统使用的《三角洲行动》全枪械名单（与改枪码库完全解耦）
  const WEAPON_ROSTER = {
    rifle: [
      'M4A1 突击步枪',
      'K416 突击步枪',
      'K437 突击步枪',
      'AKM 突击步枪',
      'AK-12 突击步枪',
      'AK-74M 突击步枪',
      'AKS-74U 突击步枪',
      'QBZ95-1 突击步枪',
      'SCAR-H 战斗步枪',
      'AUG 突击步枪',
      'SG552 突击步枪',
      'AS Val 突击步枪',
      'ASh-12 战斗步枪',
      'PTR-32 突击步枪',
      'M7 战斗步枪',
      'M16A4 突击步枪',
      'CAR-15 突击步枪',
      'CI-19 突击步枪',
      'G3 战斗步枪',
      'KC17 突击步枪'
    ],
    smg: [
      'Vector 冲锋枪',
      'MP5 冲锋枪',
      'MP7 冲锋枪',
      'P90 冲锋枪',
      'SMG-45 冲锋枪',
      'UZI 冲锋枪',
      'QCQ171 冲锋枪',
      'SR-3M 冲锋枪',
      '野牛 冲锋枪',
      '勇士 冲锋枪'
    ],
    sniper: [
      'M700 狙击步枪',
      'AWM 狙击步枪',
      'SV-98 狙击步枪',
      'R93 狙击步枪'
    ],
    lmg: [
      'M249 轻机枪',
      'PKM 轻机枪',
      'QJB201 轻机枪',
      'M250 轻机枪'
    ],
    dmr: [
      'M14 射手步枪',
      'SR-25 射手步枪',
      'SVD 射手步枪',
      'Mini-14 射手步枪',
      'PSG-1 射手步枪',
      'SKS 射手步枪',
      'VSS 射手步枪'
    ],
    shotgun: [
      'S12K 霰弹枪',
      'M870 霰弹枪',
      'M1014 霰弹枪',
      '725 双管霰弹枪'
    ],
    pistol: [
      'G18 手枪',
      'G17 手枪',
      '93R 手枪',
      'M1911 手枪',
      'QSZ92G 手枪',
      '.357 左轮',
      '沙漠之鹰'
    ]
  };

  // 供改枪码自动分类识别的武器词典
  const WEAPON_DICTIONARY = {
    rifle: [
      'M4A1', 'K416', 'K437', 'AKM', 'AK-12', 'AK12', 'AK-74M', 'AK74M', 'AKS-74U', 'AKS74U',
      'QBZ95-1', 'QBZ95', '95式', 'SCAR-H', 'SCAR', 'AUG', 'SG552', 'AS Val', 'ASVAL',
      'ASh-12', 'ASH12', 'PTR-32', 'PTR32', 'M7', 'M16A4', 'CAR-15', 'CAR15', 'CI-19', 'CI19',
      'G3', 'KC17', 'KC-17', 'MCX', 'MK47'
    ],
    smg: [
      'Vector', '维克托', 'MP5', 'MP7', 'P90', 'SMG-45', 'SMG45', 'UZI', '乌兹',
      'QCQ171', 'SR-3M', 'SR3M', 'Bizon', '野牛', 'Vityaz', '勇士', 'MPX'
    ],
    sniper: ['M700', 'AWM', 'SV-98', 'SV98', 'R93', 'M24', 'R700'],
    lmg: ['M249', 'PKM', 'QJB201', 'M250', 'MG4'],
    dmr: ['M14', 'SR-25', 'SR25', 'SVD', 'Mini-14', 'MINI14', 'PSG-1', 'PSG1', 'SKS', 'VSS', 'MARLIN', '马林'],
    shotgun: ['S12K', 'M870', 'M1014', '725', '双管霰弹枪', 'AA-12', 'AA12'],
    pistol: [
      'G18', 'G17', '93R', 'M1911', 'QSZ92G', 'QSZ-92', '92G', '.357', '357左轮', '左轮',
      '沙漠之鹰', '沙鹰', 'Desert Eagle', 'Deagle', 'P226'
    ]
  };

  const DIFFICULTIES = {
    normal: {
      id: 'normal',
      name: '常规模式',
      shortName: '常规',
      badgeClass: 'diff-normal'
    },
    confidential: {
      id: 'confidential',
      name: '机密模式',
      shortName: '机密',
      badgeClass: 'diff-confidential'
    },
    topsecret: {
      id: 'topsecret',
      name: '绝密模式',
      shortName: '绝密',
      badgeClass: 'diff-topsecret'
    }
  };

  const DEFAULT_MAPS = [
    {
      id: 'zero-dam',
      name: '零号大坝',
      code: 'ZD-01',
      enabled: true,
      difficulties: ['normal', 'confidential'],
      enabledDifficulties: ['normal', 'confidential'],
      custom: false
    },
    {
      id: 'longbow-valley',
      name: '长弓溪谷',
      code: 'LG-02',
      enabled: true,
      difficulties: ['normal', 'confidential'],
      enabledDifficulties: ['normal', 'confidential'],
      custom: false
    },
    {
      id: 'bakhsh',
      name: '巴克什',
      code: 'BK-03',
      enabled: true,
      difficulties: ['confidential', 'topsecret'],
      enabledDifficulties: ['confidential', 'topsecret'],
      custom: false
    },
    {
      id: 'space-city',
      name: '航天基地',
      code: 'SC-04',
      enabled: true,
      difficulties: ['confidential', 'topsecret'],
      enabledDifficulties: ['confidential', 'topsecret'],
      custom: false
    },
    {
      id: 'tide-prison',
      name: '潮汐监狱',
      code: 'TP-05',
      enabled: true,
      difficulties: ['topsecret'],
      enabledDifficulties: ['topsecret'],
      custom: false
    },
    {
      id: 'az3-nuclear',
      name: 'AZ3核电站',
      code: 'AZ-06',
      enabled: true,
      difficulties: ['confidential', 'topsecret'],
      enabledDifficulties: ['confidential', 'topsecret'],
      custom: false
    }
  ];

  // 独立改枪码收藏夹的示例数据（清空后不影响抽枪系统）
  const SAMPLE_LOADOUTS = [
    {
      id: 'sample-rifle-1',
      category: 'rifle',
      weaponName: 'M4A1 突击步枪',
      fullCode: 'M4A1突击步枪-烽火地带-6FQ4AJS0B97T7MULLRJ3C',
      shortCode: '6FQ4AJS0B97T7MULLRJ3C',
      tag: '稳健半改'
    },
    {
      id: 'sample-rifle-2',
      category: 'rifle',
      weaponName: 'K416 突击步枪',
      fullCode: 'K416突击步枪-烽火地带-6FN163S03IAPJ8VB95U7E',
      shortCode: '6FN163S03IAPJ8VB95U7E',
      tag: '满改突击'
    },
    {
      id: 'sample-smg-1',
      category: 'smg',
      weaponName: 'Vector 冲锋枪',
      fullCode: 'Vector冲锋枪-烽火地带-6FLRCA803IAPJ8VB95U7E',
      shortCode: '6FLRCA803IAPJ8VB95U7E',
      tag: '近战腰射'
    },
    {
      id: 'sample-sniper-1',
      category: 'sniper',
      weaponName: 'M700 狙击步枪',
      fullCode: 'M700狙击步枪-烽火地带-6FLREDC03IAPJ8VB95U7E',
      shortCode: '6FLREDC03IAPJ8VB95U7E',
      tag: '高倍静音'
    },
    {
      id: 'sample-lmg-1',
      category: 'lmg',
      weaponName: 'QJB201 轻机枪',
      fullCode: 'QJB201轻机枪-烽火地带-6FT7U9401SGAC2U892HB2',
      shortCode: '6FT7U9401SGAC2U892HB2',
      tag: '大弹鼓架点'
    }
  ];

  global.DFRandomizerData = {
    WEAPON_CATEGORIES,
    WEAPON_ROSTER,
    WEAPON_DICTIONARY,
    DIFFICULTIES,
    DEFAULT_MAPS,
    SAMPLE_LOADOUTS
  };
})(window);
