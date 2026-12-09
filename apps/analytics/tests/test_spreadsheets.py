import base64
import csv
import io
import unittest
from openpyxl import Workbook
from keic_analytics.spreadsheets import parse_upload
from lib.synthetic.spreadsheets import HEADERS, ROW

def csv_bytes(rows):
    output = io.StringIO()
    csv.writer(output).writerows(rows)
    return base64.b64encode(output.getvalue().encode()).decode()
def xlsx_bytes(rows):
    book = Workbook()
    for row in rows:
        book.active.append(row)
    output = io.BytesIO()
    book.save(output)
    return base64.b64encode(output.getvalue()).decode()

class SpreadsheetTests(unittest.TestCase):
    def test_formats(self):
        for fmt, encoder in [("CSV",csv_bytes),("XLSX",xlsx_bytes)]:
            data = parse_upload(encoder([HEADERS,ROW]),fmt,"ENROLMENT")
            self.assertEqual(data["rows"][0]["payload"]["count"],12)
            self.assertEqual(data["rows"][0]["payload"]["gradeCode"],"SNE_FOUNDATION")
            self.assertEqual(len(data["sha256"]),64)
    def test_formulas_and_extra_columns(self):
        with self.assertRaises(ValueError):
            parse_upload(xlsx_bytes([HEADERS,ROW[:-1]+["=1+2"]]),"XLSX","ENROLMENT")
        with self.assertRaises(ValueError):
            parse_upload(csv_bytes([HEADERS+["learnerName"],ROW+["Synthetic"]]),"CSV","ENROLMENT")
    def test_invalid_counts_and_size(self):
        with self.assertRaises(ValueError):
            parse_upload(csv_bytes([HEADERS,ROW[:-1]+[-1]]),"CSV","ENROLMENT")
        with self.assertRaises(ValueError):
            parse_upload(csv_bytes([HEADERS]+[ROW]*501),"CSV","ENROLMENT")

    def test_school_master(self):
        from lib.synthetic.school_master import HEADERS as H, ROW as R
        for fmt, encoder in [("CSV",csv_bytes),("XLSX",xlsx_bytes)]:
            result = parse_upload(encoder([H,R]),fmt,"SCHOOL_MASTER")
            self.assertEqual(result["rows"][0]["payload"]["levels"],["PRIMARY","JUNIOR"])
        with self.assertRaises(ValueError):
            parse_upload(csv_bytes([H,R[:-1]+["PRIMARY|PRIMARY"]]),"CSV","SCHOOL_MASTER")
        with self.assertRaises(ValueError):
            parse_upload(csv_bytes([H,R[:-1]+["TVET"]]),"CSV","SCHOOL_MASTER")
