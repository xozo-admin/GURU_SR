"""Export the displayed daily stock sheet as a real Excel workbook."""
import io
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter


def export_workbook(sections, report_date):
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = 'Daily stock sheet'
    sheet.append(['DAILY STOCK SHEET', report_date])
    for section in sections:
        sheet.append([])
        title_row = sheet.max_row + 1
        sheet.append([section['title']])
        sheet.cell(title_row, 1).font = Font(bold=True, color='FFFFFF')
        sheet.cell(title_row, 1).fill = PatternFill('solid', fgColor='214F6D')
        for row in section['rows']:
            # Explicit strings prevent user-entered names becoming Excel formulas.
            sheet.append(row)
            for cell in sheet[sheet.max_row]:
                if isinstance(cell.value, str):
                    cell.data_type = 's'
                cell.alignment = Alignment(vertical='center', wrap_text=True)
    for column in sheet.columns:
        width = min(55, max(14, max(len(str(cell.value or '')) for cell in column) + 2))
        sheet.column_dimensions[get_column_letter(column[0].column)].width = width
    sheet.freeze_panes = 'D5'
    sheet.sheet_properties.pageSetUpPr.fitToPage = True
    sheet.page_setup.orientation = 'landscape'
    sheet.page_setup.paperSize = sheet.PAPERSIZE_A3
    sheet.page_setup.fitToWidth = 1
    sheet.page_setup.fitToHeight = 0
    output = io.BytesIO()
    workbook.save(output)
    return output.getvalue()
