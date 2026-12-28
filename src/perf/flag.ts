/** Whether the address asks for the performance test (?perf). */
export const PERF = typeof location !== 'undefined' && new URLSearchParams(location.search).has('perf');
