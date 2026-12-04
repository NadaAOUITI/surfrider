/** True on the "Espace Surfrider" dashboard page (/surfrider). */
export const isDashboardPath = (path = window.location.pathname) => path.replace(/\/+$/, '') === '/surfrider'
