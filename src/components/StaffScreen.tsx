import { useEffect, useMemo, useState } from "react";
import { api, formatRupees, paiseToInput, rupeesToPaise } from "../api";
import type {
  StaffAbsenceRow,
  StaffIndividualReport,
  StaffMonthlySummary,
} from "../types";
import { useConfirm } from "./ConfirmDialog";
import { Pagination } from "./Pagination";
import { TableSkeleton } from "./Skeleton";

const PAGE_SIZE = 10;

interface StaffScreenProps {
  onStatus: (msg: string) => void;
}

const MONTH_OPTIONS = [
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

function getYearOptions(): string[] {
  const currentYear = new Date().getFullYear();
  const years: string[] = [];
  for (let y = currentYear - 3; y <= currentYear + 1; y++) {
    years.push(String(y));
  }
  return years;
}

function getCurrentMonth(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${yyyy}-${mm}`;
}

function getTodayDate(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatMonthLabel(month: string): string {
  const parts = month.split("-");
  if (parts.length !== 2) return month;
  const year = Number(parts[0]);
  const mon = Number(parts[1]);
  if (!year || !mon) return month;
  return new Date(year, mon - 1, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

export function StaffScreen({ onStatus }: StaffScreenProps) {
  const confirm = useConfirm();
  const [month, setMonth] = useState(getCurrentMonth);
  const [search, setSearch] = useState("");
  const [staffList, setStaffList] = useState<StaffMonthlySummary[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [reportLoading, setReportLoading] = useState(false);
  const [listPage, setListPage] = useState(1);
  const [listTotalCount, setListTotalCount] = useState(0);
  const [withdrawalsPage, setWithdrawalsPage] = useState(1);
  const [staffSummary, setStaffSummary] = useState({
    staffCount: 0,
    totalSalaryPaise: 0,
    totalAbsentDays: 0,
    totalAbsentDeductionPaise: 0,
    totalWithdrawnPaise: 0,
    totalRemainingPaise: 0,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [report, setReport] = useState<StaffIndividualReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add / Edit Staff Modal
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMonthlySummary | null>(
    null
  );
  const [staffName, setStaffName] = useState("");
  const [staffPhone, setStaffPhone] = useState("");
  const [staffSalary, setStaffSalary] = useState("10000.00");
  const [staffFormErr, setStaffFormErr] = useState<string | null>(null);

  // Record Weekly Withdrawal Modal
  const [withdrawTarget, setWithdrawTarget] =
    useState<StaffMonthlySummary | null>(null);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawDate, setWithdrawDate] = useState(getTodayDate);
  const [withdrawNote, setWithdrawNote] = useState("");
  const [withdrawErr, setWithdrawErr] = useState<string | null>(null);

  // Report sub-tab & Record Absent / Salary Cut Modal
  const [reportTab, setReportTab] = useState<"withdrawals" | "absences">(
    "withdrawals"
  );
  const [absentTarget, setAbsentTarget] =
    useState<StaffMonthlySummary | null>(null);
  const [absentDate, setAbsentDate] = useState(getTodayDate);
  const [absentNote, setAbsentNote] = useState("Absent");
  const [absentErr, setAbsentErr] = useState<string | null>(null);

  // Date-wise Attendance / Mark Absent Modal
  const [showDateAbsentModal, setShowDateAbsentModal] = useState(false);
  const [attendanceDate, setAttendanceDate] = useState(getTodayDate);
  const [attendanceStaff, setAttendanceStaff] = useState<StaffMonthlySummary[]>(
    []
  );
  const [dateAbsences, setDateAbsences] = useState<
    Record<string, StaffAbsenceRow>
  >({});
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceSavingId, setAttendanceSavingId] = useState<string | null>(
    null
  );

  async function loadStaff(
    targetMonth = month,
    q = search,
    targetPage = listPage
  ) {
    try {
      setListLoading(true);
      setError(null);
      const res = await api.listStaffMonthlyPage(
        targetMonth,
        q,
        targetPage,
        PAGE_SIZE
      );
      setStaffList(res.items);
      setListTotalCount(res.total_count);
      setStaffSummary({
        staffCount: res.staff_count,
        totalSalaryPaise: res.total_salary_paise,
        totalAbsentDays: res.total_absent_days,
        totalAbsentDeductionPaise: res.total_absent_deduction_paise,
        totalWithdrawnPaise: res.total_withdrawn_paise,
        totalRemainingPaise: res.total_remaining_paise,
      });
      setSelectedId((prev) => {
        if (prev && res.items.some((r) => r.id === prev)) return prev;
        return res.items.length > 0 ? res.items[0].id : null;
      });
    } catch (err) {
      setError(String(err));
    } finally {
      setListLoading(false);
    }
  }

  async function loadReport(
    staffId: string | null,
    targetMonth = month,
    targetWdPage = withdrawalsPage
  ) {
    if (!staffId) {
      setReport(null);
      return;
    }
    try {
      setReportLoading(true);
      const data = await api.getStaffReport(
        staffId,
        targetMonth,
        targetWdPage,
        PAGE_SIZE
      );
      setReport(data);
    } catch (err) {
      setError(String(err));
      setReport(null);
    } finally {
      setReportLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(() => loadStaff(month, search, listPage), 120);
    return () => clearTimeout(t);
  }, [month, search, listPage]);

  useEffect(() => {
    loadReport(selectedId, month, withdrawalsPage);
  }, [selectedId, month, withdrawalsPage]);

  const totals = {
    totalSalary: staffSummary.totalSalaryPaise,
    totalWithdrawn: staffSummary.totalWithdrawnPaise,
    totalRemaining: staffSummary.totalRemainingPaise,
  };

  function openAddStaff() {
    setEditingStaff(null);
    setStaffName("");
    setStaffPhone("");
    setStaffSalary("10000.00");
    setStaffFormErr(null);
    setShowStaffModal(true);
  }

  function openEditStaff(s: StaffMonthlySummary) {
    setEditingStaff(s);
    setStaffName(s.name);
    setStaffPhone(s.phone);
    setStaffSalary(paiseToInput(s.monthly_salary_paise));
    setStaffFormErr(null);
    setShowStaffModal(true);
  }

  async function handleSaveStaff(e: React.FormEvent) {
    e.preventDefault();
    setStaffFormErr(null);
    try {
      const savedId = await api.saveStaff({
        id: editingStaff?.id ?? null,
        name: staffName,
        phone: staffPhone,
        monthly_salary_paise: rupeesToPaise(staffSalary),
      });
      setShowStaffModal(false);
      setSelectedId(savedId);
      await loadStaff(month, search);
      await loadReport(savedId, month);
      onStatus(
        editingStaff
          ? `Updated staff ${staffName.trim()}`
          : `Added staff ${staffName.trim()}`
      );
    } catch (err) {
      setStaffFormErr(String(err));
    }
  }

  async function handleDeleteStaff(s: StaffMonthlySummary) {
    const ok = await confirm({
      title: "Delete Staff",
      message: `Delete staff "${s.name}" and all their withdrawal records?`,
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.deleteStaff(s.id);
      if (selectedId === s.id) {
        setSelectedId(null);
      }
      await loadStaff(month, search);
      onStatus(`Deleted staff ${s.name}`);
    } catch (err) {
      setError(String(err));
    }
  }

  function openWithdrawModal(s: StaffMonthlySummary) {
    setWithdrawTarget(s);
    setWithdrawAmount("");
    setWithdrawDate(getTodayDate());
    setWithdrawNote("Weekly Withdrawal");
    setWithdrawErr(null);
  }

  async function handleAddWithdrawal(e: React.FormEvent) {
    e.preventDefault();
    if (!withdrawTarget) return;
    setWithdrawErr(null);
    const amountPaise = rupeesToPaise(withdrawAmount);
    if (amountPaise <= 0) {
      setWithdrawErr("Please enter a withdrawal amount greater than 0.");
      return;
    }
    try {
      await api.addStaffWithdrawal({
        staff_id: withdrawTarget.id,
        amount_paise: amountPaise,
        withdrawal_date: withdrawDate,
        note: withdrawNote,
      });
      const targetId = withdrawTarget.id;
      const targetName = withdrawTarget.name;
      setWithdrawTarget(null);
      setSelectedId(targetId);
      await loadStaff(month, search);
      await loadReport(targetId, month);
      onStatus(
        `Recorded ${formatRupees(amountPaise)} withdrawal for ${targetName}`
      );
    } catch (err) {
      setWithdrawErr(String(err));
    }
  }

  async function handleDeleteWithdrawal(withdrawalId: string) {
    const ok = await confirm({
      title: "Remove Withdrawal",
      message: "Remove this withdrawal entry?",
      confirmLabel: "Remove",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.deleteStaffWithdrawal(withdrawalId);
      await loadStaff(month, search);
      if (selectedId) {
        await loadReport(selectedId, month);
      }
      onStatus("Removed withdrawal entry");
    } catch (err) {
      setError(String(err));
    }
  }

  function calcSuggestedCutPaise(
    salaryPaise: number,
    daysVal: number,
    ym: string
  ): number {
    const [y, m] = ym.split("-").map(Number);
    const daysInMonth = y && m ? new Date(y, m, 0).getDate() : 30;
    return Math.round((salaryPaise / daysInMonth) * Math.max(0, daysVal));
  }

  function openAbsentModal(s: StaffMonthlySummary) {
    setAbsentTarget(s);
    setAbsentDate(getTodayDate());
    setAbsentNote("Absent");
    setAbsentErr(null);
  }

  async function handleAddAbsence(e: React.FormEvent) {
    e.preventDefault();
    if (!absentTarget) return;
    setAbsentErr(null);
    const ym = absentDate.slice(0, 7) || month;
    const cutPaise = calcSuggestedCutPaise(
      absentTarget.monthly_salary_paise,
      1,
      ym
    );
    try {
      await api.setStaffAbsenceForDate({
        staff_id: absentTarget.id,
        absence_date: absentDate,
        days: 1,
        deduction_paise: cutPaise,
        note: absentNote,
      });
      const targetId = absentTarget.id;
      const targetName = absentTarget.name;
      setAbsentTarget(null);
      setSelectedId(targetId);
      setReportTab("absences");
      await loadStaff(month, search);
      await loadReport(targetId, month);
      onStatus(
        `Marked ${targetName} absent on ${absentDate} (-${formatRupees(cutPaise)})`
      );
    } catch (err) {
      setAbsentErr(String(err));
    }
  }

  async function handleDeleteAbsence(absenceId: string) {
    const ok = await confirm({
      title: "Remove Absent Entry",
      message: "Remove this absent / salary cut entry?",
      confirmLabel: "Remove",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.deleteStaffAbsence(absenceId);
      await loadStaff(month, search);
      if (selectedId) {
        await loadReport(selectedId, month);
      }
      onStatus("Removed absent entry");
    } catch (err) {
      setError(String(err));
    }
  }

  async function loadDateAttendance(targetDate: string) {
    setAttendanceLoading(true);
    try {
      const ym = targetDate.slice(0, 7) || month;
      const [staffRes, absRows] = await Promise.all([
        api.listStaffMonthlyPage(ym, "", 1, 200),
        api.listAbsencesByDate(targetDate),
      ]);
      setAttendanceStaff(staffRes.items);
      const map: Record<string, StaffAbsenceRow> = {};
      for (const a of absRows) {
        map[a.staff_id] = a;
      }
      setDateAbsences(map);
    } catch (err) {
      setError(String(err));
    } finally {
      setAttendanceLoading(false);
    }
  }

  function openDateAbsentModal() {
    const today = getTodayDate();
    setAttendanceDate(today);
    setShowDateAbsentModal(true);
    loadDateAttendance(today);
  }

  async function handleMarkAttendance(
    s: StaffMonthlySummary,
    days: 0 | 0.5 | 1
  ) {
    setAttendanceSavingId(s.id);
    try {
      const ym = attendanceDate.slice(0, 7) || month;
      const cutPaise =
        days > 0 ? calcSuggestedCutPaise(s.monthly_salary_paise, days, ym) : 0;
      await api.setStaffAbsenceForDate({
        staff_id: s.id,
        absence_date: attendanceDate,
        days,
        deduction_paise: cutPaise,
        note: days === 0.5 ? "Half Day Absent" : "Absent",
      });
      await loadDateAttendance(attendanceDate);
      await loadStaff(month, search);
      if (selectedId) {
        await loadReport(selectedId, month);
      }
      onStatus(
        days === 0
          ? `Marked ${s.name} Present on ${attendanceDate}`
          : `Marked ${s.name} Absent (${days}d, -${formatRupees(cutPaise)}) on ${attendanceDate}`
      );
    } catch (err) {
      setError(String(err));
    } finally {
      setAttendanceSavingId(null);
    }
  }

  const [selectedYear, selectedMonth] = month.split("-");
  const yearOptions = useMemo(() => getYearOptions(), []);

  return (
    <div className="screen-stack">
      <div className="sales-summary-row">
        <div className="aero-stat">
          <div className="stat-label">Total Staff</div>
          <div className="stat-val">{staffSummary.staffCount}</div>
          <div className="stat-sub">{formatMonthLabel(month)}</div>
        </div>
        <div className="aero-stat">
          <div className="stat-label">Total Monthly Salary</div>
          <div className="stat-val">{formatRupees(totals.totalSalary)}</div>
          <div className="stat-sub">Gross payroll</div>
        </div>
        <div className="aero-stat">
          <div className="stat-label">Total Withdrawn</div>
          <div className="stat-val">{formatRupees(totals.totalWithdrawn)}</div>
          <div className="stat-sub">Weekly advances</div>
        </div>
        <div className="aero-stat">
          <div className="stat-label">Total Absent Cut</div>
          <div className="stat-val staff-payable-negative">
            {formatRupees(staffSummary.totalAbsentDeductionPaise)}
          </div>
          <div className="stat-sub">{staffSummary.totalAbsentDays} absent days</div>
        </div>
        <div className="aero-stat highlight-stat">
          <div className="stat-label">End-of-Month Payable</div>
          <div className="stat-val">{formatRupees(totals.totalRemaining)}</div>
          <div className="stat-sub">Salary left after deductions</div>
        </div>
      </div>

      <div className="aero-toolbar sales-filter-bar">
        <input
          type="text"
          className="aero-input lg"
          style={{ flex: 1, minWidth: "220px" }}
          placeholder="Search staff by name or phone..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setListPage(1);
          }}
        />
        <div className="filter-date-range">
          <label className="date-field">
            <span>Month</span>
            <select
              className="aero-input"
              value={selectedMonth}
              onChange={(e) => setMonth(`${selectedYear}-${e.target.value}`)}
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label className="date-field">
            <span>Year</span>
            <select
              className="aero-input"
              value={selectedYear}
              onChange={(e) => setMonth(`${e.target.value}-${selectedMonth}`)}
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="aero-btn"
            onClick={openDateAbsentModal}
          >
            Mark Absent (Date-wise)
          </button>
          <button
            type="button"
            className="aero-btn primary"
            onClick={openAddStaff}
          >
            + Add Staff
          </button>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="staff-layout">
        <div className="aero-box fill-box">
          <div className="box-header">
            <span>Staff List — {formatMonthLabel(month)}</span>
            <span className="cell-sub">Click a staff member for report</span>
          </div>
          <div className="table-scroll">
            <table className="aero-table dense-table mobile-cards">
              <thead>
                <tr>
                  <th>Name &amp; Phone</th>
                  <th className="num">Monthly Salary</th>
                  <th className="num">Withdrawn</th>
                  <th className="num">End-of-Month</th>
                </tr>
              </thead>
              <tbody>
                {listLoading ? (
                  <TableSkeleton rows={6} cols={4} />
                ) : staffList.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="empty-cell">
                      No staff members yet. Click &quot;+ Add Staff&quot; to add
                      one.
                    </td>
                  </tr>
                ) : (
                  staffList.map((s) => (
                    <tr
                      key={s.id}
                      className={selectedId === s.id ? "selected" : ""}
                      style={{ cursor: "pointer" }}
                      onClick={() => {
                        setSelectedId(s.id);
                        setWithdrawalsPage(1);
                      }}
                    >
                      <td data-label="Staff">
                        <div className="cell-main">{s.name}</div>
                        <div className="cell-sub">
                          {s.phone || "No phone"}
                          {s.carry_forward_advance_paise > 0
                            ? ` · Prev Adv: ${formatRupees(s.carry_forward_advance_paise)}`
                            : ""}
                          {s.absent_deduction_paise > 0
                            ? ` · Absent Cut: ${formatRupees(s.absent_deduction_paise)}`
                            : ""}
                        </div>
                      </td>
                      <td data-label="Monthly Salary" className="num">
                        {formatRupees(s.monthly_salary_paise)}
                      </td>
                      <td data-label="Withdrawn" className="num">
                        <div>{formatRupees(s.withdrawn_paise)}</div>
                        <div className="cell-sub">
                          {s.withdrawal_count} entries
                        </div>
                      </td>
                      <td
                        data-label="End-of-Month"
                        className={`num ${
                          s.remaining_paise < 0
                            ? "staff-payable-negative"
                            : "staff-payable-positive"
                        }`}
                      >
                        {formatRupees(s.remaining_paise)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={listPage}
            pageSize={PAGE_SIZE}
            totalItems={listTotalCount}
            onPageChange={setListPage}
          />
        </div>

        <div className="aero-box fill-box">
          <div className="box-header">
            <span>
              {report
                ? `${report.staff.name} — Salary Report`
                : "Individual Staff Salary Report"}
            </span>
            {report && (
              <div style={{ display: "flex", gap: "6px" }}>
                <button
                  type="button"
                  className="aero-btn sm"
                  onClick={() => openEditStaff(report.staff)}
                >
                  Edit Info
                </button>
                <button
                  type="button"
                  className="aero-btn sm danger"
                  onClick={() => handleDeleteStaff(report.staff)}
                >
                  Delete
                </button>
              </div>
            )}
          </div>

          {!report ? (
            <div className="empty-cell">
              Click any staff member on the left to see their monthly salary,
              weekly withdrawals, and end-of-month payable amount.
            </div>
          ) : (
            <div className="staff-report-body">
              <div className="staff-report-meta">
                <div className="report-person-name">{report.staff.name}</div>
                <div className="report-person-sub">
                  Phone: {report.staff.phone || "Not added"} · Month:{" "}
                  {formatMonthLabel(report.month)}
                </div>
                <div className="staff-report-actions" style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="aero-btn primary"
                    onClick={() => openWithdrawModal(report.staff)}
                  >
                    + Record Weekly Withdrawal
                  </button>
                  <button
                    type="button"
                    className="aero-btn"
                    onClick={() => openAbsentModal(report.staff)}
                  >
                    + Record Absent / Salary Cut
                  </button>
                </div>
              </div>

              <div className="staff-breakdown-grid">
                <div className="staff-metric-card">
                  <div className="stat-label">Monthly Salary</div>
                  <div className="staff-metric-val">
                    {formatRupees(report.staff.monthly_salary_paise)}
                  </div>
                </div>
                {report.staff.carry_forward_advance_paise > 0 && (
                  <div className="staff-metric-card">
                    <div className="stat-label">Prev. Month Advance</div>
                    <div className="staff-metric-val staff-payable-negative">
                      - {formatRupees(report.staff.carry_forward_advance_paise)}
                    </div>
                  </div>
                )}
                <div className="staff-metric-card">
                  <div className="stat-label">
                    Absent Cut ({report.staff.absent_days}d)
                  </div>
                  <div className="staff-metric-val staff-payable-negative">
                    - {formatRupees(report.staff.absent_deduction_paise)}
                  </div>
                </div>
                <div className="staff-metric-card">
                  <div className="stat-label">
                    Withdrawals ({report.staff.withdrawal_count})
                  </div>
                  <div className="staff-metric-val staff-payable-negative">
                    - {formatRupees(report.staff.withdrawn_paise)}
                  </div>
                </div>
                <div className="staff-metric-card highlight">
                  <div className="stat-label">
                    {report.staff.remaining_paise < 0
                      ? "Advance Carry-Forward"
                      : "End-of-Month Payable"}
                  </div>
                  <div
                    className={`staff-metric-val ${
                      report.staff.remaining_paise < 0
                        ? "staff-payable-negative"
                        : "staff-payable-positive"
                    }`}
                  >
                    {formatRupees(report.staff.remaining_paise)}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: "6px", marginBottom: "8px" }}>
                <button
                  type="button"
                  className={`aero-btn sm ${reportTab === "withdrawals" ? "primary" : ""}`}
                  onClick={() => setReportTab("withdrawals")}
                >
                  Withdrawals ({report.total_withdrawals})
                </button>
                <button
                  type="button"
                  className={`aero-btn sm ${reportTab === "absences" ? "primary" : ""}`}
                  onClick={() => setReportTab("absences")}
                >
                  Absent / Salary Cuts ({report.total_absences})
                </button>
              </div>

              {reportTab === "withdrawals" ? (
                <>
                  <div className="table-scroll">
                    <table className="aero-table dense-table mobile-cards">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Note / Week</th>
                          <th className="num">Amount</th>
                          <th style={{ width: "86px" }}></th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportLoading ? (
                          <TableSkeleton rows={5} cols={4} />
                        ) : report.withdrawals.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="empty-cell">
                              No withdrawals recorded for{" "}
                              {formatMonthLabel(report.month)}.
                            </td>
                          </tr>
                        ) : (
                          report.withdrawals.map((w) => (
                            <tr key={w.id}>
                              <td data-label="Date" className="ledger-date">{w.withdrawal_date}</td>
                              <td data-label="Note / Week">
                                <div className="cell-main">
                                  {w.note || "Weekly Withdrawal"}
                                </div>
                              </td>
                              <td data-label="Amount" className="num ledger-amount staff-payable-negative">
                                - {formatRupees(w.amount_paise)}
                              </td>
                              <td data-label="Actions" className="card-actions-cell">
                                <button
                                  type="button"
                                  className="aero-btn sm danger"
                                  onClick={() => handleDeleteWithdrawal(w.id)}
                                >
                                  Delete
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={withdrawalsPage}
                    pageSize={PAGE_SIZE}
                    totalItems={report.total_withdrawals}
                    onPageChange={setWithdrawalsPage}
                  />
                </>
              ) : (
                <div className="table-scroll">
                  <table className="aero-table dense-table mobile-cards">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th className="num">Days</th>
                        <th>Note</th>
                        <th className="num">Salary Cut</th>
                        <th style={{ width: "86px" }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {reportLoading ? (
                        <TableSkeleton rows={5} cols={5} />
                      ) : report.absences.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="empty-cell">
                            No absences recorded for{" "}
                            {formatMonthLabel(report.month)}.
                          </td>
                        </tr>
                      ) : (
                        report.absences.map((a) => (
                          <tr key={a.id}>
                            <td data-label="Date" className="ledger-date">{a.absence_date}</td>
                            <td data-label="Days" className="num">{a.days}</td>
                            <td data-label="Note">
                              <div className="cell-main">{a.note || "Absent"}</div>
                            </td>
                            <td data-label="Salary Cut" className="num ledger-amount staff-payable-negative">
                              - {formatRupees(a.deduction_paise)}
                            </td>
                            <td data-label="Actions" className="card-actions-cell">
                              <button
                                type="button"
                                className="aero-btn sm danger"
                                onClick={() => handleDeleteAbsence(a.id)}
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {showStaffModal && (
        <div className="modal-backdrop">
          <div className="aero-modal narrow">
            <div className="aero-titlebar">
              <span>{editingStaff ? "Edit Staff Member" : "Add New Staff"}</span>
              <button
                type="button"
                className="aero-btn sm"
                onClick={() => setShowStaffModal(false)}
              >
                Close
              </button>
            </div>
            <form onSubmit={handleSaveStaff}>
              <div className="modal-body form-stack">
                {staffFormErr && (
                  <div className="error-banner">{staffFormErr}</div>
                )}
                <label className="field">
                  <span>Staff Name *</span>
                  <input
                    className="aero-input"
                    required
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    placeholder="e.g. Ramesh Kumar"
                  />
                </label>
                <label className="field">
                  <span>Phone Number</span>
                  <input
                    className="aero-input"
                    value={staffPhone}
                    onChange={(e) => setStaffPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                  />
                </label>
                <label className="field">
                  <span>Monthly Salary (₹) *</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="aero-input num"
                    required
                    value={staffSalary}
                    onChange={(e) => setStaffSalary(e.target.value)}
                  />
                </label>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="aero-btn"
                  onClick={() => setShowStaffModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="aero-btn primary">
                  {editingStaff ? "Save Changes" : "Add Staff"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {withdrawTarget && (
        <div className="modal-backdrop">
          <div className="aero-modal narrow">
            <div className="aero-titlebar">
              <span>Record Weekly Withdrawal</span>
              <button
                type="button"
                className="aero-btn sm"
                onClick={() => setWithdrawTarget(null)}
              >
                Close
              </button>
            </div>
            <form onSubmit={handleAddWithdrawal}>
              <div className="modal-body form-stack">
                {withdrawErr && (
                  <div className="error-banner">{withdrawErr}</div>
                )}
                <div>
                  <div className="cell-main">{withdrawTarget.name}</div>
                  <div className="cell-sub">
                    Monthly Salary:{" "}
                    {formatRupees(withdrawTarget.monthly_salary_paise)} |
                    Current Remaining:{" "}
                    {formatRupees(withdrawTarget.remaining_paise)}
                  </div>
                </div>
                <label className="field">
                  <span>Withdrawal Amount (₹) *</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="aero-input num"
                    required
                    autoFocus
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    placeholder="e.g. 2500.00"
                  />
                </label>
                <label className="field">
                  <span>Date *</span>
                  <input
                    type="date"
                    className="aero-input"
                    required
                    value={withdrawDate}
                    onChange={(e) => setWithdrawDate(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Note / Week</span>
                  <input
                    className="aero-input"
                    value={withdrawNote}
                    onChange={(e) => setWithdrawNote(e.target.value)}
                    placeholder="e.g. Week 1 Advance"
                  />
                </label>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="aero-btn"
                  onClick={() => setWithdrawTarget(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="aero-btn primary">
                  Save Withdrawal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {absentTarget && (
        <div className="modal-backdrop">
          <div className="aero-modal narrow">
            <div className="aero-titlebar">
              <span>Record Absent / Salary Cut</span>
              <button
                type="button"
                className="aero-btn sm"
                onClick={() => setAbsentTarget(null)}
              >
                Close
              </button>
            </div>
            <form onSubmit={handleAddAbsence}>
              <div className="modal-body form-stack">
                {absentErr && <div className="error-banner">{absentErr}</div>}
                <div>
                  <div className="cell-main">{absentTarget.name}</div>
                  <div className="cell-sub">
                    Monthly Salary: {formatRupees(absentTarget.monthly_salary_paise)}{" "}
                    · Auto Cut:{" "}
                    {formatRupees(
                      calcSuggestedCutPaise(
                        absentTarget.monthly_salary_paise,
                        1,
                        absentDate.slice(0, 7) || month
                      )
                    )}{" "}
                    / day
                  </div>
                </div>
                <label className="field">
                  <span>Absent Date *</span>
                  <input
                    type="date"
                    className="aero-input"
                    required
                    value={absentDate}
                    onChange={(e) => setAbsentDate(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Note / Reason</span>
                  <input
                    className="aero-input"
                    value={absentNote}
                    onChange={(e) => setAbsentNote(e.target.value)}
                    placeholder="e.g. Absent - Personal work"
                  />
                </label>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="aero-btn"
                  onClick={() => setAbsentTarget(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="aero-btn primary">
                  Save Absent Cut
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showDateAbsentModal && (
        <div className="modal-backdrop">
          <div className="aero-modal print-modal" role="dialog" aria-modal="true">
            <div className="aero-titlebar">
              <span>Mark Absent by Date</span>
              <button
                type="button"
                className="aero-btn sm"
                onClick={() => setShowDateAbsentModal(false)}
              >
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div className="aero-toolbar" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
                <label className="date-field">
                  <span>Select Date</span>
                  <input
                    type="date"
                    className="aero-input"
                    value={attendanceDate}
                    onChange={(e) => {
                      const d = e.target.value;
                      setAttendanceDate(d);
                      if (d) loadDateAttendance(d);
                    }}
                  />
                </label>
                <span className="cell-sub">
                  Absent cuts are automatically deducted from end-of-month salary.
                </span>
              </div>

              <div className="aero-box">
                <div className="table-scroll">
                  <table className="aero-table dense-table">
                    <thead>
                      <tr>
                        <th>Staff</th>
                        <th className="num">Monthly Salary</th>
                        <th className="num">1 Day Cut</th>
                        <th>Status on {attendanceDate}</th>
                        <th>Mark Attendance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attendanceLoading ? (
                        <tr>
                          <td colSpan={5} className="empty-cell">
                            Loading staff attendance...
                          </td>
                        </tr>
                      ) : attendanceStaff.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="empty-cell">
                            No staff members added yet.
                          </td>
                        </tr>
                      ) : (
                        attendanceStaff.map((s) => {
                          const abs = dateAbsences[s.id];
                          const currentDays = abs ? abs.days : 0;
                          const perDayCut = calcSuggestedCutPaise(
                            s.monthly_salary_paise,
                            1,
                            attendanceDate.slice(0, 7) || month
                          );
                          const isBusy = attendanceSavingId === s.id;
                          return (
                            <tr key={s.id}>
                              <td>
                                <div className="cell-main">{s.name}</div>
                                <div className="cell-sub">
                                  {s.phone || "No phone"}
                                </div>
                              </td>
                              <td className="num">
                                {formatRupees(s.monthly_salary_paise)}
                              </td>
                              <td className="num">
                                {formatRupees(perDayCut)}
                              </td>
                              <td>
                                {currentDays === 0 ? (
                                  <span className="status-pill completed">
                                    Present
                                  </span>
                                ) : (
                                  <span className="status-pill cancelled">
                                    Absent ({currentDays}d · -
                                    {formatRupees(abs.deduction_paise)})
                                  </span>
                                )}
                              </td>
                              <td>
                                <div style={{ display: "flex", gap: "6px" }}>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    className={`aero-btn sm ${currentDays === 0 ? "primary" : ""}`}
                                    onClick={() => handleMarkAttendance(s, 0)}
                                  >
                                    Present
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    className={`aero-btn sm ${currentDays === 0.5 ? "danger" : ""}`}
                                    onClick={() => handleMarkAttendance(s, 0.5)}
                                  >
                                    Half Day
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    className={`aero-btn sm ${currentDays >= 1 ? "danger" : ""}`}
                                    onClick={() => handleMarkAttendance(s, 1)}
                                  >
                                    Absent
                                  </button>
                                </div>
                              </td>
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
              <button
                type="button"
                className="aero-btn"
                onClick={() => setShowDateAbsentModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
