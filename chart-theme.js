(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.AppChartTheme = api;
    root.getAppChartTheme = function () {
      const style = getComputedStyle(document.documentElement), body = getComputedStyle(document.body);
      return api.palette(name => style.getPropertyValue(name).trim(), {
        pre: document.documentElement.dataset.pre,
        font: body.fontFamily, fontSize: Number(body.fontSize.replace('px', '')) || 16
      });
    };
    // Keep legacy Chart.js formatting and scale data, but use the same pointer window
    // and lock behavior as inline SVG/HTML reports.
    const canvasState=new WeakMap();
    function canvasPoint(chart,items,x,y,keyboard=false){
      if(!items?.length)return null;
      const first=items[0], canvas=chart.canvas, index=first.index;
      const tip=chart.tooltip;
      let value;
      if(!keyboard&&tip?.dataPoints?.[0]?.dataIndex===index&&tip.body?.length){
        value=[...(tip.title||[]),...tip.body.flatMap(p=>p.lines||[])].join('\n');
      }else{
        const head=String(chart.data.labels?.[index]??'');
        const rows=items.map(p=>{
          const ds=chart.data.datasets[p.datasetIndex],v=ds?.data?.[p.index];
          const formatted=v==null?'—':typeof v==='object'?(Array.isArray(v)?v.join('–'):(v.y??v.x??'—')):v;
          return (ds?.label?ds.label+': ':'')+formatted;
        });
        value=[head,...rows].filter(Boolean).join('\n');
      }
      const center=first.element.getCenterPoint?.()||first.element;
      const rect=()=>{
        const r=canvas.getBoundingClientRect(), sx=r.width/chart.width,sy=r.height/chart.height;
        const px=r.left+(center.x||0)*sx,py=r.top+(center.y||0)*sy;
        return {left:px,right:px,top:py,bottom:py,width:0,height:0};
      };
      return {element:canvas,group:canvas,rect,value:()=>value,key:items.map(e=>e.datasetIndex+':'+e.index).join(','),x,y};
    }
    const pointerPlugin={
      id:'reportPointer',
      afterInit(chart){
        const canvas=chart.canvas;
        let index=0;
        canvas.tabIndex=0;
        if(!canvas.hasAttribute('aria-label'))canvas.setAttribute('aria-label','Диаграмма');
        canvas.setAttribute('aria-description','Стрелки для выбора. Enter закрепляет подсказку. Escape снимает фиксацию.');
        const key=e=>{
          if(!['ArrowLeft','ArrowRight','Home','End',' ','Enter'].includes(e.key))return;
          const n=chart.data.labels?.length||chart.data.datasets[0]?.data?.length||0;
          if(!n)return;
          e.preventDefault();
          index=e.key==='Home'?0:e.key==='End'?n-1:e.key==='ArrowRight'?Math.min(n-1,index+1):e.key==='ArrowLeft'?Math.max(0,index-1):index;
          const items=chart.data.datasets.flatMap((ds,datasetIndex)=>{
            const element=chart.getDatasetMeta(datasetIndex).data[index];
            return element&&chart.isDatasetVisible(datasetIndex)&&ds.data[index]!=null?[{index,datasetIndex,element}]:[];
          });
          const point=canvasPoint(chart,items,0,0,true);
          if(!point)return;
          const rect=point.rect();point.x=rect.left;point.y=rect.top;
          root.ChartPointer?.external(e.key===' '||e.key==='Enter'?'click':'hover',point);
        };
        canvas.addEventListener('keydown',key);canvasState.set(chart,{canvas,key});
      },
      afterEvent(chart,{event:e}){
        if(!root.ChartPointer)return;
        if(e.type==='mouseout'||e.type==='mousemove'&&!e.native)return root.ChartPointer.external('hover',null);
        if(!['mousemove','click','touchstart','touchmove'].includes(e.type))return;
        if(e.type!=='click'&&e.native?.type?.startsWith('touch'))return;
        if(e.type!=='click'&&root.ChartPointer.pinnedFor(chart.canvas))return;
        const items=chart.getElementsAtEventForMode(e.native,chart.options.interaction?.mode||'nearest',chart.options.interaction||{},false);
        const box=chart.canvas.getBoundingClientRect();
        const point=canvasPoint(chart,items,box.left+e.x*box.width/chart.width,box.top+e.y*box.height/chart.height);
        root.ChartPointer.external(e.type==='click'?'click':'hover',point);
      },
      afterDestroy(chart){
        const state=canvasState.get(chart);
        if(state)state.canvas.removeEventListener('keydown',state.key);
      }
    };
    root.styleAppChart = config => {
      const result=api.styleConfig(config,root.getAppChartTheme());
      if(root.ChartPointer&&result.options.plugins.tooltip!==false){
        result.options.plugins.tooltip.enabled=false;
        result.options.plugins.tooltip.external=()=>{};
        result.plugins=[...(result.plugins||[]),pointerPlugin];
      }
      return result;
    };
    let queued = false, previous = null, ready = false;
    const refresh = () => {
      queued = false;
      const theme = root.getAppChartTheme(), de = document.documentElement;
      const variables = {
        '--chart-primary': theme.sal, '--chart-secondary': theme.eco, '--chart-highlight': theme.op,
        '--chart-ink': theme.ink, '--chart-muted': theme.mute, '--chart-grid': theme.grid,
        '--chart-surface': theme.card, '--chart-track': theme.neutral, '--chart-positive': theme.good,
        '--chart-negative': theme.bad, '--chart-radius': theme.radius + 'px', '--chart-font': theme.font,
        '--ui-action': theme.action, '--ui-on-action': theme.onAction,
        '--ui-title-size': '34px'
      };
      Object.entries(variables).forEach(([key, value]) => de.style.setProperty(key, value));
      document.querySelectorAll('svg[role="img"],svg.vm-svg,svg.an-svg,svg.rc-svg').forEach(svg => {
        svg.setAttribute('data-app-chart', '1');
        svg.querySelectorAll('text').forEach(text => { text.style.fontFamily = theme.font; });
        svg.querySelectorAll('rect[rx]').forEach(rect => { rect.style.rx = String(theme.radius); rect.style.ry = String(theme.radius); });
      });
      if (root.Chart && typeof root.Chart.getChart === 'function') {
        document.querySelectorAll('canvas').forEach(canvas => {
          const chart = root.Chart.getChart(canvas);
          if (!chart) return;
          api.remapConfig(chart.config, previous, theme);
          api.styleConfig(chart.config, theme);
          chart.update('none');
        });
      }
      const changed = previous && JSON.stringify(previous) !== JSON.stringify(theme);
      previous = theme;
      if (!ready) { ready = true; document.dispatchEvent(new Event('app-chart-theme-ready')); }
      else if(changed) document.dispatchEvent(new Event('app-chart-palette-change'));
    };
    const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(refresh); } };
    root.refreshAppCharts = schedule;
    new MutationObserver(schedule).observe(document.documentElement, { attributes: true, attributeFilter: ['data-pre', 'data-ios', 'data-theme'] });
    const app = document.getElementById('app');
    if (app) new MutationObserver(schedule).observe(app, { childList: true, subtree: true });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', schedule);
    if(document.fonts) document.fonts.addEventListener('loadingdone',schedule);
    schedule();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const rgb = color => {
    const m = /^#([\da-f]{6})$/i.exec(String(color || ''));
    return m ? [0, 2, 4].map(i => Number.parseInt(m[1].slice(i, i + 2), 16)) : null;
  };
  const onColor = color => {
    const values = rgb(color);
    if (!values) return '#000000';
    const l = values.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
    return (l + .05) / .05 >= 1.05 / (l + .05) ? '#000000' : '#ffffff';
  };
  function palette(get, meta) {
    const read = (key, fallback) => get(key) || fallback, comic = meta.pre === 'comic';
    const theme = {
      comic, ink: read('--text', '#1d1d1f'), mute: read('--muted', '#6c6c70'), grid: read('--line', '#cccccc'),
      card: read('--card', '#ffffff'), neutral: read('--track', '#dddddd'),
      sal: read('--blue', '#0a84ff'), eco: read('--purple', '#bf5af2'), adm: read('--green', '#30b855'),
      op: read('--orange', '#ff9f0a'), chs: read('--pink', '#ff375f'), good: read('--green', '#30b855'),
      bad: read('--pink', '#ff375f'), accent: read('--blue', '#0a84ff'),
      font: meta.font || 'sans-serif', fontSize: Math.max(12, Math.min(14, (meta.fontSize || 16) - 3)),
      radius: comic ? 0 : meta.pre === 'pixel' ? 10 : 6,
      tension: comic ? 0 : .25
    };
    theme.action = theme.accent;
    theme.onAction = onColor(theme.action);
    theme.series = [theme.sal, theme.eco, theme.good, theme.op, theme.bad, theme.accent, theme.mute, theme.neutral];
    return theme;
  }
  function styleConfig(config, theme) {
    config.options = config.options || {};
    const o = config.options;
    o.color = theme.ink;
    o.font = Object.assign({}, o.font, { family: theme.font, size: theme.fontSize });
    o.plugins = o.plugins || {};
    if(o.plugins.legend!==false){
      const legend = o.plugins.legend = o.plugins.legend || {};
      legend.labels = Object.assign({}, legend.labels, { color: theme.mute, font: { family: theme.font, size: theme.fontSize }, pointStyle: theme.radius ? 'rectRounded' : 'rect' });
    }
    if(o.plugins.tooltip!==false){
      const tip = o.plugins.tooltip = o.plugins.tooltip || {};
      Object.assign(tip, { backgroundColor: theme.card, titleColor: theme.ink, bodyColor: theme.ink, borderColor: theme.grid, borderWidth: 1, cornerRadius: theme.radius, titleFont: { family: theme.font }, bodyFont: { family: theme.font } });
    }
    Object.values(o.scales || {}).forEach(axis => {
      axis.ticks = Object.assign({}, axis.ticks, { color: theme.mute, font: Object.assign({}, axis.ticks && axis.ticks.font, { family: theme.font, size: theme.fontSize }) });
      axis.grid = Object.assign({}, axis.grid, { color: theme.grid });
      axis.border = Object.assign({}, axis.border, { color: theme.grid });
      if (axis.title) { axis.title.color = theme.ink; axis.title.font = Object.assign({}, axis.title.font, { family: theme.font }); }
    });
    (config.data && config.data.datasets || []).forEach(dataset => {
      dataset.borderRadius = theme.radius;
      if (dataset.type === 'line' || config.type === 'line') {
        dataset.tension = theme.tension; dataset.pointStyle = theme.radius ? 'circle' : 'rect';
        dataset.borderWidth = theme.comic ? 3 : 2;
      }
    });
    return config;
  }
  function remapConfig(config, previous, next) {
    if (!previous) return config;
    const roles = ['sal', 'eco', 'adm', 'op', 'chs', 'good', 'bad', 'accent', 'neutral', 'ink', 'mute', 'grid', 'card'];
    const map = value => {
      if (Array.isArray(value)) return value.map(map);
      if (typeof value !== 'string') return value;
      const role = roles.find(key => String(previous[key]).toLowerCase() === value.toLowerCase());
      return role ? next[role] : value;
    };
    (config.data && config.data.datasets || []).forEach(dataset => {
      ['backgroundColor', 'borderColor', 'pointBackgroundColor', 'pointBorderColor'].forEach(key => { if (typeof dataset[key] !== 'function') dataset[key] = map(dataset[key]); });
    });
    return config;
  }
  return { palette, styleConfig, remapConfig, onColor };
});
