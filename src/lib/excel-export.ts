import * as XLSX from 'xlsx';

export interface AttendanceExcelRow {
  Date: string;
  Day?: string;
  EmployeeId?: string;
  EmployeeName?: string;
  Client?: string;
  Designation?: string;
  AssignedShift?: string;
  CheckIn: string;
  CheckOut: string;
  WorkHours: string;
  Breaks: string;
  Status: string;
  Overtime: string;
}

/**
 * Generates and downloads a formatted .xlsx Excel file from attendance rows.
 */
export function exportAttendanceToExcel(
  rows: AttendanceExcelRow[],
  fileName: string,
  sheetName = 'Attendance'
) {
  return exportRecordsToExcel(rows, fileName, sheetName);
}

/**
 * Generates and downloads a formatted .xlsx Excel file from any array of row objects.
 */
export function exportRecordsToExcel(
  rows: Record<string, any>[],
  fileName: string,
  sheetName = 'Report'
) {
  if (!rows || rows.length === 0) {
    return false;
  }

  const worksheet = XLSX.utils.json_to_sheet(rows);

  // Auto-size columns based on header & cell lengths
  const keys = Object.keys(rows[0]);
  worksheet['!cols'] = keys.map((key) => {
    const maxLen = Math.max(
      key.length,
      ...rows.map((r) => String(r[key] ?? '').length)
    );
    return { wch: Math.min(Math.max(maxLen + 4, 12), 36) };
  });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

  const safeName = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;
  XLSX.writeFile(workbook, safeName);
  return true;
}
