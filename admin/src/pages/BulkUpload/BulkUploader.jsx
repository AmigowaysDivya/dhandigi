"use client";

import React, { useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";

/* ============================================================
   COMMON BULK UPLOADER
   ------------------------------------------------------------
   One component for every bulk upload page. A page only passes
   a config object:

   {
     key, label, description,
     bulkEndpoint,            // POST url, e.g. "/chit-order/bulk-upload"
     bodyKey = "rows",        // request body: { [bodyKey]: [...] }
     bulkChunkSize = 200,
     concurrency = 1,
     headers,                 // optional extra request headers
     previewColumns,          // optional: column keys shown in preview
     uniqueKeys,              // optional: column keys that must be unique in the file
     reportMeta,              // optional: { primaryKey, secondaryKey, primaryLabel, secondaryLabel,
                              //             getPrimary(item, row), getSecondary(item, row) }
     columns: [
       {
         key, label, sample, default, aliases,
         required: true,      // column MUST exist in Excel + every cell MUST have a value
         type: "text" | "number" | "integer" | "date" | "time" | "enum"
               | "email" | "phone" | "json" | "boolean",
         options,             // enum
         min, max, positive,  // number / integer
         minLength, maxLength, pattern, patternMessage,
         phoneLength,         // phone (default 10)
         jsonType,            // json: "object" | "array"
       }
     ],
     validateRow(row) => string[]   // optional extra rules
     toPayload(row)   => object     // optional (default: row without rowNo)
     parseResponse(body, chunk)     // optional custom response parser
   }

   Validation order per row:
     1. required values
     2. built-in checks from column.type / min / max / pattern ...
     3. config.validateRow
     4. config.uniqueKeys (duplicates inside the file)
     5. dry-run of config.toPayload (catches conversion errors)
============================================================ */

/* ============================================================
   API CONFIGURATION
   Next.js : NEXT_PUBLIC_API_URL=http://localhost:5070/api/
   Vite    : VITE_API_URL=http://localhost:5070/api/
============================================================ */
const resolveApiBase = () => {
    let url = "";

    try {
        url = import.meta.env?.VITE_API_URL || "";
    } catch {
        url = "";
    }

    if (!url && typeof process !== "undefined") {
        url = process.env.NEXT_PUBLIC_API_URL || "";
    }

    return String(url || "http://localhost:5055/api/").replace(/\/+$/, "") + "/";
};

const API_BASE_URL = resolveApiBase();

/* ============================================================
   GENERIC HELPERS
============================================================ */
const normalizeHeader = (value) =>
    String(value ?? "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");

const clean = (value) => {
    if (value === undefined || value === null) return "";
    return String(value).trim();
};

const toCamel = (key) =>
    String(key).replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());

const safeFileName = (value) =>
    String(value || "Bulk").replace(/[^a-zA-Z0-9]+/g, "_");

const getErrorMessage = (error) =>
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    "Upload failed";

const EMPTY_REPORT = {
    total: 0,
    successCount: 0,
    failedCount: 0,
    success: [],
    failed: [],
};

/* ============================================================
   VALUE VALIDATORS (used by every config)
============================================================ */
const isValidDate = (value) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean(value));
    if (!match) return false;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    // UTC so local timezone never shifts the calendar date
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return (
        parsed.getUTCFullYear() === year &&
        parsed.getUTCMonth() === month - 1 &&
        parsed.getUTCDate() === day
    );
};

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* "10:30 AM" / "9:30" / "10:30:15"  ->  "HH:mm:ss" */
const normalizeTimeInput = (value) => {
    const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?$/.exec(
        clean(value)
    );
    if (!match) return clean(value);

    let hours = Number(match[1]);
    const meridiem = match[4]?.toLowerCase();

    if (meridiem === "pm" && hours < 12) hours += 12;
    if (meridiem === "am" && hours === 12) hours = 0;

    return `${String(hours).padStart(2, "0")}:${match[2]}:${match[3] || "00"}`;
};

/* "14,374.00" / "1 000" -> "14374.00" / "1000" (only when numeric) */
const normalizeNumberInput = (value) => {
    const stripped = clean(value).replace(/[,\s]/g, "");
    return stripped !== "" && Number.isFinite(Number(stripped))
        ? stripped
        : clean(value);
};

/**
 * Validates ONE non-empty cell against its column definition.
 * Returns an error message or null.
 */
const validateCell = (column, rawValue) => {
    const label = column.label || column.key;
    const type = column.type || "text";
    const value = clean(rawValue);

    switch (type) {
        case "number":
        case "integer": {
            const number = Number(value);

            if (!Number.isFinite(number)) {
                return `${label} must be a valid number`;
            }
            if (type === "integer" && !Number.isInteger(number)) {
                return `${label} must be a whole number`;
            }
            if (column.positive && number <= 0) {
                return `${label} must be greater than 0`;
            }
            if (column.min !== undefined && number < column.min) {
                return `${label} must be at least ${column.min}`;
            }
            if (column.max !== undefined && number > column.max) {
                return `${label} must be at most ${column.max}`;
            }
            break;
        }

        case "date":
            if (!isValidDate(value)) {
                return `${label} must be a valid date in YYYY-MM-DD format`;
            }
            break;

        case "time":
            if (!TIME_REGEX.test(value)) {
                return `${label} must be in HH:mm or HH:mm:ss format`;
            }
            break;

        case "enum": {
            const options = column.options || [];
            const allowed = options.some(
                (option) => String(option).toLowerCase() === value.toLowerCase()
            );
            if (!allowed) {
                return `${label} must be one of: ${options.join(", ")}`;
            }
            break;
        }

        case "email":
            if (!EMAIL_REGEX.test(value)) {
                return `${label} must be a valid email address`;
            }
            break;

        case "phone": {
            const digits = value.replace(/\D/g, "");
            const length = column.phoneLength || 10;
            if (digits.length !== length) {
                return `${label} must contain ${length} digits`;
            }
            break;
        }

        case "boolean":
            if (!["0", "1", "true", "false", "yes", "no"].includes(value.toLowerCase())) {
                return `${label} must be one of: 1, 0, true, false, yes, no`;
            }
            break;

        case "json": {
            let parsed;
            try {
                parsed = JSON.parse(value);
            } catch {
                return `${label} must contain valid JSON`;
            }
            if (column.jsonType === "object" && (parsed === null || typeof parsed !== "object" || Array.isArray(parsed))) {
                return `${label} must be a JSON object`;
            }
            if (column.jsonType === "array" && !Array.isArray(parsed)) {
                return `${label} must be a JSON array`;
            }
            break;
        }

        default:
            break;
    }

    // Text rules (apply to every type)
    if (column.minLength !== undefined && value.length < column.minLength) {
        return `${label} must be at least ${column.minLength} characters`;
    }
    if (column.maxLength !== undefined && value.length > column.maxLength) {
        return `${label} must be at most ${column.maxLength} characters`;
    }
    if (column.pattern && !new RegExp(column.pattern).test(value)) {
        return column.patternMessage || `${label} has an invalid format`;
    }

    return null;
};

/* Normalised value used for duplicate detection */
const uniqueValue = (column, value) => {
    if (column?.type === "phone") return clean(value).replace(/\D/g, "");
    return clean(value).toLowerCase();
};

/* ============================================================
   REPORT META (what to show in the Failed / Success tables)
============================================================ */
const pick = (item = {}, src = {}, key) => {
    if (!key) return "";
    return (
        clean(src[key]) ||
        clean(item[key]) ||
        clean(item[toCamel(key)]) ||
        ""
    );
};

const getReportMeta = (config) => {
    const columns = config.columns || [];
    const custom = config.reportMeta || {};

    const primaryKey = custom.primaryKey || columns[0]?.key;
    const secondaryKey = custom.secondaryKey || columns[1]?.key;

    const labelOf = (key) => columns.find((c) => c.key === key)?.label || key || "";

    return {
        primaryLabel: custom.primaryLabel || labelOf(primaryKey) || "Record",
        secondaryLabel: custom.secondaryLabel || labelOf(secondaryKey) || "Info",
        getPrimary:
            custom.getPrimary || ((item, src) => pick(item, src, primaryKey)),
        getSecondary:
            custom.getSecondary || ((item, src) => pick(item, src, secondaryKey)),
    };
};

const makeFailed = (config, row, error) => {
    const meta = getReportMeta(config);
    return {
        rowNo: row.rowNo,
        primary: clean(meta.getPrimary({}, row)),
        secondary: clean(meta.getSecondary({}, row)),
        error,
    };
};

/* ============================================================
   PAGINATION HELPERS
============================================================ */
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

/**
 * Returns page numbers with "ellipsis-left" / "ellipsis-right" markers.
 * Example (current = 6, total = 20): [1, "ellipsis-left", 5, 6, 7, "ellipsis-right", 20]
 */
const getPageNumbers = (current, total, siblings = 1) => {
    const maxVisible = siblings * 2 + 5;

    if (total <= maxVisible) {
        return Array.from({ length: total }, (_, i) => i + 1);
    }

    const left = Math.max(current - siblings, 1);
    const right = Math.min(current + siblings, total);
    const showLeftDots = left > 2;
    const showRightDots = right < total - 1;
    const edgeCount = 3 + 2 * siblings;

    if (!showLeftDots && showRightDots) {
        const leftRange = Array.from({ length: edgeCount }, (_, i) => i + 1);
        return [...leftRange, "ellipsis-right", total];
    }

    if (showLeftDots && !showRightDots) {
        const rightRange = Array.from(
            { length: edgeCount },
            (_, i) => total - edgeCount + 1 + i
        );
        return [1, "ellipsis-left", ...rightRange];
    }

    const middle = Array.from({ length: right - left + 1 }, (_, i) => left + i);
    return [1, "ellipsis-left", ...middle, "ellipsis-right", total];
};

/** Client-side pagination state for any array. */
const usePagination = (items, initialPageSize = 10) => {
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(initialPageSize);

    const totalItems = items.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    // Clamp so the page never points past the end when items shrink
    const currentPage = Math.min(page, totalPages);

    const pageItems = useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        return items.slice(start, start + pageSize);
    }, [items, currentPage, pageSize]);

    const startIndex = totalItems === 0 ? 0 : (currentPage - 1) * pageSize;

    return {
        pageItems,
        currentPage,
        pageSize,
        totalItems,
        totalPages,
        startIndex,
        goToPage: (p) => setPage(Math.min(Math.max(1, p), totalPages)),
        changePageSize: (size) => {
            setPageSize(size);
            setPage(1);
        },
        resetPage: () => setPage(1),
    };
};

/* ============================================================
   PAGINATION BAR (Tailwind, no external dependency)
============================================================ */
function PaginationBar({ pagination, disabled = false }) {
    const {
        currentPage,
        totalPages,
        totalItems,
        pageSize,
        startIndex,
        goToPage,
        changePageSize,
    } = pagination;

    if (totalItems === 0) return null;

    const from = startIndex + 1;
    const to = Math.min(startIndex + pageSize, totalItems);
    const pages = getPageNumbers(currentPage, totalPages);

    const baseBtn =
        "flex h-9 min-w-[2.25rem] items-center justify-center rounded-md border px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";
    const idleBtn = "border-gray-300 bg-white text-gray-700 hover:bg-gray-50";
    const activeBtn = "border-green-600 bg-green-600 text-white";

    return (
        <div className="flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3 text-sm text-gray-600">
                <span>
                    Showing <span className="font-medium text-gray-800">{from}</span>–
                    <span className="font-medium text-gray-800">{to}</span> of{" "}
                    <span className="font-medium text-gray-800">{totalItems}</span>
                </span>

                <label className="flex items-center gap-2">
                    <span>Rows per page</span>
                    <select
                        value={pageSize}
                        disabled={disabled}
                        onChange={(e) => changePageSize(Number(e.target.value))}
                        className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm focus:border-green-600 focus:outline-none"
                    >
                        {PAGE_SIZE_OPTIONS.map((size) => (
                            <option key={size} value={size}>
                                {size}
                            </option>
                        ))}
                    </select>
                </label>
            </div>

            <nav
                role="navigation"
                aria-label="pagination"
                className="flex flex-wrap items-center gap-1"
            >
                <button
                    type="button"
                    aria-label="Go to previous page"
                    disabled={disabled || currentPage === 1}
                    onClick={() => goToPage(currentPage - 1)}
                    className={`${baseBtn} ${idleBtn}`}
                >
                    ‹ Previous
                </button>

                {pages.map((p) =>
                    typeof p === "string" ? (
                        <span
                            key={p}
                            aria-hidden="true"
                            className="flex h-9 w-9 items-center justify-center text-gray-400"
                        >
                            …
                        </span>
                    ) : (
                        <button
                            key={p}
                            type="button"
                            disabled={disabled}
                            aria-current={p === currentPage ? "page" : undefined}
                            onClick={() => goToPage(p)}
                            className={`${baseBtn} ${p === currentPage ? activeBtn : idleBtn}`}
                        >
                            {p}
                        </button>
                    )
                )}

                <button
                    type="button"
                    aria-label="Go to next page"
                    disabled={disabled || currentPage === totalPages}
                    onClick={() => goToPage(currentPage + 1)}
                    className={`${baseBtn} ${idleBtn}`}
                >
                    Next ›
                </button>
            </nav>
        </div>
    );
}

/* ============================================================
   ISSUE TABLE (validation errors + server failed rows)
============================================================ */
function IssueTable({
    title,
    subtitle,
    items,
    pagination,
    meta,
    onDownload,
    downloadLabel,
}) {
    return (
        <div className="overflow-hidden rounded-xl border border-red-200 bg-white">
            <div className="flex flex-col gap-3 border-b border-red-100 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h3 className="font-semibold text-red-800">{title}</h3>
                    {subtitle && <p className="text-sm text-red-700">{subtitle}</p>}
                </div>
                <button
                    type="button"
                    onClick={onDownload}
                    className="rounded-lg border border-red-600 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
                >
                    {downloadLabel}
                </button>
            </div>

            <div className="max-h-96 overflow-auto">
                <table className="min-w-full text-left text-sm">
                    <thead className="sticky top-0 bg-red-50 text-red-800">
                        <tr>
                            <th className="px-4 py-3">Excel Row</th>
                            <th className="px-4 py-3">{meta.primaryLabel}</th>
                            <th className="px-4 py-3">{meta.secondaryLabel}</th>
                            <th className="px-4 py-3">Error</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {pagination.pageItems.map((item, index) => (
                            <tr key={`${item.rowNo}-${pagination.startIndex + index}`}>
                                <td className="px-4 py-3">{item.rowNo}</td>
                                <td className="px-4 py-3">{item.primary || "-"}</td>
                                <td className="px-4 py-3">{item.secondary || "-"}</td>
                                <td className="px-4 py-3 text-red-600">{item.error}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <PaginationBar pagination={pagination} />
        </div>
    );
}

/* ============================================================
   API REQUEST
============================================================ */
const postData = async (endpoint, body, headers = {}) => {
    const response = await fetch(
        `${API_BASE_URL}${String(endpoint).replace(/^\/+/, "")}`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                ...headers,
            },
            body: JSON.stringify(body),
        }
    );

    let result;
    try {
        result = await response.json();
    } catch {
        result = {};
    }

    if (!response.ok) {
        const error = new Error(
            result.message || result.error || `Request failed (${response.status})`
        );
        error.status = response.status;
        error.response = { data: result };
        throw error;
    }

    return result;
};

/* ============================================================
   HEADER MAPPING
============================================================ */
const createHeaderMap = (headers, columns) => {
    const headerMap = {};

    columns.forEach((column) => {
        const possibleNames = [
            column.key,
            column.label,
            ...(column.aliases || []),
        ].map(normalizeHeader);

        const index = headers.findIndex((header) =>
            possibleNames.includes(normalizeHeader(header))
        );

        if (index !== -1) {
            headerMap[column.key] = index;
        }
    });

    return headerMap;
};

/* ============================================================
   EXCEL ROW CONVERSION
   - rejects the file if a required COLUMN is missing
   - cleans / normalises cell values by column type
============================================================ */
const convertExcelRows = (matrix, config) => {
    if (!matrix || matrix.length < 2) {
        throw new Error(`Excel file does not contain any ${config.label} records.`);
    }

    const headers = matrix[0] || [];
    const headerMap = createHeaderMap(headers, config.columns);

    const missingColumns = config.columns
        .filter((column) => column.required)
        .filter((column) => headerMap[column.key] === undefined);

    if (missingColumns.length > 0) {
        throw new Error(
            `Required column(s) missing in the Excel file: ${missingColumns
                .map((column) => column.label || column.key)
                .join(", ")}. Please download the template and use the same headers.`
        );
    }

    const rows = [];

    matrix.slice(1).forEach((values, index) => {
        if (!values || values.every((value) => clean(value) === "")) return;

        const row = { rowNo: index + 2 }; // +2 = header row + 1-based Excel rows

        config.columns.forEach((column) => {
            const columnIndex = headerMap[column.key];
            let value = columnIndex !== undefined ? values[columnIndex] : "";

            if (value instanceof Date) {
                value = XLSX.SSF.format("yyyy-mm-dd", value);
            }

            value = clean(value);

            if (value !== "") {
                if (column.type === "time") value = normalizeTimeInput(value);
                if (column.type === "number" || column.type === "integer") {
                    value = normalizeNumberInput(value);
                }
            }

            if (value === "") {
                value = column.default ?? "";
            }

            row[column.key] = value;
        });

        rows.push(row);
    });

    return rows;
};

/* ============================================================
   ROW VALIDATION (CLIENT PRE-CHECK, works for every config)
============================================================ */
const validateRows = (rows, config) => {
    const validRows = [];
    const failedRows = [];

    const uniqueKeys = config.uniqueKeys || [];
    const seenUnique = Object.fromEntries(uniqueKeys.map((key) => [key, new Set()]));

    rows.forEach((row) => {
        const errors = [];

        // 1 + 2) Required values and built-in type rules
        config.columns.forEach((column) => {
            const value = row[column.key];

            if (!clean(value)) {
                if (column.required) {
                    errors.push(`${column.label || column.key} is required`);
                }
                return; // empty optional cell is fine
            }

            const message = validateCell(column, value);
            if (message) errors.push(message);
        });

        // 3) Config-specific rules
        if (typeof config.validateRow === "function") {
            try {
                errors.push(...(config.validateRow(row) || []));
            } catch (err) {
                errors.push(err.message);
            }
        }

        // 4) Duplicates inside the uploaded file
        uniqueKeys.forEach((key) => {
            const column = config.columns.find((c) => c.key === key);
            const value = uniqueValue(column, row[key]);
            if (!value) return;

            if (seenUnique[key].has(value)) {
                errors.push(`Duplicate ${column?.label || key} in uploaded file`);
            }
            seenUnique[key].add(value);
        });

        // 5) Dry-run payload conversion
        if (errors.length === 0 && typeof config.toPayload === "function") {
            try {
                config.toPayload(row);
            } catch (err) {
                errors.push(err.message);
            }
        }

        if (errors.length) {
            failedRows.push(makeFailed(config, row, [...new Set(errors)].join(", ")));
        } else {
            validRows.push(row);
        }
    });

    return { validRows, failedRows };
};

/* ============================================================
   PARSE BACKEND RESPONSE
   Expected: { success, message, data: [{rowNo, id, ...}], errors: [{rowNo, error}] }
   Override with config.parseResponse(body, chunk) for other shapes.
============================================================ */
const parseBulkResponse = (responseBody, chunk, config) => {
    if (typeof config.parseResponse === "function") {
        return config.parseResponse(responseBody, chunk);
    }

    const meta = getReportMeta(config);
    const rowLookup = new Map(chunk.map((r) => [Number(r.rowNo), r]));

    const rawCreated = Array.isArray(responseBody?.data)
        ? responseBody.data
        : Array.isArray(responseBody?.data?.success)
            ? responseBody.data.success
            : [];

    const rawErrors = Array.isArray(responseBody?.errors)
        ? responseBody.errors
        : Array.isArray(responseBody?.data?.failed)
            ? responseBody.data.failed
            : [];

    const successful = rawCreated.map((item) => {
        const src = rowLookup.get(Number(item.rowNo)) || {};
        return {
            rowNo: item.rowNo,
            id: item.id ?? "",
            primary: clean(meta.getPrimary(item, src)),
            secondary: clean(meta.getSecondary(item, src)),
            message: item.message || `${config.label} created successfully`,
        };
    });

    const failed = rawErrors.map((item) => {
        const src = rowLookup.get(Number(item.rowNo)) || {};
        return {
            rowNo: item.rowNo,
            primary: clean(meta.getPrimary(item, src)),
            secondary: clean(meta.getSecondary(item, src)),
            error: item.error || `Failed to create ${config.label}`,
        };
    });

    return { successful, failed };
};

/* ============================================================
   DOWNLOAD EXCEL TEMPLATE
============================================================ */
const downloadTemplate = (config) => {
    const headers = config.columns.map((column) => column.key);
    const samples = config.columns.map(
        (column) => column.sample ?? column.default ?? ""
    );

    const worksheet = XLSX.utils.aoa_to_sheet([headers, samples]);
    worksheet["!cols"] = config.columns.map(() => ({ wch: 24 }));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
        workbook,
        worksheet,
        String(config.label || "Template").slice(0, 31)
    );
    XLSX.writeFile(workbook, `${safeFileName(config.label)}_Bulk_Upload_Template.xlsx`);
};

/* ============================================================
   DEFAULT PAYLOAD
============================================================ */
const defaultToPayload = (row) => {
    const payload = { ...row };
    delete payload.rowNo;
    return payload;
};

/* ============================================================
   DEFAULT CUSTOMER CONFIG (MATCHES /bulk-create-customer)
   Kept here for backward compatibility with existing imports.
============================================================ */
export const CUSTOMER_BULK_CONFIG = {
    key: "customer",
    label: "Customer",
    description:
        "Upload up to 200+ customers in Excel/CSV (automatically batched in chunks of 200).",
    bulkEndpoint: "/bulk-create-customer",
    bulkChunkSize: 200, // Matches backend MAX_BATCH_SIZE = 200
    concurrency: 1,
    uniqueKeys: ["phone_number", "user_name"],
    previewColumns: ["full_name", "phone_number", "email", "city"],
    reportMeta: {
        primaryKey: "full_name",
        secondaryKey: "phone_number",
        primaryLabel: "Customer",
        secondaryLabel: "Phone",
    },
    columns: [
        // Required fields
        {
            key: "full_name",
            label: "Full Name",
            required: true,
            aliases: ["name", "customer_name", "fullname"],
            sample: "Aarav Sharma",
        },
        {
            key: "phone_number",
            label: "Phone Number",
            required: true,
            type: "phone",
            aliases: ["phone", "mobile", "mobile_number", "phonenumber"],
            sample: "9800000001",
        },

        // Main amigoUsers fields
        { key: "last_name", label: "Last Name", sample: "Sharma" },
        { key: "guardian_name", label: "Guardian Name", sample: "Ramesh Sharma" },
        { key: "user_name", label: "User Name", sample: "cust_001" },
        { key: "email", label: "Email", type: "email", sample: "customer.001@example.com" },
        { key: "language", label: "Language", default: "en", sample: "en" },
        { key: "phone_code", label: "Phone Code", default: "91", sample: "91" },
        { key: "whatsapp_number", label: "WhatsApp Number", sample: "9800000001" },
        { key: "status", label: "Status", default: "1", sample: "1" },
        { key: "is_verified", label: "Is Verified", default: "1", sample: "1" },
        { key: "group", label: "Group", default: "customer", sample: "customer" },
        { key: "about_us", label: "About Us", sample: "Referral" },
        { key: "referral_key", label: "Referral Key", sample: "CUST-REF-0001" },
        { key: "refer_by", label: "Refer By", sample: "" },
        { key: "salesperson_id", label: "Salesperson ID", sample: "" },
        { key: "profile_picture", label: "Profile Picture", sample: "" },

        // Profile
        { key: "birthday", label: "Birthday", sample: "1995-05-10" },
        { key: "anniversary", label: "Anniversary", sample: "2020-02-14" },
        { key: "about", label: "About", sample: "Gold savings customer" },
        { key: "age", label: "Age", sample: "29" },
        { key: "gender", label: "Gender", sample: "Male" },
        { key: "occupation", label: "Occupation", sample: "Salaried" },
        { key: "annual_income", label: "Annual Income", sample: "800000" },
        { key: "source_of_income", label: "Source Of Income", sample: "Salary" },
        { key: "monthly_income", label: "Monthly Income", sample: "65000" },
        { key: "company_name", label: "Company Name", sample: "Tech Corp" },
        { key: "work_experience", label: "Work Experience", sample: "5" },
        { key: "profile_updated", label: "Profile Updated", sample: "1" },
        { key: "emergency_contact_name", label: "Emergency Contact Name", sample: "Suresh Sharma" },
        { key: "emergency_contact_relation", label: "Emergency Contact Relation", sample: "Brother" },
        { key: "emergency_contact_phone", label: "Emergency Contact Phone", sample: "9700000001" },
        { key: "emergency_contact_email", label: "Emergency Contact Email", sample: "emergency.001@example.com" },
        { key: "emergency_contact_address", label: "Emergency Contact Address", sample: "MG Road, Bengaluru" },
        { key: "additional_documents", label: "Additional Documents", sample: "" },

        // Address
        { key: "address", label: "Address", sample: "No. 1, 2nd Cross, Main Road" },
        { key: "locality", label: "Locality", sample: "Central Layout" },
        { key: "city", label: "City", sample: "Bengaluru" },
        { key: "district", label: "District", sample: "Bengaluru Urban" },
        { key: "division", label: "Division", sample: "Bengaluru Division" },
        { key: "area", label: "Area", sample: "Phase 1" },
        { key: "landmark", label: "Landmark", sample: "Near City Mall" },
        { key: "state", label: "State", sample: "Karnataka" },
        { key: "country", label: "Country", default: "India", sample: "India" },
        { key: "postal_code", label: "Postal Code", sample: "560001" },
        { key: "address_updated", label: "Address Updated", sample: "1" },

        // KYC
        { key: "aadhar_number", label: "Aadhar Number", sample: "451289010001" },
        { key: "pan_number", label: "PAN Number", sample: "ABCDE1001F" },
        { key: "aadhar_number_front_photo", label: "Aadhar Front Photo", sample: "" },
        { key: "aadhar_number_back_photo", label: "Aadhar Back Photo", sample: "" },
        { key: "pan_number_front_photo", label: "PAN Front Photo", sample: "" },
        { key: "pan_number_back_photo", label: "PAN Back Photo", sample: "" },
        { key: "kyc_verified", label: "KYC Verified", sample: "1" },
        { key: "kyc_type", label: "KYC Type", sample: "AADHAR_PAN" },
        { key: "kyc_status", label: "KYC Status", sample: "VERIFIED" },
        { key: "kyc_completed", label: "KYC Completed", sample: "1" },
        { key: "kyc_verified_date", label: "KYC Verified Date", sample: "2026-01-15" },
        { key: "kyc_updated", label: "KYC Updated", sample: "1" },
        { key: "cheque_no", label: "Cheque No", sample: "CHQ000001" },
        { key: "cheque_leaf", label: "Cheque Leaf", sample: "" },

        // Bank (exact backend spelling: bank_acount_holder_name)
        { key: "bank_acount_holder_name", label: "Bank Account Holder Name", sample: "Aarav Sharma" },
        { key: "bank_name", label: "Bank Name", sample: "HDFC Bank" },
        { key: "bank_ifsc_code", label: "Bank IFSC Code", sample: "HDFC0000123" },
        { key: "bank_branch", label: "Bank Branch", sample: "MG Road" },
        { key: "bank_account_number", label: "Bank Account Number", sample: "100020000001" },
        { key: "confirm_bank_account_number", label: "Confirm Bank Account Number", sample: "100020000001" },
        { key: "bank_upi_id", label: "Bank UPI ID", sample: "cust_001@okaxis" },
        { key: "bank_verification_status", label: "Bank Verification Status", sample: "VERIFIED" },
        { key: "bank_document", label: "Bank Document", sample: "" },
        { key: "bank_updated", label: "Bank Updated", sample: "1" },

        // Nominee (exact backend spelling: nominee_bank_acount_holder_name)
        { key: "nominee_name", label: "Nominee Name", sample: "Kavitha Sharma" },
        { key: "nominee_gender", label: "Nominee Gender", sample: "Female" },
        { key: "nominee_relationship", label: "Nominee Relationship", sample: "Spouse" },
        { key: "nominee_dob", label: "Nominee DOB", sample: "1992-05-14" },
        { key: "nominee_id_proof_type", label: "Nominee ID Proof Type", sample: "AADHAR" },
        { key: "nominee_id_proof_number", label: "Nominee ID Proof Number", sample: "551289010001" },
        { key: "nominee_mobile_number", label: "Nominee Mobile Number", sample: "9700000001" },
        { key: "nominee_email", label: "Nominee Email", sample: "nominee.001@example.com" },
        { key: "nominee_photo", label: "Nominee Photo", sample: "" },
        { key: "nominee_aadhar_card_front", label: "Nominee Aadhar Front", sample: "" },
        { key: "nominee_aadhar_card_back", label: "Nominee Aadhar Back", sample: "" },
        { key: "nominee_pan_card_front", label: "Nominee PAN Front", sample: "" },
        { key: "nominee_pan_card_back", label: "Nominee PAN Back", sample: "" },
        { key: "nominee_bank_acount_holder_name", label: "Nominee Bank Account Holder Name", sample: "Kavitha Sharma" },
        { key: "nominee_bank_name", label: "Nominee Bank Name", sample: "HDFC Bank" },
        { key: "nominee_bank_ifsc_code", label: "Nominee Bank IFSC Code", sample: "HDFC0000123" },
        { key: "nominee_bank_account_number", label: "Nominee Bank Account Number", sample: "200030000001" },
        { key: "nominee_bank_upi_id", label: "Nominee Bank UPI ID", sample: "nominee001@okicici" },
        { key: "nominee_bank_branch", label: "Nominee Bank Branch", sample: "MG Road" },
        { key: "nominee_address", label: "Nominee Address", sample: "No. 1, 2nd Cross, Main Road" },
        { key: "nominee_area", label: "Nominee Area", sample: "Phase 1" },
        { key: "nominee_locality", label: "Nominee Locality", sample: "Central Layout" },
        { key: "nominee_city", label: "Nominee City", sample: "Bengaluru" },
        { key: "nominee_landmark", label: "Nominee Landmark", sample: "Near City Mall" },
        { key: "nominee_district", label: "Nominee District", sample: "Bengaluru Urban" },
        { key: "nominee_division", label: "Nominee Division", sample: "Bengaluru Division" },
        { key: "nominee_state", label: "Nominee State", sample: "Karnataka" },
        { key: "nominee_country", label: "Nominee Country", sample: "India" },
        { key: "nominee_postal_code", label: "Nominee Postal Code", sample: "560001" },
        { key: "nominee_updated", label: "Nominee Updated", sample: "1" },

        // Billing Address
        { key: "bill_add_gst", label: "Billing GST", sample: "0" },
        { key: "bill_add_full_name", label: "Billing Full Name", sample: "Aarav Sharma" },
        { key: "bill_add_company_name", label: "Billing Company Name", sample: "Customer Co 1" },
        { key: "bill_add_street_address", label: "Billing Street Address", sample: "No. 1, 2nd Cross, Main Road" },
        { key: "bill_add_locality", label: "Billing Locality", sample: "Central Layout" },
        { key: "bill_add_city", label: "Billing City", sample: "Bengaluru" },
        { key: "bill_add_district", label: "Billing District", sample: "Bengaluru Urban" },
        { key: "bill_add_division", label: "Billing Division", sample: "Bengaluru Division" },
        { key: "bill_add_state", label: "Billing State", sample: "Karnataka" },
        { key: "bill_add_country", label: "Billing Country", sample: "India" },
        { key: "bill_add_postal_code", label: "Billing Postal Code", sample: "560001" },
        { key: "bill_gstin_number", label: "Billing GSTIN Number", sample: "" },

        // Settings
        { key: "notify_gold_rate_flag", label: "Notify Gold Rate Flag", default: "0", sample: "1" },
        { key: "notify_whatsapp_pdf_flag", label: "Notify WhatsApp PDF Flag", default: "0", sample: "1" },
        { key: "notify_whatsapp_flag", label: "Notify WhatsApp Flag", default: "0", sample: "1" },
        { key: "notify_whatsapp_image_flag", label: "Notify WhatsApp Image Flag", default: "0", sample: "0" },
        { key: "notify_flag", label: "Notify Flag", default: "0", sample: "1" },
        { key: "user_notification_count", label: "User Notification Count", default: "0", sample: "0" },
        { key: "redeem_by_weight", label: "Redeem By Weight", default: "0", sample: "1" },
        { key: "redeem_by_cash", label: "Redeem By Cash", default: "0", sample: "0" },
        { key: "redeem_by_shop", label: "Redeem By Shop", default: "0", sample: "1" },
        { key: "redeem_by_products", label: "Redeem By Products", default: "0", sample: "1" },

        // Shipping Addresses (JSON array string)
        {
            key: "shipping_addresses",
            label: "Shipping Addresses",
            sample: JSON.stringify([
                {
                    full_name: "Aarav Sharma",
                    company_name: "Customer Co 1",
                    nick_name: "Home",
                    address1: "Flat 1, Green Residency",
                    address2: "Near Main Park",
                    city: "Bengaluru",
                    state: "Karnataka",
                    country: "India",
                    postal_code: 560001,
                    phone_number: "9800000001",
                    alt_phone: 9700000001,
                    address_type: "home",
                    primary: "1",
                },
            ]),
        },
    ],
    toPayload: defaultToPayload,
};

/* ============================================================
   BULK UPLOADER COMPONENT
============================================================ */
export default function BulkUploader({ configs = [] }) {
    const activeConfigs = useMemo(() => {
        const list = (Array.isArray(configs) ? configs : []).filter(
            (config) => config && config.enabled !== false
        );
        return list.length > 0 ? list : [CUSTOMER_BULK_CONFIG];
    }, [configs]);

    const fileInputRef = useRef(null);

    const [selectedKey, setSelectedKey] = useState(activeConfigs[0].key);
    const selectedConfig =
        activeConfigs.find((config) => config.key === selectedKey) ||
        activeConfigs[0];

    const [file, setFile] = useState(null);
    const [rows, setRows] = useState([]);
    const [preErrors, setPreErrors] = useState([]); // validation errors found on file select
    const [loading, setLoading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadStatus, setUploadStatus] = useState("");
    const [error, setError] = useState("");
    const [report, setReport] = useState(EMPTY_REPORT);

    const previewPagination = usePagination(rows, 10);
    const preErrorPagination = usePagination(preErrors, 10);
    const failedPagination = usePagination(report.failed, 10);

    const meta = getReportMeta(selectedConfig);
    const fileSafeLabel = safeFileName(selectedConfig.label);

    const previewCols = (
        selectedConfig.previewColumns ||
        selectedConfig.columns.slice(0, 5).map((c) => c.key)
    )
        .map((key) => selectedConfig.columns.find((c) => c.key === key))
        .filter(Boolean);

    const validCount = rows.length - preErrors.length;

    /* ==========================================================
       RESET / CONFIG SWITCH
    ========================================================== */
    const resetAll = () => {
        setFile(null);
        setRows([]);
        setPreErrors([]);
        setError("");
        setUploadStatus("");
        setUploadProgress(0);
        setReport(EMPTY_REPORT);
        previewPagination.resetPage();
        preErrorPagination.resetPage();
        failedPagination.resetPage();
    };

    const handleConfigChange = (key) => {
        if (key === selectedConfig.key) return;
        resetAll();
        setSelectedKey(key);
    };

    /* ==========================================================
       FILE SELECTION  (columns + values are validated here)
    ========================================================== */
    const handleFileChange = async (event) => {
        const selectedFile = event.target.files?.[0];

        resetAll();

        if (!selectedFile) return;

        const extension = selectedFile.name.split(".").pop().toLowerCase();
        if (!["xlsx", "xls", "csv"].includes(extension)) {
            setError("Please upload an Excel or CSV file.");
            event.target.value = "";
            return;
        }

        try {
            const buffer = await selectedFile.arrayBuffer();
            const workbook = XLSX.read(buffer, { type: "array", cellDates: true });

            const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
            const matrix = XLSX.utils.sheet_to_json(firstSheet, {
                header: 1,
                defval: "",
                raw: false,
                dateNF: "yyyy-mm-dd",
            });

            // throws when a required COLUMN is missing
            const convertedRows = convertExcelRows(matrix, selectedConfig);
            if (!convertedRows.length) {
                throw new Error(`No valid ${selectedConfig.label} rows found.`);
            }

            // required VALUES + every other rule
            const { validRows, failedRows } = validateRows(convertedRows, selectedConfig);

            setFile(selectedFile);
            setRows(convertedRows);
            setPreErrors(failedRows);
            setUploadStatus(
                failedRows.length
                    ? `${convertedRows.length} rows loaded: ${validRows.length} valid, ${failedRows.length} with errors. Only valid rows will be uploaded.`
                    : `${convertedRows.length} ${selectedConfig.label} records loaded and validated successfully.`
            );
        } catch (err) {
            setFile(null);
            setRows([]);
            setPreErrors([]);
            setError(err.message || "Unable to read file.");
        }

        event.target.value = "";
    };

    /* ==========================================================
       BULK UPLOAD
    ========================================================== */
    const handleUpload = async () => {
        if (!rows.length) {
            setError(`Please select a file containing ${selectedConfig.label} records.`);
            return;
        }

        setLoading(true);
        setError("");
        setUploadProgress(0);
        setUploadStatus(`Preparing ${selectedConfig.label} records...`);

        const config = selectedConfig;
        const validation = validateRows(rows, config);
        const validRows = validation.validRows;
        const failedRows = [...validation.failedRows];
        const successRows = [];

        if (!validRows.length) {
            setLoading(false);
            setUploadStatus("");
            setError("No valid rows to upload. Fix the errors shown below and upload again.");
            return;
        }

        const chunkSize = Math.max(1, config.bulkChunkSize || 200);
        const chunks = [];
        for (let i = 0; i < validRows.length; i += chunkSize) {
            chunks.push(validRows.slice(i, i + chunkSize));
        }

        const bodyKey = config.bodyKey || "rows";
        const toPayload = config.toPayload || defaultToPayload;
        const concurrency = Math.max(1, config.concurrency || 1);

        /* Uploads one chunk and ALWAYS returns { successful, failed } */
        const processChunk = async (chunk) => {
            const reportedOf = (successful, failed) =>
                new Set([
                    ...successful.map((item) => Number(item.rowNo)),
                    ...failed.map((item) => Number(item.rowNo)),
                ]);

            try {
                const payloadRows = chunk.map((row) => ({
                    ...toPayload(row),
                    rowNo: row.rowNo,
                }));

                const response = await postData(
                    config.bulkEndpoint,
                    { [bodyKey]: payloadRows },
                    config.headers
                );

                const { successful, failed } = parseBulkResponse(response, chunk, config);
                const reported = reportedOf(successful, failed);

                if (reported.size === 0 && response.success === false) {
                    throw new Error(response.message || response.error || "Bulk upload failed.");
                }

                const missing = chunk
                    .filter((row) => !reported.has(Number(row.rowNo)))
                    .map((row) => makeFailed(config, row, "No result returned by server"));

                return { successful, failed: [...failed, ...missing] };
            } catch (err) {
                // Backend may return HTTP 400 when 0 rows succeeded while still
                // sending row-wise `errors` in the JSON body.
                const body = err?.response?.data;

                if (body && (Array.isArray(body.errors) || Array.isArray(body.data))) {
                    const { successful, failed } = parseBulkResponse(body, chunk, config);
                    const reported = reportedOf(successful, failed);

                    const missing = chunk
                        .filter((row) => !reported.has(Number(row.rowNo)))
                        .map((row) => makeFailed(config, row, getErrorMessage(err)));

                    return { successful, failed: [...failed, ...missing] };
                }

                return {
                    successful: [],
                    failed: chunk.map((row) => makeFailed(config, row, getErrorMessage(err))),
                };
            }
        };

        try {
            setUploadStatus(`Uploading ${config.label}...`);

            let nextChunk = 0;
            let completed = 0;

            const workers = Array.from(
                { length: Math.min(concurrency, chunks.length) },
                async () => {
                    while (nextChunk < chunks.length) {
                        const chunk = chunks[nextChunk++];
                        const { successful, failed } = await processChunk(chunk);

                        successRows.push(...successful);
                        failedRows.push(...failed);

                        completed += chunk.length;
                        setUploadProgress(
                            Math.min(100, Math.round((completed / validRows.length) * 100))
                        );
                    }
                }
            );

            await Promise.all(workers);

            // keep failed rows in Excel row order
            failedRows.sort((a, b) => Number(a.rowNo) - Number(b.rowNo));
            successRows.sort((a, b) => Number(a.rowNo) - Number(b.rowNo));

            setReport({
                total: rows.length,
                successCount: successRows.length,
                failedCount: failedRows.length,
                success: successRows,
                failed: failedRows,
            });

            // pre-validation failures are now part of report.failed
            setPreErrors([]);
            preErrorPagination.resetPage();
            failedPagination.resetPage();

            setUploadProgress(100);
            setUploadStatus(
                failedRows.length === 0
                    ? `All ${config.label} records uploaded successfully.`
                    : `Upload completed: ${successRows.length} created, ${failedRows.length} failed.`
            );
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    /* ==========================================================
       EXPORTS (always export ALL rows, not just the current page)
    ========================================================== */
    const exportIssues = (list, fileName) => {
        if (!list.length) return;

        const worksheet = XLSX.utils.json_to_sheet(
            list.map((item) => ({
                "Excel Row": item.rowNo,
                [meta.primaryLabel]: item.primary,
                [meta.secondaryLabel]: item.secondary,
                Error: item.error,
            }))
        );

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Errors");
        XLSX.writeFile(workbook, fileName);
    };

    const downloadPreErrors = () =>
        exportIssues(preErrors, `${fileSafeLabel}_Validation_Errors.xlsx`);

    const downloadFailedRows = () =>
        exportIssues(report.failed, `${fileSafeLabel}_Bulk_Upload_Failed.xlsx`);

    const downloadSuccessRows = () => {
        if (!report.success.length) return;

        const worksheet = XLSX.utils.json_to_sheet(
            report.success.map((item) => ({
                "Excel Row": item.rowNo,
                "Database ID": item.id || "",
                [meta.primaryLabel]: item.primary || "",
                [meta.secondaryLabel]: item.secondary || "",
                Status: item.message || "Success",
            }))
        );

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Successful Rows");
        XLSX.writeFile(workbook, `${fileSafeLabel}_Bulk_Upload_Success.xlsx`);
    };

    /* ==========================================================
       UI
    ========================================================== */
    return (
        <div className="w-full space-y-6">
            {/* HEADER */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h2 className="text-2xl font-semibold text-gray-800">
                        {selectedConfig.label} Bulk Upload
                    </h2>
                    {selectedConfig.description && (
                        <p className="mt-1 text-sm text-gray-500">
                            {selectedConfig.description}
                        </p>
                    )}
                </div>

                <button
                    type="button"
                    onClick={() => downloadTemplate(selectedConfig)}
                    className="rounded-lg bg-green-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-green-700"
                >
                    Download Excel Template
                </button>
            </div>

            {/* CONFIG SWITCHER (only when more than one config is passed) */}
            {activeConfigs.length > 1 && (
                <div className="flex flex-wrap gap-2">
                    {activeConfigs.map((config) => (
                        <button
                            key={config.key}
                            type="button"
                            disabled={loading}
                            onClick={() => handleConfigChange(config.key)}
                            className={`rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50 ${
                                config.key === selectedConfig.key
                                    ? "border-green-600 bg-green-600 text-white"
                                    : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                            }`}
                        >
                            {config.label}
                        </button>
                    ))}
                </div>
            )}

            {/* FILE UPLOAD */}
            <div className="rounded-xl border border-dashed border-gray-300 bg-white p-6">
                <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileChange}
                    className="hidden"
                />

                <div className="flex flex-col items-center justify-center gap-3 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-2xl">
                        <span>📁</span>
                    </div>

                    <div>
                        <h3 className="font-semibold text-gray-800">
                            {`Upload ${selectedConfig.label} Excel / CSV`}
                        </h3>
                        <p className="mt-1 text-sm text-gray-500">
                            Supported formats: XLSX, XLS and CSV
                        </p>
                    </div>

                    <button
                        type="button"
                        disabled={loading}
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-lg border border-green-600 px-5 py-2 text-sm font-medium text-green-600 hover:bg-blue-50 disabled:opacity-50"
                    >
                        Choose File
                    </button>

                    {file && (
                        <div className="mt-2 text-sm text-green-700">
                            Selected: {file.name}
                        </div>
                    )}
                </div>
            </div>

            {/* STATUS */}
            {uploadStatus && (
                <div className="rounded-lg bg-blue-50 p-4 text-sm text-blue-700">
                    {uploadStatus}
                </div>
            )}

            {/* ERROR */}
            {error && (
                <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
                    {error}
                </div>
            )}

            {/* PREVIEW (paginated) */}
            {rows.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
                    <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <h3 className="font-semibold text-gray-800">
                                {selectedConfig.label} Preview
                            </h3>
                            <p className="text-sm text-gray-500">
                                {rows.length} records detected
                            </p>
                        </div>
                        <span
                            className={`rounded-full px-3 py-1 text-sm ${
                                preErrors.length
                                    ? "bg-yellow-50 text-yellow-700"
                                    : "bg-green-50 text-green-700"
                            }`}
                        >
                            {preErrors.length
                                ? `${validCount} valid / ${preErrors.length} with errors`
                                : "File Ready"}
                        </span>
                    </div>

                    <div className="max-h-96 overflow-auto">
                        <table className="min-w-full text-left text-sm">
                            <thead className="sticky top-0 bg-gray-50 text-gray-600">
                                <tr>
                                    <th className="px-4 py-3">Row</th>
                                    {previewCols.map((column) => (
                                        <th key={column.key} className="px-4 py-3">
                                            {column.label || column.key}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {previewPagination.pageItems.map((row) => (
                                    <tr key={row.rowNo}>
                                        <td className="px-4 py-3">{row.rowNo}</td>
                                        {previewCols.map((column) => (
                                            <td key={column.key} className="px-4 py-3">
                                                {row[column.key] || "-"}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <PaginationBar pagination={previewPagination} />
                </div>
            )}

            {/* VALIDATION ERRORS (shown right after file selection) */}
            {preErrors.length > 0 && (
                <IssueTable
                    title="Validation Errors"
                    subtitle={`${preErrors.length} row(s) have errors and will be skipped. Fix them in Excel and re-upload.`}
                    items={preErrors}
                    pagination={preErrorPagination}
                    meta={meta}
                    onDownload={downloadPreErrors}
                    downloadLabel="Download Errors Excel"
                />
            )}

            {/* PROGRESS */}
            {loading && (
                <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Uploading...</span>
                        <span className="font-semibold text-blue-600">
                            {uploadProgress}%
                        </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-gray-200">
                        <div
                            className="h-full rounded-full bg-blue-600 transition-all duration-300"
                            style={{ width: `${uploadProgress}%` }}
                        />
                    </div>
                </div>
            )}

            {/* ACTIONS */}
            <div className="flex flex-wrap gap-3">
                <button
                    type="button"
                    disabled={!rows.length || loading || validCount <= 0}
                    onClick={handleUpload}
                    className="rounded-lg bg-green-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {loading ? "Uploading..." : `Upload ${selectedConfig.label}`}
                </button>

                <button
                    type="button"
                    disabled={loading || (!file && !rows.length)}
                    onClick={resetAll}
                    className="rounded-lg border border-gray-300 px-6 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                    Reset
                </button>
            </div>

            {/* FINAL REPORT */}
            {report.total > 0 && (
                <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-5">
                    <h3 className="text-lg font-semibold text-gray-800">
                        Bulk Upload Report
                    </h3>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="rounded-lg bg-gray-50 p-4">
                            <p className="text-sm text-gray-500">Total</p>
                            <p className="mt-1 text-2xl font-bold text-gray-800">
                                {report.total}
                            </p>
                        </div>
                        <div className="rounded-lg bg-green-50 p-4">
                            <p className="text-sm text-green-700">Successful</p>
                            <p className="mt-1 text-2xl font-bold text-green-700">
                                {report.successCount}
                            </p>
                        </div>
                        <div className="rounded-lg bg-red-50 p-4">
                            <p className="text-sm text-red-700">Failed</p>
                            <p className="mt-1 text-2xl font-bold text-red-700">
                                {report.failedCount}
                            </p>
                        </div>
                    </div>

                    {report.success.length > 0 && (
                        <div className="flex flex-wrap gap-3">
                            <button
                                type="button"
                                onClick={downloadSuccessRows}
                                className="rounded-lg border border-green-600 px-4 py-2 text-sm font-medium text-green-700 hover:bg-green-50"
                            >
                                Download Successful Excel
                            </button>
                        </div>
                    )}

                    {report.failed.length > 0 && (
                        <IssueTable
                            title="Failed Rows"
                            subtitle={`${report.failed.length} row(s) were not created.`}
                            items={report.failed}
                            pagination={failedPagination}
                            meta={meta}
                            onDownload={downloadFailedRows}
                            downloadLabel="Download Failed Excel"
                        />
                    )}
                </div>
            )}
        </div>
    );
}