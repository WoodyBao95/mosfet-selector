// pages/index/index.js
const { dcdcData, bldcData, softStartData, powerbankData } = require('../../data/mosfet-data.js');

function getUnique(data, key) {
  const seen = new Set();
  return data.map(r => r[key]).filter(v => v && !seen.has(v) && seen.add(v));
}

function buildOptions(data, filterKey) {
  return getUnique(data, filterKey).map(val => ({ value: val, selected: false, disabled: false }));
}

const filterOrder = {
  dcdc: ['B','C','D','E'],
  bldc: ['B','C','D'],
  softstart: ['B','C'],
  powerbank: ['A','B']
};

const filterLabels = {
  dcdc: { B: 'Input Voltage (V)', C: 'Output Voltage (V)', D: 'Output Power', E: 'Switching Frequency' },
  bldc: { B: 'Operating Voltage', C: 'Power', D: 'Topology' },
  softstart: { B: 'Operating Voltage', C: 'Power' },
  powerbank: { A: '产品功率', B: '电池串数' }
};

const dataMap = { dcdc: dcdcData, bldc: bldcData, softstart: softStartData, powerbank: powerbankData };

Page({
  data: {
    currentTab: 'dcdc',
    tabs: [
      { key: 'dcdc', label: '升降压' },
      { key: 'bldc', label: '电机' },
      { key: 'softstart', label: '服务器缓启动' },
      { key: 'powerbank', label: '充电宝' }
    ],
    // Filters start as empty arrays; populated lazily per tab
    dcdcFilters: { B: [], C: [], D: [], E: [] },
    bldcFilters: { B: [], C: [], D: [] },
    softstartFilters: { B: [], C: [] },
    powerbankFilters: { A: [], B: [] },
    filterLabels: filterLabels,
    filterOrder: filterOrder,
    dcdcState: { B: null, C: null, D: null, E: null },
    bldcState: { B: null, C: null, D: null },
    softstartState: { B: null, C: null },
    powerbankState: { A: null, B: null },
    dcdcResults: [], dcdcCount: '',
    bldcResults: [], bldcCount: '',
    softstartResults: [], softstartCount: '',
    powerbankModules: [], powerbankCount: '',
    showBuckSchematic: false, showBoostSchematic: false,
    // Track which tabs have been initialized
    initializedTabs: {}
  },

  onLoad() {
    // Defer filter init to avoid Service layer timeout during page boot
    setTimeout(() => {
      this._initTab('dcdc');
    }, 100);
  },

  /** Lazy-init a tab's filter options on first visit */
  _initTab(tab) {
    const inited = this.data.initializedTabs;
    if (inited[tab]) return; // already done

    const data = dataMap[tab];
    const filtersKey = tab + 'Filters';
    const filters = {};
    filterOrder[tab].forEach(k => { filters[k] = buildOptions(data, k); });

    const tabsMap = { ...this.data.initializedTabs, [tab]: true };
    this.setData({
      [filtersKey]: filters,
      initializedTabs: tabsMap
    });
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    if (tab !== this.data.currentTab) {
      this._initTab(tab); // ensure filters are ready
      this.setData({ currentTab: tab });
    }
  },

  onSelectFilter(e) {
    const { tab, key, value } = e.currentTarget.dataset;
    const stateKey = tab + 'State';
    const state = { ...this.data[stateKey] };
    state[key] = (state[key] === value) ? null : value; // toggle
    this.setData({ [stateKey]: state });
    this.refreshTab(tab);
  },

  resetFilters(e) {
    const tab = e.currentTarget.dataset.tab;
    const stateKey = tab + 'State';
    const state = {};
    filterOrder[tab].forEach(k => { state[k] = null; });
    this.setData({ [stateKey]: state });
    this.refreshTab(tab);
  },

  refreshTab(tab) {
    const data = dataMap[tab];
    const state = this.data[tab + 'State'];
    const keys = filterOrder[tab];
    const filtersKey = tab + 'Filters';
    const filters = this.data[filtersKey];

    // Guard: skip if filters not yet initialized
    if (!filters || !filters[keys[0]] || filters[keys[0]].length === 0) return;

    // Update filter options (selected/disabled states)
    const newFilters = {};
    keys.forEach(filterKey => {
      newFilters[filterKey] = filters[filterKey].map(opt => {
        if (state[filterKey] === opt.value) return { ...opt, selected: true, disabled: false };
        const hasMatch = data.some(row =>
          keys.every(k => {
            if (k === filterKey) return row[k] === opt.value;
            if (!state[k]) return true;
            return row[k] === state[k];
          })
        );
        return { ...opt, selected: false, disabled: !hasMatch };
      });
    });

    const batch = { [filtersKey]: newFilters };
    if (tab === 'dcdc') Object.assign(batch, this.computeDcdcResults());
    else if (tab === 'bldc') Object.assign(batch, this.computeBldcResults());
    else if (tab === 'softstart') Object.assign(batch, this.computeSoftstartResults());
    else Object.assign(batch, this.computePowerbankResults());
    this.setData(batch);
  },

  computeDcdcResults() {
    const { B, C, D, E } = this.data.dcdcState;
    if (!(B && C && D && E)) {
      return { dcdcResults: [], dcdcCount: '', showBuckSchematic: false, showBoostSchematic: false };
    }
    const seen = new Set();
    const results = dcdcData
      .filter(r => r.B === B && r.C === C && r.D === D && r.E === E)
      .filter(r => !seen.has(r.F) && seen.add(r.F))
      .map(r => ({ F: r.F, G: r.G, H: r.H || '—', I: r.I || '—', J: r.J }));
    const vin = parseFloat(B), vout = parseFloat(C);
    return {
      dcdcResults: results,
      dcdcCount: results.length + ' result' + (results.length > 1 ? 's' : '') + ' found',
      showBuckSchematic: vin > vout,
      showBoostSchematic: vin < vout
    };
  },

  computeBldcResults() {
    const { B, C, D } = this.data.bldcState;
    if (!(B && C && D)) return { bldcResults: [], bldcCount: '' };
    const seen = new Set();
    const results = bldcData
      .filter(r => r.B === B && r.C === C && r.D === D)
      .filter(r => !seen.has(r.F) && seen.add(r.F))
      .map(r => ({ E: r.E, F: r.F, G: r.G, H: r.H || '—', I: r.I || '—', J: r.J }));
    return { bldcResults: results, bldcCount: results.length + ' result' + (results.length > 1 ? 's' : '') + ' found' };
  },

  computeSoftstartResults() {
    const { B, C } = this.data.softstartState;
    if (!(B && C)) return { softstartResults: [], softstartCount: '' };
    const seen = new Set();
    const results = softStartData
      .filter(r => r.B === B && r.C === C)
      .filter(r => !seen.has(r.E) && seen.add(r.E))
      .map(r => ({ D: r.D, E: r.E, F: r.F, G: r.G || '—', H: r.H || '—', J: r.J }));
    return { softstartResults: results, softstartCount: results.length + ' result' + (results.length > 1 ? 's' : '') + ' found' };
  },

  computePowerbankResults() {
    const { A, B } = this.data.powerbankState;
    if (!A) return { powerbankModules: [], powerbankCount: '' };
    const matches = powerbankData.filter(r => r.A === A && (!B || r.B === B));
    const realProducts = matches.filter(m => m.C && m.D);
    if (realProducts.length === 0) return { powerbankModules: [], powerbankCount: '暂无推荐型号' };
    const moduleOrder = ['锂电池保护', '升降压', '无线充开关', '输入输出保护'];
    const modIcons = { '锂电池保护': '🔋', '升降压': '⚡', '无线充开关': '📡', '输入输出保护': '🛡' };
    const modLabels = { '锂电池保护': '锂电池保护', '升降压': '升降压 / Buck-Boost', '无线充开关': '无线充开关', '输入输出保护': '输入 / 输出保护' };
    const modules = {};
    realProducts.forEach(row => {
      if (!modules[row.C]) modules[row.C] = [];
      modules[row.C].push(row);
    });
    const result = [];
    moduleOrder.forEach(mod => {
      const items = modules[mod];
      if (!items || items.length === 0) return;
      result.push({
        icon: modIcons[mod], label: modLabels[mod],
        tag: (A || '') + (items[0].B ? ' / ' + items[0].B : ''),
        rows: items.map((row, idx) => ({
          _idx: idx + 1,
          D: row.D, E: row.E, F: row.F || '—', G: row.G || '—',
          H: row.H || '—', I: row.I || '—', J: row.J || '—', K: row.K || '', L: row.L || '',
          isMissing: row.D.indexOf('缺少') !== -1,
          rowStyle: row.D.indexOf('缺少') !== -1 ? 'opacity:0.6' : ''
        }))
      });
    });
    return { powerbankModules: result, powerbankCount: realProducts.length + ' 个推荐型号' };
  },

  openDatasheet(e) {
    const url = e.currentTarget.dataset.url;
    if (!url) return;
    wx.showLoading({ title: '下载中...' });
    wx.downloadFile({
      url: url,
      success(res) {
        wx.hideLoading();
        if (res.statusCode === 200) {
          wx.openDocument({
            filePath: res.tempFilePath,
            showMenu: true,
            fail() {
              wx.showToast({ title: '无法打开文件', icon: 'none' });
            }
          });
        } else {
          wx.showToast({ title: '下载失败', icon: 'none' });
        }
      },
      fail() {
        wx.hideLoading();
        wx.showToast({ title: '下载失败，请检查网络', icon: 'none' });
      }
    });
  }
});
