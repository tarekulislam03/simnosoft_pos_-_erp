import { useEffect, useRef, useState } from "react";
import { api, getStoredUser } from "./api";
import { AuthScreen } from "./components/AuthScreen";
import { ConfirmProvider, useConfirm } from "./components/ConfirmDialog";
import { CustomerScreen } from "./components/CustomerScreen";
import { HelpScreen } from "./components/HelpScreen";
import { NewBillScreen } from "./components/NewBillScreen";
import { SalesScreen } from "./components/SalesScreen";
import { SettingsScreen } from "./components/SettingsScreen";
import { StaffScreen } from "./components/StaffScreen";
import { StockScreen } from "./components/StockScreen";
import type { CustomerSummary, ScreenKey, ShopSettings, StoreUser } from "./types";
import {
  clearStaleHeldBills,
  getStaleHeldBills,
  loadHeldBills,
} from "./utils/heldBills";

function formatClock(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  const sec = String(date.getSeconds()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min}:${sec}`;
}

const NAV_ITEMS: {
  key: ScreenKey;
  label: string;
  desc: string;
}[] = [
  { key: "bill", label: "Billing & POS", desc: "POS & Invoices" },
  { key: "stock", label: "Inventory & Stock", desc: "Products & Stock" },
  { key: "sales", label: "Sales & Bills", desc: "Bills & History" },
  { key: "customers", label: "Customers & Udhar", desc: "Udhar & Khata" },
  { key: "staff", label: "Staff & Salary", desc: "Salary & Advances" },
  { key: "settings", label: "Settings", desc: "Shop Details" },
  { key: "help", label: "Help & Legal", desc: "Guide, Terms & Privacy" },
];

export function App() {
  return (
    <ConfirmProvider>
      <AppShell />
    </ConfirmProvider>
  );
}

function AppShell() {
  const confirm = useConfirm();
  const [user, setUser] = useState<StoreUser | null>(() => getStoredUser());
  const [screen, setScreen] = useState<ScreenKey>("bill");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [clock, setClock] = useState(() => formatClock(new Date()));
  const [statusMsg, setStatusMsg] = useState("Ready");
  const [billCustomer, setBillCustomer] = useState<CustomerSummary | null>(null);
  const stalePromptedRef = useRef(false);

  useEffect(() => {
    async function checkStaleHeldBills() {
      if (stalePromptedRef.current) return;
      const stale = getStaleHeldBills(loadHeldBills());
      if (stale.length === 0) return;

      stalePromptedRef.current = true;
      const ok = await confirm({
        title: "Old Held Bills",
        message: `You have ${stale.length} held bill${
          stale.length > 1 ? "s" : ""
        } older than 8 hours. Clear them now?`,
        confirmLabel: "Clear Old Bills",
        cancelLabel: "Keep for Now",
        tone: "danger",
      });
      if (ok) {
        const { removedCount } = clearStaleHeldBills();
        setStatusMsg(
          `Cleared ${removedCount} old held bill${removedCount > 1 ? "s" : ""}`
        );
      }
    }

    checkStaleHeldBills();
    const id = setInterval(checkStaleHeldBills, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [confirm]);

  useEffect(() => {
    const id = setInterval(() => setClock(formatClock(new Date())), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!user) return;
    api
      .getSettings()
      .then(setSettings)
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    function onGlobalKey(e: KeyboardEvent) {
      if (e.key === "Escape" && mobileMenuOpen) {
        setMobileMenuOpen(false);
        return;
      }

      if (e.key === "F2" && screen !== "bill") {
        e.preventDefault();
        setScreen("bill");
        return;
      }

      if (
        e.key === "Enter" &&
        !e.defaultPrevented &&
        !e.shiftKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.isComposing
      ) {
        const target = e.target as HTMLElement | null;
        if (!target) return;
        const isInput =
          target.tagName === "INPUT" &&
          !["submit", "button", "reset"].includes(
            (target as HTMLInputElement).type
          );
        const isSelect = target.tagName === "SELECT";
        if (!isInput && !isSelect) return;

        const form = target.closest("form");
        if (!form) return;

        const focusables = Array.from(
          form.querySelectorAll<HTMLElement>(
            "input:not([type='hidden']):not([type='button']):not([type='reset']), select, textarea, button[type='submit']"
          )
        ).filter(
          (el) =>
            !(el as HTMLInputElement).disabled &&
            el.tabIndex !== -1 &&
            el.offsetParent !== null
        );

        const idx = focusables.indexOf(target);
        if (idx >= 0 && idx < focusables.length - 1) {
          e.preventDefault();
          focusables[idx + 1].focus();
        }
      }
    }
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, [screen, mobileMenuOpen]);

  const activeNav = NAV_ITEMS.find((n) => n.key === screen) ?? NAV_ITEMS[0];

  if (!user) {
    return (
      <AuthScreen
        onAuthenticated={(u) => {
          setUser(u);
          setScreen("bill");
        }}
      />
    );
  }

  function handleLogout() {
    api.logoutStore();
    setUser(null);
    setSettings(null);
    setMobileMenuOpen(false);
  }

  return (
    <div className="app-shell">
      <div className="workspace-body">
        <aside className="aero-sidebar no-print" aria-label="Sidebar navigation">
          <div className="sidebar-brand">
            <div>
              <div className="brand-title">
                Simnosoft Pos &amp; Erp
              </div>
              <div className="brand-sub">
                {settings?.shop_name || "Store POS & Khata"}
              </div>
            </div>
          </div>

          <div className="sidebar-header">Menu</div>
          <nav className="sidebar-nav" aria-label="Screens">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`aero-btn nav-tab sidebar-nav-btn ${
                  screen === item.key ? "active" : ""
                }`}
                onClick={() => setScreen(item.key)}
              >
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="sidebar-footer">
            <button
              type="button"
              className="aero-btn danger"
              style={{ width: "100%" }}
              onClick={handleLogout}
            >
              Log Out
            </button>
          </div>
        </aside>

        {mobileMenuOpen && (
          <div
            className="mobile-drawer-backdrop no-print"
            onClick={() => setMobileMenuOpen(false)}
          >
            <aside
              className="mobile-drawer"
              aria-label="Mobile navigation"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sidebar-brand">
                <div>
                  <div className="brand-title">
                    Simnosoft Pos &amp; Erp
                  </div>
                  <div className="brand-sub">
                    {settings?.shop_name || "Store POS & Khata"}
                  </div>
                </div>
                <button
                  type="button"
                  className="aero-btn sm"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  ✕
                </button>
              </div>

              <div className="sidebar-header">Menu</div>
              <nav className="mobile-drawer-nav" aria-label="Mobile Screens">
                {NAV_ITEMS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`aero-btn nav-tab sidebar-nav-btn ${
                      screen === item.key ? "active" : ""
                    }`}
                    onClick={() => {
                      setScreen(item.key);
                      setMobileMenuOpen(false);
                    }}
                  >
                    <span>{item.label}</span>
                  </button>
                ))}
              </nav>

              <div className="sidebar-footer">
                <button
                  type="button"
                  className="aero-btn danger"
                  style={{ width: "100%" }}
                  onClick={handleLogout}
                >
                  Log Out
                </button>
              </div>
            </aside>
          </div>
        )}

        <div className="content-column">
          <header className="aero-topbar no-print">
            <div className="topbar-left">
              <button
                type="button"
                className="aero-btn mobile-menu-btn"
                aria-label="Open navigation menu"
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen(true)}
              >
                ☰
              </button>
              <div>
                <div className="page-title">{activeNav.label}</div>
                <div className="brand-sub">{activeNav.desc}</div>
              </div>
            </div>

            <div className="topbar-right">
              <div className="status-pill-bar">{statusMsg}</div>
              <div className="recessed-clock">{clock}</div>
            </div>
          </header>

          <main className="main-area">
            {screen === "bill" && (
              <NewBillScreen
                settings={settings}
                onStatus={setStatusMsg}
                initialCustomer={billCustomer}
                onClearInitialCustomer={() => setBillCustomer(null)}
              />
            )}
            {screen === "stock" && <StockScreen onStatus={setStatusMsg} />}
            {screen === "sales" && (
              <SalesScreen settings={settings} onStatus={setStatusMsg} />
            )}
            {screen === "customers" && (
              <CustomerScreen
                onStatus={setStatusMsg}
                onStartBillForCustomer={(c) => {
                  setBillCustomer(c);
                  setScreen("bill");
                }}
              />
            )}
            {screen === "staff" && <StaffScreen onStatus={setStatusMsg} />}
            {screen === "settings" && (
              <SettingsScreen
                settings={settings}
                onSaved={setSettings}
                onStatus={setStatusMsg}
              />
            )}
            {screen === "help" && <HelpScreen />}
          </main>
        </div>
      </div>
    </div>
  );
}
