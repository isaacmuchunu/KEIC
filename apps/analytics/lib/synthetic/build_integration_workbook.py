# Only used by CI. No operational or personal data.
from pathlib import Path
import sys
from openpyxl import Workbook
from lib.synthetic.spreadsheets import HEADERS, ROW
book = Workbook()
book.active.append(HEADERS)
book.active.append([*ROW[:-2], "M", 8])
book.save(Path(sys.argv[1]))
