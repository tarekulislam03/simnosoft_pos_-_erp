import { useEffect, useMemo, useState } from "react";
import { api, formatRupees } from "../api";
import type { ProfitLossPeriod, ProfitLossReportResponse } from "../types";

interface ProfitLossModalProps {
  onClose: () => void;
}

function formatPeriodLabel(period: string, mode: ProfitLossPeriod): string {
  if (mode === "monthly") {
    const [y, m] = period.split("-");
    const year = Number(y);
    const month = Number(m);
    if (year && month) {
      return new Date(year, month - 1, 1).toLocaleDateString("en-IN", {
        month: "long",
        year: "numeric",
      });
    }
  }
  if (mode === "daily") {
    const [y, m, d] = period.split("-").map(Number);
    if (y && m && d) {
      return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }
  }
  return period;
}

function formatProfitLoss(paise: number): string {
  if (paise < 0) return `-${formatRupees(Math.abs(paise))}`;
  if (paise > 0) return `+${formatRupees(paise)}`;
  return formatRupees(0);
}

function getYearOptions(): string[] {
  const currentYear = new Date().getFullYear();
  const years: string[] = [];
  for (let y = currentYear - 3; y <= currentYear + 1; y++) {
    years.push(String(y));
  }
  return years;
}

export function ProfitLossModal({ onClose }: ProfitLossModalProps) {
  const [period, setPeriod] = useState<ProfitLossPeriod>("daily");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selectedYear, setSelectedYear] = useState("");
  const [report, setReport] = useState<ProfitLossReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const yearOptions = useMemo(() => getYearOptions(), []);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        let effectiveFrom = "";
        let effectiveTo = "";
        if (period === "daily") {
          effectiveFrom = fromDate;
          effectiveTo = toDate;
        } else if (period === "monthly" && selectedYear) {
          effectiveFrom = `${selectedYear}-01-01`;
          effectiveTo = `${selectedYear}-12-31`;
        }
        const res = await api.getProfitLossReport(
          period,
          effectiveFrom,
          effectiveTo
        );
        if (active) setReport(res);
      } catch (err) {
        if (active) setError(String(err));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [period, fromDate, toDate, selectedYear]);

  const totalMarginPct =
    report && report.total_sales_paise > 0
      ? ((report.total_profit_paise / report.total_sales_paise) * 100).toFixed(1)
      : "0.0";

  return (
    <div className="modal-backdrop">
      <div className="aero-modal print-modal" role="dialog" aria-modal="true">
        <div className="aero-titlebar">
          <span>Profit &amp; Loss Report</span>
          <button type="button" className="aero-btn sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div className="aero-toolbar" style={{ flexWrap: "wrap", gap: "8px", justifyContent: "space-between" }}>
            <div style={{ display: "flex", gap: "6px" }}>
              {(
                [
                  { key: "daily", label: "Each Date (Daily)" },
                  { key: "monthly", label: "Monthly" },
                  { key: "yearly", label: "Yearly" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`aero-btn sm ${period === tab.key ? "primary" : ""}`}
                  onClick={() => setPeriod(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {period === "daily" && (
              <div className="filter-date-range">
                <label className="date-field">
                  <span>From</span>
                  <input
                    type="date"
                    className="aero-input"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                  />
                </label>
                <label className="date-field">
                  <span>To</span>
                  <input
                    type="date"
                    className="aero-input"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                  />
                </label>
                {(fromDate || toDate) && (
                  <button
                    type="button"
                    className="aero-btn sm"
                    onClick={() => {
                      setFromDate("");
                      setToDate("");
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            {period === "monthly" && (
              <div className="filter-date-range">
                <label className="date-field">
                  <span>Year</span>
                  <select
                    className="aero-input"
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                  >
                    <option value="">All Years</option>
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </div>

          {error && <div className="error-banner">{error}</div>}

          {report && (
            <div className="sales-summary-row">
              <div className="aero-stat">
                <div className="stat-label">Total Sales</div>
                <div className="stat-val">{formatRupees(report.total_sales_paise)}</div>
                <div className="stat-sub">{report.total_bills} completed bills</div>
              </div>
              <div className="aero-stat">
                <div className="stat-label">Purchase Cost</div>
                <div className="stat-val">{formatRupees(report.total_cost_paise)}</div>
                <div className="stat-sub">Cost of goods sold</div>
              </div>
              <div className="aero-stat highlight-stat">
                <div className="stat-label">
                  {report.total_profit_paise >= 0 ? "Net Profit" : "Net Loss"}
                </div>
                <div
                  className={`stat-val ${
                    report.total_profit_paise < 0 ? "staff-payable-negative" : ""
                  }`}
                  style={
                    report.total_profit_paise >= 0 ? { color: "#15803d" } : undefined
                  }
                >
                  {formatProfitLoss(report.total_profit_paise)}
                </div>
                <div className="stat-sub">Margin: {totalMarginPct}%</div>
              </div>
              <div className="aero-stat">
                <div className="stat-label">Total Discount</div>
                <div className="stat-val">{formatRupees(report.total_discount_paise)}</div>
                <div className="stat-sub">Given on bills</div>
              </div>
            </div>
          )}

          <div className="aero-box">
            <div className="table-scroll">
              <table className="aero-table dense-table">
                <thead>
                  <tr>
                    <th>
                      {period === "daily"
                        ? "Date"
                        : period === "monthly"
                          ? "Month"
                          : "Year"}
                    </th>
                    <th className="num">Bills</th>
                    <th className="num">Sales</th>
                    <th className="num">Purchase Cost</th>
                    <th className="num">Discount</th>
                    <th className="num">Profit / Loss</th>
                    <th className="num">Margin %</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="empty-cell">
                        Loading profit &amp; loss report...
                      </td>
                    </tr>
                  ) : !report || report.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="empty-cell">
                        No completed sales found for this period.
                      </td>
                    </tr>
                  ) : (
                    report.rows.map((row) => {
                      const margin =
                        row.sales_paise > 0
                          ? ((row.profit_paise / row.sales_paise) * 100).toFixed(1)
                          : "0.0";
                      const isLoss = row.profit_paise < 0;
                      return (
                        <tr key={row.period}>
                          <td>
                            <strong>{formatPeriodLabel(row.period, period)}</strong>
                          </td>
                          <td className="num">{row.bills_count}</td>
                          <td className="num">{formatRupees(row.sales_paise)}</td>
                          <td className="num">{formatRupees(row.cost_paise)}</td>
                          <td className="num">{formatRupees(row.discount_paise)}</td>
                          <td
                            className="num"
                            style={{
                              fontWeight: 700,
                              color: isLoss ? "#b91c1c" : "#15803d",
                            }}
                          >
                            {formatProfitLoss(row.profit_paise)}
                          </td>
                          <td className="num">{margin}%</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="aero-btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
