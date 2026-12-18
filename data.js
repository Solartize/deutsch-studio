/**
 * Deutsch Studio - Das Leben A1
 * Dữ liệu mẫu chuẩn giáo trình Das Leben A1 (Cornelsen)
 * Bao gồm: Chủ đề, 30+ từ vựng mẫu, Bảng biến cách (Deklination),
 * Bảng chia động từ (Konjugation) và 6 cấu trúc ngữ pháp cốt lõi kèm 5 câu luyện dịch.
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

  SAMPLE_VOCAB: [
    { article: 'der', word: 'Apfel', plural: 'die Äpfel', meaning: 'quả táo', type: 'Danh từ', topic: 'Obst & Gemüse', einheit: 'Einheit 4', note: 'Số nhiều đổi a → ä (der Apfel -> die Äpfel)' },
    { article: 'die', word: 'Banane', plural: 'die Bananen', meaning: 'quả chuối', type: 'Danh từ', topic: 'Obst & Gemüse', einheit: 'Einheit 4', note: 'Danh từ kết thúc bằng -e thường là giống cái (die)' },
    { article: 'das', word: 'Brot', plural: 'die Brote', meaning: 'bánh mì ổ', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Bánh mì ổ lớn là das Brot, bánh mì nhỏ là das Brötchen' },
    { article: 'das', word: 'Brötchen', plural: 'die Brötchen', meaning: 'bánh mì tròn nhỏ', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Hậu tố -chen luôn đi với mạo từ das' },
    { article: 'der', word: 'Käse', plural: 'die Käse', meaning: 'phô mai', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Ngoại lệ: kết thúc bằng -e nhưng là giống đực (der Käse)' },
    { article: 'die', word: 'Tomate', plural: 'die Tomaten', meaning: 'quả cà chua', type: 'Danh từ', topic: 'Obst & Gemüse', einheit: 'Einheit 4', note: 'Số nhiều thêm -n' },
    { article: 'das', word: 'Frühstück', plural: 'die Frühstücke', meaning: 'bữa sáng', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Động từ tương ứng: frühstücken (ăn sáng)' },
    { article: 'die', word: 'Kartoffel', plural: 'die Kartoffeln', meaning: 'khoai tây', type: 'Danh từ', topic: 'Obst & Gemüse', einheit: 'Einheit 4', note: 'Món phổ biến ở Đức: Pommes / Kartoffelsalat' },
    { article: 'der', word: 'Kaffee', plural: 'die Kaffees', meaning: 'cà phê', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Đồ uống nóng: der Kaffee, der Tee' },
    { article: 'der', word: 'Tee', plural: 'die Tees', meaning: 'trà', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Cùng nhóm der với der Kaffee' },
    { article: 'das', word: 'Wasser', plural: '-', meaning: 'nước lọc', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Danh từ không đếm được ở A1: ein Glas Wasser' },
    { article: 'die', word: 'Milch', plural: '-', meaning: 'sữa', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Danh từ không đếm được (chỉ có số ít)' },
    { article: 'das', word: 'Ei', plural: 'die Eier', meaning: 'quả trứng', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Số nhiều thêm -er: ein Ei, zwei Eier' },
    { article: 'der', word: 'Fisch', plural: 'die Fische', meaning: 'cá', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Ich esse gern Fisch.' },
    { article: 'das', word: 'Fleisch', plural: '-', meaning: 'thịt', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Không đếm được, đi với mạo từ das' },
    { article: 'die', word: 'Orange', plural: 'die Orangen', meaning: 'quả cam', type: 'Danh từ', topic: 'Obst & Gemüse', einheit: 'Einheit 4', note: 'Nước cam là der Orangensaft' },
    { article: 'der', word: 'Salat', plural: 'die Salate', meaning: 'món xà lách / salad', type: 'Danh từ', topic: 'Obst & Gemüse', einheit: 'Einheit 4', note: 'Ich nehme einen Salat.' },
    { article: 'die', word: 'Suppe', plural: 'die Suppen', meaning: 'món súp / canh', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Kết thúc bằng -e -> die' },
    { article: 'der', word: 'Kuchen', plural: 'die Kuchen', meaning: 'bánh ngọt', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Số ít và số nhiều viết giống nhau' },
    { article: 'die', word: 'Butter', plural: '-', meaning: 'bơ', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Brot mit Butter' },
    { article: 'der', word: 'Zucker', plural: '-', meaning: 'đường', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Kaffee mit Milch und Zucker' },
    { article: 'das', word: 'Salz', plural: 'die Salze', meaning: 'muối', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Thường đi cặp: Salz und Pfeffer' },
    { article: 'die', word: 'Gurke', plural: 'die Gurken', meaning: 'quả dưa chuột', type: 'Danh từ', topic: 'Obst & Gemüse', einheit: 'Einheit 4', note: 'Kết thúc bằng -e -> die' },
    { article: 'die', word: 'Zwiebel', plural: 'die Zwiebeln', meaning: 'củ hành tây', type: 'Danh từ', topic: 'Obst & Gemüse', einheit: 'Einheit 4', note: 'Số nhiều thêm -n' },
    { article: 'das', word: 'Gemüse', plural: '-', meaning: 'rau củ (nói chung)', type: 'Danh từ', topic: 'Obst & Gemüse', einheit: 'Einheit 4', note: 'Danh từ tập hợp bắt đầu bằng Ge- thường là das' },
    { article: 'das', word: 'Obst', plural: '-', meaning: 'trái cây (nói chung)', type: 'Danh từ', topic: 'Obst & Gemüse', einheit: 'Einheit 4', note: 'Không đếm được, chỉ dùng số ít' },
    { article: 'der', word: 'Saft', plural: 'die Säfte', meaning: 'nước ép trái cây', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Số nhiều đổi a → ä + e (die Säfte)' },
    { article: 'die', word: 'Wurst', plural: 'die Würste', meaning: 'xúc xích', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Số nhiều đổi u → ü + e (die Würste)' },
    { article: 'der', word: 'Reis', plural: '-', meaning: 'cơm / gạo', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Hähnchen mit Reis' },
    { article: 'Plural', word: 'Nudeln', plural: 'die Nudeln', meaning: 'mì ống / mì sợi', type: 'Danh từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Thường dùng ở dạng số nhiều: die Nudeln' },
    { article: '', word: 'einkaufen', plural: '-', meaning: 'đi mua sắm', type: 'Động từ', topic: 'Einkaufen & Geld', einheit: 'Einheit 4', note: 'Động từ tách: Ich kaufe im Supermarkt ein.' },
    { article: '', word: 'lecker', plural: '-', meaning: 'ngon miệng', type: 'Tính từ', topic: 'Essen & Trinken', einheit: 'Einheit 4', note: 'Das Essen ist sehr lecker!' }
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
  ],

  SAMPLE_GRAMMAR: [
    {
      id: 'gram-1',
      title: 'Chia động từ hiện tại (Präsens)',
      formula: 'Stamm + -e (ich) / -st (du) / -t (er,sie,es,ihr) / -en (wir,sie,Sie)',
      explanation: 'Bỏ đuôi -en của động từ nguyên mẫu để lấy gốc từ (Stamm), sau đó gắn đuôi chia theo từng ngôi. Lưu ý các động từ có gốc kết thúc bằng -t, -d (như arbeiten) sẽ thêm -e- ở ngôi du, er/sie/es, ihr.',
      einheit: 'Einheit 1',
      examples: [
        'Ich lerne Deutsch. — Tôi học tiếng Đức.',
        'Du wohnst in Berlin. — Bạn sống ở Berlin.',
        'Er arbeitet heute. — Anh ấy làm việc hôm nay.'
      ],
      mastered: false,
      sentences: [
        { vi: 'Tôi học tiếng Đức.', de: 'Ich lerne Deutsch.' },
        { vi: 'Bạn sống ở Munich.', de: 'Du wohnst in München.' },
        { vi: 'Cô ấy uống cà phê.', de: 'Sie trinkt Kaffee.' },
        { vi: 'Chúng tôi mua táo.', de: 'Wir kaufen Äpfel.' },
        { vi: 'Các bạn làm việc ở đâu?', de: 'Wo arbeitet ihr?' }
      ]
    },
    {
      id: 'gram-2',
      title: 'Trật tự từ V2 & Câu hỏi (W-Fragen / Ja-Nein-Fragen)',
      formula: 'Aussagesatz: Pos 1 + Verb (Pos 2) + ... | W-Frage: W-Wort + Verb (Pos 2) + Subjekt | Ja/Nein: Verb (Pos 1) + Subjekt + ...?',
      explanation: 'Trong câu trần thuật và câu hỏi có từ để hỏi (W-Fragen), động từ đã chia luôn đứng ở vị trí số 2 (V2). Trong câu hỏi Có/Không (Ja-Nein-Fragen), động từ đã chia đảo lên đứng ở vị trí số 1.',
      einheit: 'Einheit 2',
      examples: [
        'Heute lerne ich Deutsch. — Hôm nay tôi học tiếng Đức.',
        'Woher kommen Sie? — Ngài đến từ đâu?',
        'Hast du Zeit? — Bạn có thời gian không?'
      ],
      mastered: false,
      sentences: [
        { vi: 'Hôm nay tôi đi siêu thị.', de: 'Heute gehe ich in den Supermarkt.' },
        { vi: 'Bạn đến từ đâu?', de: 'Woher kommst du?' },
        { vi: 'Bạn có nói tiếng Đức không?', de: 'Sprichst du Deutsch?' },
        { vi: 'Tên của ngài là gì?', de: 'Wie heißen Sie?' },
        { vi: 'Vào buổi sáng tôi ăn bánh mì.', de: 'Am Morgen esse ich Brot.' }
      ]
    },
    {
      id: 'gram-3',
      title: 'Mạo từ Cách 1 & Cách 4 (Nominativ & Akkusativ)',
      formula: 'Subjekt (Nom) + Verb + Objekt (Akk) | Maskulin: der -> den, ein -> einen, kein -> keinen',
      explanation: 'Khi danh từ làm tân ngữ trực tiếp (trả lời cho câu hỏi Wen/Was?) sau các động từ như haben, brauchen, suchen, kaufen, essen, trinken, chỉ có giống đực (Maskulin) thay đổi: der → den, ein → einen, kein → keinen. Giống cái, trung và số nhiều giữ nguyên.',
      einheit: 'Einheit 4',
      examples: [
        'Ich kaufe einen Apfel. — Tôi mua một quả táo.',
        'Er hat den Schlüssel. — Anh ấy có chiếc chìa khóa.',
        'Wir brauchen eine Tomate und ein Brot. — Chúng tôi cần một quả cà chua và một ổ bánh mì.'
      ],
      mastered: false,
      sentences: [
        { vi: 'Tôi mua một quả táo.', de: 'Ich kaufe einen Apfel.' },
        { vi: 'Anh ấy uống cà phê.', de: 'Er trinkt den Kaffee.' },
        { vi: 'Tôi không có thời gian.', de: 'Ich habe keine Zeit.' },
        { vi: 'Cô ấy cần một ổ bánh mì.', de: 'Sie braucht ein Brot.' },
        { vi: 'Chúng tôi tìm chiếc bàn.', de: 'Wir suchen den Tisch.' }
      ]
    },
    {
      id: 'gram-4',
      title: 'Động từ khuyết thiếu (Modalverben)',
      formula: 'Subjekt + Modalverb (chia ở Pos 2) + ... + Infinitiv (nguyên mẫu ở cuối câu)',
      explanation: 'Các động từ khuyết thiếu (können, müssen, wollen, dürfen, sollen, möchten) được chia ở vị trí số 2 (ngôi ich và er/sie/es chia giống nhau và không có đuôi). Động từ chính giữ nguyên mẫu và đẩy xuống cuối câu (Satzklammer).',
      einheit: 'Einheit 7',
      examples: [
        'Ich kann gut kochen. — Tôi có thể nấu ăn ngon.',
        'Du musst heute lernen. — Hôm nay bạn phải học bài.',
        'Wir wollen nach Berlin fahren. — Chúng tôi muốn đi tới Berlin.'
      ],
      mastered: false,
      sentences: [
        { vi: 'Tôi có thể nói tiếng Đức.', de: 'Ich kann Deutsch sprechen.' },
        { vi: 'Hôm nay tôi phải làm việc.', de: 'Ich muss heute arbeiten.' },
        { vi: 'Bạn có muốn ăn bánh ngọt không?', de: 'Willst du Kuchen essen?' },
        { vi: 'Ở đây người ta không được hút thuốc.', de: 'Hier darf man nicht rauchen.' },
        { vi: 'Chúng tôi muốn uống trà.', de: 'Wir möchten Tee trinken.' }
      ]
    },
    {
      id: 'gram-5',
      title: 'Động từ tách (Trennbare Verben)',
      formula: 'Subjekt + Verbstamm (chia ở Pos 2) + ... + Präfix (tiền tố ở cuối câu)',
      explanation: 'Với động từ tách (einkaufen, aufstehen, fernsehen, anrufen, mitkommen...), phần động từ gốc được chia ở vị trí số 2, còn tiền tố (ein-, auf-, fern-, an-, mit-...) bị tách ra và đứng ở cuối câu.',
      einheit: 'Einheit 5',
      examples: [
        'Ich stehe um 7 Uhr auf. — Tôi thức dậy lúc 7 giờ.',
        'Wir kaufen im Supermarkt ein. — Chúng tôi đi mua sắm ở siêu thị.',
        'Sie sieht am Abend fern. — Cô ấy xem tivi vào buổi tối.'
      ],
      mastered: false,
      sentences: [
        { vi: 'Tôi thức dậy lúc 7 giờ.', de: 'Ich stehe um sieben Uhr auf.' },
        { vi: 'Hôm nay tôi đi mua sắm.', de: 'Heute kaufe ich ein.' },
        { vi: 'Anh ấy xem tivi vào buổi tối.', de: 'Er sieht am Abend fern.' },
        { vi: 'Bạn có đi cùng không?', de: 'Kommst du mit?' },
        { vi: 'Tôi gọi điện cho bạn vào ngày mai.', de: 'Ich rufe dich morgen an.' }
      ]
    },
    {
      id: 'gram-6',
      title: 'Phủ định với nicht và kein (Negation)',
      formula: 'kein/keine/keinen + Nomen (không mạo từ hoặc ein) | Verb / Adjektiv / bestimmte Nomen + nicht',
      explanation: 'Dùng "kein" (chia giống như ein) để phủ định danh từ đi với mạo từ không xác định (ein/eine) hoặc không có mạo từ. Dùng "nicht" để phủ định động từ, tính từ, trạng từ, tên riêng hoặc danh từ có mạo từ xác định (der/die/das/mein...).',
      einheit: 'Einheit 4',
      examples: [
        'Ich trinke keinen Kaffee. — Tôi không uống cà phê.',
        'Das Essen ist nicht teuer. — Món ăn không đắt.',
        'Ich komme heute nicht. — Hôm nay tôi không đến.'
      ],
      mastered: false,
      sentences: [
        { vi: 'Tôi không uống cà phê.', de: 'Ich trinke keinen Kaffee.' },
        { vi: 'Đây không phải là quả táo.', de: 'Das ist kein Apfel.' },
        { vi: 'Hôm nay anh ấy không làm việc.', de: 'Er arbeitet heute nicht.' },
        { vi: 'Món súp không ngon.', de: 'Die Suppe ist nicht lecker.' },
        { vi: 'Chúng tôi không mua phô mai.', de: 'Wir kaufen keinen Käse.' }
      ]
    }
  ]
};
