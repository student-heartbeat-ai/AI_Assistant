// Keeps certificate checking on: newer pg versions would otherwise weaken what
// sslmode=require means.
/** @param {string} url */
export const connectionString = (url) => url.trim().replace(/sslmode=(require|prefer|verify-ca)/, "sslmode=verify-full");
