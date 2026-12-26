const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../reference.js','utf8');
const search=source.slice(source.indexOf('const searchAliases ='),source.indexOf('/* Demo category management.'));
const {kbSearch,kbTokens,kbEdit}=vm.runInNewContext(search+';({kbSearch,kbTokens,kbEdit})');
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
let n=0;
function expect(q,id){let result=kbSearch(pub,q,categories);assert.equal(result[0]?.id,id, q+' → '+result.map(x=>x.title).join(', '));n++;}
function includes(q,id){assert(kbSearch(pub,q,categories).some(x=>x.id===id),q);n++}
function empty(q){assert.equal(kbSearch(pub,q,categories).length,0,q);n++}
for (const q of ['eSIM','ESIM','есим','эсим','e-сим','е-сим','электронная сим','виртуальная сим','как подключить есим','подключить ESIM','есим подключить','esmi'])expect(q,2);
for(const q of ['MNP','mnp','мнп','перенос номера','сохранение номера','смена оператора','перенос номра'])expect(q,5);
for(const q of ['комбо','Combo','комплект'])expect(q,4);
for(const q of ['андроид','Android','андроит'])expect(q,6);
for(const q of ['перенос данных','копирование данных','перемещение данных','на новый телефон','смартфон'])expect(q,3);
for(const q of ['пакетные услуги','пакет услуг','настройка пакета','настроить пакетные услуги'])includes(q,1);
for(const q of ['мобильный интернет','интернет','internet'])expect(q,7);
for(const q of ['тарифы луны','абракадабра','Новая памятка для салона','как','снегопад'])empty(q);
includes('ПРОВЕРИТЬ РАБОТОСПОСОБНОСТЬ',6);
assert.equal(kbSearch(pub.filter(x=>x.cat==='devices'),'esim',categories).length,0);n++;
assert.equal(kbSearch(pub.filter(x=>x.type==='article'),'esim',categories).length,0);n++;
const custom={id:100,title:'Тестовая инструкция',cat:'services',summary:'Демо',body:'Текст',keywords:'спутник Starlink'};
assert.equal(kbSearch([...pub,custom],'starlink',categories)[0].id,100);n++;
assert.equal(kbSearch([...pub,custom],'спутник',categories)[0].id,100);n++;
assert.equal(kbSearch(pub,'',categories).length,pub.length);n++;
console.log(n+' search checks passed');
