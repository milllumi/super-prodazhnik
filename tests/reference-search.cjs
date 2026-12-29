const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../reference.js','utf8');
const search=source.slice(source.indexOf('const searchAliases ='),source.indexOf('/* Demo category management.'));
const {kbBuildIndex}=vm.runInNewContext(search+';({kbBuildIndex})');
const sample={
  "cats": [
    [
      "all",
      "Все темы",
      "◈"
    ],
    [
      "services",
      "Услуги",
      "⚙"
    ],
    [
      "sim",
      "SIM и связь",
      "▣"
    ],
    [
      "devices",
      "Устройства",
      "▯"
    ],
    [
      "sales",
      "Продажи",
      "↗"
    ]
  ],
  "data": [
    {
      "id": 1,
      "cat": "services",
      "type": "video",
      "title": "Настройка пакетных услуг",
      "summary": "Короткий обзор действий на экране устройства.",
      "body": "Проверить запрос клиента.\nОткрыть актуальную инструкцию оператора.\nПроверить результат вместе с клиентом.",
      "status": "published"
    },
    {
      "id": 2,
      "cat": "sim",
      "type": "video",
      "title": "Как подключить eSIM",
      "summary": "Порядок действий и подготовка устройства.",
      "body": "Уточнить модель устройства.\nСверить условия с актуальной инструкцией.\nПроверить подключение.",
      "status": "published"
    },
    {
      "id": 3,
      "cat": "devices",
      "type": "article",
      "title": "Перенос данных на новый смартфон",
      "summary": "Что подготовить до начала и как проверить результат.",
      "body": "Уточнить какие данные нужно перенести.\nИспользовать официальные инструменты производителя.\nПроверить результат с клиентом.",
      "status": "published"
    },
    {
      "id": 4,
      "cat": "sales",
      "type": "article",
      "title": "Комбо: что предложить клиенту",
      "summary": "Подбор предложения по потребности клиента.",
      "body": "Уточнить потребность.\nСверить актуальные условия акции.\nОбъяснить итоговую стоимость.",
      "status": "published"
    },
    {
      "id": 5,
      "cat": "sim",
      "type": "article",
      "title": "Перенос номера · MNP",
      "summary": "Краткая памятка по навигации и документам.",
      "body": "Проверить действующие условия оператора.\nСверить данные клиента по регламенту.\nОбъяснить следующий шаг.",
      "status": "published"
    },
    {
      "id": 6,
      "cat": "devices",
      "type": "video",
      "title": "Первичная настройка Android",
      "summary": "Обзор базовой настройки и проверки.",
      "body": "Сверить запрос клиента.\nНастроить только согласованные параметры.\nПроверить работоспособность.",
      "status": "published"
    },
    {
      "id": 7,
      "cat": "services",
      "type": "article",
      "title": "Настройка мобильного интернета",
      "summary": "Что проверить, если интернет не работает.",
      "body": "Проверить выбранную SIM.\nПроверить мобильные данные.\nСверить настройки с инструкцией оператора.",
      "status": "published"
    },
    {
      "id": 8,
      "cat": "sales",
      "type": "video",
      "title": "Как презентовать пакет услуг",
      "summary": "Пример структуры диалога с клиентом.",
      "body": "Уточнить потребность клиента.\nПредложить решение подходящей комплектации.\nОбъяснить условия.",
      "status": "published"
    },
    {
      "id": 9,
      "cat": "services",
      "type": "article",
      "title": "Новая памятка для салона",
      "summary": "Демонстрационный черновик",
      "body": "Внести проверенный текст до публикации.",
      "status": "draft"
    }
  ]
};
const categories=x=>sample.cats.find(c=>c[0]===x.cat)[1];
const pub=sample.data.filter(x=>x.status==='published');
// Match the actual renderCatalog contract: one published catalogue index; query only when nonblank.
const index=kbBuildIndex(pub,categories);
const kbSearch=(list,q)=>q.trim()?index.searchDetailed(list,q,{originalOnly:false}).items:list;
let n=0;
function expect(q,id){let result=kbSearch(pub,q,categories);assert.equal(result[0]?.id,id, q+' → '+result.map(x=>x.title).join(', '));n++;}
function includes(q,id){assert(kbSearch(pub,q,categories).some(x=>x.id===id),q);n++}
function empty(q){assert.equal(kbSearch(pub,q,categories).length,0,q);n++}
for (const q of ['eSIM','ESIM','есим','эсим','e-сим','е-сим','электронная сим','виртуальная сим','как подключить есим','подключить ESIM','есим подключить','esmi'])expect(q,2);
for(const q of ['MNP','mnp','мнп','перенос номера','сохранение номера','смена оператора','перенос номра'])expect(q,5);
for(const q of ['комбо','Combo'])expect(q,4);
// Search D intentionally superseded blanket 'комплект' → Combo. Keep the opposite guard.
assert(!kbSearch(pub,'комплект',categories).some(x=>x.id===4),'literal комплект must not alias Combo');n++;
for(const q of ['андроид','Android','андроит'])expect(q,6);
for(const q of ['перенос данных','копирование данных','перемещение данных','на новый телефон','смартфон'])expect(q,3);
for(const q of ['пакетные услуги','пакет услуг','настройка пакета','настроить пакетные услуги'])includes(q,1);
for(const q of ['мобильный интернет','интернет','internet'])expect(q,7);
for(const q of ['тарифы луны','абракадабра','Новая памятка для салона','как','снегопад'])empty(q);
includes('ПРОВЕРИТЬ РАБОТОСПОСОБНОСТЬ',6);
assert.equal(kbSearch(pub.filter(x=>x.cat==='devices'),'esim',categories).length,0);n++;
assert.equal(kbSearch(pub.filter(x=>x.type==='article'),'esim',categories).length,0);n++;
const custom={id:100,title:'Тестовая инструкция',cat:'services',summary:'Демо',body:'Текст',keywords:'спутник Starlink',status:'published'};
const customList=[...pub,custom],customIndex=kbBuildIndex(customList,categories);
assert.equal(customIndex.searchDetailed(customList,'starlink').items[0].id,100);n++;
assert.equal(customIndex.searchDetailed(customList,'спутник').items[0].id,100);n++;
const unpub=[...pub,{...custom,status:'draft'}];assert.equal(kbBuildIndex(unpub,categories).searchDetailed(unpub,'starlink').items.length,0);n++;
assert.equal(kbSearch(pub,'',categories).length,pub.length);n++;

/* Exact 21 approved Search B/C acceptance cases retained in Search D (semantic engine only).
 * Source fixture archive and native evidence pinned in SOURCE-PROVENANCE.json; no live data. */
const approved={
  "items": [
    [
      "charger",
      "equip",
      "article",
      "Комплект зарядного устройства",
      "Подключение адаптера",
      "Зарядный блок и кабель",
      "",
      ""
    ],
    [
      "box",
      "equip",
      "article",
      "Что входит в комплект поставки",
      "",
      "Упаковка аксессуаров",
      "",
      ""
    ],
    [
      "coverall",
      "equip",
      "article",
      "Комбинезон рабочий",
      "",
      "Спецодежда для склада",
      "",
      ""
    ],
    [
      "operator",
      "sim",
      "article",
      "Сохранение номера при смене оператора",
      "",
      "Пошаговая инструкция",
      "",
      ""
    ],
    [
      "postpaid",
      "sim",
      "article",
      "Постоплатный договор",
      "",
      "Обслуживание клиента",
      "",
      ""
    ],
    [
      "document",
      "sim",
      "article",
      "Документы клиента",
      "",
      "Проверка паспорта",
      "",
      ""
    ],
    [
      "billing",
      "service",
      "article",
      "Пакет документов и платёжная услуга",
      "",
      "Тарифный архив",
      "",
      ""
    ],
    [
      "sim",
      "sim",
      "article",
      "Замена SIM карты",
      "",
      "Проверка старой карты",
      "",
      ""
    ],
    [
      "esim",
      "sim",
      "article",
      "Активация eSIM",
      "",
      "QR и настройки",
      "",
      ""
    ],
    [
      "mnp",
      "sim",
      "article",
      "МНП: порядок переноса номера",
      "",
      "Регистрация переноса",
      "",
      ""
    ],
    [
      "transfer",
      "equip",
      "article",
      "Перенос данных",
      "",
      "Копирование файлов и контактов",
      "",
      ""
    ],
    [
      "combo",
      "service",
      "video",
      "Комбо для клиента",
      "",
      "Комбинированное предложение",
      "",
      ""
    ],
    [
      "package",
      "service",
      "article",
      "Пакет услуг для клиента",
      "",
      "Подключение пакетных услуг",
      "",
      ""
    ],
    [
      "credit",
      "service",
      "article",
      "Оформление кредита",
      "",
      "Банковская заявка",
      "",
      ""
    ],
    [
      "installment",
      "service",
      "article",
      "Оформление рассрочки",
      "",
      "Безналичная заявка",
      "",
      ""
    ],
    [
      "keyword",
      "equip",
      "article",
      "Памятка по устройству",
      "лазурныймаяк, инструкция",
      "Обзор аксессуаров",
      "",
      ""
    ],
    [
      "body",
      "equip",
      "article",
      "Памятка по настройкам",
      "",
      "Устройство",
      "Включение умного датчика",
      ""
    ],
    [
      "draft-only",
      "service",
      "article",
      "Служебная тайнаяполка",
      "тайныйкристалл",
      "Не опубликовано",
      "Секретный текст скрытосимвол",
      "draft"
    ]
  ],
  "cases": [
    [
      "combo",
      "комбо",
      [
        "combo"
      ],
      [
        "charger",
        "box",
        "coverall"
      ],
      false,
      "combo"
    ],
    [
      "Combo",
      "Combo",
      [
        "combo"
      ],
      [
        "charger",
        "box",
        "coverall"
      ],
      false,
      "combo"
    ],
    [
      "mnp-direct",
      "МНП",
      [
        "mnp",
        "operator"
      ],
      [
        "transfer"
      ],
      false,
      "mnp"
    ],
    [
      "mnp-layout",
      "ьтз",
      [
        "mnp"
      ],
      [
        "transfer"
      ],
      true,
      null
    ],
    [
      "combo-comma-layout",
      "rjv,j",
      [
        "combo"
      ],
      [
        "charger",
        "box",
        "coverall"
      ],
      true,
      null
    ],
    [
      "mixed-mnp-1",
      "MНП",
      [
        "mnp"
      ],
      [
        "transfer"
      ],
      true,
      null
    ],
    [
      "mixed-mnp-2",
      "MNП",
      [
        "mnp"
      ],
      [
        "transfer"
      ],
      true,
      null
    ],
    [
      "mixed-sim",
      "замена SИМ",
      [
        "sim"
      ],
      [
        "esim"
      ],
      true,
      null
    ],
    [
      "installment-verb",
      "как оформить рассрочку",
      [
        "installment"
      ],
      [
        "credit"
      ],
      false,
      "installment"
    ],
    [
      "package-phrase",
      "пакет услуг",
      [
        "package"
      ],
      [
        "billing"
      ],
      false,
      "package"
    ],
    [
      "literal-kit",
      "комплект",
      [
        "charger",
        "box"
      ],
      [
        "combo",
        "coverall"
      ],
      false,
      null
    ],
    [
      "coverall-not-combo",
      "комбинезон",
      [
        "coverall"
      ],
      [
        "combo"
      ],
      false,
      "coverall"
    ],
    [
      "credit-not-installment",
      "кредит",
      [
        "credit"
      ],
      [
        "installment"
      ],
      false,
      "credit"
    ],
    [
      "quoted-transfer",
      "«перенос данных»",
      [
        "transfer"
      ],
      [
        "mnp",
        "operator"
      ],
      false,
      "transfer"
    ],
    [
      "title-only",
      "постоплатный",
      [
        "postpaid"
      ],
      [
        "document"
      ],
      false,
      "postpaid"
    ],
    [
      "keywords",
      "лазурныймаяк",
      [
        "keyword"
      ],
      [
        "draft-only"
      ],
      false,
      "keyword"
    ],
    [
      "rich-body",
      "умного датчика",
      [
        "body"
      ],
      [
        "draft-only"
      ],
      false,
      "body"
    ],
    [
      "draft-title",
      "тайнаяполка",
      [],
      [
        "draft-only"
      ],
      false,
      null
    ],
    [
      "draft-keywords",
      "тайныйкристалл",
      [],
      [
        "draft-only"
      ],
      false,
      null
    ],
    [
      "draft-body",
      "скрытосимвол",
      [],
      [
        "draft-only"
      ],
      false,
      null
    ],
    [
      "draft-near",
      "тайнаяполк",
      [],
      [
        "draft-only"
      ],
      false,
      null
    ]
  ]
};
const oldDItems=approved.items.map(([id,cat,type,title,keywords,summary,body,status])=>({id,cat,type,title,keywords,summary,body,status:status||'published'}));
const catName=x=>({equip:'Устройства',sim:'SIM и связь',service:'Услуги'})[x.cat]||'';
const dPublished=oldDItems.filter(x=>x.status==='published'),dIndex=kbBuildIndex(dPublished,catName);
for(const [label,query,must,forbid,corrected,top] of approved.cases){
 const result=dIndex.searchDetailed(dPublished,query,{originalOnly:false}),ids=result.items.map(x=>x.id);
 assert(must.every(id=>ids.includes(id)),label+' required '+must.join(',')+' -> '+ids.join(','));
 assert(forbid.every(id=>!ids.includes(id)),label+' excluded '+forbid.join(',')+' -> '+ids.join(','));
 if(corrected!==null)assert.equal(!!result.correction,corrected,label+' correction');
 if(top)assert.equal(ids[0],top,label+' top');
 n++;
}
// The same literal query must respect current category/type filtering and not be corrected to Combo.
const kitScope=dPublished.filter(x=>x.cat==='equip');
const lit=dIndex.searchDetailed(kitScope,'комплект',{originalOnly:true});
assert(lit.items.some(x=>x.id==='charger')&&lit.items.some(x=>x.id==='box')&&!lit.items.some(x=>x.id==='combo'));n++;
assert.equal(lit.correction,null);n++;
assert(!dIndex.searchDetailed(dPublished.filter(x=>x.cat==='service'),'комплект',{originalOnly:true}).items.some(x=>x.id==='combo'));n++;
console.log(n+' search checks passed');
