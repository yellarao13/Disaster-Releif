from pathlib import Path
import sqlite3, shutil
BASE=Path(__file__).resolve().parent
DB=BASE/'disaster_relief.db'
if DB.exists():
    c=sqlite3.connect(DB)
    for table in ('sessions','otp_requests','reports','resources','notifications','messages','audit_logs','users'):
        c.execute(f'DELETE FROM {table}')
    c.commit(); c.close()
uploads=BASE/'uploads'
if uploads.exists():
    for p in uploads.iterdir():
        if p.is_file(): p.unlink()
print('All user and operational data cleared. Admin credentials/configuration were not changed.')
