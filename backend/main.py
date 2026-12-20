import base64, hashlib, hmac, json, logging, os, secrets, smtplib, sqlite3, time
from datetime import datetime, timezone
from email.message import EmailMessage
from pathlib import Path
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, EmailStr
from dotenv import load_dotenv
from ml_model import predict_need_score

BASE_DIR=Path(__file__).resolve().parent
load_dotenv(BASE_DIR/'.env')
DB_PATH=BASE_DIR/'disaster_relief.db'
UPLOAD_DIR=BASE_DIR/'uploads'; UPLOAD_DIR.mkdir(exist_ok=True)
logging.getLogger('uvicorn.access').disabled=True
app=FastAPI(title='DisasterRelief API',version='2.0.0')
app.add_middleware(CORSMiddleware,allow_origins=['http://localhost:5173','http://127.0.0.1:5173','http://localhost:5174','http://127.0.0.1:5174'],allow_origin_regex=r'https://.*\.onrender\.com',allow_credentials=True,allow_methods=['*'],allow_headers=['*'])
ADMIN_USERNAME=os.getenv('RELIEFOPS_ADMIN_USERNAME',os.getenv('DISASTERRELIEF_ADMIN_USERNAME','admin'))
ADMIN_PASSWORD=os.getenv('RELIEFOPS_ADMIN_PASSWORD',os.getenv('DISASTERRELIEF_ADMIN_PASSWORD',''))
OTP_MINUTES=10

def now_iso(): return datetime.now(timezone.utc).isoformat()
def db():
    c=sqlite3.connect(DB_PATH); c.row_factory=sqlite3.Row; c.execute('PRAGMA foreign_keys=ON'); return c

def init_db():
    c=db(); c.executescript('''
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,username TEXT NOT NULL UNIQUE,email TEXT NOT NULL UNIQUE,phone TEXT NOT NULL UNIQUE,role TEXT NOT NULL CHECK(role IN ('Field Worker','Coordinator')),password_hash TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,last_login TEXT,last_logout TEXT);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER NOT NULL,created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS otp_requests(id INTEGER PRIMARY KEY AUTOINCREMENT,purpose TEXT NOT NULL,email TEXT NOT NULL,code_hash TEXT NOT NULL,payload TEXT,expires_at INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY,area TEXT NOT NULL,severity TEXT NOT NULL,reason TEXT NOT NULL,population INTEGER NOT NULL,food INTEGER NOT NULL,water INTEGER NOT NULL,medical INTEGER NOT NULL,score INTEGER NOT NULL,time TEXT NOT NULL,lat REAL NOT NULL,lng REAL NOT NULL,emergency_type TEXT NOT NULL,description TEXT,submitted_by INTEGER NOT NULL,photo_path TEXT,status TEXT NOT NULL DEFAULT 'PENDING',assigned_coordinator_id INTEGER,reveiwed_by INTEGER,reviewed_at TEXT,rejection_reason TEXT,allocation_json TEXT,completed_at TEXT,completion_note TEXT);
    CREATE TABLE IF NOT EXISTS resources(id INTEGER PRIMARY KEY AUTOINCREMENT,category TEXT NOT NULL,item_name TEXT NOT NULL,quantity REAL NOT NULL,unit TEXT NOT NULL,location TEXT NOT NULL,created_by INTEGER NOT NULL,created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER,role TEXT,title TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL,read INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT,sender_id INTEGER NOT NULL,sender_role TEXT NOT NULL,recipient_id INTEGER,recipient_role TEXT,body TEXT NOT NULL,created_at TEXT NOT NULL,read INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS audit_logs(id INTEGER PRIMARY KEY AUTOINCREMENT,actor_username TEXT NOT NULL,actor_role TEXT NOT NULL,action TEXT NOT NULL,details TEXT NOT NULL,created_at TEXT NOT NULL);
    ''')
    cols={r['name'] for r in c.execute('PRAGMA table_info(reports)').fetchall()}
    additions={'status':"TEXT NOT NULL DEFAULT 'PENDING'",'assigned_coordinator_id':'INTEGER','reveiwed_by':'INTEGER','reviewed_at':'TEXT','rejection_reason':'TEXT','allocation_json':'TEXT','completed_at':'TEXT','completion_note':'TEXT'}
    for name,typ in additions.items():
        if name not in cols: c.execute(f'ALTER TABLE reports ADD COLUMN {name} {typ}')
    c.execute("UPDATE reports SET status='PENDING' WHERE status IS NULL OR status=''")
    c.commit(); c.close()
init_db()

def hash_password(p):
    salt=secrets.token_bytes(16); d=hashlib.pbkdf2_hmac('sha256',p.encode(),salt,220000)
    return base64.urlsafe_b64encode(salt).decode()+'$'+base64.urlsafe_b64encode(d).decode()
def verify_password(p,s):
    try:
        a,b=s.split('$',1); salt=base64.urlsafe_b64decode(a.encode()); expected=base64.urlsafe_b64decode(b.encode()); actual=hashlib.pbkdf2_hmac('sha256',p.encode(),salt,220000); return hmac.compare_digest(actual,expected)
    except Exception:return False
def valid_password(p): return 8<=len(p)<=15 and any(c.isupper() for c in p) and any(c.islower() for c in p) and any(c.isdigit() for c in p) and any(not c.isalnum() for c in p)
def create_session(uid):
    t=secrets.token_urlsafe(32); c=db(); c.execute('INSERT INTO sessions(token,user_id,created_at) VALUES(?,?,?)',(t,uid,now_iso())); c.commit(); c.close(); return t
def current_user(auth):
    if not auth or not auth.startswith('Bearer '): raise HTTPException(401,'Authentication required')
    t=auth.split(' ',1)[1]; c=db(); r=c.execute('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND u.active=1',(t,)).fetchone(); c.close()
    if not r: raise HTTPException(401,'Session expired. Please login again.')
    return dict(r),t
def require_admin(auth):
    if not auth or not auth.startswith('Admin '): raise HTTPException(401,'Administrator authentication required')
    t=auth.split(' ',1)[1]
    if not ADMIN_PASSWORD: raise HTTPException(500,'Administrator password is not configured on the server.')
    c=db(); r=c.execute('SELECT created_at FROM sessions WHERE token=? AND user_id=0',(t,)).fetchone(); c.close()
    if not r: raise HTTPException(401,'Administrator session expired')
    return {'id':0,'username':ADMIN_USERNAME,'role':'Admin','name':ADMIN_USERNAME,'email':'','phone':''},t
def audit(username,role,action,details=''):
    c=db(); c.execute('INSERT INTO audit_logs(actor_username,actor_role,action,details,created_at) VALUES(?,?,?,?,?)',(username,role,action,details,now_iso())); c.commit(); c.close()
def notify(c,user_id=None,role=None,title='',body=''):
    c.execute('INSERT INTO notifications(user_id,role,title,body,created_at) VALUES(?,?,?,?,?)',(user_id,role,title,body,now_iso()))

def priority_score(pop, food, water, medical, emergency):
    # ML-based need prediction using the synthetic disaster-relief dataset.
    return predict_need_score(
        population=pop,
        food=food,
        water=water,
        medical=medical,
        emergency_type=emergency,
    )

def severity(score): return 'CRITICAL' if score>=75 else 'HIGH' if score>=50 else 'MEDIUM' if score>=25 else 'LOW'
def need_units(r): return {'Food':float(r['food']),'Water':float(r['water']),'Medical':float(r['medical'])}
def resource_totals(c):
    rows=c.execute('SELECT * FROM resources WHERE quantity>0 ORDER BY id').fetchall(); out={'Food':0.0,'Water':0.0,'Medical':0.0}
    for r in rows:
        cat=r['category'].lower()
        if 'food' in cat: out['Food']+=r['quantity']
        elif 'water' in cat: out['Water']+=r['quantity']
        elif 'medical' in cat: out['Medical']+=r['quantity']
    return out
def allocation_plan(c,r):
    totals=resource_totals(c); need=need_units(r); plan={}; ok=True
    for k,v in need.items():
        if v>totals[k]: ok=False
        plan[k]={'required':v,'available':totals[k],'shortage':max(0,v-totals[k]),'covered':min(v,totals[k])}
    return ok,plan

class AdminLogin(BaseModel): username:str; password:str
class LoginIn(BaseModel): role:str; identifier:str; password:str
class SignupRequest(BaseModel): name:str; username:str; email:EmailStr; phone:str; role:str; password:str
class OtpVerify(BaseModel): email:EmailStr; otp:str
class ForgotRequest(BaseModel): email:EmailStr
class ResetPassword(BaseModel): email:EmailStr; otp:str; new_password:str
class ProfileUpdate(BaseModel): name:str; username:str; email:EmailStr; phone:str
class ResourceIn(BaseModel): category:str; item_name:str; quantity:float=Field(...,ge=0); unit:str; location:str
class MessageIn(BaseModel): recipient_id:int|None=None; recipient_role:str|None=None; body:str=Field(...,min_length=1,max_length=2000)
class ReportIn(BaseModel): area:str; people_affected:int=Field(...,ge=1); food:int=Field(0,ge=0); water:int=Field(0,ge=0); medical:int=Field(0,ge=0); emergency_type:str='Other'; description:str=''; latitude:float=Field(...,ge=-90,le=90); longitude:float=Field(...,ge=-180,le=180); photo_data:str|None=None
class ReviewIn(BaseModel): decision:str; rejection_reason:str=''
class ResourceUpdate(BaseModel): category:str; item_name:str; quantity:float=Field(...,ge=0); unit:str; location:str
class CompleteIn(BaseModel): note:str=''

@app.get('/health')
def health(): return {'status':'ok','service':'DisasterRelief'}
@app.post('/auth/admin/login')
def admin_login(data:AdminLogin):
    if not ADMIN_PASSWORD or data.username!=ADMIN_USERNAME or not hmac.compare_digest(data.password,ADMIN_PASSWORD): raise HTTPException(401,'Invalid administrator credentials')
    t=secrets.token_urlsafe(32); c=db(); c.execute('INSERT OR REPLACE INTO sessions(token,user_id,created_at) VALUES(?,?,?)',(t,0,now_iso())); c.commit(); c.close(); audit(ADMIN_USERNAME,'Admin','LOGIN','Administrator logged in'); return {'authenticated':True,'role':'Admin','username':ADMIN_USERNAME,'token':t,'name':ADMIN_USERNAME,'email':'','phone':''}
@app.post('/auth/login')
def login(data:LoginIn):
    if data.role not in ('Field Worker','Coordinator'): raise HTTPException(400,'Invalid role')
    c=db(); r=c.execute('SELECT * FROM users WHERE (lower(username)=lower(?) OR lower(email)=lower(?)) AND role=? AND active=1',(data.identifier,data.identifier,data.role)).fetchone()
    if not r or not verify_password(data.password,r['password_hash']): c.close(); raise HTTPException(401,'Invalid username/email or password')
    c.execute('UPDATE users SET last_login=? WHERE id=?',(now_iso(),r['id'])); c.commit(); c.close(); t=create_session(r['id']); audit(r['username'],r['role'],'LOGIN','User logged in'); return {'authenticated':True,'token':t,'role':r['role'],'username':r['username'],'name':r['name'],'email':r['email'],'phone':r['phone']}
@app.get("/auth/signup/check")
def signup_check(email: str = "", username: str = "", phone: str = ""):
    c = db()

    result = {
        "username_used": False,
        "email_used": False,
        "phone_used": False,
    }

    if username.strip():
        row = c.execute(
            "SELECT 1 FROM users WHERE lower(username)=lower(?) LIMIT 1",
            (username.strip(),),
        ).fetchone()
        result["username_used"] = row is not None

    if email.strip():
        row = c.execute(
            "SELECT 1 FROM users WHERE lower(email)=lower(?) LIMIT 1",
            (email.strip(),),
        ).fetchone()
        result["email_used"] = row is not None

    if phone.strip():
        row = c.execute(
            "SELECT 1 FROM users WHERE phone=? LIMIT 1",
            (phone.strip(),),
        ).fetchone()
        result["phone_used"] = row is not None

    c.close()
    return result


@app.post('/auth/signup/request-otp')
def signup_request(data:SignupRequest):
    if data.role not in ('Field Worker','Coordinator') or not valid_password(data.password): raise HTTPException(400,'Invalid account type or password rules.')
    c=db(); conflict=c.execute('SELECT 1 FROM users WHERE lower(email)=lower(?) OR lower(username)=lower(?) OR phone=?',(data.email,data.username,data.phone)).fetchone(); c.close()
    if conflict: raise HTTPException(409,'Email, phone number or username is already used.')
    # Local OTP preview is intentionally disabled for production safety; configure SMTP for real delivery.
    code=f'{secrets.randbelow(1000000):06d}'; exp=int(time.time())+OTP_MINUTES*60; c=db(); c.execute('UPDATE otp_requests SET used=1 WHERE email=? AND purpose=? AND used=0',(data.email,'signup')); c.execute('INSERT INTO otp_requests(purpose,email,code_hash,payload,expires_at) VALUES(?,?,?,?,?)',('signup',data.email.lower(),hashlib.sha256(code.encode()).hexdigest(),json.dumps(data.model_dump()),exp)); c.commit(); c.close()
    sent=False
    try: sent=send_email(data.email,'DisasterRelief verification code',f'Your verification code is: {code}\nIt expires in {OTP_MINUTES} minutes.')
    except Exception: sent=False
    if not sent and os.getenv('DISASTERRELIEF_DEV_SHOW_OTP','false').lower()!='true': raise HTTPException(503,'Email delivery is not configured on this server.')
    return {'sent':True,'message':'Verification code generated.' if not sent else 'Verification code sent to your email.','dev_otp':code if os.getenv('DISASTERRELIEF_DEV_SHOW_OTP','false').lower()=='true' else None}
def send_email(to,subject,body):
    host=os.getenv('RELIEFOPS_SMTP_HOST',os.getenv('DISASTERRELIEF_SMTP_HOST')); port=int(os.getenv('RELIEFOPS_SMTP_PORT',os.getenv('DISASTERRELIEF_SMTP_PORT','587'))); username=os.getenv('RELIEFOPS_SMTP_USERNAME',os.getenv('DISASTERRELIEF_SMTP_USERNAME')); password=os.getenv('RELIEFOPS_SMTP_PASSWORD',os.getenv('DISASTERRELIEF_SMTP_PASSWORD')); sender=os.getenv('RELIEFOPS_FROM_EMAIL',os.getenv('DISASTERRELIEF_FROM_EMAIL',username or 'no-reply@disasterrelief.local'))
    if not host:return False
    m=EmailMessage(); m['Subject']=subject;m['From']=sender;m['To']=to;m.set_content(body)
    with smtplib.SMTP(host,port,timeout=20) as s:
        s.starttls();
        if username and password:s.login(username,password)
        s.send_message(m)
    return True
@app.post('/auth/signup/verify')
def signup_verify(data:OtpVerify):
    c=db(); r=c.execute("SELECT * FROM otp_requests WHERE purpose='signup' AND lower(email)=lower(?) AND used=0 ORDER BY id DESC LIMIT 1",(data.email,)).fetchone()
    if not r or r['expires_at']<int(time.time()) or not hmac.compare_digest(r['code_hash'],hashlib.sha256(data.otp.encode()).hexdigest()): c.close(); raise HTTPException(400,'Invalid or expired verification code.')
    p=json.loads(r['payload']);
    try:c.execute('INSERT INTO users(name,username,email,phone,role,password_hash,created_at) VALUES(?,?,?,?,?,?,?)',(p['name'],p['username'],p['email'],p['phone'],p['role'],hash_password(p['password']),now_iso())); c.execute('UPDATE otp_requests SET used=1 WHERE id=?',(r['id'],)); c.commit()
    except sqlite3.IntegrityError:c.close();raise HTTPException(409,'Email, phone number or username is already used.')
    c.close(); audit(p['username'],p['role'],'ACCOUNT_CREATED','Account created after OTP'); return {'verified':True,'message':'Account created successfully.'}
@app.post('/auth/forgot/request-otp')
def forgot_request(data:ForgotRequest):
    c=db()

    exists=c.execute(
        'SELECT 1 FROM users WHERE lower(email)=lower(?) AND active=1',
        (data.email,)
    ).fetchone()

    c.close()

    if not exists:
        raise HTTPException(404, 'No account found with this email.')

    code=f'{secrets.randbelow(1000000):06d}'

    c=db()

    c.execute(
        'UPDATE otp_requests SET used=1 WHERE email=? AND purpose=? AND used=0',
        (data.email, 'reset')
    )

    c.execute(
        'INSERT INTO otp_requests(purpose,email,code_hash,payload,expires_at) VALUES(?,?,?,?,?)',
        (
            'reset',
            data.email.lower(),
            hashlib.sha256(code.encode()).hexdigest(),
            None,
            int(time.time()) + OTP_MINUTES * 60
        )
    )

    c.commit()
    c.close()

    sent=False

    try:
        sent=send_email(
            data.email,
            'DisasterRelief password reset code',
            f'Your password reset code is: {code}'
        )
    except Exception:
        pass

    if not sent and os.getenv('DISASTERRELIEF_DEV_SHOW_OTP','false').lower()!='true':
        raise HTTPException(
            503,
            'Email delivery is not configured on this server.'
        )

    return {
        'sent': True,
        'dev_otp': code if os.getenv('DISASTERRELIEF_DEV_SHOW_OTP','false').lower()=='true' else None
    }

@app.post('/auth/forgot/reset')
def forgot_reset(data:ResetPassword):
    if not valid_password(data.new_password):raise HTTPException(400,'Password must be 8-15 characters and include capital, small, digit and special character.')
    c=db(); r=c.execute("SELECT * FROM otp_requests WHERE purpose='reset' AND lower(email)=lower(?) AND used=0 ORDER BY id DESC LIMIT 1",(data.email,)).fetchone(); u=c.execute('SELECT * FROM users WHERE lower(email)=lower(?) AND active=1',(data.email,)).fetchone()
    if not r or not u or r['expires_at']<int(time.time()) or not hmac.compare_digest(r['code_hash'],hashlib.sha256(data.otp.encode()).hexdigest()):c.close();raise HTTPException(400,'Invalid or expired verification code.')
    c.execute('UPDATE users SET password_hash=? WHERE id=?',(hash_password(data.new_password),u['id'])); c.execute('UPDATE otp_requests SET used=1 WHERE id=?',(r['id'],)); c.execute('DELETE FROM sessions WHERE user_id=?',(u['id'],)); c.commit(); c.close(); audit(u['username'],u['role'],'PASSWORD_RESET','Password reset by verified OTP'); return {'reset':True}
@app.get('/auth/me')
def me(authorization:str|None=Header(default=None)):
    if authorization and authorization.startswith('Admin '):return require_admin(authorization)[0]
    u,_=current_user(authorization); return {k:u[k] for k in ('id','name','username','email','phone','role','created_at')}
@app.post('/auth/logout')
def logout(authorization:str|None=Header(default=None)):
    if not authorization:return {'ok':True}
    if authorization.startswith('Admin '):
        t=authorization.split(' ',1)[1];c=db();c.execute('DELETE FROM sessions WHERE token=?',(t,));c.commit();c.close();audit(ADMIN_USERNAME,'Admin','LOGOUT','Administrator logged out');return {'ok':True}
    u,t=current_user(authorization);c=db();c.execute('DELETE FROM sessions WHERE token=?',(t,));c.execute('UPDATE users SET last_logout=? WHERE id=?',(now_iso(),u['id']));c.commit();c.close();return {'ok':True}
@app.put('/profile')
def profile(data:ProfileUpdate,authorization:str|None=Header(default=None)):
    u,_=current_user(authorization);c=db();x=c.execute('SELECT id FROM users WHERE (lower(email)=lower(?) OR lower(username)=lower(?) OR phone=?) AND id<>?',(data.email,data.username,data.phone,u['id'])).fetchone()
    if x:c.close();raise HTTPException(409,'Email, username or phone number is already used.')
    c.execute('UPDATE users SET name=?,username=?,email=?,phone=? WHERE id=?',(data.name,data.username,data.email,data.phone,u['id']));c.commit();c.close();return {'ok':True}

@app.post('/reports')
def create_report(data:ReportIn,authorization:str|None=Header(default=None)):
    u,_=current_user(authorization); score=priority_score(data.people_affected,data.food,data.water,data.medical,data.emergency_type); sev=severity(score); rid='INC-'+secrets.token_hex(4).upper(); photo=None
    if data.photo_data and data.photo_data.startswith('data:image/'):
        try:
            h,e=data.photo_data.split(',',1);ext=h.split('/')[1].split(';')[0];ext='jpg' if ext=='jpeg' else ext;(UPLOAD_DIR/f'{rid}.{ext}').write_bytes(base64.b64decode(e));photo=f'uploads/{rid}.{ext}'
        except Exception:raise HTTPException(400,'The submitted photo could not be processed.')
    reason=f'Priority {sev.lower()} from explainable need score ({score}/100): population, food, water, medical demand and emergency type.'
    c=db();c.execute('''INSERT INTO reports(id,area,severity,reason,population,food,water,medical,score,time,lat,lng,emergency_type,description,submitted_by,photo_path,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)''',(rid,data.area,sev,reason,data.people_affected,data.food,data.water,data.medical,score,now_iso(),data.latitude,data.longitude,data.emergency_type,data.description,u['id'],photo,'PENDING'));notify(c,role='Coordinator',title='New field report',body=f'{data.area} has a new {sev.lower()} report awaiting coordinator review.');notify(c,user_id=u['id'],title='Report submitted',body=f'{rid} is pending coordinator approval.');c.commit();c.close();audit(u['username'],u['role'],'REPORT_SUBMITTED',rid);return report_dict(rid)
def report_dict(rid):
    c=db();r=c.execute('SELECT * FROM reports WHERE id=?',(rid,)).fetchone();c.close();return dict(r)
@app.get('/reports')
def reports(authorization:str|None=Header(default=None)):
    u,_=current_user(authorization);c=db();rows=c.execute('SELECT * FROM reports WHERE submitted_by=? ORDER BY time DESC',(u['id'],)).fetchall() if u['role']=='Field Worker' else c.execute('SELECT * FROM reports ORDER BY CASE status WHEN \'PENDING\' THEN 0 WHEN \'ESCALATED\' THEN 1 WHEN \'APPROVED\' THEN 2 WHEN \'COMPLETED\' THEN 3 ELSE 4 END,time DESC').fetchall();c.close();return [dict(x) for x in rows]
@app.delete('/reports/{report_id}')
def delete_report(report_id:str,authorization:str|None=Header(default=None)):
    u,_=current_user(authorization)
    c=db(); r=c.execute('SELECT * FROM reports WHERE id=?',(report_id,)).fetchone()
    if not r: c.close(); raise HTTPException(404,'Report not found.')
    if u['role']!='Field Worker' or r['submitted_by']!=u['id']: c.close(); raise HTTPException(403,'Only the submitting field worker can delete this report.')
    if r['status']!='PENDING': c.close(); raise HTTPException(409,'Approved, rejected, escalated and completed reports are locked.')
    c.execute('DELETE FROM reports WHERE id=?',(report_id,)); c.commit(); c.close(); audit(u['username'],u['role'],'REPORT_DELETED',report_id); return {'ok':True}
@app.put('/reports/{report_id}/review')
def review_report(report_id:str,data:ReviewIn,authorization:str|None=Header(default=None)):
    u,_=current_user(authorization)
    if u['role']!='Coordinator':raise HTTPException(403,'Only coordinators can approve or reject reports.')
    if data.decision not in ('approve','reject'):raise HTTPException(400,'Decision must be approve or reject.')
    c=db();r=c.execute('SELECT * FROM reports WHERE id=?',(report_id,)).fetchone()
    if not r: c.close();raise HTTPException(404,'Report not found.')
    if r['status'] not in ('PENDING','ESCALATED'):c.close();raise HTTPException(409,'This report is already reviewed and cannot be edited or deleted.')
    if r['status']=='ESCALATED' and r['assigned_coordinator_id'] not in (None,u['id']):
        c.close(); raise HTTPException(403,'This report is assigned to another coordinator.')
    if data.decision == 'reject':
        reason = data.rejection_reason.strip()
        if not reason:
            c.close()
            raise HTTPException(400, 'A rejection reason is required.')

        c.execute(
            """UPDATE reports
               SET status='REJECTED',
                   assigned_coordinator_id=?,
                   reveiwed_by=?,
                   reviewed_at=?,
                   rejection_reason=?
               WHERE id=?""",
            (u['id'], u['id'], now_iso(), reason, report_id)
        )

        notify(
            c,
            user_id=r['submitted_by'],
            title='Report rejected',
            body=f'{r["area"]}: {reason}'
        )
        c.commit()
        c.close()
        audit(u['username'], u['role'], 'REPORT_REJECTED', report_id)
        return report_dict(report_id)
    # Approval is independent of current resource availability.
    # The coordinator can approve the report first and allocate
    # resources after reviewing the resource status.
    ok, plan = allocation_plan(c, r)
    resource_status = "SUFFICIENT" if ok else "INSUFFICIENT"

    c.execute(
        "UPDATE reports SET status='APPROVED', assigned_coordinator_id=?, reviewed_by=?, reviewed_at=?, allocation_json=? WHERE id=?",
        (u['id'],u['id'],now_iso(),json.dumps(plan),report_id)
    )

    notify(
        c,
        user_id=r['submitted_by'],
        title='Report approved',
        body=f'[{r["area"]}] was approved by the coordinator. Resource status: {resource_status}.'
    )

    c.commit()
    c.close()

    audit(
        u['username'],
        u['role'],
        'REPORT_APPROVED',
        report_id
    )

    return {
        **report_dict(report_id),
        'allocation': plan,
        'resource_status': resource_status
    }

@app.post('/reports/{report_id}/complete')
def complete_report(report_id:str,data:CompleteIn,authorization:str|None=Header(default=None)):
    u,_=current_user(authorization)
    if u['role']!='Coordinator':raise HTTPException(403,'Only coordinators can complete allocations.')
    c=db()

    # Atomic allocation transaction: prevents concurrent coordinators
    # from consuming the same resource stock.
    c.execute('BEGIN IMMEDIATE')

    r=c.execute('SELECT * FROM reports WHERE id=?',(report_id,)).fetchone()
    if not r: c.close();raise HTTPException(404,'Report not found.')
    if r['status']!='APPROVED':c.close();raise HTTPException(409,'Only an approved report can be marked completed.')
    plan=json.loads(r['allocation_json'] or '{}'); need=need_units(r); totals=resource_totals(c)
    if any(need[k]>totals[k] for k in need):c.close();raise HTTPException(409,'Resources are still insufficient. Add resources before distribution.')
    # Consume available stock FIFO, split across matching resource records.
    for kind,amount in need.items():
        remain=amount
        if remain<=0:continue
        rows=c.execute('SELECT id,category,quantity FROM resources WHERE quantity>0 ORDER BY id').fetchall()
        for x in rows:
            cat=x['category'].lower();match=('food' in cat if kind=='Food' else 'water' in cat if kind=='Water' else 'medical' in cat)
            if not match:continue
            take=min(remain,x['quantity']);c.execute('UPDATE resources SET quantity=? WHERE id=?',(x['quantity']-take,x['id']));remain-=take
            if remain<=0:break
    c.execute("UPDATE reports SET status='COMPLETED',completed_at=?,completion_note=? WHERE id=?",(now_iso(),data.note or 'Resources distributed by coordinator.',report_id));notify(c,user_id=r['submitted_by'],title='Report completed',body=f'Resources for {r["area"]} have been distributed and the problem is completed.');c.commit();c.close();audit(u['username'],u['role'],'REPORT_COMPLETED',report_id);return report_dict(report_id)

@app.get('/resources')
def list_resources(authorization:str|None=Header(default=None)):
    if authorization and authorization.startswith('Admin '):require_admin(authorization)
    else:current_user(authorization)
    c=db();rows=c.execute('SELECT * FROM resources ORDER BY created_at DESC').fetchall();c.close();return [dict(x) for x in rows]
@app.post('/resources')
def add_resource(data:ResourceIn,authorization:str|None=Header(default=None)):
    u,_=require_admin(authorization) if authorization and authorization.startswith('Admin ') else current_user(authorization)
    if u['role'] not in ('Coordinator','Admin'):raise HTTPException(403,'Only coordinators or administrators can manage resources.')
    c=db();c.execute('INSERT INTO resources(category,item_name,quantity,unit,location,created_by,created_at) VALUES(?,?,?,?,?,?,?)',(data.category,data.item_name,data.quantity,data.unit,data.location,u['id'],now_iso()));c.commit();c.close();audit(u['username'],u['role'],'RESOURCE_ADDED',data.item_name);return {'ok':True}
@app.put('/resources/{rid}')
def update_resource(rid:int,data:ResourceUpdate,authorization:str|None=Header(default=None)):
    u,_=require_admin(authorization) if authorization and authorization.startswith('Admin ') else current_user(authorization)
    if u['role'] not in ('Coordinator','Admin'):raise HTTPException(403,'Only coordinators or administrators can edit resources.')
    c=db();r=c.execute('SELECT * FROM resources WHERE id=?',(rid,)).fetchone()
    if not r:c.close();raise HTTPException(404,'Resource not found.')
    c.execute('UPDATE resources SET category=?,item_name=?,quantity=?,unit=?,location=? WHERE id=?',(data.category,data.item_name,data.quantity,data.unit,data.location,rid));c.commit();c.close();audit(u['username'],u['role'],'RESOURCE_UPDATED',str(rid));return {'ok':True}
@app.delete('/resources/{rid}')
def delete_resource(rid:int,authorization:str|None=Header(default=None)):
    u,_=require_admin(authorization) if authorization and authorization.startswith('Admin ') else current_user(authorization)
    if u['role'] not in ('Coordinator','Admin'):raise HTTPException(403,'Only coordinators or administrators can delete resources.')
    c=db();r=c.execute('SELECT item_name FROM resources WHERE id=?',(rid,)).fetchone()
    if not r:c.close();raise HTTPException(404,'Resource not found.')
    c.execute('DELETE FROM resources WHERE id=?',(rid,));c.commit();c.close();audit(u['username'],u['role'],'RESOURCE_DELETED',r['item_name']);return {'ok':True}

@app.get('/notifications')
def notifications(authorization:str|None=Header(default=None)):
    u,_=current_user(authorization);c=db();rows=c.execute('SELECT * FROM notifications WHERE user_id=? OR role=? ORDER BY created_at DESC LIMIT 100',(u['id'],u['role'])).fetchall();c.close();return [dict(x) for x in rows]
@app.post('/notifications/{nid}/read')
def notification_read(nid:int,authorization:str|None=Header(default=None)):
    u,_=current_user(authorization);c=db();c.execute('UPDATE notifications SET read=1 WHERE id=? AND (user_id=? OR role=?)',(nid,u['id'],u['role']));c.commit();c.close();return {'ok':True}
@app.get('/messages')
def messages(authorization:str|None=Header(default=None)):
    if authorization and authorization.startswith('Admin '):
        require_admin(authorization)
        c=db()
        rows=c.execute("""
            SELECT m.*,
              CASE WHEN m.sender_id=0 THEN ? ELSE COALESCE(s.username,'Former user') END AS sender_username,
              CASE WHEN m.recipient_id=0 THEN ?
                   WHEN m.recipient_id IS NULL THEN COALESCE(m.recipient_role,'All users')
                   ELSE COALESCE(r.username,'Former user') END AS recipient_username
            FROM messages m
            LEFT JOIN users s ON s.id=m.sender_id
            LEFT JOIN users r ON r.id=m.recipient_id
            ORDER BY m.created_at ASC, m.id ASC
        """,(ADMIN_USERNAME,ADMIN_USERNAME)).fetchall()
        c.close()
        return [dict(x) for x in rows]
    u,_=current_user(authorization)
    c=db()
    rows=c.execute("""
        SELECT m.*,
          CASE WHEN m.sender_id=0 THEN ? ELSE COALESCE(s.username,'Former user') END AS sender_username,
          CASE WHEN m.recipient_id=0 THEN ?
               WHEN m.recipient_id IS NULL THEN COALESCE(m.recipient_role,'All users')
               ELSE COALESCE(r.username,'Former user') END AS recipient_username
        FROM messages m
        LEFT JOIN users s ON s.id=m.sender_id
        LEFT JOIN users r ON r.id=m.recipient_id
        WHERE m.recipient_id=? OR m.sender_id=?
              OR (m.recipient_id IS NULL AND m.recipient_role=?)
        ORDER BY m.created_at ASC, m.id ASC
    """,(ADMIN_USERNAME,ADMIN_USERNAME,u['id'],u['id'],u['role'])).fetchall()
    c.close()
    return [dict(x) for x in rows]

@app.post('/messages')
def send_message(data:MessageIn,authorization:str|None=Header(default=None)):
    if not data.body.strip():
        raise HTTPException(400,'Message cannot be empty.')
    is_admin=bool(authorization and authorization.startswith('Admin '))
    u,_=require_admin(authorization) if is_admin else current_user(authorization)
    c=db()
    if is_admin:
        if not data.recipient_id or data.recipient_id <= 0:
            c.close(); raise HTTPException(400,'Select a specific active recipient.')
        target=c.execute('SELECT id,username,role FROM users WHERE id=? AND active=1',(data.recipient_id,)).fetchone()
        if not target:
            c.close(); raise HTTPException(404,'Recipient not found or inactive.')
        sender_id=0; sender_role='Admin'; recipient_id=target['id']; recipient_role=target['role']
        notify(c,user_id=recipient_id,title='New message from Admin',body=data.body.strip())
    else:
        # User replies are always sent to Admin; users cannot message other users directly.
        sender_id=u['id']; sender_role=u['role']; recipient_id=0; recipient_role='Admin'
    c.execute('INSERT INTO messages(sender_id,sender_role,recipient_id,recipient_role,body,created_at) VALUES(?,?,?,?,?,?)',
              (sender_id,sender_role,recipient_id,recipient_role,data.body.strip(),now_iso()))
    c.commit(); c.close()
    audit(u['username'],u['role'],'MESSAGE_SENT',data.body.strip()[:100])
    return {'ok':True}

@app.get('/admin/users')
def admin_users(authorization:str|None=Header(default=None)):
    require_admin(authorization);c=db();rows=[dict(x) for x in c.execute('SELECT id,name,username,email,phone,role,active,created_at,last_login,last_logout FROM users ORDER BY created_at DESC').fetchall()];c.close();rows.append({'id':-1,'name':ADMIN_USERNAME,'username':ADMIN_USERNAME,'email':'','phone':'Hidden','role':'Admin','active':1,'created_at':'','last_login':None,'last_logout':None,'read_only':True});return rows
class UserUpdate(BaseModel): role:str;active:bool
@app.put('/admin/users/{uid}')
def admin_update_user(uid:int,data:UserUpdate,authorization:str|None=Header(default=None)):
    a,_=require_admin(authorization)
    if data.role not in ('Field Worker','Coordinator'):raise HTTPException(400,'Invalid role.')
    c=db();r=c.execute('SELECT username FROM users WHERE id=?',(uid,)).fetchone()
    if not r:c.close();raise HTTPException(404,'User not found.')
    c.execute('UPDATE users SET role=?,active=? WHERE id=?',(data.role,int(data.active),uid));c.commit();c.close();audit(a['username'],'Admin','USER_UPDATED',r['username']);return {'ok':True}
@app.delete('/admin/users/{uid}')
def admin_remove_user(uid:int,authorization:str|None=Header(default=None)):
    a,_=require_admin(authorization);c=db();r=c.execute('SELECT username FROM users WHERE id=?',(uid,)).fetchone()
    if not r:c.close();raise HTTPException(404,'User not found.')
    # Hard-delete the user and their operational records; admin remains outside this table.
    for table,col in [('reports','submitted_by'),('messages','sender_id'),('messages','recipient_id'),('notifications','user_id'),('resources','created_by')]:c.execute(f'DELETE FROM {table} WHERE {col}=?',(uid,))
    c.execute('UPDATE reports SET assigned_coordinator_id=NULL,reveiwed_by=NULL WHERE assigned_coordinator_id=?',(uid,))
    c.execute('DELETE FROM sessions WHERE user_id=?',(uid,));c.execute('DELETE FROM users WHERE id=?',(uid,));c.commit();c.close();audit(a['username'],'Admin','USER_REMOVED',r['username']);return {'ok':True}
@app.get('/admin/audit-logs')
def admin_audit(authorization:str|None=Header(default=None)):
    require_admin(authorization);c=db();rows=c.execute('SELECT actor_username,actor_role,action,created_at FROM audit_logs ORDER BY created_at DESC LIMIT 250').fetchall();c.close();return [dict(r) for r in rows]
@app.get('/admin/summary')
def admin_summary(authorization:str|None=Header(default=None)):
    require_admin(authorization);c=db();total=c.execute("SELECT count(*) c FROM users WHERE active=1").fetchone()['c'];fw=c.execute("SELECT count(*) c FROM users WHERE role='Field Worker' AND active=1").fetchone()['c'];co=c.execute("SELECT count(*) c FROM users WHERE role='Coordinator' AND active=1").fetchone()['c'];pending=c.execute("SELECT count(*) c FROM reports WHERE status IN ('PENDING','ESCALATED')").fetchone()['c'];completed=c.execute("SELECT count(*) c FROM reports WHERE status='COMPLETED'").fetchone()['c'];c.close();return {'total_users':total,'field_workers':fw,'coordinators':co,'reports_pending':pending,'reports_completed':completed,'status':'OK'}
@app.get('/admin/coordinator-data')
def admin_coordinator_data(authorization:str|None=Header(default=None)):
    require_admin(authorization);c=db();reports=[dict(x) for x in c.execute('SELECT * FROM reports ORDER BY time DESC').fetchall()];resources=[dict(x) for x in c.execute('SELECT * FROM resources ORDER BY created_at DESC').fetchall()];c.close();return {'reports':reports,'resources':resources}
