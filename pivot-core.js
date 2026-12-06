(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SuperPivot = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const dimensions = {
    salon: 'Салон', direction: 'Направление', date: 'Дата', month: 'Месяц',
    employee: 'Сотрудник', tm: 'ТМ', scenario: 'Сценарий', source: 'Источник проверки', week: 'Неделя'
  };
  const isoDate = value => {
    const text = String(value || ''), ru = text.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    const iso = ru ? `${ru[3]}-${ru[2].padStart(2, '0')}-${ru[1].padStart(2, '0')}` : text;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
    const d = new Date(iso + 'T00:00:00Z');
    return Number.isFinite(+d) && d.toISOString().slice(0, 10) === iso ? iso : '';
  };
  const personKey = value => String(value || '').trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ');
  function sales(data) {
    const records = [];
    (data.salons || []).forEach(salon => (salon.dirs || []).forEach(direction => {
      (direction.days || []).forEach(day => {
        if (day.v === null || day.v === undefined || !Number.isFinite(Number(day.v))) return;
        const date = isoDate(day.d), sim = direction.key === 'sim';
        records.push({ salon: salon.name, direction: direction.label, date, month: date.slice(0, 7),
          money: sim ? null : Number(day.v), sim: sim ? Number(day.v) : null, records: 1 });
      });
    }));
    return { id: 'sales', records, dims: ['salon', 'direction', 'date', 'month'], dated: true, metrics: {
      money: { label: 'Факт продаж, ₽', unit: '₽', field: 'money', ops: ['sum', 'avg', 'min', 'max'] },
      sim: { label: 'SIM, шт', unit: 'шт', field: 'sim', ops: ['sum', 'avg', 'min', 'max'] },
      records: { label: 'Строки дневного факта', unit: 'строк', field: 'records', ops: ['count'] }
    } };
  }
  function employees(rows, month) {
    const records = [];
    const dirs = { phones: 'Телефоны', acc: 'Аксессуары', serv: 'Услуги', sim: 'SIM', ins: 'Страховки' };
    (rows || []).forEach(row => Object.keys(dirs).forEach(key => {
      const value = row.f && row.f[key];
      if (value === undefined || value === null || !Number.isFinite(Number(value))) return;
      records.push({ salon: row.tt, employee: row.name, person: personKey(row.name), month: month || 'Период источника',
        direction: dirs[key], money: key === 'sim' ? null : Number(value), sim: key === 'sim' ? Number(value) : null });
    }));
    return { id: 'employees', records, dims: ['salon', 'employee', 'direction', 'month'], dated: false, metrics: {
      money: { label: 'Факт сотрудников, ₽', unit: '₽', field: 'money', ops: ['sum', 'avg', 'min', 'max'] },
      sim: { label: 'SIM сотрудников, шт', unit: 'шт', field: 'sim', ops: ['sum', 'avg', 'min', 'max'] },
      workers: { label: 'Уникальные сотрудники', unit: 'чел.', field: 'person', ops: ['distinct'] }
    } };
  }
  function isoWeek(date) {
    if (!date) return '';
    const d = new Date(date+'T00:00:00Z');
    d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));
    const y=d.getUTCFullYear(), first=new Date(Date.UTC(y,0,1));
    return y+'-W'+String(Math.ceil(((d-first)/86400000+1)/7)).padStart(2,'0');
  }
  function vmr(rows) {
    return { id: 'vmr', dated: true, dims: ['salon', 'employee', 'tm', 'scenario', 'date', 'month', 'week', 'source'], records: (rows || []).map(row => {
      const date = isoDate(row.d);
      return { salon: row.tt, employee: row.fio, tm: row.tm, scenario: row.scen, date, week:isoWeek(date), source:row.source==='manual'?'Ручной замер':'Анкета ММБ',
        month: date ? date.slice(0, 7) : row.m ? 'Месяц ' + row.m + ' (год не указан)' : '', score: row.s, checks: 1 };
    }), metrics: {
      score: { label: 'Оценка ВМР, %', unit: '%', field: 'score', ops: ['avg', 'min', 'max'] },
      checks: { label: 'Количество проверок', unit: 'проверок', field: 'checks', ops: ['count'] }
    } };
  }
  function build(dataset, config) {
    const metric = Object.prototype.hasOwnProperty.call(dataset.metrics,config.metric) ? dataset.metrics[config.metric] : null, op = config.op;
    if (!metric || !metric.ops.includes(op)) throw new Error('Недопустимый показатель или агрегация.');
    const rowFields = [config.row, config.row2].filter(Boolean), colFields = [config.col].filter(Boolean);
    const allFields = rowFields.concat(colFields);
    if (new Set(allFields).size !== allFields.length || allFields.some(k => !dataset.dims.includes(k))) throw new Error('Выберите разные доступные поля для осей.');
    const filters = config.filters || {}, from = filters.from || '', to = filters.to || '';
    if ((from && !isoDate(from)) || (to && !isoDate(to)) || (from && to && from > to)) throw new Error('Проверьте диапазон дат.');
    if (!dataset.dated && (from || to)) throw new Error('Этот источник содержит месячные итоги, фильтр по дням недоступен.');
    if (filters.field && !dataset.dims.includes(filters.field)) throw new Error('Недопустимое поле фильтра.');
    const extra = Object.entries(filters.extra || {}).filter(([,v])=>v);
    if (extra.some(([k,v])=>!dataset.dims.includes(k)||typeof v!=='string')) throw new Error('Недопустимое поле фильтра.');
    const records = dataset.records.filter(record => {
      if (extra.some(([k,v])=>String(record[k] || '')!==v)) return false;
      if ((from || to) && !record.date) return false;
      if ((from && record.date < from) || (to && record.date > to)) return false;
      if (filters.field && filters.value && String(record[filters.field] || '') !== filters.value) return false;
      const value = record[metric.field];
      return op === 'distinct' ? value !== undefined && value !== null && value !== '' : value !== null && value !== undefined && Number.isFinite(Number(value));
    });
    const rowMap = new Map(), colMap = new Map(), cells = new Map(), rowTotals = new Map(), colTotals = new Map();
    const stat = () => ({ n: 0, sum: 0, min: Infinity, max: -Infinity, unique: new Set() });
    const add = (s, value) => {
      if (op === 'distinct') s.unique.add(String(value));
      else { value = Number(value); s.n++; s.sum += value; s.min = Math.min(s.min, value); s.max = Math.max(s.max, value); }
    };
    const get = (map, key) => { if (!map.has(key)) map.set(key, stat()); return map.get(key); };
    const keyOf = (record, fields) => fields.map(field => String(record[field] == null || record[field] === '' ? '(не указано)' : record[field]));
    const total = stat();
    records.forEach(record => {
      const row = keyOf(record, rowFields), col = keyOf(record, colFields), rk = JSON.stringify(row), ck = JSON.stringify(col);
      rowMap.set(rk, row); colMap.set(ck, col);
      add(get(cells, JSON.stringify([rk, ck])), record[metric.field]);
      add(get(rowTotals, rk), record[metric.field]); add(get(colTotals, ck), record[metric.field]); add(total, record[metric.field]);
    });
    const order = map => [...map].sort((a, b) => a[1].join(' / ').localeCompare(b[1].join(' / '), 'ru', { numeric: true }));
    const value = s => {
      if (!s) return null;
      if (op === 'distinct') return s.unique.size;
      if (op === 'count') return s.n;
      if (!s.n) return null;
      return op === 'avg' ? s.sum / s.n : op === 'min' ? s.min : op === 'max' ? s.max : op === 'count' ? s.n : s.sum;
    };
    const rows = order(rowMap), cols = order(colMap);
    if (rows.length * cols.length > 30000) throw new Error('Сводная содержит больше 30 000 ячеек. Уточните фильтры или группировку; данные не обрезались.');
    return { rows, cols, metric, op, count: records.length, total: value(total),
      cells: rows.map(([rk]) => cols.map(([ck]) => value(cells.get(JSON.stringify([rk, ck]))))),
      rowTotals: rows.map(([rk]) => value(rowTotals.get(rk))), colTotals: cols.map(([ck]) => value(colTotals.get(ck))), rowFields, colFields };
  }
  function csv(rows) {
    return '\uFEFF' + rows.map(row => row.map(value => {
      if (value === null || value === undefined) return '';
      let text = typeof value === 'number' ? String(value).replace('.', ',') : String(value);
      if (typeof value !== 'number' && /^[\s]*[=+\-@]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    }).join(';')).join('\r\n');
  }
  function tsv(rows) {
    return rows.map(row=>row.map(value=>{
      if(value===null||value===undefined)return '';
      if(typeof value==='number')return String(value);
      let text=String(value).replace(/[\t\r\n]+/g,' ');
      if(/^[\s]*[=+\-@]/.test(text))text="'"+text;
      return text;
    }).join('\t')).join('\n');
  }
  return { dimensions, isoDate, sales, employees, vmr, build, csv, tsv };
});
