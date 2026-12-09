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

    def test_pathway_formats_preserve_conditional_nulls(self):
        from keic_analytics.spreadsheets import header
        h = header("PATHWAY")
        demand = ["DEMO-SCHOOL-001","2026-02-01T00:00:00Z","DEMAND","G9","STEM","DEMO-STEM-01",30,20,5,None,None,None,None,None,None]
        offer = ["DEMO-SCHOOL-001","2026-02-01T00:00:00Z","OFFER","G10","STEM","DEMO-STEM-01",None,None,None,25,20,4,3,2,1]
        for fmt, encoder in [("CSV",csv_bytes),("XLSX",xlsx_bytes)]:
            rows = parse_upload(encoder([h,demand,offer]),fmt,"PATHWAY")["rows"]
            self.assertEqual(rows[0]["payload"]["demand"],30)
            self.assertIsNone(rows[0]["payload"]["capacity"])
            self.assertEqual(rows[1]["payload"]["teacherRequired"],4)
            self.assertIsNone(rows[1]["payload"]["demand"])
