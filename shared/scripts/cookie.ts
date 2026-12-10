/** Saves a setting every ar-va.com site reads (Domain=ar-va.com, a year), or clears it (null). Browsers refuse
 *  Domain=localhost: locally the cookie is the host's own. */
export function setSiteCookie(name: string, value: string | null) {
  const site = location.hostname.endsWith('localhost') ? '' : `; domain=${location.hostname.split('.').slice(-2).join('.')}`;
  document.cookie = value === null
    ? `${name}=; path=/; max-age=0; samesite=lax${site}`
    : `${name}=${value}; path=/; max-age=31536000; samesite=lax${site}`;
}
