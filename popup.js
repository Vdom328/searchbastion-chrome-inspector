(function () {
  'use strict';

  const BASE_URL = 'https://searchbastion.com';

  function extractDomSignals() {
    const title = (document.title || '').trim();
    const meta = (sel) => (document.querySelector(sel)?.getAttribute('content') || '').trim();
    const desc = meta('meta[name="description"]') || meta('meta[property="og:description"]');
    const robots = meta('meta[name="robots"]') || 'index, follow';
    const canonical = (document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '').trim();
    const h1Count = document.querySelectorAll('h1').length;
    const h2Count = document.querySelectorAll('h2').length;

    const schemaTypes = [];
    const walkType = (node) => {
      if (!node || typeof node !== 'object') return;
      if (node['@type']) {
        const arr = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
        arr.forEach((t) => { if (typeof t === 'string' && !schemaTypes.includes(t)) schemaTypes.push(t); });
      }
      Object.values(node).forEach((v) => { if (v && typeof v === 'object') walkType(v); });
    };
    document.querySelectorAll('script[type="application/ld+json"]').forEach((el) => {
      try { walkType(JSON.parse(el.textContent || '{}')); } catch (_) {}
    });

    const htmlSample = document.documentElement ? document.documentElement.innerHTML.slice(0, 250000) : '';
    const gtm = Array.from(new Set(htmlSample.match(/\bGTM-[A-Z0-9]{4,10}\b/g) || []));
    const ga4 = Array.from(new Set(htmlSample.match(/\bG-[A-Z0-9]{6,14}\b/g) || []));
    const sbId = typeof window.SITE_ID !== 'undefined' ? String(window.SITE_ID) : null;
    const hasSb = Boolean(sbId || document.querySelector('script[src*="tracking-script"]'));

    return {
      url: window.location.href,
      title,
      desc,
      robots,
      canonical,
      h1Count,
      h2Count,
      schemaTypes,
      gtm,
      ga4,
      sbId,
      hasSb,
    };
  }

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  async function run() {
    const statusEl = document.getElementById('sb-status');
    const deepLink = document.getElementById('sb-deep-link');
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.id || !tab.url || !/^https?:\/\//i.test(tab.url)) {
        if (statusEl) statusEl.textContent = 'Unsupported tab';
        return;
      }
      if (deepLink) {
        deepLink.href = BASE_URL + '/tools/quick-inspect?url=' + encodeURIComponent(tab.url);
      }

      const injected = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: extractDomSignals,
      });
      const d = injected && injected[0] && injected[0].result;
      if (!d) return;

      const isNoindex = /\bnoindex\b/i.test(d.robots || '');
      if (statusEl) {
        statusEl.textContent = isNoindex ? 'NOINDEX' : 'INDEXABLE';
        statusEl.className = 'sb-pill ' + (isNoindex ? 'sb-pill--warn' : 'sb-pill--ok');
      }

      setText('sb-title', d.title || '(Missing <title>)');
      setText('sb-title-len', '(' + (d.title || '').length + ' chars)');
      setText('sb-desc', d.desc || '(Missing meta description)');
      setText('sb-desc-len', '(' + (d.desc || '').length + ' chars)');
      setText('sb-canonical', d.canonical ? 'Present' : 'Missing');
      setText('sb-robots', d.robots);
      setText('sb-headings', d.h1Count + ' H1 / ' + d.h2Count + ' H2');
      setText('sb-schema', d.schemaTypes.length ? d.schemaTypes.slice(0, 3).join(', ') : 'None');

      const tagsEl = document.getElementById('sb-tags');
      if (tagsEl) {
        tagsEl.textContent = '';
        const items = [];
        d.gtm.forEach((id) => items.push(id));
        d.ga4.forEach((id) => items.push(id));
        if (d.hasSb) items.push(d.sbId ? 'SearchBastion #' + d.sbId : 'SearchBastion');
        if (!items.length) {
          tagsEl.textContent = 'No GTM / GA4 / SearchBastion detected';
        } else {
          items.forEach((tag) => {
            const span = document.createElement('span');
            span.className = 'sb-chip';
            span.textContent = tag;
            tagsEl.appendChild(span);
          });
        }
      }
    } catch (_) {
      if (statusEl) statusEl.textContent = 'Restricted page';
    }
  }

  document.addEventListener('DOMContentLoaded', run);
})();
