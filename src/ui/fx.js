/**
 * ThemeCatalog - 8 Flagship Themes for Smart Calculator
 */
(function (root) {
  'use strict';

  const THEMES = [
    {
      id: 'light', name: '晴空原版', desc: '纯净冰川蓝白', dark: false,
      previewBg: 'linear-gradient(135deg,#ffffff,#ebf5ff)', previewAccent: '#369df4'
    },
    {
      id: 'dark', name: '深邃夜空', desc: '暗夜冰蓝护眼', dark: true,
      previewBg: 'linear-gradient(135deg,#131a26,#1b2f4a)', previewAccent: '#4dabff'
    },
    {
      id: 'sakura', name: '樱花奶霜', desc: '温柔粉雾绯樱', dark: false,
      previewBg: 'linear-gradient(135deg,#fff5f9,#ffd6e7)', previewAccent: '#e83e80'
    },
    {
      id: 'matcha', name: '抹茶清露', desc: '治愈竹青森绿', dark: false,
      previewBg: 'linear-gradient(135deg,#f6fcf8,#d4f0e1)', previewAccent: '#169c6b'
    },
    {
      id: 'sunset', name: '落日橘光', desc: '暖意珊瑚琥珀', dark: false,
      previewBg: 'linear-gradient(135deg,#fff7f0,#ffdcc2)', previewAccent: '#eb5e28'
    },
    {
      id: 'cyber', name: '赛博霓虹', desc: '电光紫青双辉', dark: true,
      previewBg: 'linear-gradient(135deg,#1a1038,#2a124d)', previewAccent: '#22e6ff'
    },
    {
      id: 'glass', name: '液态玻璃', desc: '极光磨砂通透', dark: false,
      previewBg: 'linear-gradient(135deg,#c7e6ff,#e4d5ff,#ffd9ec)', previewAccent: '#4f46e5'
    },
    {
      id: 'retro', name: '复古黑胶', desc: '炭黑琥珀工业', dark: true,
      previewBg: 'linear-gradient(135deg,#1f1e1c,#332e28)', previewAccent: '#f5a623'
    }
  ];

  function getThemeMeta(id) {
    return THEMES.find(t => t.id === id) || THEMES[0];
  }

  root.FX_THEMES = THEMES;
  root.getThemeMeta = getThemeMeta;
})(typeof window !== 'undefined' ? window : globalThis);
