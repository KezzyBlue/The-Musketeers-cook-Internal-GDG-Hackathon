window.FG = window.FG || {};
(function () {
  const API_BASE_URL = "";

  const API_PATHS = {
    ocrExtract: "",
    bnplAnalyze: "",
    bnplConfirm: "",
    expense: "",
    income: "",
    goalDeposit: "",
    dashboard: "",
  };

  const q = new URLSearchParams(location.search);
  const store = {
    get: (k) => {
      try {
        return localStorage.getItem(k);
      } catch (e) {
        return null;
      }
    },
    set: (k, v) => {
      try {
        v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
      } catch (e) {}
    },
  };
  if (q.get('mock') === '1') store.set('fg_api_base', null);
  if (q.get('api')) store.set('fg_api_base', q.get('api') === 'same' ? location.origin : q.get('api').replace(/\/+$/, ''));

  const sameOrigin =
    (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && location.port === '3000') || /\.vercel\.app$/.test(location.hostname);
  const base = store.get('fg_api_base') || API_BASE_URL || (sameOrigin ? location.origin : '');

  let user = null;
  try {
    user = (JSON.parse(store.get('fg_session')) || {}).user || null;
  } catch (e) {}

  FG.config = {
    API_BASE_URL: base,
    API_PATHS,
    HAS_BACKEND: !!base,
    USE_MOCK: !base || !(user && user.remote),
  };
})();
