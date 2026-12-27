"""Levelled club pilot development server. Fictional data only."""
import argparse, base64, datetime as dt, hashlib, hmac, json, os, re, secrets, sqlite3, struct, time
from pathlib import Path
from contextlib import contextmanager
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field, ConfigDict
import uvicorn

ROOT=Path(__file__).resolve().parent
DB=Path(os.environ.get("LEVELLED_DB",str(Path.home()/".levelled-dev"/"pilot.sqlite3")))
CODESPACE=os.environ.get("CODESPACES")=="true"
LOCAL_ORIGIN="http://127.0.0.1:8000"
CODESPACE_ORIGIN=("https://"+os.environ.get("CODESPACE_NAME","")+"-8000."+os.environ.get("GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN","")) if CODESPACE else None
ORIGIN=os.environ.get("LEVELLED_ORIGIN",CODESPACE_ORIGIN or LOCAL_ORIGIN)
COOKIE="levelled_session"
ROLES={"player","guardian","coach","club","medical"}
PRO_FIELDS={
 "massage": {"participation","restrictions"},
 "physio": {"participation","restrictions","symptoms","function","rehab"},
 "doctor": {"restrictions","symptoms","medical_summary","tests","referral"},
 "msk": {"restrictions","symptoms","function","tests","referral","rehab"}
}
SPORTS={"GAA","Soccer","Basketball"}
BANDS={"7-10":"buddy","11-13":"quick","14-17":"athlete","18+":"athlete"}
# No player name, email or birth date is collected. users.name/login for players
# are generated from the public-to-authorized-roles number; the coach's mapping stays offline.

SCHEMA="""
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN('player','guardian','coach','club','medical')), password TEXT, active INTEGER DEFAULT 0, disabled INTEGER NOT NULL DEFAULT 0, professional TEXT, totp TEXT, last_otp INTEGER DEFAULT -1);
CREATE TABLE IF NOT EXISTS invites(token TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL, csrf TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY,user_id TEXT UNIQUE NOT NULL REFERENCES users(id),number TEXT UNIQUE NOT NULL, age_band TEXT NOT NULL CHECK(age_band IN('7-10','11-13','14-17','18+')));
CREATE TABLE IF NOT EXISTS guardians(user_id TEXT REFERENCES users(id), player_id TEXT REFERENCES players(id), PRIMARY KEY(user_id,player_id));
CREATE TABLE IF NOT EXISTS clubs(id TEXT PRIMARY KEY,name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS club_staff(user_id TEXT REFERENCES users(id),club_id TEXT REFERENCES clubs(id),PRIMARY KEY(user_id,club_id));
CREATE TABLE IF NOT EXISTS teams(id TEXT PRIMARY KEY,club_id TEXT REFERENCES clubs(id),name TEXT NOT NULL,sport TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS coach_teams(user_id TEXT REFERENCES users(id),team_id TEXT REFERENCES teams(id),PRIMARY KEY(user_id,team_id));
CREATE TABLE IF NOT EXISTS roster(player_id TEXT REFERENCES players(id),team_id TEXT REFERENCES teams(id),PRIMARY KEY(player_id,team_id));
CREATE TABLE IF NOT EXISTS fixtures(id TEXT PRIMARY KEY,team_id TEXT REFERENCES teams(id),title TEXT NOT NULL,starts TEXT NOT NULL,duration INTEGER NOT NULL,result TEXT);
CREATE TABLE IF NOT EXISTS minutes(fixture_id TEXT REFERENCES fixtures(id),player_id TEXT REFERENCES players(id),minutes INTEGER NOT NULL,PRIMARY KEY(fixture_id,player_id));
CREATE TABLE IF NOT EXISTS checks(id TEXT PRIMARY KEY,player_id TEXT REFERENCES players(id),at TEXT NOT NULL,track TEXT NOT NULL,answers TEXT NOT NULL,coach_share INTEGER NOT NULL,guardian_pain INTEGER NOT NULL,medical_share INTEGER NOT NULL,status TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS clinical(id TEXT PRIMARY KEY,player_id TEXT REFERENCES players(id),category TEXT NOT NULL,at TEXT NOT NULL,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS grants(id TEXT PRIMARY KEY,player_id TEXT REFERENCES players(id),grantee TEXT REFERENCES users(id),grantor TEXT REFERENCES users(id),fields TEXT NOT NULL,expires INTEGER NOT NULL,created INTEGER NOT NULL,revoked INTEGER);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT,at TEXT NOT NULL,actor TEXT,event TEXT NOT NULL,subject TEXT,detail TEXT);
CREATE TABLE IF NOT EXISTS attempts(key TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS guardian_links(token TEXT PRIMARY KEY,guardian_id TEXT REFERENCES users(id), player_id TEXT REFERENCES players(id),expires INTEGER NOT NULL,issuer TEXT REFERENCES users(id));
CREATE TABLE IF NOT EXISTS enrollments(token TEXT PRIMARY KEY,player_id TEXT REFERENCES players(id),expires INTEGER NOT NULL,issuer TEXT REFERENCES users(id));
CREATE TABLE IF NOT EXISTS play_sessions(id TEXT PRIMARY KEY,team_id TEXT REFERENCES teams(id),kind TEXT NOT NULL,venue TEXT NOT NULL,starts TEXT NOT NULL,duration INTEGER NOT NULL,capacity INTEGER NOT NULL,cancelled INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS play_bookings(session_id TEXT REFERENCES play_sessions(id),player_id TEXT REFERENCES players(id),created TEXT NOT NULL,PRIMARY KEY(session_id,player_id));
"""
def now(): return int(time.time())
def stamp(): return dt.datetime.now(dt.timezone.utc).isoformat()
def uid(): return secrets.token_hex(16)
def digest(s): return hashlib.sha256(s.encode()).hexdigest()
def fail(status,detail): raise HTTPException(status,detail)
@contextmanager
def db():
    DB.parent.mkdir(parents=True,exist_ok=True)
    conn=sqlite3.connect(DB,timeout=10)
    conn.row_factory=sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback(); raise
    finally: conn.close()
def init():
    with db() as c:
        columns={r["name"] for r in c.execute("PRAGMA table_info(players)")}
        if columns and "number" not in columns:
            raise RuntimeError("Legacy database detected. Do not migrate identifying records into the pilot. Use a new empty LEVELLED_DB file.")
        c.executescript(SCHEMA)
    if os.name!="nt": os.chmod(DB,0o600)
def one(c,sql,args=()): return c.execute(sql,args).fetchone()
def rows(c,sql,args=()): return [dict(r) for r in c.execute(sql,args)]
def log(c,actor,event,subject=None,detail=None):
    c.execute("INSERT INTO audit(at,actor,event,subject,detail) VALUES(?,?,?,?,?)",(stamp(),actor,event,subject,detail))
def password_hash(password):
    salt=secrets.token_bytes(16)
    return salt.hex()+":"+hashlib.scrypt(password.encode(),salt=salt,n=2**14,r=8,p=1).hex()
def password_ok(password,encoded):
    try:
        salt,h=encoded.split(":")
        return hmac.compare_digest(bytes.fromhex(h),hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=2**14,r=8,p=1))
    except (ValueError,AttributeError): return False
def token_at(secret,counter):
    msg=struct.pack(">Q",counter)
    mac=hmac.new(base64.b32decode(secret),msg,hashlib.sha1).digest()
    n=mac[-1]&15
    return str((struct.unpack(">I",mac[n:n+4])[0]&0x7fffffff)%1000000).zfill(6)
def otp_ok(c,u,code):
    if not u["totp"] or not re.fullmatch(r"\d{6}",code or ""): return False
    for counter in range(now()//30-1,now()//30+2):
        if counter>u["last_otp"] and hmac.compare_digest(token_at(u["totp"],counter),code):
            c.execute("UPDATE users SET last_otp=? WHERE id=?",(counter,u["id"])); return True
    return False
def is_desktop(req):
    # OS / browser hints are spoofable; conservative policy, not hardware attestation.
    ua=req.headers.get("user-agent","").lower()
    mobile=req.headers.get("sec-ch-ua-mobile","").strip()
    if req.headers.get("x-levelled-device")!="desktop": return False
    if mobile=="?1" or any(x in ua for x in ("mobile","android","iphone","ipad","ipod","tablet","silk","kindle")): return False
    return any(x in ua for x in ("windows nt","macintosh","x11","cros")) and any(x in ua for x in ("chrome/","firefox/","safari/","edg/"))
def adult(p): return p["age_band"]=="18+"
def player_label(p): return "Player #"+p["number"]
def code(c,prefix):
    for _ in range(50):
        value=prefix+str(secrets.randbelow(90000000)+10000000)
        if not one(c,"SELECT 1 FROM users WHERE email=?",(value.lower(),)): return value
    raise RuntimeError("Unable to allocate account code")
def handle(login):
    value=login.strip().lower()
    return "p"+value if re.fullmatch(r"[0-9]{8}",value) else value
def issue_invite(c,user_id,actor=None):
    token=secrets.token_urlsafe(32)
    c.execute("DELETE FROM invites WHERE user_id=?",(user_id,))
    c.execute("INSERT INTO invites VALUES(?,?,?)",(digest(token),user_id,now()+86400*2))
    log(c,actor,"invite_issued",user_id)
    return token
def player(c,pid):
    p=one(c,"SELECT p.*,u.name FROM players p JOIN users u ON u.id=p.user_id WHERE p.id=?",(pid,))
    if not p: fail(404,"Player not found")
    return p
def guardian_link(c,u,p): return not adult(p) and bool(one(c,"SELECT 1 FROM guardians WHERE user_id=? AND player_id=?",(u["id"],p["id"])))
def self_player(u,p): return u["role"]=="player" and u["id"]==p["user_id"]
def family(c,u,p): return self_player(u,p) or (u["role"]=="guardian" and guardian_link(c,u,p))
def consent_owner(c,u,p): return (adult(p) and self_player(u,p)) or (not adult(p) and u["role"]=="guardian" and guardian_link(c,u,p))
def grant_valid(c,g,p):
    if g["revoked"] is not None or g["expires"]<=now(): return False
    grantor=one(c,"SELECT * FROM users WHERE id=? AND active=1",(g["grantor"],))
    return bool(grantor and consent_owner(c,grantor,p))
def coach_team(c,u,tid): return u["role"]=="coach" and bool(one(c,"SELECT 1 FROM coach_teams WHERE user_id=? AND team_id=?",(u["id"],tid)))
def club_team(c,u,tid): return u["role"]=="club" and bool(one(c,"SELECT 1 FROM club_staff s JOIN teams t ON t.club_id=s.club_id WHERE s.user_id=? AND t.id=?",(u["id"],tid)))
def auth(c,req,write=False):
    raw=req.cookies.get(COOKIE,"")
    s=one(c,"SELECT u.*,s.csrf,s.expires FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>? AND u.active=1",(digest(raw),now()))
    if not s: fail(401,"Sign in to continue")
    if s["role"]=="medical" and not is_desktop(req): fail(403,"Medical access requires a desktop browser")
    if write and not hmac.compare_digest(req.headers.get("x-csrf-token",""),s["csrf"]): fail(403,"Invalid session request")
    return s
def session(c,u):
    token=secrets.token_urlsafe(32); csrf=secrets.token_urlsafe(24)
    ttl=1800 if u["role"]=="medical" else 3600*8
    c.execute("DELETE FROM sessions WHERE expires<=?",(now(),))
    c.execute("INSERT INTO sessions VALUES(?,?,?,?)",(digest(token),u["id"],now()+ttl,csrf))
    return token,csrf,ttl
def attempt(c,key,limit=6):
    r=one(c,"SELECT * FROM attempts WHERE key=?",(key,))
    if r and r["until"]>now() and r["count"]>=limit: return False
    if not r or r["until"]<=now(): c.execute("INSERT OR REPLACE INTO attempts VALUES(?,?,?)",(key,1,now()+900))
    else: c.execute("UPDATE attempts SET count=count+1 WHERE key=?",(key,))
    return True
class Credentials(BaseModel):
    email:str=Field(max_length=254)
    password:str=Field(max_length=256)
    otp:str=Field(default="",max_length=16)
class Activation(BaseModel):
    token:str=Field(min_length=20,max_length=128)
    password:str=Field(min_length=12,max_length=256)
    otp:str=Field(default="",max_length=16)
class GrantInput(BaseModel):
    player_id:str; professional_email:str=Field(max_length=254)
    fields:list[str]=Field(min_length=1,max_length=8)
    days:int=Field(ge=1,le=90)
class FixtureInput(BaseModel):
    team_id:str; title:str=Field(min_length=1,max_length=120); starts:str=Field(max_length=40); duration:int=Field(ge=1,le=240)
class MinutesInput(BaseModel):
    fixture_id:str; player_id:str; minutes:int=Field(ge=0,le=240)
class CheckInput(BaseModel):
    track:str; answers:dict
class PilotModel(BaseModel):
    model_config=ConfigDict(extra="forbid")
class TeamSetup(PilotModel):
    club_id:str
    name:str=Field(min_length=1,max_length=80)
    sport:str
class TeamCoachSetup(PilotModel):
    team_id:str
class AssignCoach(PilotModel):
    team_id:str
    coach_id:str
class PlayerSetup(PilotModel):
    team_id:str
    age_band:str
class GuardianSetup(PilotModel):
    team_id:str
    player_id:str
    relationship_confirmed:bool
class GuardianLinkSetup(GuardianSetup):
    guardian_code:str=Field(max_length=32)
class EnrollmentCode(PilotModel):
    player_id:str
class RedeemEnrollment(PilotModel):
    team_id:str
    token:str=Field(min_length=20,max_length=128)
class RemoveRoster(PilotModel):
    team_id:str
    player_id:str
class ReissueSetup(PilotModel):
    team_id:str
    account_id:str
class PlaySession(PilotModel):
    team_id:str
    kind:str
    venue:str=Field(min_length=1,max_length=100)
    starts:str=Field(max_length=40)
    duration:int=Field(ge=15,le=240)
    capacity:int=Field(ge=2,le=100)
class PlayBooking(PilotModel):
    session_id:str
    player_id:str
class ResultInput(PilotModel):
    fixture_id:str
    home_score:int=Field(ge=0,le=999)
    away_score:int=Field(ge=0,le=999)
app=FastAPI(title="Levelled local development",docs_url=None,redoc_url=None,openapi_url=None)
@app.middleware("http")
async def safety(req:Request,call_next):
    if req.method not in ("GET","HEAD","OPTIONS"):
        if req.headers.get("origin")!=ORIGIN: return JSONResponse({"detail":"Same-origin request required"},status_code=403)
        if not req.headers.get("content-type","").startswith("application/json"): return JSONResponse({"detail":"JSON required"},status_code=415)
        try: content_length=int(req.headers.get("content-length","0") or "0")
        except ValueError: return JSONResponse({"detail":"Invalid content length"},status_code=400)
        if content_length>65536: return JSONResponse({"detail":"Request too large"},status_code=413)
    res=await call_next(req)
    res.headers["Cache-Control"]="no-store"
    res.headers["X-Content-Type-Options"]="nosniff"
    res.headers["X-Frame-Options"]="DENY"
    res.headers["Referrer-Policy"]="no-referrer"
    res.headers["Content-Security-Policy"]="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    return res
@app.get("/")
def home(): return FileResponse(ROOT/"platform.html")
@app.get("/assets/{filename}")
def assets(filename:str):
    if filename not in {"platform.js","platform-welfare.js","styles.css","platform.css","levelled-logo.jpg","platform.webmanifest"}: fail(404,"Not found")
    return FileResponse(ROOT/filename)
@app.post("/api/activate")
def activate(data:Activation,req:Request):
    with db() as c:
        inv=one(c,"SELECT i.*,u.role,u.active,u.disabled,u.totp,u.last_otp,u.id,u.email FROM invites i JOIN users u ON u.id=i.user_id WHERE token=? AND expires>?",(digest(data.token),now()))
        if not inv or inv["active"] or inv["disabled"]: fail(400,"Invalid or expired invitation")
        if not attempt(c,"activate:"+digest(data.token)): c.commit(); fail(429,"Too many attempts; try later")
        if inv["role"]=="medical" and (not is_desktop(req) or not otp_ok(c,inv,data.otp)): c.commit(); fail(403,"Use an approved desktop browser and valid MFA code")
        c.execute("UPDATE users SET active=1,password=? WHERE id=?",(password_hash(data.password),inv["user_id"]))
        c.execute("DELETE FROM invites WHERE user_id=?",(inv["user_id"],))
        log(c,inv["user_id"],"activated")
    return {"ok":True,"login":inv["email"]}
@app.post("/api/login")
def login(data:Credentials,req:Request):
    email=handle(data.email)
    with db() as c:
        ok=attempt(c,"email:"+digest(email)) and attempt(c,"ip:"+str(req.client.host),30)
        if not ok:
            c.commit(); fail(429,"Too many attempts; try later")
        u=one(c,"SELECT * FROM users WHERE email=? AND active=1",(email,))
        valid=password_ok(data.password,u["password"] if u else "00"*16+":"+"00"*64)
        if not u or not valid or (u["role"]=="medical" and (not is_desktop(req) or not otp_ok(c,u,data.otp))):
            log(c,u["id"] if u else None,"login_denied"); c.commit()
            fail(401,"Sign-in failed. Check credentials, device and MFA.")
        c.execute("DELETE FROM attempts WHERE key=?",("email:"+digest(email),))
        raw,csrf,ttl=session(c,u); log(c,u["id"],"login")
    res=JSONResponse({"ok":True,"csrf":csrf})
    res.set_cookie(COOKIE,raw,httponly=True,secure=ORIGIN.startswith("https://"),samesite="strict",max_age=ttl,path="/")
    return res
@app.post("/api/logout")
def logout(req:Request):
    with db() as c:
        u=auth(c,req,True); c.execute("DELETE FROM sessions WHERE token=?",(digest(req.cookies[COOKIE]),)); log(c,u["id"],"logout")
    res=JSONResponse({"ok":True}); res.delete_cookie(COOKIE,path="/"); return res
def fixtures_for_player(c,pid):
    return rows(c,"SELECT f.id,f.title,f.starts,f.duration,f.result,t.sport,t.name team,m.minutes FROM fixtures f JOIN teams t ON t.id=f.team_id LEFT JOIN minutes m ON m.fixture_id=f.id AND m.player_id=? WHERE m.player_id IS NOT NULL OR EXISTS (SELECT 1 FROM roster r WHERE r.player_id=? AND r.team_id=t.id) ORDER BY f.starts",(pid,pid))
def welfare_for(c,p,u):
    own=self_player(u,p)
    records=rows(c,"SELECT id,at,track,answers,guardian_pain FROM checks WHERE player_id=? ORDER BY at DESC",(p["id"],))
    out=[]
    for r in records:
        a=json.loads(r["answers"])
        if not own:
            # Respect the older-player pain sharing choice. Private support is not routed through this build.
            if not r["guardian_pain"]: a.pop("zones",None); a.pop("noPain",None)
            a.pop("support",None)
            if a.get("route")=="private": a.pop("notes",None);a.pop("noteTags",None)
        out.append({"id":r["id"],"at":r["at"],"track":r["track"],"answers":a})
    return out
def medical_data(c,u,p):
    valid=[g for g in rows(c,"SELECT * FROM grants WHERE player_id=? AND grantee=?",(p["id"],u["id"])) if grant_valid(c,g,p)]
    if not valid: fail(403,"No active consent")
    allowed=set().union(*(set(json.loads(g["fields"])) for g in valid)) & PRO_FIELDS[u["professional"]]
    result={}
    if "participation" in allowed:
        result["participation"]=[{k:v for k,v in f.items() if k in {"starts","sport","duration","minutes"}} for f in fixtures_for_player(c,p["id"])]
    if "symptoms" in allowed:
        result["symptoms"]=[{"at":r["at"],"body_map":json.loads(r["answers"]).get("zones",{})} for r in rows(c,"SELECT at,answers FROM checks WHERE player_id=? AND medical_share=1 ORDER BY at DESC",(p["id"],))]
    for field in allowed:
        entries=rows(c,"SELECT at,value FROM clinical WHERE player_id=? AND category=? ORDER BY at DESC",(p["id"],field))
        if field in result: result[field+"_clinical_records"]=entries
        else: result[field]=entries
    log(c,u["id"],"medical_read",p["id"],",".join(sorted(allowed)))
    return result
@app.get("/api/workspace")
def workspace(req:Request):
    with db() as c:
        u=auth(c,req); role=u["role"]
        out={"account":{"name":u["name"],"role":role,"professional":u["professional"]},"csrf":u["csrf"],"players":[],"teams":[]}
        if role=="player":
            ids=rows(c,"SELECT id FROM players WHERE user_id=?",(u["id"],))
        elif role=="guardian":
            ids=rows(c,"SELECT player_id id FROM guardians WHERE user_id=?",(u["id"],))
        elif role=="medical":
            ids=rows(c,"SELECT DISTINCT player_id id FROM grants WHERE grantee=? AND revoked IS NULL AND expires>?",(u["id"],now()))
        else: ids=[]
        for i in ids:
            p=player(c,i["id"])
            if role in {"guardian","player"} and not family(c,u,p): continue
            if role=="medical":
                if not any(grant_valid(c,g,p) for g in rows(c,"SELECT * FROM grants WHERE player_id=? AND grantee=?",(p["id"],u["id"]))): continue
            data={"id":p["id"],"name":player_label(p),"number":p["number"]}
            if role!="medical": data.update({"age_band":p["age_band"],"track":BANDS[p["age_band"]],"can_consent":consent_owner(c,u,p)})
            out["players"].append(data)
        if role=="club":
            out["clubs"]=rows(c,"SELECT c.id,c.name FROM club_staff s JOIN clubs c ON c.id=s.club_id WHERE s.user_id=? ORDER BY c.name",(u["id"],))
        if role in {"coach","club"}:
            join="coach_teams s ON s.team_id=t.id" if role=="coach" else "club_staff s ON s.club_id=t.club_id"
            for t in rows(c,f"SELECT t.*,cl.name club FROM teams t JOIN clubs cl ON cl.id=t.club_id JOIN {join} WHERE s.user_id=?",(u["id"],)):
                t["coaches"]=rows(c,"SELECT u.id,u.name,u.active FROM coach_teams ct JOIN users u ON u.id=ct.user_id WHERE ct.team_id=?",(t["id"],))
                t["fixtures"]=rows(c,"SELECT id,title,starts,duration,result FROM fixtures WHERE team_id=? ORDER BY starts",(t["id"],))
                t["roster_count"]=one(c,"SELECT COUNT(*) n FROM roster WHERE team_id=?",(t["id"],))["n"]
                t["play"]=rows(c,"SELECT s.*, (SELECT COUNT(*) FROM play_bookings b WHERE b.session_id=s.id) booked FROM play_sessions s WHERE team_id=? ORDER BY starts",(t["id"],))
                if role=="coach":
                    t["players"]=rows(c,"SELECT p.id,p.number,p.age_band,u.id account_id,u.active FROM roster r JOIN players p ON p.id=r.player_id JOIN users u ON u.id=p.user_id WHERE team_id=?",(t["id"],))
                    for p in t["players"]:
                        p["name"]=player_label(p)
                        p["guardians"]=rows(c,"SELECT u.id,u.name,u.active FROM guardians g JOIN users u ON u.id=g.user_id WHERE g.player_id=?",(p["id"],))
                        latest=one(c,"SELECT coach_share,status FROM checks WHERE player_id=? ORDER BY at DESC LIMIT 1",(p["id"],))
                        p["participation"]=latest["status"] if latest and latest["coach_share"] else "Not shared"
                        p["minutes"]=rows(c,"SELECT m.fixture_id,m.minutes FROM minutes m JOIN fixtures f ON f.id=m.fixture_id WHERE f.team_id=? AND m.player_id=?",(t["id"],p["id"]))
                    for session_row in t["play"]:
                        session_row["players"]=rows(c,"SELECT p.number FROM play_bookings b JOIN players p ON p.id=b.player_id JOIN roster r ON r.player_id=p.id AND r.team_id=? WHERE b.session_id=? ORDER BY p.number",(t["id"],session_row["id"]))
                else:
                    t["minutes_total"]=one(c,"SELECT COALESCE(SUM(m.minutes),0) n FROM minutes m JOIN fixtures f ON f.id=m.fixture_id WHERE team_id=?",(t["id"],))["n"]
                out["teams"].append(t)
        log(c,u["id"],"workspace_read")
        return out
@app.get("/api/players/{pid}")
def detail(pid:str,req:Request):
    with db() as c:
        u=auth(c,req); p=player(c,pid)
        if u["role"]=="medical":
            return {"id":pid,"name":player_label(p),"number":p["number"],"medical":medical_data(c,u,p)}
        if not family(c,u,p): fail(403,"No access to this player")
        out={"id":pid,"name":player_label(p),"number":p["number"],"age_band":p["age_band"],"track":BANDS[p["age_band"]],"fixtures":fixtures_for_player(c,pid),"checks":welfare_for(c,p,u),"can_consent":consent_owner(c,u,p)}
        out["play"]=rows(c,"SELECT s.*,t.name team,t.sport,(SELECT COUNT(*) FROM play_bookings b WHERE b.session_id=s.id) booked,EXISTS(SELECT 1 FROM play_bookings b WHERE b.session_id=s.id AND b.player_id=?) joined FROM play_sessions s JOIN teams t ON t.id=s.team_id JOIN roster r ON r.team_id=t.id AND r.player_id=? ORDER BY s.starts",(pid,pid))
        if out["can_consent"]:
            out["grants"]=[{"id":g["id"],"professional":g["name"],"type":g["professional"],"fields":json.loads(g["fields"]),"expires":g["expires"],"active":grant_valid(c,g,p)} for g in rows(c,"SELECT g.*,u.name,u.professional FROM grants g JOIN users u ON u.id=g.grantee WHERE player_id=? ORDER BY created DESC",(pid,))]
        log(c,u["id"],"player_read",pid)
        return out
@app.post("/api/players/{pid}/checkins")
def checkin(pid:str,data:CheckInput,req:Request):
    with db() as c:
        u=auth(c,req,True);p=player(c,pid)
        if not self_player(u,p): fail(403,"Only the player may submit their check-in")
        expected=BANDS[p["age_band"]]
        if data.track!=expected: fail(422,"Track does not match assigned age band")
        a=validated_check(data.answers,expected)
        coach=a.get("route")=="coach-too" if expected!="athlete" else a.get("coach") is True
        parent=expected!="athlete" or a.get("parentPhysio") is True
        medical=expected=="quick" and a.get("route") in {"parent-physio","coach-too"} or expected=="athlete" and a.get("parentPhysio") is True
        # No automated health or selection judgments. Coach sees only check-in shared.
        ident=uid();at=stamp()
        c.execute("INSERT INTO checks VALUES(?,?,?,?,?,?,?,?,?)",(ident,pid,at,data.track,json.dumps(a),int(coach),int(parent),int(medical),"Check-in shared"))
        log(c,u["id"],"checkin_created",pid)
        return {"id":ident,"at":at}
@app.post("/api/grants")
def grant(data:GrantInput,req:Request):
    with db() as c:
        u=auth(c,req,True);p=player(c,data.player_id)
        if not consent_owner(c,u,p): fail(403,"Only the verified guardian of a minor or adult player may consent")
        med=one(c,"SELECT * FROM users WHERE role='medical' AND active=1 AND email=?",(handle(data.professional_email),))
        if not med or not set(data.fields)<=PRO_FIELDS.get(med["professional"],set()): fail(422,"Professional unavailable or fields outside their approved role")
        ident=uid()
        c.execute("INSERT INTO grants VALUES(?,?,?,?,?,?,?,NULL)",(ident,p["id"],med["id"],u["id"],json.dumps(sorted(set(data.fields))),now()+data.days*86400,now()))
        log(c,u["id"],"consent_granted",p["id"],ident)
        return {"id":ident}
@app.post("/api/grants/{gid}/revoke")
def revoke(gid:str,req:Request):
    with db() as c:
        u=auth(c,req,True);g=one(c,"SELECT * FROM grants WHERE id=?",(gid,))
        if not g: fail(404,"Grant not found")
        p=player(c,g["player_id"])
        if not consent_owner(c,u,p): fail(403,"No permission to revoke")
        c.execute("UPDATE grants SET revoked=? WHERE id=? AND revoked IS NULL",(now(),gid))
        log(c,u["id"],"consent_revoked",p["id"],gid)
    return {"ok":True}
@app.post("/api/fixtures")
def create_fixture(d:FixtureInput,req:Request):
    with db() as c:
        u=auth(c,req,True)
        if not (coach_team(c,u,d.team_id) or club_team(c,u,d.team_id)): fail(403,"Team access denied")
        try: starts=dt.datetime.fromisoformat(d.starts).isoformat()
        except ValueError: fail(422,"Invalid date")
        ident=uid();c.execute("INSERT INTO fixtures VALUES(?,?,?,?,?,NULL)",(ident,d.team_id,d.title,starts,d.duration))
        log(c,u["id"],"fixture_created",ident)
    return {"id":ident}
@app.post("/api/minutes")
def set_minutes(d:MinutesInput,req:Request):
    with db() as c:
        u=auth(c,req,True);f=one(c,"SELECT * FROM fixtures WHERE id=?",(d.fixture_id,))
        if not f or not coach_team(c,u,f["team_id"]): fail(403,"Team access denied")
        if not one(c,"SELECT 1 FROM roster WHERE player_id=? AND team_id=?",(d.player_id,f["team_id"])): fail(403,"Player not on team")
        if d.minutes>f["duration"]: fail(422,"Minutes exceed fixture duration")
        c.execute("INSERT INTO minutes VALUES(?,?,?) ON CONFLICT(fixture_id,player_id) DO UPDATE SET minutes=excluded.minutes",(d.fixture_id,d.player_id,d.minutes))
        log(c,u["id"],"minutes_recorded",d.player_id,d.fixture_id)
    return {"ok":True}
def validated_check(a,track):
    if not isinstance(a,dict) or len(json.dumps(a))>16000: fail(422,"Invalid check-in")
    keys={"battery","zones","noPain","activity","life","notes","support","energy","sleep","duration","fun","noteOpen","route","minutes","effort","stress","confidence","noteTags","coach","parentPhysio","sessionRows","hours","motivation","rest","mood"}
    if set(a)-keys or a.get("notes","")!="": fail(422,"Only structured fictional check-in answers are allowed; no free text")
    if a.get("support") not in (False,None) or a.get("route")=="private": fail(422,"Private support routing is not operational in the pilot")
    def enum(key,options,required=True):
        v=a.get(key)
        if v is None and not required: return None
        if not isinstance(v,str) or v not in options: fail(422,"Invalid "+key)
        return v
    def scale(key,lo,hi):
        v=a.get(key)
        if type(v) is str and v.isascii() and v.isdigit() and len(v)<=2:v=int(v)
        if type(v) is not int or not lo<=v<=hi: fail(422,"Invalid "+key)
        return v
    def checked(key):
        v=a.get(key,False)
        if type(v) is not bool:fail(422,"Invalid "+key)
        return v
    def choices(key,options,required=False):
        v=a.get(key,[])
        if not isinstance(v,list) or len(v)>len(options) or any(not isinstance(i,str) or i not in options for i in v) or len(set(v))!=len(v) or (required and not v):
            fail(422,"Invalid "+key)
        return v
    out={}
    zones=a.get("zones",{})
    if not isinstance(zones,dict) or set(zones)-{"Head","Shoulders","Arms","Tummy","Back","Hips","Knees","Legs","Feet/Ankles"}: fail(422,"Invalid body map")
    no_pain=checked("noPain")
    if bool(zones)==no_pain: fail(422,"Complete the body map")
    clean={}
    for area,z in zones.items():
        if not isinstance(z,dict): fail(422,"Invalid body map")
        if track=="buddy":
            if set(z)!={"type"} or z["type"] not in ["Just tired/tight","Sharp or hurts"]:fail(422,"Invalid body map")
        elif track=="quick":
            if set(z)!={"type","level","worse"} or z["type"] not in ["Sore / heavy","Sharp / nagging"] or z["level"] not in ["Mild","Medium","Bad"] or z["worse"] not in ["Yes","No"]:fail(422,"Invalid body map")
        else:
            if set(z)!={"type","severity","trend"} or z["type"] not in ["Soreness","Tightness","Sharp/joint"] or z["trend"] not in ["Better","Same","Worse"] or type(z["severity"]) is not int or not 1<=z["severity"]<=10:fail(422,"Invalid body map")
        clean[area]=z
    out.update(zones=clean,noPain=no_pain)
    if track=="buddy":
        out.update(battery=enum("battery",["Full","Half","Low"]),sleep=enum("sleep",["Great","Okay","Not great"]),fun=enum("fun",["Super fun","Good","Meh","Hard / Worried"]),activity=choices("activity",["Club / Team","School PE","Just playing","Rest day"],True),route=enum("route",["parent-only","coach-too"],False) or "parent-only")
        if "Rest day" in out["activity"] and len(out["activity"])!=1:fail(422,"Rest day must be selected alone")
        if "Rest day" not in out["activity"]:out["duration"]=enum("duration",["Short","Medium","Long"])
    elif track=="quick":
        out.update({k:scale(k,1,5) for k in ("energy","sleep","fun","stress","confidence")})
        out.update(activity=choices("activity",["Club training","Match / Comp","School sport / PE","Active play","Rest day"],True),route=enum("route",["parent-only","parent-physio","coach-too"]),noteTags=choices("noteTags",["Busy school week","Tired from travel","Didn't eat enough","Nothing else"]))
        if "Rest day" in out["activity"] and len(out["activity"])!=1:fail(422,"Rest day must be selected alone")
        if "Rest day" not in out["activity"]:out.update(minutes=scale("minutes",1,600),effort=enum("effort",["Easy","Medium","Hard","All-out"]))
    else:
        out.update({k:scale(k,1,10) for k in ("energy","sleep","mood","motivation","confidence")})
        out.update(hours=enum("hours",["<6","6–7","7–8","8–9","9+"]),rest=checked("rest"),coach=checked("coach"),parentPhysio=checked("parentPhysio"),life=choices("life",["Heavy school/exams","Travel","Late night","Low fueling/appetite","Illness symptoms"]),noteTags=choices("noteTags",["School stress","Travel","Recovery","Nothing else"]))
        sessions=a.get("sessionRows",[])
        if not isinstance(sessions,list) or len(sessions)>12 or (not sessions and not out["rest"]) or (sessions and out["rest"]):fail(422,"Confirm sessions or choose rest")
        out["sessionRows"]=[]
        for session in sessions:
            if not isinstance(session,dict) or set(session)-{"sport","title","duration","effort","confirmed"} or session.get("sport") not in ["GAA","Basketball","Soccer","Other"] or session.get("confirmed") is not True or type(session.get("duration")) is not int or not 1<=session["duration"]<=600 or type(session.get("effort")) is not int or not 0<=session["effort"]<=10:fail(422,"Invalid session")
            out["sessionRows"].append({"sport":session["sport"],"duration":session["duration"],"effort":session["effort"],"confirmed":True})
    return out

def provision(c,email,name,role,professional=None,age_band=None,actor=None):
    if role not in ROLES or (role=="medical" and professional not in PRO_FIELDS): raise ValueError("Invalid role/speciality")
    if role=="player":
        if age_band not in BANDS:raise ValueError("Player age band required")
        alias=code(c,"P")
        email=alias.lower()
        number=alias[1:]
        name="Player #"+number
    elif not email:
        alias=code(c,{"guardian":"G","coach":"C","club":"K","medical":"M"}[role])
        email=alias.lower()
        name=name or role.title()+" "+alias
    id=uid();totp=base64.b32encode(secrets.token_bytes(20)).decode() if role=="medical" else None
    c.execute("INSERT INTO users(id,email,name,role,professional,totp) VALUES(?,?,?,?,?,?)",(id,handle(email),name,role,professional,totp))
    pid=uid() if role=="player" else None
    if pid:c.execute("INSERT INTO players VALUES(?,?,?,?)",(pid,id,number,age_band))
    token=issue_invite(c,id,actor)
    return {"user_id":id,"player_id":pid,"login":handle(email),"number":number if pid else None,"invitation":token,"mfa_secret":totp}

@app.post("/api/pilot/teams")
def add_team(d:TeamSetup,req:Request):
    with db() as c:
        u=auth(c,req,True)
        if u["role"]!="club" or not one(c,"SELECT 1 FROM club_staff WHERE user_id=? AND club_id=?",(u["id"],d.club_id)):fail(403,"Club access denied")
        if d.sport not in SPORTS or not d.name.strip():fail(422,"Choose a supported sport and team name")
        tid=uid();c.execute("INSERT INTO teams VALUES(?,?,?,?)",(tid,d.club_id,d.name.strip(),d.sport));log(c,u["id"],"team_created",tid)
        return {"id":tid}

@app.post("/api/pilot/coaches")
def invite_coach(d:TeamCoachSetup,req:Request):
    with db() as c:
        u=auth(c,req,True)
        if not club_team(c,u,d.team_id):fail(403,"Club team access denied")
        result=provision(c,None,None,"coach",actor=u["id"])
        c.execute("INSERT INTO coach_teams VALUES(?,?)",(result["user_id"],d.team_id));log(c,u["id"],"coach_assigned",result["user_id"],d.team_id)
        return result

@app.post("/api/pilot/coach-assignments")
def assign_coach(d:AssignCoach,req:Request):
    with db() as c:
        u=auth(c,req,True)
        if not club_team(c,u,d.team_id):fail(403,"Club team access denied")
        t=one(c,"SELECT club_id FROM teams WHERE id=?",(d.team_id,))
        if not one(c,"SELECT 1 FROM coach_teams a JOIN teams t ON a.team_id=t.id WHERE a.user_id=? AND t.club_id=?",(d.coach_id,t["club_id"])):fail(403,"Coach is not assigned to this club")
        c.execute("INSERT OR IGNORE INTO coach_teams VALUES(?,?)",(d.coach_id,d.team_id));log(c,u["id"],"coach_assigned",d.coach_id,d.team_id)
        return {"ok":True}

def roster_access(c,u,team,pid):
    return coach_team(c,u,team) and bool(one(c,"SELECT 1 FROM roster WHERE team_id=? AND player_id=?",(team,pid)))

@app.post("/api/pilot/players")
def invite_player(d:PlayerSetup,req:Request):
    with db() as c:
        u=auth(c,req,True)
        if not coach_team(c,u,d.team_id):fail(403,"Coach team access denied")
        if d.age_band not in BANDS:fail(422,"Choose an age band")
        result=provision(c,None,None,"player",age_band=d.age_band,actor=u["id"])
        c.execute("INSERT INTO roster VALUES(?,?)",(result["player_id"],d.team_id));log(c,u["id"],"numbered_player_added",result["player_id"],d.team_id)
        return result

@app.post("/api/pilot/guardians")
def invite_guardian(d:GuardianSetup,req:Request):
    with db() as c:
        u=auth(c,req,True)
        if not roster_access(c,u,d.team_id,d.player_id):fail(403,"Coach team access denied")
        p=player(c,d.player_id)
        if adult(p) or not d.relationship_confirmed:fail(422,"Only a minor with an offline-confirmed guardian relationship may be linked")
        result=provision(c,None,None,"guardian",actor=u["id"])
        c.execute("INSERT INTO guardians VALUES(?,?)",(result["user_id"],p["id"]));log(c,u["id"],"guardian_linked",p["id"],result["user_id"])
        return result

@app.post("/api/pilot/guardian-links")
def link_guardian(d:GuardianLinkSetup,req:Request):
    # Existing guardians may link multiple children, but must accept a one-time
    # link code in their own signed-in account. Never silently link by name.
    with db() as c:
        u=auth(c,req,True)
        if not roster_access(c,u,d.team_id,d.player_id):fail(403,"Coach team access denied")
        p=player(c,d.player_id)
        if adult(p) or not d.relationship_confirmed:fail(422,"Only a minor with an offline-confirmed guardian relationship may be linked")
        g=one(c,"SELECT id FROM users WHERE role='guardian' AND active=1 AND email=?",(handle(d.guardian_code),))
        if not g:fail(422,"Guardian account is unavailable")
        token=secrets.token_urlsafe(32)
        c.execute("INSERT INTO guardian_links VALUES(?,?,?,?,?)",(digest(token),g["id"],p["id"],now()+86400*2,u["id"]))
        log(c,u["id"],"guardian_link_invited",p["id"],g["id"])
        return {"invitation":token,"login":handle(d.guardian_code),"number":p["number"]}

class AcceptGuardianLink(PilotModel):
    token:str=Field(min_length=20,max_length=128)
@app.post("/api/pilot/accept-guardian-link")
def accept_guardian(d:AcceptGuardianLink,req:Request):
    with db() as c:
        u=auth(c,req,True)
        if u["role"]!="guardian":fail(403,"Guardian access required")
        row=one(c,"SELECT * FROM guardian_links WHERE token=? AND guardian_id=? AND expires>?",(digest(d.token),u["id"],now()))
        if not row:fail(422,"Invalid or expired link code")
        if adult(player(c,row["player_id"])) or not one(c,"SELECT 1 FROM roster r JOIN coach_teams ct ON ct.team_id=r.team_id JOIN users coach ON coach.id=ct.user_id AND coach.active=1 WHERE r.player_id=? AND ct.user_id=?",(row["player_id"],row["issuer"])):fail(403,"Player relationship no longer available")
        c.execute("INSERT OR IGNORE INTO guardians VALUES(?,?)",(u["id"],row["player_id"]));c.execute("DELETE FROM guardian_links WHERE token=?",(digest(d.token),));log(c,u["id"],"guardian_link_accepted",row["player_id"])
        return {"ok":True}

@app.post("/api/pilot/enrollment-code")
def create_enrollment(d:EnrollmentCode,req:Request):
    with db() as c:
        u=auth(c,req,True);p=player(c,d.player_id)
        if not consent_owner(c,u,p):fail(403,"Only the linked guardian or adult player may authorise joining another team")
        token=secrets.token_urlsafe(32)
        c.execute("DELETE FROM enrollments WHERE player_id=? AND issuer=?",(p["id"],u["id"]))
        c.execute("INSERT INTO enrollments VALUES(?,?,?,?)",(digest(token),p["id"],now()+86400*2,u["id"]));log(c,u["id"],"team_join_code_issued",p["id"])
        return {"invitation":token,"number":p["number"]}
@app.post("/api/pilot/enrollments")
def enroll(d:RedeemEnrollment,req:Request):
    with db() as c:
        u=auth(c,req,True)
        if not coach_team(c,u,d.team_id):fail(403,"Coach team access denied")
        code_row=one(c,"SELECT * FROM enrollments WHERE token=? AND expires>?",(digest(d.token),now()))
        if not code_row:fail(422,"Invalid or expired join code")
        p=player(c,code_row["player_id"]);issuer=one(c,"SELECT * FROM users WHERE id=? AND active=1",(code_row["issuer"],))
        if not issuer or not consent_owner(c,issuer,p):fail(403,"Join approval no longer valid")
        c.execute("INSERT OR IGNORE INTO roster VALUES(?,?)",(p["id"],d.team_id));c.execute("DELETE FROM enrollments WHERE token=?",(digest(d.token),));log(c,u["id"],"existing_player_enrolled",p["id"],d.team_id)
        return {"number":p["number"]}
@app.post("/api/pilot/remove-roster")
def remove_roster(d:RemoveRoster,req:Request):
    with db() as c:
        u=auth(c,req,True)
        if not roster_access(c,u,d.team_id,d.player_id):fail(403,"Coach team access denied")
        c.execute("DELETE FROM play_bookings WHERE player_id=? AND session_id IN (SELECT id FROM play_sessions WHERE team_id=?)",(d.player_id,d.team_id));c.execute("DELETE FROM roster WHERE team_id=? AND player_id=?",(d.team_id,d.player_id));log(c,u["id"],"player_removed_from_team",d.player_id,d.team_id)
        return {"ok":True}

@app.post("/api/pilot/reissue")
def reissue(d:ReissueSetup,req:Request):
    with db() as c:
        u=auth(c,req,True)
        account=one(c,"SELECT * FROM users WHERE id=?",(d.account_id,))
        if not account or account["active"] or account["disabled"]:fail(422,"Only unactivated accounts can receive a new invitation")
        valid=False
        if account["role"]=="coach":valid=club_team(c,u,d.team_id) and bool(one(c,"SELECT 1 FROM coach_teams WHERE team_id=? AND user_id=?",(d.team_id,d.account_id)))
        elif account["role"]=="player":valid=coach_team(c,u,d.team_id) and bool(one(c,"SELECT 1 FROM roster r JOIN players p ON p.id=r.player_id WHERE r.team_id=? AND p.user_id=?",(d.team_id,d.account_id)))
        elif account["role"]=="guardian":valid=coach_team(c,u,d.team_id) and bool(one(c,"SELECT 1 FROM roster r JOIN guardians g ON r.player_id=g.player_id JOIN players p ON p.id=r.player_id WHERE r.team_id=? AND g.user_id=? AND p.age_band!='18+'",(d.team_id,d.account_id)))
        if not valid:fail(403,"Account is not assigned to this team")
        return {"login":account["email"],"invitation":issue_invite(c,account["id"],u["id"]),"name":account["name"]}

@app.post("/api/pilot/results")
def set_result(d:ResultInput,req:Request):
    with db() as c:
        u=auth(c,req,True);f=one(c,"SELECT * FROM fixtures WHERE id=?",(d.fixture_id,))
        if not f or not (coach_team(c,u,f["team_id"]) or club_team(c,u,f["team_id"])):fail(403,"Team access denied")
        c.execute("UPDATE fixtures SET result=? WHERE id=?",(str(d.home_score)+" – "+str(d.away_score),d.fixture_id));log(c,u["id"],"result_recorded",d.fixture_id)
        return {"ok":True}

@app.post("/api/play/sessions")
def host_play(d:PlaySession,req:Request):
    with db() as c:
        u=auth(c,req,True)
        if not (coach_team(c,u,d.team_id) or club_team(c,u,d.team_id)):fail(403,"Team access denied")
        if d.kind not in {"Open training","Social game","Skills session"} or not d.venue.strip():fail(422,"Choose a session type and club venue")
        try:
            starts=dt.datetime.fromisoformat(d.starts)
            if starts.tzinfo is None: starts=starts.replace(tzinfo=dt.timezone.utc)
            starts=starts.astimezone(dt.timezone.utc)
            if starts.timestamp()<=now():fail(422,"Choose a future session")
        except ValueError:fail(422,"Invalid date")
        ident=uid();c.execute("INSERT INTO play_sessions VALUES(?,?,?,?,?,?,?,0)",(ident,d.team_id,d.kind,d.venue.strip(),starts.isoformat(),d.duration,d.capacity));log(c,u["id"],"play_session_created",ident)
        return {"id":ident}
@app.post("/api/play/book")
def join_play(d:PlayBooking,req:Request):
    with db() as c:
        c.execute("BEGIN IMMEDIATE") # Serialize capacity check and booking.
        u=auth(c,req,True);p=player(c,d.player_id)
        if not family(c,u,p):fail(403,"Player access denied")
        session=one(c,"SELECT * FROM play_sessions WHERE id=?",(d.session_id,))
        if not session or not one(c,"SELECT 1 FROM roster WHERE team_id=? AND player_id=?",(session["team_id"],d.player_id)):fail(403,"Session not available for this player")
        if session["cancelled"] or dt.datetime.fromisoformat(session["starts"]).timestamp()<=now():fail(422,"Session is no longer open")
        if one(c,"SELECT 1 FROM play_bookings WHERE session_id=? AND player_id=?",(d.session_id,d.player_id)):return {"ok":True}
        if one(c,"SELECT COUNT(*) n FROM play_bookings WHERE session_id=?",(d.session_id,))["n"]>=session["capacity"]:fail(409,"This session is full")
        c.execute("INSERT INTO play_bookings VALUES(?,?,?)",(d.session_id,d.player_id,stamp()));log(c,u["id"],"play_booked",d.player_id,d.session_id)
        return {"ok":True}
@app.post("/api/play/leave")
def leave_play(d:PlayBooking,req:Request):
    with db() as c:
        u=auth(c,req,True);p=player(c,d.player_id)
        if not family(c,u,p):fail(403,"Player access denied")
        c.execute("DELETE FROM play_bookings WHERE session_id=? AND player_id=?",(d.session_id,d.player_id));log(c,u["id"],"play_booking_left",d.player_id,d.session_id)
        return {"ok":True}
class CancelPlay(PilotModel):
    session_id:str
@app.post("/api/play/cancel")
def cancel_play(d:CancelPlay,req:Request):
    with db() as c:
        u=auth(c,req,True);session=one(c,"SELECT * FROM play_sessions WHERE id=?",(d.session_id,))
        if not session or not (coach_team(c,u,session["team_id"]) or club_team(c,u,session["team_id"])):fail(403,"Team access denied")
        c.execute("UPDATE play_sessions SET cancelled=1 WHERE id=?",(d.session_id,));log(c,u["id"],"play_session_cancelled",d.session_id)
        return {"ok":True}

def main():
    parser=argparse.ArgumentParser(description="Levelled local development; fictional records only.")
    sub=parser.add_subparsers(dest="cmd",required=True)
    sub.add_parser("serve");sub.add_parser("seed")
    p=sub.add_parser("invite");p.add_argument("role",choices=sorted(ROLES));p.add_argument("email");p.add_argument("name");p.add_argument("--age-band",choices=BANDS);p.add_argument("--professional",choices=PRO_FIELDS)
    p=sub.add_parser("link");p.add_argument("kind",choices=["guardian","coach","club","roster"]);p.add_argument("left");p.add_argument("right")
    p=sub.add_parser("club");p.add_argument("name")
    p=sub.add_parser("team");p.add_argument("club");p.add_argument("name");p.add_argument("sport",choices=sorted(SPORTS))
    p=sub.add_parser("disable");p.add_argument("user_id")
    p=sub.add_parser("unlink");p.add_argument("kind",choices=["guardian","coach","club","roster"]);p.add_argument("left");p.add_argument("right")
    p=sub.add_parser("audit");p.add_argument("--limit",type=int,default=50)
    p=sub.add_parser("pilot-club");p.add_argument("name")
    p=sub.add_parser("pilot-medical");p.add_argument("professional",choices=PRO_FIELDS)
    p=sub.add_parser("review-age-band");p.add_argument("player_number");p.add_argument("age_band",choices=BANDS)
    args=parser.parse_args();init()
    if args.cmd=="serve":
        if ORIGIN not in {LOCAL_ORIGIN,CODESPACE_ORIGIN} or (CODESPACE and not re.fullmatch(r"https://[a-z0-9-]+-8000\.[a-z0-9.-]+",ORIGIN)):raise SystemExit("Local or GitHub Codespaces development only. Production hosting is not enabled.")
        print("Open "+ORIGIN+" — use fictional test records only.")
        uvicorn.run(app,host="127.0.0.1",port=8000,access_log=False);return
    with db() as c:
        if args.cmd=="seed":
            if one(c,"SELECT 1 FROM users LIMIT 1"): raise ValueError("Seed requires an empty database")
            items={}
            for role,key,name,pro,band in [("player","child",None,None,"11-13"),("player","adult",None,None,"18+"),("guardian","guardian","Guardian Demo",None,None),("coach","coach","Coach Demo",None,None),("club","club","Club Manager Demo",None,None),("medical","physio","Physio Demo","physio",None)]:
                items[key]=provision(c,None,name,role,pro,band)
            club_id=uid();team_id=uid();c.execute("INSERT INTO clubs VALUES(?,?)",(club_id,"Oakfield Demo Club"));c.execute("INSERT INTO teams VALUES(?,?,?,?)",(team_id,club_id,"Demo Soccer","Soccer"))
            c.execute("INSERT INTO guardians VALUES(?,?)",(items["guardian"]["user_id"],items["child"]["player_id"]))
            c.execute("INSERT INTO coach_teams VALUES(?,?)",(items["coach"]["user_id"],team_id))
            c.execute("INSERT INTO club_staff VALUES(?,?)",(items["club"]["user_id"],club_id))
            c.execute("INSERT INTO roster VALUES(?,?)",(items["child"]["player_id"],team_id))
            c.execute("INSERT INTO fixtures VALUES(?,?,?,?,?,NULL)",(uid(),team_id,"Training session",dt.datetime.now().replace(microsecond=0).isoformat(),60))
            print(json.dumps(items,indent=2))
        elif args.cmd=="disable":
            c.execute("UPDATE users SET active=0,disabled=1 WHERE id=?",(args.user_id,));c.execute("DELETE FROM sessions WHERE user_id=?",(args.user_id,));c.execute("DELETE FROM invites WHERE user_id=?",(args.user_id,));log(c,None,"operator_disabled",args.user_id)
        elif args.cmd=="unlink":
            table,left,right={"guardian":("guardians","user_id","player_id"),"coach":("coach_teams","user_id","team_id"),"club":("club_staff","user_id","club_id"),"roster":("roster","player_id","team_id")}[args.kind]
            c.execute(f"DELETE FROM {table} WHERE {left}=? AND {right}=?",(args.left,args.right));log(c,None,"operator_unlink",args.left,args.kind+":"+args.right)
        elif args.cmd=="invite":
            if args.role=="player":raise ValueError("Create numbered players through the coach workspace, not a named CLI invite")
            print(json.dumps(provision(c,args.email,args.name,args.role,args.professional,args.age_band),indent=2))
        elif args.cmd=="pilot-club":
            result=provision(c,None,"Club administrator","club")
            clubid=uid();c.execute("INSERT INTO clubs VALUES(?,?)",(clubid,args.name));c.execute("INSERT INTO club_staff VALUES(?,?)",(result["user_id"],clubid));log(c,None,"pilot_club_created",clubid)
            print(json.dumps({"club_id":clubid,**result},indent=2))
        elif args.cmd=="pilot-medical":
            print(json.dumps(provision(c,None,None,"medical",args.professional),indent=2))
        elif args.cmd=="review-age-band":
            p=one(c,"SELECT * FROM players WHERE number=?",(args.player_number,))
            if not p:raise ValueError("Player number not found")
            if list(BANDS).index(args.age_band)<list(BANDS).index(p["age_band"]):raise ValueError("Age band may only move forward; operator review needed for corrections")
            c.execute("UPDATE players SET age_band=? WHERE id=?",(args.age_band,p["id"]));log(c,None,"age_band_reviewed",p["id"],args.age_band)
            if args.age_band=="18+":c.execute("UPDATE grants SET revoked=? WHERE player_id=? AND grantor!=? AND revoked IS NULL",(now(),p["id"],p["user_id"]))
            print("Age band updated. Guardian access ends at 18+.")
        elif args.cmd=="club":
            id=uid();c.execute("INSERT INTO clubs VALUES(?,?)",(id,args.name));print(id)
        elif args.cmd=="team":
            id=uid();c.execute("INSERT INTO teams VALUES(?,?,?,?)",(id,args.club,args.name,args.sport));print(id)
        elif args.cmd=="link":
            table={"guardian":"guardians","coach":"coach_teams","club":"club_staff","roster":"roster"}[args.kind]
            if args.kind!="roster":
                u=one(c,"SELECT role FROM users WHERE id=?",(args.left,))
                if not u or u["role"]!=args.kind: raise ValueError("Wrong account role")
            c.execute(f"INSERT INTO {table} VALUES(?,?)",(args.left,args.right));log(c,None,"operator_link",args.left,args.kind+":"+args.right)
        elif args.cmd=="audit": print(json.dumps(rows(c,"SELECT * FROM audit ORDER BY id DESC LIMIT ?",(min(args.limit,500),)),indent=2))
if __name__=="__main__": main()
