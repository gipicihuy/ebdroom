import { Button } from "@heroui/react";
import { LogOut, X } from "lucide-react";
import { useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { AlertDialog } from "@/components/ui/heroui-alert-dialog";
import { Drawer, DrawerClose, DrawerPanel, DrawerPopup, DrawerTitle } from "@/components/ui/drawer";

type ConfirmAction = () => Promise<void>;
type SheetOptions = { id: string; maxHeight?: string; onClose?: () => void };

function LogoutDialog({ open, action, dismiss }: {
  open: boolean;
  action: ConfirmAction;
  dismiss: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function confirm() {
    setPending(true);
    setError(false);
    try {
      await action();
      dismiss();
    } catch (error) {
      console.error("Error during sign out:", error);
      setError(true);
    } finally {
      setPending(false);
    }
  }

  function cancel() {
    if (pending) return;
    setError(false);
    dismiss();
  }

  return (
    <AlertDialog isOpen={open} onOpenChange={(next) => { if (!next) cancel(); }}>
      <AlertDialog.Backdrop className="ebd-alert-backdrop" isKeyboardDismissDisabled={pending}>
        <AlertDialog.Container className="ebd-alert-container">
          <AlertDialog.Dialog className="ebd-alert">
            <AlertDialog.CloseTrigger aria-label="Tutup" isDisabled={pending} className="ebd-alert-close">
              <X size={18} aria-hidden="true" />
            </AlertDialog.CloseTrigger>
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" className="ebd-alert-icon">
                <LogOut size={18} aria-hidden="true" />
              </AlertDialog.Icon>
              <AlertDialog.Heading>Keluar dari akun?</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p>Lo perlu masuk lagi buat lanjut ngobrol di Eberardos.</p>
              {error && <p role="alert">Gagal keluar akun. Coba lagi.</p>}
            </AlertDialog.Body>
            <AlertDialog.Footer className="ebd-alert-footer">
              <Button variant="tertiary" autoFocus isDisabled={pending} onPress={cancel}>Batal</Button>
              <Button variant="danger" isPending={pending} onPress={confirm}>
                {pending ? "Keluar…" : "Keluar akun"}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  );
}

let logoutRoot: ReturnType<typeof createRoot> | undefined;
function confirmLogout(action: ConfirmAction) {
  logoutRoot ??= newRoot();
  const dismiss = () => logoutRoot?.render(<LogoutDialog open={false} action={action} dismiss={dismiss} />);
  logoutRoot.render(<LogoutDialog open action={action} dismiss={dismiss} />);
}

function newRoot() {
  const host = document.createElement("div");
  document.body.append(host);
  return createRoot(host);
}

const sheets: { id: string; close: (skipHistoryBack?: boolean) => void }[] = [];
const sheetTitles: Record<string, string> = {
  profileSheet: "Profil pengguna",
  roomInfoSheet: "Info ruang",
  reactionSheet: "Reaksi pesan",
  stickerSheet: "Stiker",
};

window.addEventListener("popstate", () => {
  const target = history.state?.ebSheetId;
  while (sheets.length && sheets.at(-1)?.id !== target) sheets.at(-1)?.close(true);
});

function create({ id, maxHeight = "85dvh", onClose }: SheetOptions) {
  const body = document.createElement("div");
  body.className = "bottom-sheet-body";
  // Sentuhan yang dimulai saat isi sheet sudah ter-scroll tidak boleh berubah jadi tarikan sheet
  // di tengah gesture (list mentok di atas lalu sheet ikut turun). Sheet baru bisa ditarik kalau
  // sentuhan dimulai dari posisi paling atas.
  body.addEventListener("touchstart", (event) => {
    let scrolled = false;
    for (let el = event.target instanceof Element ? event.target : null; el; el = el.parentElement) {
      if (el.scrollTop > 0) { scrolled = true; break; }
      if (el === body) break;
    }
    if (scrolled) body.setAttribute("data-base-ui-swipe-ignore", "");
    else body.removeAttribute("data-base-ui-swipe-ignore");
  }, { passive: true });
  let root: ReturnType<typeof createRoot> | undefined;
  let opened = false;
  let returnFocus: HTMLElement | null = null;
  const entry = { id, close };

  function render() {
    root ??= newRoot();
    root.render(
      <Drawer open={opened} swipeDirection="down" onOpenChange={(next) => { if (!next) close(); }}>
        <DrawerPopup id={id} style={{ maxHeight }} finalFocus={() => returnFocus}>
          <DrawerTitle className="sr-only">{sheetTitles[id] ?? "Panel"}</DrawerTitle>
          <DrawerClose className="sr-only ebd-drawer-keyboard-close">Tutup panel</DrawerClose>
          <DrawerPanel className="ebd-drawer-panel" ref={(node) => {
            if (node && body.parentNode !== node) node.append(body);
          }} />
        </DrawerPopup>
      </Drawer>,
    );
  }

  function open(html?: string) {
    if (typeof html === "string") body.innerHTML = html;
    body.scrollTop = 0;
    if (!opened) {
      // Base UI skips the enter transition when a drawer mounts already open.
      if (!root) flushSync(render);
      returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      opened = true;
      sheets.push(entry);
      history.pushState({ ...history.state, ebSheetId: id }, "");
      render();
    }
    return body;
  }

  function close(skipHistoryBack = false, focusTarget?: HTMLElement) {
    if (!opened) return;
    if (focusTarget) returnFocus = focusTarget;
    opened = false;
    sheets.splice(sheets.indexOf(entry), 1);
    if (!skipHistoryBack && history.state?.ebSheetId === id) history.back();
    render();
    onClose?.();
  }

  return { open, close, isOpen: () => opened, getBody: () => body };
}

Object.assign(window, { ebConfirmLogout: confirmLogout, ebBottomSheet: { create } });
