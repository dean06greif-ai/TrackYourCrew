// Keep the invitation in the tab that started Google sign-in.
const key = "tyc_join";
export const validInvite = code => typeof code === "string" && /^[A-Za-z0-9]{10}$/.test(code);

export function pendingJoin() {
  try {
    const code = sessionStorage.getItem(key);
    return validInvite(code) ? code : null;
  } catch { return null; }
}

export function rememberJoin(code) {
  try {
    if (validInvite(code)) sessionStorage.setItem(key, code);
    else sessionStorage.removeItem(key);
    return true;
  } catch { return false; }
}
