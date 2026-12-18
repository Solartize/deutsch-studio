/**
 * Deutsch Studio - Das Leben A1
 * Dữ liệu chuẩn giáo trình Das Leben A1-A2 (Cornelsen)
 * Bao gồm: Chủ đề mặc định, Bảng biến cách (Deklination),
 * Bảng đại từ (Pronomen) và Bảng chia động từ (Konjugation).
 */

window.DEUTSCH_DATA = {
  DEFAULT_TOPICS: [
    'Essen & Trinken',
    'Obst & Gemüse',
    'Kennenlernen & Begrüßung',
    'Familie & Freunde',
    'Wohnen & Möbel',
    'Alltag & Uhrzeit',
    'Einkaufen & Geld',
    'Arbeit & Beruf',
    'Freizeit & Hobbys',
    'Reisen & Verkehr',
    'Körper & Gesundheit',
    'Kleidung & Wetter'
  ],

  DEKLINATION_TABLES: {
    nominativ: {
      title: 'Nominativ (Cách 1 - Chủ ngữ)',
      columns: ['Bestimmter Artikel', 'Unbestimmter Artikel', 'Negativartikel', 'Possessivartikel'],
      rows: [
        { label: 'Maskulin (der)', values: ['der', 'ein', 'kein', 'mein'] },
        { label: 'Feminin (die)', values: ['die', 'eine', 'keine', 'meine'] },
        { label: 'Neutral (das)', values: ['das', 'ein', 'kein', 'mein'] },
        { label: 'Plural (die)', values: ['die', 'X', 'keine', 'meine'] }
      ]
    },
    akkusativ: {
      title: 'Akkusativ (Cách 4 - Tân ngữ trực tiếp)',
      columns: ['Bestimmter Artikel', 'Unbestimmter Artikel', 'Negativartikel', 'Possessivartikel'],
      rows: [
        { label: 'Maskulin (der)', values: ['den', 'einen', 'keinen', 'meinen'] },
        { label: 'Feminin (die)', values: ['die', 'eine', 'keine', 'meine'] },
        { label: 'Neutral (das)', values: ['das', 'ein', 'kein', 'mein'] },
        { label: 'Plural (die)', values: ['die', 'X', 'keine', 'meine'] }
      ]
    },
    dativ: {
      title: 'Dativ (Cách 3 - Tân ngữ gián tiếp)',
      columns: ['Bestimmter Artikel', 'Unbestimmter Artikel', 'Negativartikel', 'Possessivartikel'],
      rows: [
        { label: 'Maskulin (der)', values: ['dem', 'einem', 'keinem', 'meinem'] },
        { label: 'Feminin (die)', values: ['der', 'einer', 'keiner', 'meiner'] },
        { label: 'Neutral (das)', values: ['dem', 'einem', 'keinem', 'meinem'] },
        { label: 'Plural (die)', values: ['den', 'X', 'keinen', 'meinen'] }
      ]
    }
  },

  DEKLINATION_POSSESSIV_TABLES: {
    nominativ: {
      title: 'Nominativ — Possessivartikel & Negativartikel (kein)',
      columns: ['kein', 'mein', 'dein', 'sein', 'ihr', 'unser', 'euer'],
      rows: [
        { label: 'Maskulin (der)', values: ['kein', 'mein', 'dein', 'sein', 'ihr', 'unser', 'euer'] },
        { label: 'Feminin (die)', values: ['keine', 'meine', 'deine', 'seine', 'ihre', 'unsere', 'eure'] },
        { label: 'Neutral (das)', values: ['kein', 'mein', 'dein', 'sein', 'ihr', 'unser', 'euer'] },
        { label: 'Plural (die)', values: ['keine', 'meine', 'deine', 'seine', 'ihre', 'unsere', 'eure'] }
      ]
    },
    akkusativ: {
      title: 'Akkusativ — Possessivartikel & Negativartikel (kein)',
      columns: ['kein', 'mein', 'dein', 'sein', 'ihr', 'unser', 'euer'],
      rows: [
        { label: 'Maskulin (der)', values: ['keinen', 'meinen', 'deinen', 'seinen', 'ihren', 'unseren', 'euren'] },
        { label: 'Feminin (die)', values: ['keine', 'meine', 'deine', 'seine', 'ihre', 'unsere', 'eure'] },
        { label: 'Neutral (das)', values: ['kein', 'mein', 'dein', 'sein', 'ihr', 'unser', 'euer'] },
        { label: 'Plural (die)', values: ['keine', 'meine', 'deine', 'seine', 'ihre', 'unsere', 'eure'] }
      ]
    },
    dativ: {
      title: 'Dativ — Possessivartikel & Negativartikel (kein)',
      columns: ['kein', 'mein', 'dein', 'sein', 'ihr', 'unser', 'euer'],
      rows: [
        { label: 'Maskulin (der)', values: ['keinem', 'meinem', 'deinem', 'seinem', 'ihrem', 'unserem', 'eurem'] },
        { label: 'Feminin (die)', values: ['keiner', 'meiner', 'deiner', 'seiner', 'ihrer', 'unserer', 'eurer'] },
        { label: 'Neutral (das)', values: ['keinem', 'meinem', 'deinem', 'seinem', 'ihrem', 'unserem', 'eurem'] },
        { label: 'Plural (die)', values: ['keinen', 'meinen', 'deinen', 'seinen', 'ihren', 'unseren', 'euren'] }
      ]
    }
  },

  PRONOUNS: ['ich', 'du', 'er/sie/es', 'wir', 'ihr', 'sie/Sie'],

  PRONOMEN_TABLE: {
    title: 'Đại từ nhân xưng & Sở hữu (Personalpronomen & Possessiv)',
    columns: [
      'Chủ ngữ (Nominativ)',
      'Tân ngữ trực tiếp (Akkusativ)',
      'Tân ngữ gián tiếp (Dativ)',
      'Sở hữu (Possessiv)'
    ],
    rows: [
      { label: 'Tôi', values: ['ich', 'mich', 'mir', 'mein'] },
      { label: 'Bạn (thân)', values: ['du', 'dich', 'dir', 'dein'] },
      { label: 'Anh ấy / Nó (đực)', values: ['er', 'ihn', 'ihm', 'sein'] },
      { label: 'Nó (trung)', values: ['es', 'es', 'ihm', 'sein'] },
      { label: 'Cô ấy / Nó (cái)', values: ['sie', 'sie', 'ihr', 'ihr'] },
      { label: 'Chúng tôi', values: ['wir', 'uns', 'uns', 'unser'] },
      { label: 'Các bạn', values: ['ihr', 'euch', 'euch', 'euer'] },
      { label: 'Họ', values: ['sie', 'sie', 'ihnen', 'ihr'] },
      { label: 'Ngài / Quý vị (lịch sự)', values: ['Sie', 'Sie', 'Ihnen', 'Ihr'], caseSensitive: true }
    ]
  },

  DEFAULT_VERB_SETS: [
    {
      id: 'set-1',
      name: 'Bộ 1: Bất quy tắc & Khuyết thiếu cơ bản',
      tense: 'praesens',
      isBuiltIn: true,
      verbs: ['fahren', 'waren', 'hatten', 'können', 'müssen', 'dürfen', 'sollen', 'wollen'],
      rows: {
        'ich': ['fahre', 'war', 'hatte', 'kann', 'muss', 'darf', 'soll', 'will'],
        'du': ['fährst', 'warst', 'hattest', 'kannst', 'musst', 'darfst', 'sollst', 'willst'],
        'er/sie/es': ['fährt', 'war', 'hatte', 'kann', 'muss', 'darf', 'soll', 'will'],
        'wir': ['fahren', 'waren', 'hatten', 'können', 'müssen', 'dürfen', 'sollen', 'wollen'],
        'ihr': ['fahrt', 'wart', 'hattet', 'könnt', 'müsst', 'dürft', 'sollt', 'wollt'],
        'sie/Sie': ['fahren', 'waren', 'hatten', 'können', 'müssen', 'dürfen', 'sollen', 'wollen']
      }
    },
    {
      id: 'set-2',
      name: 'Bộ 2: Đổi nguyên âm (a → ä, e → i/ie)',
      tense: 'praesens',
      isBuiltIn: true,
      verbs: ['schlafen', 'lesen', 'sprechen', 'essen', 'geben', 'nehmen'],
      rows: {
        'ich': ['schlafe', 'lese', 'spreche', 'esse', 'gebe', 'nehme'],
        'du': ['schläfst', 'liest', 'sprichst', 'isst', 'gibst', 'nimmst'],
        'er/sie/es': ['schläft', 'liest', 'spricht', 'isst', 'gibt', 'nimmt'],
        'wir': ['schlafen', 'lesen', 'sprechen', 'essen', 'geben', 'nehmen'],
        'ihr': ['schlaft', 'lest', 'sprecht', 'esst', 'gebt', 'nehmt'],
        'sie/Sie': ['schlafen', 'lesen', 'sprechen', 'essen', 'geben', 'nehmen']
      }
    },
    {
      id: 'set-3',
      name: 'Bộ 3: Động từ tách A1 (Trennbare Verben)',
      tense: 'praesens',
      isBuiltIn: true,
      verbs: ['einkaufen', 'aufstehen', 'fernsehen', 'mitkommen'],
      rows: {
        'ich': ['kaufe ein', 'stehe auf', 'sehe fern', 'komme mit'],
        'du': ['kaufst ein', 'stehst auf', 'siehst fern', 'kommst mit'],
        'er/sie/es': ['kauft ein', 'steht auf', 'sieht fern', 'kommt mit'],
        'wir': ['kaufen ein', 'stehen auf', 'sehen fern', 'kommen mit'],
        'ihr': ['kauft ein', 'steht auf', 'seht fern', 'kommt mit'],
        'sie/Sie': ['kaufen ein', 'stehen auf', 'sehen fern', 'kommen mit']
      }
    },
    {
      id: 'set-perfekt-1',
      name: 'Perfekt 1: Động từ thông dụng A1 (haben/sein + Partizip II)',
      tense: 'perfekt',
      layout: 'perfekt',
      isBuiltIn: true,
      columns: ['Trợ động từ (haben / sein)', 'Partizip II'],
      perfektRows: [
        { label: 'machen (làm)', values: ['haben', 'gemacht'] },
        { label: 'kaufen (mua)', values: ['haben', 'gekauft'] },
        { label: 'lernen (học)', values: ['haben', 'gelernt'] },
        { label: 'arbeiten (làm việc)', values: ['haben', 'gearbeitet'] },
        { label: 'gehen (đi bộ)', values: ['sein', 'gegangen'] },
        { label: 'fahren (lái xe / đi xe)', values: ['sein', 'gefahren'] },
        { label: 'kommen (đến)', values: ['sein', 'gekommen'] },
        { label: 'essen (ăn)', values: ['haben', 'gegessen'] },
        { label: 'trinken (uống)', values: ['haben', 'getrunken'] },
        { label: 'schlafen (ngủ)', values: ['haben', 'geschlafen'] }
      ]
    },
    {
      id: 'set-perfekt-2',
      name: 'Perfekt 2: Động từ tách & bất quy tắc A1-A2',
      tense: 'perfekt',
      layout: 'perfekt',
      isBuiltIn: true,
      columns: ['Trợ động từ (haben / sein)', 'Partizip II'],
      perfektRows: [
        { label: 'aufstehen (thức dậy)', values: ['sein', 'aufgestanden'] },
        { label: 'einkaufen (đi mua sắm)', values: ['haben', 'eingekauft'] },
        { label: 'anrufen (gọi điện)', values: ['haben', 'angerufen'] },
        { label: 'fernsehen (xem tivi)', values: ['haben', 'ferngesehen'] },
        { label: 'bleiben (ở lại)', values: ['sein', 'geblieben'] },
        { label: 'fliegen (bay)', values: ['sein', 'geflogen'] },
        { label: 'sprechen (nói)', values: ['haben', 'gesprochen'] },
        { label: 'nehmen (lấy / dùng)', values: ['haben', 'genommen'] },
        { label: 'finden (tìm thấy)', values: ['haben', 'gefunden'] },
        { label: 'telefonieren (nói chuyện ĐT)', values: ['haben', 'telefoniert'] }
      ]
    },
    {
      id: 'set-praeteritum-1',
      name: 'Präteritum: sein, haben & Modalverben (A1-A2)',
      tense: 'praeteritum',
      isBuiltIn: true,
      verbs: ['sein', 'haben', 'können', 'müssen', 'dürfen', 'sollen', 'wollen', 'mögen'],
      rows: {
        'ich': ['war', 'hatte', 'konnte', 'musste', 'durfte', 'sollte', 'wollte', 'mochte'],
        'du': ['warst', 'hattest', 'konntest', 'musstest', 'durftest', 'solltest', 'wolltest', 'mochtest'],
        'er/sie/es': ['war', 'hatte', 'konnte', 'musste', 'durfte', 'sollte', 'wollte', 'mochte'],
        'wir': ['waren', 'hatten', 'konnten', 'mussten', 'durften', 'sollten', 'wollten', 'mochten'],
        'ihr': ['wart', 'hattet', 'konntet', 'musstet', 'durftet', 'solltet', 'wolltet', 'mochtet'],
        'sie/Sie': ['waren', 'hatten', 'konnten', 'mussten', 'durften', 'sollten', 'wollten', 'mochten']
      }
    }
  ]
};
