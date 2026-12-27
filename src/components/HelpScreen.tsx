import { useState } from "react";

export function HelpScreen() {
  const [fontSize, setFontSize] = useState(14);

  return (
    <div className="screen-stack help-scroll-stack">
      <div className="aero-box">
        <div className="box-header">
          <span>Help &amp; Complete User Guide</span>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <button
              type="button"
              className="aero-btn sm"
              aria-label="Decrease font size"
              disabled={fontSize <= 12}
              onClick={() => setFontSize((s) => Math.max(12, s - 1))}
            >
              A−
            </button>
            <span style={{ fontSize: "12px", fontWeight: 700, minWidth: "34px", textAlign: "center" }}>
              {fontSize}px
            </span>
            <button
              type="button"
              className="aero-btn sm"
              aria-label="Increase font size"
              disabled={fontSize >= 22}
              onClick={() => setFontSize((s) => Math.min(22, s + 1))}
            >
              A+
            </button>
          </div>
        </div>
        <div
          className="box-pad form-stack"
          style={{ fontSize: `${fontSize}px`, lineHeight: 1.75 }}
        >
          <div>
            <strong>1. Billing &amp; Point of Sale (POS)</strong>
            <p style={{ marginTop: "6px" }}>
              The Billing &amp; POS screen is the primary counter workspace
              designed for fast, everyday retail checkout. To begin a bill,
              click on the Search Product field at the top left and type any
              part of a product&apos;s brand, name, shade code, or HSN code. A
              matching list will appear immediately with each item&apos;s pack
              size, available stock, and GST-inclusive selling price. Selecting
              an item adds it to the cart table below, where you can adjust the
              quantity using the minus (−) and plus (+) stepper buttons or type
              a decimal/custom quantity directly into the box. If you need to
              offer a custom unit rate for a specific customer, you can also edit
              the Rate (₹) column directly on that line item without changing
              the master catalog price.
            </p>
            <p style={{ marginTop: "8px" }}>
              On the right-hand checkout column, you can either leave the
              customer blank for a quick Walk-in Customer cash sale or enter the
              buyer&apos;s name, mobile number, GSTIN, and 2-digit state code.
              If you type a name or phone number belonging to an existing
              customer, selecting them from the suggestion list automatically
              links their khata balance and shows their current Udhar or Advance
              status. Even if you enter a brand-new customer&apos;s name and
              phone directly on the bill without creating them beforehand, the
              system automatically saves them into your Customers &amp; Udhar
              directory when the bill is completed. In the Payment &amp; Summary
              box, review the Subtotal, Grand Total, and Goes to Udhar readout,
              apply either a flat rupee discount or use the quick percentage
              buttons (5%, 10%, 15%, 20%, or custom %), enter the amount paid
              now, and click Save &amp; Print Bill. If a customer steps away
              mid-billing, click Hold Bill to park the current cart locally and
              retrieve it anytime from the Held Bills button without losing
              your progress.
            </p>
          </div>

          <div>
            <strong>2. Inventory &amp; Stock Management</strong>
            <p style={{ marginTop: "6px" }}>
              The Inventory &amp; Stock screen gives you complete visibility
              over your store&apos;s catalog, current stock quantities, purchase
              cost, selling price (inclusive of GST), total stock valuation, GST
              percentage, and HSN codes. At the top of the screen, summary cards
              calculate your total number of products, total stock units on
              hand, total inventory value at purchase cost, and the count of
              low-stock items that need reordering. You can search across your
              entire catalog using the full-width search bar or toggle the Low
              Stock filter to focus exclusively on products whose current stock
              has dropped to or below their reorder level.
            </p>
            <p style={{ marginTop: "8px" }}>
              To add a new item, click + Add Product and fill in the brand,
              product name, shade code, pack size, selling price, purchase
              price, GST %, HSN code, low-stock alert level, and opening stock.
              Whenever new goods arrive from a distributor or supplier, click +
              Stock on the product row to record the incoming quantity and an
              optional purchase note—this adds a permanent stock movement record
              and updates your available stock immediately across all screens.
              You can also edit product pricing or details at any time using
              Edit, or remove unused products that have no active completed
              bills using Delete.
            </p>
          </div>

          <div>
            <strong>3. Sales History, Bill Cancellation &amp; GST Invoices</strong>
            <p style={{ marginTop: "6px" }}>
              The Sales &amp; Bills screen serves as your store&apos;s complete
              invoice register and daily/monthly sales monitor. Summary cards at
              the top display today&apos;s total sales and bill count, the
              current month&apos;s total revenue, the month&apos;s Udhar (credit)
              sales, and the number of unique customers billed this month. Below
              the summary cards, you can filter the bill list using quick presets
              (All, Today, Yesterday, This Week, This Month), pick a specific
              Month and Year, or set a custom From/To date range alongside text
              search by bill number, customer name, or phone number.
            </p>
            <p style={{ marginTop: "8px" }}>
              Clicking Reprint on any bill opens a full A4 GST Tax Invoice
              preview formatted with your shop&apos;s name, address, phone,
              GSTIN, and state code, the buyer&apos;s details, itemized
              quantities and taxable values, automatic intra-state (CGST + SGST)
              or inter-state (IGST) tax splits, round-off, amount in words, and
              an HSN-wise tax summary table. From this modal, you can print
              directly to your printer or save the invoice as a PDF via your
              browser&apos;s print dialog. If an invoice was entered in error,
              clicking Cancel Bill marks the bill as cancelled, automatically
              restores all sold item quantities back into your inventory, and
              removes any Udhar or khata ledger entry created by that bill.
            </p>
          </div>

          <div>
            <strong>4. Customers &amp; Udhar (Khata) Ledger</strong>
            <p style={{ marginTop: "6px" }}>
              The Customers &amp; Udhar screen acts as your digital khata book
              for contractors, regular buyers, and credit accounts. The left
              panel lists your customers with their total Udhar given, total
              payments received, and current net balance (highlighting pending
              dues in red and advance credits in green). Selecting any customer
              opens their complete ledger on the right, showing every credit
              bill, manual Udhar entry, and payment received in chronological
              order.
            </p>
            <p style={{ marginTop: "8px" }}>
              From a customer&apos;s detail view, you can click Receive Payment
              to record a cash, UPI, or bank payment against their outstanding
              balance, click + Add Udhar to log a manual or opening credit
              entry, or click + Make New Bill to jump straight to the Billing
              &amp; POS screen with that customer pre-selected. You can also edit
              a customer&apos;s phone, GSTIN, state code, or notes, or delete
              erroneous ledger entries with automatic recalculation of their
              remaining balance.
            </p>
          </div>

          <div>
            <strong>5. Staff &amp; Salary Management</strong>
            <p style={{ marginTop: "6px" }}>
              The Staff &amp; Salary screen helps you track monthly employee
              payrolls and mid-month or weekly cash advances. Select any month
              and year at the top to view each staff member&apos;s fixed monthly
              salary, total withdrawals taken during that month, and the
              remaining end-of-month payable balance. Selecting an employee
              displays their individual salary breakdown and every dated
              withdrawal entry. You can record new advances with + Record Weekly
              Withdrawal, edit an employee&apos;s monthly salary or contact
              information, or delete mistaken withdrawal records.
            </p>
          </div>

          <div>
            <strong>6. Store Settings</strong>
            <p style={{ marginTop: "6px" }}>
              The Settings screen lets you maintain your store&apos;s official
              profile, including Shop Name, Address, Phone, GSTIN, and 2-digit
              State Code. Whenever you enter a valid GSTIN, the first two digits
              automatically populate your State Code. Keeping these details
              accurate ensures that every printed A4 GST Tax Invoice displays
              your correct legal business header and applies the proper CGST/SGST
              versus IGST calculation when billing customers from your state or
              other states.
            </p>
          </div>
        </div>
      </div>

      <div className="aero-box">
        <div className="box-header">
          <span>Terms &amp; Conditions</span>
        </div>
        <div
          className="box-pad form-stack"
          style={{ fontSize: `${fontSize}px`, lineHeight: 1.75 }}
        >
          <p>
            <strong>1. Acceptance &amp; Scope of Agreement:</strong> By
            signing into and operating <strong>Simnosoft Pos &amp; Erp</strong>,
            you acknowledge that you have read, understood, and agreed to these
            Terms &amp; Conditions on behalf of your retail store, partnership,
            or business entity. These terms govern your access to the web
            application, its billing and inventory modules, and the connected
            cloud database services. If you do not agree with any provision
            stated herein, you must stop using the application immediately and
            notify your system administrator.
          </p>
          <p>
            <strong>2. Store Provisioning &amp; Credential Security:</strong>{" "}
            Store accounts are provisioned and managed exclusively by the
            platform administrator. Each authorized store is assigned a unique
            username and password to access its isolated workspace. You are
            fully responsible for safeguarding your login credentials,
            restricting access to trusted store personnel, and logging out when
            using shared devices. All invoices generated, stock adjustments
            recorded, customer khata modifications, and staff payroll entries
            made under your store&apos;s credentials are deemed to be authorized
            by your store.
          </p>
          <p>
            <strong>3. Tax Calculation, GST &amp; Accounting Responsibility:</strong>{" "}
            Simnosoft Pos &amp; Erp provides automated calculation tools for
            inclusive/exclusive taxable values, CGST, SGST, IGST, round-off, and
            HSN summaries based strictly on the product prices, GST percentages,
            HSN codes, and store/customer state codes entered by your team. The
            software does not provide legal, tax, or accounting advice. Your
            store remains solely responsible for verifying tax rates, ensuring
            the validity of GSTIN numbers, maintaining statutory books, and
            submitting accurate GST returns and financial filings to tax
            authorities.
          </p>
          <p>
            <strong>4. Acceptable Use &amp; System Integrity:</strong> You agree
            to use the application solely for lawful retail store management and
            billing purposes. You must not attempt to bypass authentication,
            probe or access another store&apos;s database records, inject
            malicious payloads, or interfere with the availability of the cloud
            database. You are responsible for regularly reviewing your stock
            levels, pricing, and customer balances to ensure operational
            accuracy.
          </p>
          <p>
            <strong>5. Service Availability &amp; Limitation of Liability:</strong>{" "}
            While reasonable efforts are made to maintain continuous cloud
            database uptime and responsive performance, Simnosoft Pos &amp; Erp
            is provided on an &quot;as is&quot; and &quot;as available&quot;
            basis without warranties of any kind, whether express or implied. To
            the maximum extent permitted by applicable law, the software
            provider and administrator shall not be liable for any direct,
            indirect, incidental, or consequential damages—including lost sales,
            tax penalties, or business interruption—arising from internet
            connectivity failures, third-party cloud outages, device/browser
            issues, or inaccurate data entry by store operators.
          </p>
        </div>
      </div>

      <div className="aero-box">
        <div className="box-header">
          <span>Privacy Policy</span>
        </div>
        <div
          className="box-pad form-stack"
          style={{ fontSize: `${fontSize}px`, lineHeight: 1.75 }}
        >
          <p>
            <strong>1. Information We Collect &amp; Process:</strong> Simnosoft
            Pos &amp; Erp collects and stores only the business, operational,
            and accounting data that you and your store staff intentionally
            enter while using the software. This includes your store account
            identifier and username, shop profile information (shop name,
            physical address, phone number, GSTIN, and state code), product
            catalog and stock movement logs, sales bills and itemized GST
            invoice details, customer names, phone numbers, GSTINs, and
            udhar/payment ledger history, as well as employee names, phone
            numbers, monthly salary figures, and advance withdrawal records.
          </p>
          <p>
            <strong>2. Strict Multi-Store Data Isolation:</strong> Although
            multiple retail stores may operate on the same cloud database
            infrastructure, every store is assigned a unique internal store
            identifier (<code>user_id</code>). Every read query, insert, update,
            and delete operation executed by the application filters and scopes
            records strictly by your store&apos;s authenticated{" "}
            <code>user_id</code>. As a result, your store&apos;s products,
            pricing, bills, customer khata balances, and staff payroll records
            remain completely private and are never exposed to or visible inside
            any other store&apos;s account.
          </p>
          <p>
            <strong>3. Browser Storage &amp; Temporary Local Data:</strong> To
            provide a smooth point-of-sale experience without requiring you to
            re-enter credentials on every page refresh, the application saves
            your active store session object in your browser&apos;s{" "}
            <code>localStorage</code>. Additionally, if you use the Hold Bill
            feature to temporarily park an unfinished cart, those held bill
            items are stored locally in your browser&apos;s{" "}
            <code>localStorage</code> until resumed or cleared. Clicking the Log
            Out button in the sidebar immediately clears your active store
            session from the browser.
          </p>
          <p>
            <strong>4. Data Security &amp; Zero Third-Party Sharing:</strong> All
            communication between your browser and the Neon Lakebase Postgres
            cloud database is transmitted over encrypted HTTPS/TLS connections.
            We do not sell, rent, license, or disclose your store&apos;s
            inventory, sales figures, or customer contact lists to third-party
            advertisers, data brokers, or external analytics networks. Access to
            the underlying database is restricted strictly to authorized system
            administration for account provisioning, schema maintenance, and
            technical support.
          </p>
          <p>
            <strong>5. Data Retention, Accuracy &amp; Deletion Requests:</strong>{" "}
            Your store&apos;s records are retained in the cloud database for as
            long as your store account remains active. Store operators can
            update shop settings, edit or remove products, manage customer
            ledger entries, and update staff records directly within the
            application at any time. If you wish to change your store&apos;s
            login password, export records, or request permanent deletion of
            your store account and all associated data, please contact your
            system administrator.
          </p>
        </div>
      </div>
    </div>
  );
}
