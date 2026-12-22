// @ts-check

/** Format a human-facing timestamp in UTC. @param {string|number} value @returns {string} */
export function formatTime(value) {
    const date=new Date(value);
    if (!Number.isFinite(date.getTime())) return 'Not available';
    /** @param {number} n */ const pad=n=>String(n).padStart(2,'0');
    return `${date.getUTCFullYear()}/${pad(date.getUTCMonth()+1)}/${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} UTC`;
}
