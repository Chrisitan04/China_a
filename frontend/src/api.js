async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: { Accept: "application/json" },
    ...options,
  });
  if (!response.ok) {
    let detail = `请求失败（${response.status}）`;
    try {
      const body = await response.json();
      detail = body.detail || detail;
    } catch {
      // Keep the HTTP fallback when the response is not JSON.
    }
    throw new Error(detail);
  }
  return response.json();
}

function queryString(params) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  });
  return query.toString();
}

export const api = {
  config: () => request("/api/config"),
  valuation: (key, params) =>
    request(`/api/valuation/${key}?${queryString(params)}`),
  valuationComparison: (params) =>
    request(`/api/valuation-comparison?${queryString(params)}`),
  stockPerformance: (code, params) =>
    request(`/api/stocks/${code}/performance?${queryString(params)}`),
  stockSearch: (query) =>
    request(`/api/stocks/search?${queryString({ q: query })}`),
};

