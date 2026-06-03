import { getFigmaToken, setFigmaToken, clearFigmaToken } from "../../lib/storage";
import type { BackgroundRequest, BackgroundResponse } from "../../lib/messages";

const tokenInput = document.getElementById("figma-token") as HTMLInputElement;
const saveBtn = document.getElementById("save-btn") as HTMLButtonElement;
const clearBtn = document.getElementById("clear-btn") as HTMLButtonElement;
const statusEl = document.getElementById("status") as HTMLParagraphElement;

function setStatus(message: string, ok: boolean): void {
  statusEl.textContent = message;
  statusEl.hidden = false;
  statusEl.className = `options__status ${ok ? "options__status--ok" : "options__status--err"}`;
}

async function loadToken(): Promise<void> {
  const token = await getFigmaToken();
  if (token) {
    tokenInput.placeholder = "Token saved (enter new to replace)";
  }
}

saveBtn.addEventListener("click", async () => {
  const token = tokenInput.value.trim();
  if (!token) {
    setStatus("Enter a personal access token.", false);
    return;
  }

  saveBtn.disabled = true;
  try {
    const res = (await chrome.runtime.sendMessage({
      type: "figma:validate-token",
      token,
    } as BackgroundRequest)) as BackgroundResponse & { email?: string; handle?: string };

    if (!res.ok) {
      setStatus(res.error, false);
      return;
    }

    await setFigmaToken(token);
    tokenInput.value = "";
    setStatus(
      `Connected as ${res.handle ?? "user"} (${res.email ?? "unknown"}).`,
      true,
    );
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Validation failed.", false);
  } finally {
    saveBtn.disabled = false;
  }
});

clearBtn.addEventListener("click", async () => {
  await clearFigmaToken();
  tokenInput.value = "";
  setStatus("Token removed.", true);
});

void loadToken();
