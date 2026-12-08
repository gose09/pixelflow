/** Au démarrage du serveur : affiche le code d'installation si aucun compte n'existe (mode réseau). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { loadUsers, remoteAllowed, setupCode } = await import("./lib/server/auth");
  if (!remoteAllowed()) return;
  try {
    if ((await loadUsers()).length === 0) await setupCode();
  } catch (err) {
    console.error("[StudioFlow] Impossible de préparer le code d'installation :", err);
  }
}
