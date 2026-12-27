import { useEffect, useState } from "react";
import { api } from "../api";
import type { BackupFileInfo, ShopSettings } from "../types";
import { useConfirm } from "./ConfirmDialog";

interface SettingsScreenProps {
  settings: ShopSettings | null;
  onSaved: (next: ShopSettings) => void;
  onStatus: (msg: string) => void;
}

export function SettingsScreen({
  settings,
  onSaved,
  onStatus,
}: SettingsScreenProps) {
  const confirm = useConfirm();
  const [shopName, setShopName] = useState(settings?.shop_name || "");
  const [address, setAddress] = useState(settings?.address || "");
  const [phone, setPhone] = useState(settings?.phone || "");
  const [gstin, setGstin] = useState(settings?.gstin || "");
  const [stateCode, setStateCode] = useState(settings?.state_code || "19");
  const [backups, setBackups] = useState<BackupFileInfo[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setShopName(settings.shop_name);
      setAddress(settings.address);
      setPhone(settings.phone);
      setGstin(settings.gstin);
      setStateCode(settings.state_code || "19");
    }
  }, [settings]);

  async function loadBackups() {
    try {
      const list = await api.listBackups();
      setBackups(list);
    } catch (e) {
      setErr(String(e));
    }
  }

  useEffect(() => {
    loadBackups();
  }, []);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const updated = await api.updateSettings({
        shop_name: shopName,
        address,
        phone,
        gstin,
        state_code: stateCode,
      });
      onSaved(updated);
      setMsg("Shop settings saved.");
      onStatus("Saved shop settings");
    } catch (e2) {
      setErr(String(e2));
    }
  }

  async function handleBackup() {
    setMsg(null);
    setErr(null);
    try {
      const info = await api.backupDatabase();
      await loadBackups();
      setMsg(`Snapshot created: ${info.name}`);
      onStatus(`Snapshot created: ${info.name}`);
    } catch (e) {
      setErr(String(e));
    }
  }

  async function handleRestore(path: string) {
    const ok = await confirm({
      title: "Restore Snapshot",
      message:
        "Restore this snapshot? Current browser data will be replaced by the snapshot.",
      confirmLabel: "Restore",
      tone: "danger",
    });
    if (!ok) return;
    setMsg(null);
    setErr(null);
    try {
      await api.restoreDatabase(path);
      const freshSettings = await api.getSettings();
      onSaved(freshSettings);
      setMsg("Data restored successfully.");
      onStatus("Data restored");
    } catch (e) {
      setErr(String(e));
    }
  }

  return (
    <div className="settings-grid">
      <div className="aero-box">
        <div className="box-header">
          <span>Shop Details (Printed on GST Invoice)</span>
        </div>
        <form onSubmit={handleSaveSettings} className="box-pad">
          {msg && <div className="success-banner">{msg}</div>}
          {err && <div className="error-banner">{err}</div>}
          <div className="form-stack">
            <label className="field">
              <span>Shop Name *</span>
              <input
                className="aero-input lg"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Address</span>
              <input
                className="aero-input lg"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Phone</span>
              <input
                className="aero-input lg"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </label>
            <label className="field">
              <span>GSTIN</span>
              <input
                className="aero-input lg"
                value={gstin}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setGstin(val);
                  if (val.length >= 2 && /^\d{2}/.test(val)) {
                    setStateCode(val.slice(0, 2));
                  }
                }}
                placeholder="e.g. 19ABCDE1234F1Z5"
              />
            </label>
            <label className="field">
              <span>State Code (2 digits, e.g. 19 = West Bengal)</span>
              <input
                className="aero-input lg"
                maxLength={2}
                value={stateCode}
                onChange={(e) => setStateCode(e.target.value)}
                required
              />
            </label>
            <div>
              <button type="submit" className="aero-btn primary lg">
                Save Settings
              </button>
            </div>
          </div>
        </form>
      </div>

      <div className="aero-box">
        <div className="box-header">
          <span>Browser Snapshots &amp; Restore</span>
          <button type="button" className="aero-btn sm primary" onClick={handleBackup}>
            Create Snapshot
          </button>
        </div>
        <div className="box-pad form-stack">
          <div className="cell-sub">
            Connected to Neon Lakebase Postgres. Use Neon branches and snapshots for database backup and instant restore.
          </div>

          <div className="table-scroll" style={{ maxHeight: "320px" }}>
            <table className="aero-table">
              <thead>
                <tr>
                  <th>Snapshot</th>
                  <th className="num">Size</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {backups.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="empty-cell">
                      No snapshots yet. Click "Create Snapshot".
                    </td>
                  </tr>
                ) : (
                  backups.map((b) => (
                    <tr key={b.path}>
                      <td title={b.path}>{b.name}</td>
                      <td className="num">{Math.round(b.size_bytes / 1024)} KB</td>
                      <td>
                        <button
                          type="button"
                          className="aero-btn sm"
                          onClick={() => handleRestore(b.path)}
                        >
                          Restore
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
