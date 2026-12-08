const form = document.getElementById("form");
const input = document.getElementById("server");
const error = document.getElementById("error");
const submit = document.getElementById("submit");

function showError(text) {
  error.textContent = text || "";
  error.hidden = !text;
}

window.studioflowSetup.get().then((s) => {
  if (!s) return;
  if (s.server) input.value = s.server;
  showError(s.error);
  document.getElementById("version").textContent = `StudioFlow pour ordinateur ${s.version}`;
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  submit.disabled = true;
  submit.textContent = "Connexion…";
  showError("");
  const result = await window.studioflowSetup.save(input.value);
  if (result && result.error) {
    showError(result.error);
    submit.disabled = false;
    submit.textContent = "Se connecter";
  }
});
